import { ConflictException as Conflict, NotFoundException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { addDays, challengeOpen } from '../rules';
import { PlanningContext, iso, toDate } from './planning.context';

@Injectable()
export class ChallengesService {
  constructor(
    private readonly db: PrismaService,
    private readonly ctx: PlanningContext,
  ) {}

  async addChallenge(start: string, title: string) {
    const week = await this.ctx.openWeek(start);
    const now = this.ctx.today();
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
    if (c.entries.some((e) => e.completedAt || iso(e.date) < this.ctx.today()))
      throw new Conflict('A challenge with history cannot be deleted');
    await this.db.challenge.delete({ where: { id } });
  }

  /** Removes today (if unticked) and all later days. Earlier days and ticks stay in the history. */
  async stopChallenge(id: number) {
    const c = await this.db.challenge.findUnique({ where: { id }, include: { entries: true } });
    if (!c) throw new NotFoundException('Challenge not found');
    const now = this.ctx.today();
    const removed = c.entries.filter((e) => !e.completedAt && iso(e.date) >= now);
    if (!removed.length) throw new Conflict('This challenge has no remaining days to stop');
    if (removed.length === c.entries.length) await this.db.challenge.delete({ where: { id } });
    else
      await this.db.challengeEntry.deleteMany({ where: { id: { in: removed.map((e) => e.id) } } });
    return { removedDays: removed.length };
  }

  async setEntry(id: number, done: boolean) {
    const entry = await this.db.challengeEntry.findUnique({ where: { id } });
    if (!entry) throw new NotFoundException('Challenge day not found');
    if (!challengeOpen(iso(entry.date), this.ctx.today()))
      throw new Conflict('This challenge day is not open');
    if (done && entry.completedAt) return entry;
    return this.db.challengeEntry.update({
      where: { id },
      data: { completedAt: done ? this.ctx.clock.now() : null },
    });
  }
}
