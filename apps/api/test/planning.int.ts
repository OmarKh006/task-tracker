import { strict as assert } from 'node:assert';
import { after, before, beforeEach, test } from 'node:test';
import { createHarness, Harness } from './harness';

const WEEK = '2026-12-20';
let h: Harness;
before(async () => {
  h = await createHarness();
});
beforeEach(() => h.reset());
after(() => h.close());

test('routes need a valid login', async () => {
  assert.equal((await h.call('GET', '/weeks/current')).status, 401);
  const wrong = { username: 'tester', password: 'nope' };
  assert.equal((await h.call('POST', '/auth/login', wrong)).status, 401);
  assert.equal((await h.login()).status, 204);
  assert.equal((await h.call('GET', '/weeks/current')).status, 200);
});

test('a missed task is carried over and earns half when finished late', async () => {
  const id = await h.plan(WEEK, WEEK, 'BIG', 'Study');
  h.clock.set('2026-12-22 09:00');
  let week = (await h.call('GET', `/weeks/${WEEK}`)).body;
  assert.equal(week.days[0].tasks[0].status, 'missed');
  assert.equal(week.days[2].carried[0].id, id);
  assert.equal((await h.call('DELETE', `/tasks/${id}`)).status, 409);

  await h.call('PUT', `/tasks/${id}/completion`);
  week = (await h.call('GET', `/weeks/${WEEK}`)).body;
  assert.equal(week.days[0].tasks[0].status, 'late');
  assert.equal(week.days[0].score.percent, 50);
  const stats = await h.call('GET', `/stats?from=${WEEK}&to=2026-12-26&group=day`);
  assert.equal(stats.body[0].tasks.percent, 50);
});

test('only one task from tomorrow can be finished', async () => {
  const first = await h.plan(WEEK, '2026-12-21', 'TOP', 'One');
  const second = await h.plan(WEEK, '2026-12-21', 'TOP', 'Two');
  assert.equal((await h.call('PUT', `/tasks/${first}/completion`)).status, 200);
  assert.equal((await h.call('PUT', `/tasks/${second}/completion`)).status, 409);
});

test('a challenge can be made up for half until the week ends', async () => {
  h.clock.set('2026-12-21 10:00');
  const { body } = await h.call('POST', `/weeks/${WEEK}/challenges`, { title: 'Read' });
  assert.equal(body.entries.length, 6);
  const [monday, tuesday] = body.entries
    .map((e: { id: number }) => e.id)
    .sort((a: number, b: number) => a - b);

  h.clock.set('2026-12-23 10:00');
  await h.call('PUT', `/challenge-entries/${monday}/completion`);
  const week = (await h.call('GET', `/weeks/${WEEK}`)).body;
  assert.equal(week.challengeScore.earned, 0.5);

  h.clock.set('2026-12-27 00:05');
  assert.equal((await h.call('PUT', `/challenge-entries/${tuesday}/completion`)).status, 409);
});

test('stopping a challenge keeps the earlier days', async () => {
  const { body } = await h.call('POST', `/weeks/${WEEK}/challenges`, { title: 'Walk' });
  h.clock.set('2026-12-23 10:00');
  const stopped = await h.call('POST', `/challenges/${body.id}/stop`);
  assert.equal(stopped.body.removedDays, 4);
  assert.equal(await h.db.challengeEntry.count(), 3);
});

test('simultaneous requests cannot overfill a slot', async () => {
  const first = await h.plan(WEEK, WEEK, 'BIG', 'One');
  await h.call('PATCH', `/tasks/${first}`, { day: null });
  const { body } = await h.call('POST', `/weeks/${WEEK}/tasks`, { title: 'Two' });
  const move = (id: number) => h.call('PATCH', `/tasks/${id}`, { day: WEEK, slot: 'BIG' });
  const results = await Promise.all([move(first), move(body.id)]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
});
