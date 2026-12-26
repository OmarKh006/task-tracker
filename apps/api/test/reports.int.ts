import { strict as assert } from 'node:assert';
import { after, before, beforeEach, test } from 'node:test';
import { createHarness, Harness } from './harness';

const WEEK = '2026-12-20';
let h: Harness;
before(async () => {
  h = await createHarness();
  await h.login();
});
beforeEach(async () => {
  await h.reset();
  h.clock.set('2026-12-21 10:00');
  await h.plan(WEEK, '2026-12-21', 'BIG', 'Study');
});
after(() => h.close());

async function runAt(time: string) {
  h.clock.set(time);
  await h.runReports();
}

test('the daily report is sent once, then edited to missed after midnight', async () => {
  await runAt('2026-12-21 21:29');
  assert.equal(h.telegram.sent.length, 0);
  await runAt('2026-12-21 21:30');
  await runAt('2026-12-21 21:31');
  assert.equal(h.telegram.sent.length, 1);
  assert.match(h.telegram.sent[0], /still open Study/);
  await runAt('2026-12-22 00:05');
  assert.match(h.telegram.edits.at(-1)!, /missed Study/);
});

test('a failed send is not recorded and is retried', async () => {
  h.telegram.down = true;
  await runAt('2026-12-21 21:30');
  assert.equal(await h.db.report.count(), 0);
  h.telegram.down = false;
  await runAt('2026-12-21 21:35');
  assert.equal(h.telegram.sent.length, 1);
});

test('missed reports are caught up oldest first', async () => {
  await runAt('2026-12-24 09:00');
  const dates = h.telegram.sent.map((text) => text.split('\n')[0]);
  assert.deepEqual(dates, ['Test: 2026-12-21', 'Test: 2026-12-22', 'Test: 2026-12-23']);
});

test('Saturday night sends the reminder, weekly report and graph', async () => {
  await runAt('2026-12-26 22:00');
  assert.ok(h.telegram.sent.some((t) => t.includes('time to plan')));
  assert.ok(h.telegram.sent.some((t) => t.includes('Week 51 tasks')));
  assert.equal(h.telegram.photos, 1);
});

test('a finished challenge is announced once', async () => {
  const { body } = await h.call('POST', `/weeks/${WEEK}/challenges`, { title: 'Read' });
  await h.call('PUT', `/challenge-entries/${body.entries[0].id}/completion`);
  await h.runReports();
  await h.runReports();
  assert.equal(h.telegram.sent.filter((t) => t.includes('Challenge finished')).length, 1);
});
