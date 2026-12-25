import { Controller, Get, Query } from '@nestjs/common';
import { ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsIn, IsISO8601, Matches } from 'class-validator';
import { env } from './env';
import { PrismaService } from './prisma.service';
import { addDays, score, taskPoints } from './rules';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class StatsQuery {
  @ApiProperty({ example: '2026-12-01' }) @Matches(DATE) @IsISO8601({ strict: true }) from!: string;
  @ApiProperty({ example: '2026-12-31' }) @Matches(DATE) @IsISO8601({ strict: true }) to!: string;
  @ApiProperty({ enum: ['day', 'month'] }) @IsIn(['day', 'month']) group!: 'day' | 'month';
}

@ApiTags('stats')
@Controller('stats')
export class StatsController {
  constructor(private readonly db: PrismaService) {}

  /** Percentages per day or month. Future unfinished items are left out; empty buckets are null. */
  @Get()
  async stats(@Query() { from, to, group }: StatsQuery) {
    const local = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: env('APP_TIMEZONE') }).format(d);
    const today = local(new Date());
    const key = (date: string) => (group === 'day' ? date : date.slice(0, 7));
    const range = { gte: new Date(from), lte: new Date(to) };
    const tasks = await this.db.task.findMany({ where: { day: range, slot: { not: 'BONUS' } } });
    const entries = await this.db.challengeEntry.findMany({ where: { date: range } });

    const bucket = (items: { date: Date; completedAt: Date | null }[]) => {
      const points = new Map<string, number[]>();
      for (const item of items) {
        const date = item.date.toISOString().slice(0, 10);
        if (date > today && !item.completedAt) continue;
        const list = points.get(key(date)) ?? [];
        list.push(taskPoints(date, item.completedAt && local(item.completedAt)));
        points.set(key(date), list);
      }
      return points;
    };
    const t = bucket(tasks.map((x) => ({ date: x.day!, completedAt: x.completedAt })));
    const c = bucket(entries);

    const labels = new Set<string>();
    for (let d = from, i = 0; d <= to && i < 800; d = addDays(d, 1), i++) labels.add(key(d));
    return [...labels].map((label) => ({
      label,
      tasks: score(t.get(label) ?? []),
      challenges: score(c.get(label) ?? []),
    }));
  }
}
