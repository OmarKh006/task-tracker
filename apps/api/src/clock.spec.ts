import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { Clock } from './clock';

test('dates follow the configured time zone, not UTC', () => {
  process.env.APP_TIMEZONE = 'Africa/Cairo';
  const clock = new Clock();
  clock.now = () => new Date('2026-12-25T22:30:00Z');
  assert.equal(clock.today(), '2026-12-26');
  assert.equal(clock.localTime(), '2026-12-26 00:30');
});
