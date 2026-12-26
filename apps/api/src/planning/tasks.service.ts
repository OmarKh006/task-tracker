import {
  BadRequestException as Bad,
  ConflictException as Conflict,
  NotFoundException,
  Injectable,
} from '@nestjs/common';
import { Method, Prisma, Task } from '@prisma/client';
import { PrismaService } from '../prisma.service';
import { addDays, LIMITS, sundayOf } from '../rules';
import { PlanningContext, iso, toDate } from './planning.context';
import { UpdateTaskDto } from './dto';

@Injectable()
export class TasksService {
  constructor(
    private readonly db: PrismaService,
    private readonly ctx: PlanningContext,
  ) {}

  async addTask(start: string, title: string) {
    const week = await this.ctx.openWeek(start);
    return this.db.task.create({ data: { weekId: week.id, title } });
  }

  async confirm(start: string) {
    const week = await this.ctx.openWeek(start);
    if (!(await this.db.task.count({ where: { weekId: week.id } })))
      throw new Conflict('Add at least one task first');
    return this.db.week.update({ where: { id: week.id }, data: { status: 'PLANNED' } });
  }

  async setMethod(date: string, method: Method) {
    return this.ctx.exclusive(async (tx) => {
      const week = await this.ctx.openWeek(sundayOf(this.ctx.checkDate(date)));
      if (date < this.ctx.today()) throw new Bad('Past days cannot be changed');
      const tasks = await tx.task.findMany({ where: { day: toDate(date) } });
      if (tasks.some((t) => !LIMITS[method][t.slot!]))
        throw new Conflict("Move this day's tasks back to drafts first");
      const key = { date: toDate(date) };
      return tx.dayPlan.upsert({
        where: key,
        create: { ...key, weekId: week.id, method },
        update: { method },
      });
    });
  }

  async updateTask(id: number, dto: UpdateTaskDto) {
    return this.ctx.exclusive(async (tx) => {
      const task = await this.task(id, tx);
      if (dto.day === undefined && dto.slot === undefined) {
        return tx.task.update({ where: { id }, data: { title: dto.title } });
      }
      this.checkMovable(task);
      const day = dto.day === undefined ? task.day && iso(task.day) : dto.day;
      if (!day)
        return tx.task.update({
          where: { id },
          data: { title: dto.title, day: null, slot: null },
        });

      this.ctx.checkDate(day);
      const week = await tx.week.findUniqueOrThrow({ where: { id: task.weekId } });
      if (week.status !== 'PLANNED') throw new Conflict('Confirm the drafts first');
      if (sundayOf(day) !== iso(week.startDate) || day < this.ctx.today())
        throw new Bad('Pick today or a later day in this week');
      const plan = await tx.dayPlan.findUnique({ where: { date: toDate(day) } });
      if (!plan) throw new Conflict('Choose a method for that day first');
      const slot = dto.slot ?? task.slot;
      const limit = slot ? LIMITS[plan.method][slot] : undefined;
      if (!slot || !limit)
        throw new Bad(`Slot must be one of: ${Object.keys(LIMITS[plan.method]).join(', ')}`);
      const used = await tx.task.count({ where: { day: toDate(day), slot, id: { not: id } } });
      if (used >= limit) throw new Conflict(`No free ${slot} slot on ${day}`);
      return tx.task.update({
        where: { id },
        data: { title: dto.title, day: toDate(day), slot },
      });
    });
  }

  async deleteTask(id: number) {
    this.checkMovable(await this.task(id));
    await this.db.task.delete({ where: { id } });
  }

  async completeTask(id: number) {
    return this.ctx.exclusive(async (tx) => {
      const task = await this.task(id, tx);
      if (task.completedAt) return task;
      if (!task.day) throw new Bad('Assign the task to a day first');
      const now = this.ctx.today();
      const tomorrow = addDays(now, 1);
      if (iso(task.day) > tomorrow)
        throw new Bad("Only today's, overdue or tomorrow's tasks can be finished");
      if (iso(task.day) === tomorrow) {
        const ahead = await tx.task.findMany({
          where: { day: toDate(tomorrow), completedAt: { not: null } },
        });
        if (ahead.some((t) => this.ctx.doneOn(t) === now))
          throw new Conflict('You already finished 1 task from tomorrow');
      }
      return tx.task.update({ where: { id }, data: { completedAt: this.ctx.clock.now() } });
    });
  }

  async uncompleteTask(id: number) {
    await this.task(id);
    return this.db.task.update({ where: { id }, data: { completedAt: null } });
  }

  private async task(id: number, db: Prisma.TransactionClient = this.db) {
    const task = await db.task.findUnique({ where: { id } });
    if (!task) throw new NotFoundException('Task not found');
    return task;
  }

  private checkMovable(task: Task) {
    if (task.completedAt || (task.day && iso(task.day) < this.ctx.today()))
      throw new Conflict('Finished or past tasks cannot be moved or deleted');
  }
}
