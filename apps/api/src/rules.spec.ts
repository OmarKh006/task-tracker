import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { challengeOpen, score, sundayOf, taskPoints, taskStatus, weekInfo } from './rules';

test('week numbering', () => {
  assert.equal(sundayOf('2026-12-25'), '2026-12-20');
  assert.deepEqual(weekInfo('2026-12-20'), { weekYear: 2026, weekNumber: 51 });
  assert.deepEqual(weekInfo('2026-12-27'), { weekYear: 2026, weekNumber: 52 });
  assert.deepEqual(weekInfo('2027-01-03'), { weekYear: 2027, weekNumber: 1 });
});

test('task status and points', () => {
  assert.equal(taskStatus('2026-12-25', null, '2026-12-25'), 'open');
  assert.equal(taskStatus('2026-12-25', null, '2026-12-26'), 'missed');
  assert.equal(taskStatus('2026-12-26', '2026-12-25', '2026-12-25'), 'early');
  assert.equal(taskPoints('2026-12-25', '2026-12-25'), 1);
  assert.equal(taskPoints('2026-12-25', '2026-12-30'), 0.5);
});

test('challenge make-up closes on Saturday', () => {
  assert.equal(challengeOpen('2026-12-21', '2026-12-26'), true);
  assert.equal(challengeOpen('2026-12-21', '2026-12-27'), false);
  assert.equal(challengeOpen('2026-12-26', '2026-12-25'), false);
});

test('no planned items means no data', () => {
  assert.equal(score([]).percent, null);
  assert.equal(score([1, 0.5, 0]).percent, 50);
});
