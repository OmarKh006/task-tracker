import 'reflect-metadata';
import { strict as assert } from 'node:assert';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { Clock } from '../src/clock';
import { PrismaService } from '../src/prisma.service';
import { ReportsService } from '../src/reports/reports.service';
import { TelegramService } from '../src/reports/telegram';
import { configureApp } from '../src/setup';

// These tests erase every table, so they refuse to run against any other database.
assert.match(process.env.DATABASE_URL ?? '', /\/tracker_test(\?|$)/, 'Use a tracker_test database');
Object.assign(process.env, {
  APP_NAME: 'Test',
  APP_USERNAME: 'tester',
  APP_PASSWORD: 'test-password',
  APP_TIMEZONE: 'Etc/UTC',
  SESSION_SECRET: 'x'.repeat(32),
});

class FakeClock extends Clock {
  private instant = new Date();
  set(local: string) {
    this.instant = new Date(`${local.replace(' ', 'T')}:00Z`);
  }
  override now() {
    return this.instant;
  }
}

class FakeTelegram {
  configured = false; // keeps the background timer off; tests run reports themselves
  down = false;
  sent: string[] = [];
  edits: string[] = [];
  photos = 0;
  async send(text: string) {
    if (this.down) throw new Error('offline');
    return String(this.sent.push(text));
  }
  async edit(_id: string, text: string) {
    this.edits.push(text);
  }
  async photo() {
    return `photo-${++this.photos}`;
  }
}

export async function createHarness() {
  const clock = new FakeClock();
  const telegram = new FakeTelegram();
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(Clock)
    .useValue(clock)
    .overrideProvider(TelegramService)
    .useValue(telegram)
    .compile();
  const app = module.createNestApplication({ logger: false });
  configureApp(app);
  await app.listen(0);
  const base = `${(await app.getUrl()).replace('[::1]', 'localhost')}/api/v1`;
  const db = app.get(PrismaService);
  let cookie = '';

  async function call(method: string, path: string, body?: object) {
    const res = await fetch(base + path, {
      method,
      headers: { cookie, 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    });
    cookie = res.headers.get('set-cookie')?.split(';')[0] ?? cookie;
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
  }

  /** Creates a confirmed task on a day and returns its id. */
  async function plan(week: string, day: string, slot: 'BIG' | 'TOP', title: string) {
    const { body } = await call('POST', `/weeks/${week}/tasks`, { title });
    await call('POST', `/weeks/${week}/confirm`);
    const method = slot === 'TOP' ? 'TOP_THREE' : 'ONE_THREE_FIVE';
    await call('PUT', `/days/${day}/method`, { method });
    assert.equal((await call('PATCH', `/tasks/${body.id}`, { day, slot })).status, 200);
    return body.id as number;
  }

  return {
    clock,
    telegram,
    db,
    call,
    plan,
    runReports: () => app.get(ReportsService)['run'](),
    login: () => call('POST', '/auth/login', { username: 'tester', password: 'test-password' }),
    async reset() {
      await db.$executeRawUnsafe(
        'TRUNCATE week, day_plan, task, challenge, challenge_entry, report, app_state RESTART IDENTITY CASCADE',
      );
      Object.assign(telegram, { down: false, sent: [], edits: [], photos: 0 });
      clock.set('2026-12-20 10:00');
    },
    close: () => app.close(),
  };
}
export type Harness = Awaited<ReturnType<typeof createHarness>>;
