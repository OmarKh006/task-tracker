import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ReportType } from '@prisma/client';
import { Resvg } from '@resvg/resvg-js';
import { Clock } from '../clock';
import { env } from '../env';
import { PlanningService } from '../planning/planning.service';
import { PrismaService } from '../prisma.service';
import { addDays, score, sundayOf } from '../rules';
import { chartSvg, dailyText, scoreText } from './format';
import { TelegramService } from './telegram';

const LOOKBACK_DAYS = 60;
const NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
type Week = Awaited<ReturnType<PlanningService['getWeek']>>;
interface Item {
  at: string;
  type: ReportType;
  key: string;
  render: () => Promise<string | Buffer | null>;
}

/**
 * Checks every minute for anything due, so startup, wake-up and reconnection need no special handling.
 * A report is recorded only after Telegram accepts it. Sent texts are edited when they change.
 */
@Injectable()
export class ReportsService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger(ReportsService.name);
  private readonly sent = new Map<number, string>();
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    private readonly db: PrismaService,
    private readonly planning: PlanningService,
    private readonly telegram: TelegramService,
    private readonly clock: Clock,
  ) {}

  onModuleInit() {
    if (!this.telegram.configured)
      return this.log.warn('Telegram is not configured; reports are off');
    this.timer = setInterval(() => void this.run(), 60_000);
    void this.run();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  private async run() {
    if (this.running) return;
    this.running = true;
    try {
      await this.notifyChallenges();
      await this.sendDue();
    } catch (error) {
      this.log.warn(`Will retry: ${(error as Error).message}`);
    } finally {
      this.running = false;
    }
  }

  private async notifyChallenges() {
    const done = await this.db.challengeEntry.findMany({
      where: { completedAt: { not: null }, notifiedAt: null },
      include: { challenge: true },
      orderBy: { completedAt: 'asc' },
    });
    for (const entry of done) {
      await this.telegram.send(
        `🏁 Challenge finished: ${entry.challenge.title} (${entry.date.toISOString().slice(0, 10)})`,
      );
      await this.db.challengeEntry.update({
        where: { id: entry.id },
        data: { notifiedAt: this.clock.now() },
      });
    }
  }

  private async sendDue() {
    const state = await this.db.appState.findUnique({ where: { id: 1 } });
    if (!state) return;
    const parts = this.clock.localTime();
    const today = parts.slice(0, 10);
    const installed = state.installedOn.toISOString().slice(0, 10);
    const from =
      installed > addDays(today, -LOOKBACK_DAYS) ? installed : addDays(today, -LOOKBACK_DAYS);

    const cache = new Map<string, Promise<Week>>();
    const week = (start: string) => {
      if (!cache.has(start)) cache.set(start, this.planning.getWeek(start));
      return cache.get(start)!;
    };
    const app = env('APP_NAME');
    const items: Item[] = [];

    for (let date = from; date <= today; date = addDays(date, 1)) {
      items.push({
        at: `${date} ${process.env.DAILY_TIME || '21:30'}`,
        type: 'DAILY',
        key: date,
        render: async () => {
          const day = (await week(sundayOf(date))).days.find((d) => d.date === date)!;
          if (!day.tasks.length && !day.carried.length && !day.challenges.length) return null;
          const next = addDays(date, 1);
          const early = (await week(sundayOf(next))).days
            .find((d) => d.date === next)!
            .tasks.filter((t) => t.doneOn === date);
          return dailyText(app, day, early, today);
        },
      });
    }

    for (let start = sundayOf(from); start <= today; start = addDays(start, 7)) {
      const at = `${addDays(start, 6)} ${process.env.WEEKLY_TIME || '22:00'}`;
      for (const type of ['WEEKLY_TASKS', 'WEEKLY_CHALLENGES'] as const) {
        const tasks = type === 'WEEKLY_TASKS';
        const name = tasks ? 'tasks' : 'challenges';
        const total = (w: Week) => (tasks ? w.score : w.challengeScore);
        const title = (w: Week) => `Week ${w.weekNumber} ${name}: ${scoreText(total(w))}`;
        const daily = (w: Week) =>
          w.days.map((d, i) => ({
            label: NAMES[i],
            percent: tasks
              ? d.score.percent
              : score(d.challenges.map((c) => (!c.done ? 0 : c.doneOn! > d.date ? 0.5 : 1)))
                  .percent,
          }));
        items.push({
          at,
          type,
          key: start,
          render: async () => {
            const w = await week(start);
            if (!total(w).planned) return null;
            return `${app}: ${title(w)}\n\n${daily(w)
              .map((d) => `${d.label}: ${d.percent === null ? '-' : `${d.percent}%`}`)
              .join('\n')}`;
          },
        });
        items.push({
          at,
          type,
          key: `${start}:graph`,
          render: async () => {
            const w = await week(start);
            if (!total(w).planned) return null;
            return new Resvg(chartSvg(title(w), daily(w)), { font: { loadSystemFonts: true } })
              .render()
              .asPng();
          },
        });
      }
    }

    // Planning reminder: for next week on Saturday evening, or late if this week is still unplanned.
    const current = sundayOf(today);
    for (const start of [current, addDays(current, 7)]) {
      if (start <= installed) continue;
      items.push({
        at: `${addDays(start, -1)} ${process.env.PLANNING_TIME || '21:00'}`,
        type: 'PLANNING',
        key: start,
        render: async () =>
          (await week(start)).status === 'PLANNED'
            ? null
            : `📝 ${app}: time to plan the week of ${start}`,
      });
    }

    for (const item of items
      .filter((i) => i.at <= parts)
      .sort((a, b) => a.at.localeCompare(b.at))) {
      await this.deliver(item);
    }
  }

  private async deliver({ type, key, render }: Item) {
    const where = { type_periodKey: { type, periodKey: key } };
    const report = await this.db.report.findUnique({ where });
    // Reminders and graphs are sent once and never edited.
    if (report && (type === 'PLANNING' || key.endsWith(':graph'))) return;
    const content = await render();
    if (content === null) return;

    if (report) {
      if (typeof content !== 'string' || this.sent.get(report.id) === content) return;
      await this.telegram.edit(report.telegramMessageId!, content);
      this.sent.set(report.id, content);
      return;
    }
    const messageId =
      typeof content === 'string'
        ? await this.telegram.send(content)
        : await this.telegram.photo(content, 'Weekly graph');
    const created = await this.db.report.create({
      data: { type, periodKey: key, telegramMessageId: messageId, sentAt: this.clock.now() },
    });
    if (typeof content === 'string') this.sent.set(created.id, content);
  }
}
