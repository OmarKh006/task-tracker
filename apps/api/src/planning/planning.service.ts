import { BadRequestException as Bad, Injectable, NotFoundException } from '@nestjs/common';
import { Method, Task } from '@prisma/client';
import { Clock } from '../clock';
import { PrismaService } from '../prisma.service';
import {
  addDays,
  challengeOpen,
  LIMITS,
  score,
  sundayOf,
  taskPoints,
  taskStatus,
  weekInfo,
} from '../rules';
import { UpdateTaskDto } from './dto';

const toDate = (s: string) => new Date(`${s}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);

@Injectable()
export class PlanningService {
  constructor(
    private readonly db: PrismaService,
    private readonly clock: Clock,
  ) {}

  private today() {
    return this.clock.today();
  }

  private doneOn(item: { completedAt: Date | null }) {
    return item.completedAt ? this.clock.dateOf(item.completedAt) : null;
  }

  currentWeek() {
    return this.getWeek(sundayOf(this.today()));
  }

  async getWeek(start: string) {
    this.checkSunday(start);
    const now = this.today();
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
      doneOn: this.doneOn(t),
      status: taskStatus(iso(t.day!), this.doneOn(t), now),
    });
    const points = (list: Task[]) =>
      list.filter((t) => t.slot !== 'BONUS').map((t) => taskPoints(iso(t.day!), this.doneOn(t)));
    const entries = (week?.challenges ?? []).flatMap((c) =>
      c.entries.map((e) => ({ ...e, title: c.title })),
    );
    const challengePoints = (list: typeof entries) =>
      list.map((e) => taskPoints(iso(e.date), this.doneOn(e)));

    const days = Array.from({ length: 7 }, (_, i) => {
      const date = addDays(start, i);
      const own = tasks.filter((t) => iso(t.day!) === date);
      const carried =
        date > now
          ? []
          : tasks.filter(
              (t) => t.slot !== 'BONUS' && iso(t.day!) < date && (this.doneOn(t) ?? date) >= date,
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
            doneOn: this.doneOn(e),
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

  async addTask(start: string, title: string) {
    const week = await this.openWeek(start);
    return this.db.task.create({ data: { weekId: week.id, title } });
  }

  async confirm(start: string) {
    const week = await this.openWeek(start);
    if (!(await this.db.task.count({ where: { weekId: week.id } })))
      throw new Bad('Add at least one task first');
    return this.db.week.update({ where: { id: week.id }, data: { status: 'PLANNED' } });
  }

  async setMethod(date: string, method: Method) {
    const week = await this.openWeek(sundayOf(this.checkDate(date)));
    if (date < this.today()) throw new Bad('Past days cannot be changed');
    const tasks = await this.db.task.findMany({ where: { day: toDate(date) } });
    if (tasks.some((t) => !LIMITS[method][t.slot!]))
      throw new Bad("Move this day's tasks back to drafts first");
    const key = { date: toDate(date) };
    return this.db.dayPlan.upsert({
      where: key,
      create: { ...key, weekId: week.id, method },
      update: { method },
    });
  }

  async updateTask(id: number, dto: UpdateTaskDto) {
    const task = await this.task(id);
    if (dto.day === undefined && dto.slot === undefined) {
      return this.db.task.update({ where: { id }, data: { title: dto.title } });
    }
    this.checkMovable(task);
    const day = dto.day === undefined ? task.day && iso(task.day) : dto.day;
    if (!day)
      return this.db.task.update({
        where: { id },
        data: { title: dto.title, day: null, slot: null },
      });

    this.checkDate(day);
    const week = await this.db.week.findUniqueOrThrow({ where: { id: task.weekId } });
    if (week.status !== 'PLANNED') throw new Bad('Confirm the drafts first');
    if (sundayOf(day) !== iso(week.startDate) || day < this.today())
      throw new Bad('Pick today or a later day in this week');
    const plan = await this.db.dayPlan.findUnique({ where: { date: toDate(day) } });
    if (!plan) throw new Bad('Choose a method for that day first');
    const slot = dto.slot ?? task.slot;
    const limit = slot ? LIMITS[plan.method][slot] : undefined;
    if (!slot || !limit)
      throw new Bad(`Slot must be one of: ${Object.keys(LIMITS[plan.method]).join(', ')}`);
    const used = await this.db.task.count({ where: { day: toDate(day), slot, id: { not: id } } });
    if (used >= limit) throw new Bad(`No free ${slot} slot on ${day}`);
    return this.db.task.update({
      where: { id },
      data: { title: dto.title, day: toDate(day), slot },
    });
  }

  async deleteTask(id: number) {
    this.checkMovable(await this.task(id));
    await this.db.task.delete({ where: { id } });
  }

  async completeTask(id: number) {
    const task = await this.task(id);
    if (task.completedAt) return task;
    if (!task.day) throw new Bad('Assign the task to a day first');
    const now = this.today();
    const tomorrow = addDays(now, 1);
    if (iso(task.day) > tomorrow)
      throw new Bad("Only today's, overdue or tomorrow's tasks can be finished");
    if (iso(task.day) === tomorrow) {
      const ahead = await this.db.task.findMany({
        where: { day: toDate(tomorrow), completedAt: { not: null } },
      });
      if (ahead.some((t) => this.doneOn(t) === now))
        throw new Bad('You already finished 1 task from tomorrow');
    }
    return this.db.task.update({ where: { id }, data: { completedAt: this.clock.now() } });
  }

  async uncompleteTask(id: number) {
    await this.task(id);
    return this.db.task.update({ where: { id }, data: { completedAt: null } });
  }

  async addChallenge(start: string, title: string) {
    const week = await this.openWeek(start);
    const now = this.today();
    const dates = Array.from({ length: 7 }, (_, i) => addDays(start, i)).filter((d) => d >= now);
    return this.db.challenge.create({
      data: {
        weekId: week.id,
        title,
        entries: { create: dates.map((d) => ({ date: toDate(d) })) },
      },
      include: { entries: true },
    });
  }

  async deleteChallenge(id: number) {
    const c = await this.db.challenge.findUnique({ where: { id }, include: { entries: true } });
    if (!c) throw new NotFoundException('Challenge not found');
    if (c.entries.some((e) => e.completedAt || iso(e.date) < this.today()))
      throw new Bad('A challenge with history cannot be deleted');
    await this.db.challenge.delete({ where: { id } });
  }

  /** Removes today (if unticked) and all later days. Earlier days and ticks stay in the history. */
  async stopChallenge(id: number) {
    const c = await this.db.challenge.findUnique({ where: { id }, include: { entries: true } });
    if (!c) throw new NotFoundException('Challenge not found');
    const now = this.today();
    const removed = c.entries.filter((e) => !e.completedAt && iso(e.date) >= now);
    if (!removed.length) throw new Bad('This challenge has no remaining days to stop');
    if (removed.length === c.entries.length) await this.db.challenge.delete({ where: { id } });
    else
      await this.db.challengeEntry.deleteMany({ where: { id: { in: removed.map((e) => e.id) } } });
    return { removedDays: removed.length };
  }

  async setEntry(id: number, done: boolean) {
    const entry = await this.db.challengeEntry.findUnique({ where: { id } });
    if (!entry) throw new NotFoundException('Challenge day not found');
    if (!challengeOpen(iso(entry.date), this.today()))
      throw new Bad('This challenge day is not open');
    if (done && entry.completedAt) return entry;
    return this.db.challengeEntry.update({
      where: { id },
      data: { completedAt: done ? this.clock.now() : null },
    });
  }

  private async task(id: number) {
    const task = await this.db.task.findUnique({ where: { id } });
    if (!task) throw new NotFoundException('Task not found');
    return task;
  }

  private checkMovable(task: Task) {
    if (task.completedAt || (task.day && iso(task.day) < this.today()))
      throw new Bad('Finished or past tasks cannot be moved or deleted');
  }

  private checkDate(value: string) {
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      Number.isNaN(Date.parse(value)) ||
      addDays(value, 0) !== value
    ) {
      throw new Bad('Use a real date as YYYY-MM-DD');
    }
    return value;
  }

  private checkSunday(start: string) {
    if (sundayOf(this.checkDate(start)) !== start) throw new Bad('A week starts on a Sunday');
  }

  /** Only the current week and the next one can be planned. */
  private async openWeek(start: string) {
    this.checkSunday(start);
    const current = sundayOf(this.today());
    if (start !== current && start !== addDays(current, 7))
      throw new Bad('Only this week or next week can be planned');
    await this.db.appState.upsert({
      where: { id: 1 },
      create: { installedOn: toDate(this.today()) },
      update: {},
    });
    return this.db.week.upsert({
      where: { startDate: toDate(start) },
      create: { startDate: toDate(start), ...weekInfo(start) },
      update: {},
    });
  }
}
