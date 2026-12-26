import { Injectable } from '@nestjs/common';
import { Task } from '@prisma/client';
import { PrismaService } from '../prisma.service';
import {
  addDays,
  challengeOpen,
  score,
  sundayOf,
  taskPoints,
  taskStatus,
  weekInfo,
} from '../rules';
import { PlanningContext, iso, toDate } from './planning.context';

@Injectable()
export class WeeksService {
  constructor(
    private readonly db: PrismaService,
    private readonly ctx: PlanningContext,
  ) {}

  currentWeek() {
    return this.getWeek(sundayOf(this.ctx.today()));
  }

  async getWeek(start: string) {
    this.ctx.checkSunday(start);
    const now = this.ctx.today();
    const end = addDays(start, 6);
    const week = await this.db.week.findUnique({
      where: { startDate: toDate(start) },
      include: { tasks: true, days: true, challenges: { include: { entries: true } } },
    });
    // Includes unfinished tasks travelling in from earlier weeks.
    const tasks = await this.db.task.findMany({
      where: {
        day: { lte: toDate(end) },
        OR: [
          { completedAt: null },
          { completedAt: { gte: toDate(addDays(start, -1)) } },
          { day: { gte: toDate(start) } },
        ],
      },
      orderBy: [{ day: 'asc' }, { id: 'asc' }],
    });
    const view = (t: Task) => ({
      id: t.id,
      title: t.title,
      slot: t.slot,
      day: iso(t.day!),
      doneOn: this.ctx.doneOn(t),
      status: taskStatus(iso(t.day!), this.ctx.doneOn(t), now),
    });
    const points = (list: Task[]) =>
      list
        .filter((t) => t.slot !== 'BONUS')
        .map((t) => taskPoints(iso(t.day!), this.ctx.doneOn(t)));
    const entries = (week?.challenges ?? []).flatMap((c) =>
      c.entries.map((e) => ({ ...e, title: c.title })),
    );
    const challengePoints = (list: typeof entries) =>
      list.map((e) => taskPoints(iso(e.date), this.ctx.doneOn(e)));

    const days = Array.from({ length: 7 }, (_, i) => {
      const date = addDays(start, i);
      const own = tasks.filter((t) => iso(t.day!) === date);
      const carried =
        date > now
          ? []
          : tasks.filter(
              (t) =>
                t.slot !== 'BONUS' && iso(t.day!) < date && (this.ctx.doneOn(t) ?? date) >= date,
            );
      return {
        date,
        method: week?.days.find((d) => iso(d.date) === date)?.method ?? null,
        carried: carried.map(view),
        tasks: own.map(view),
        challenges: entries
          .filter((e) => iso(e.date) === date)
          .map((e) => ({
            entryId: e.id,
            challengeId: e.challengeId,
            title: e.title,
            done: !!e.completedAt,
            doneOn: this.ctx.doneOn(e),
            canTick: challengeOpen(date, now),
          })),
        score: score(points(own)),
      };
    });
    return {
      startDate: start,
      ...weekInfo(start),
      status: week?.status ?? null,
      drafts: (week?.tasks ?? []).filter((t) => !t.day).map((t) => ({ id: t.id, title: t.title })),
      days,
      score: score(points(tasks.filter((t) => iso(t.day!) >= start))),
      challengeScore: score(challengePoints(entries)),
    };
  }
}
