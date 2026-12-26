import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthController } from './auth/auth.controller';
import { AuthGuard } from './auth/auth.guard';
import { ClockModule } from './clock';
import { env } from './env';
import { StatsController } from './stats';
import { ReportsService } from './reports/reports.service';
import { TelegramController, TelegramService } from './reports/telegram';
import { PlanningController } from './planning/planning.controller';
import { ChallengesService } from './planning/challenges.service';
import { PlanningContext } from './planning/planning.context';
import { TasksService } from './planning/tasks.service';
import { WeeksService } from './planning/weeks.service';
import { HealthController } from './health.controller';
import { PrismaService } from './prisma.service';

@Module({
  imports: [
    ClockModule,
    JwtModule.registerAsync({
      useFactory: () => ({ secret: env('SESSION_SECRET', 32), signOptions: { expiresIn: '7d' } }),
    }),
    ThrottlerModule.forRoot([{ limit: 100, ttl: 60_000 }]),
  ],
  controllers: [
    HealthController,
    AuthController,
    PlanningController,
    TelegramController,
    StatsController,
  ],
  providers: [
    { provide: APP_GUARD, useClass: AuthGuard },
    PrismaService,
    PlanningContext,
    WeeksService,
    TasksService,
    ChallengesService,
    TelegramService,
    ReportsService,
  ],
})
export class AppModule {}
