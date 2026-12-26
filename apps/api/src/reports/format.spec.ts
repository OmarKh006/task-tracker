import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { chartSvg, dailyText } from './format';

test('daily report separates open from missed', () => {
  const day = {
    date: '2026-12-25',
    score: { earned: 0, planned: 1, percent: 0 },
    carried: [],
    challenges: [],
    tasks: [{ title: 'Study', slot: 'BIG', status: 'open', doneOn: null }],
  };
  assert.match(dailyText('App', day, [], '2026-12-25'), /still open Study/);
});

test('graph shows a dash for days without data', () => {
  assert.match(chartSvg('Week', [{ label: 'Sun', percent: null }]), />-</);
});
