import { BadRequestException as Bad, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Clock } from '../clock';
import { PrismaService } from '../prisma.service';
import { addDays, sundayOf, weekInfo } from '../rules';

export const toDate = (s: string) => new Date(`${s}T00:00:00Z`);
export const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Date helpers and guards shared by the planning services. */
@Injectable()
export class PlanningContext {
  constructor(
    private readonly db: PrismaService,
    readonly clock: Clock,
  ) {}

  /** Runs one change at a time, so limits hold even when requests arrive together. */
  exclusive<T>(work: (tx: Prisma.TransactionClient) => Promise<T>) {
    return this.db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(1)`;
      return work(tx);
    });
  }

  today() {
    return this.clock.today();
  }

  doneOn(item: { completedAt: Date | null }) {
    return item.completedAt ? this.clock.dateOf(item.completedAt) : null;
  }

  checkDate(value: string) {
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      Number.isNaN(Date.parse(value)) ||
      addDays(value, 0) !== value
    ) {
      throw new Bad('Use a real date as YYYY-MM-DD');
    }
    return value;
  }

  checkSunday(start: string) {
    if (sundayOf(this.checkDate(start)) !== start) throw new Bad('A week starts on a Sunday');
  }

  /** Only the current week and the next one can be planned. */
  async openWeek(start: string) {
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
