'use client';
import { useEffect, useState } from 'react';
import { addDays, api } from '../lib';

type Row = {
  label: string;
  tasks: { percent: number | null };
  challenges: { percent: number | null };
};
type Mode = 'week' | 'month' | 'months' | 'year';

const monthRange = (m: string) => {
  const [y, n] = m.split('-').map(Number);
  return { from: `${m}-01`, to: new Date(Date.UTC(y, n, 0)).toISOString().slice(0, 10) };
};

export default function Stats() {
  const [mode, setMode] = useState<Mode>('week');
  const [date, setDate] = useState(() => new Date().toLocaleDateString('en-CA'));
  const [chosen, setChosen] = useState<string[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    const get = (from: string, to: string, group: string) =>
      api<Row[]>('GET', `/stats?from=${from}&to=${to}&group=${group}`);
    const sunday = addDays(date, -new Date(date).getUTCDay());
    const month = monthRange(date.slice(0, 7));
    const request =
      mode === 'week'
        ? get(sunday, addDays(sunday, 6), 'day')
        : mode === 'month'
          ? get(month.from, month.to, 'day')
          : mode === 'year'
            ? get(`${date.slice(0, 4)}-01-01`, `${date.slice(0, 4)}-12-31`, 'month')
            : Promise.all(
                [...chosen].sort().map((m) => get(monthRange(m).from, monthRange(m).to, 'month')),
              ).then((r) => r.flat());
    let stale = false;
    request.then(
      (r) => {
        if (!stale) {
          setRows(r);
          setError('');
        }
      },
      (e) => {
        if (!stale) setError(e.message);
      },
    );
    return () => {
      stale = true;
    };
  }, [mode, date, chosen]);

  const width = Math.max(rows.length, 7) * 40;
  return (
    <>
      <nav className="row">
        <a href="/">← Week</a>
        {(['week', 'month', 'months', 'year'] as Mode[]).map((m) => (
          <button key={m} aria-pressed={mode === m} onClick={() => setMode(m)}>
            {m === 'months' ? 'Chosen months' : m}
          </button>
        ))}
        {mode === 'months' ? (
          <input
            type="month"
            aria-label="Add a month"
            onChange={(e) => {
              const m = e.target.value;
              if (m && !chosen.includes(m)) setChosen([...chosen, m]);
            }}
          />
        ) : (
          <input
            type="date"
            aria-label="Date"
            value={date}
            onChange={(e) => e.target.value && setDate(e.target.value)}
          />
        )}
      </nav>
      {mode === 'months' && (
        <div className="row">
          {chosen.map((m) => (
            <button key={m} onClick={() => setChosen(chosen.filter((x) => x !== m))}>
              {m} ✕
            </button>
          ))}
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      <p>
        <span className="tasks">■</span> Tasks <span className="challenges">■</span> Challenges
      </p>
      <div className="scroll">
        <svg width={width} height="240" role="img" aria-label="Performance graph">
          {rows.map((row, i) => (
            <g key={row.label} transform={`translate(${i * 40},0)`}>
              {(['tasks', 'challenges'] as const).map((kind, k) => {
                const p = row[kind].percent;
                return p === null ? null : (
                  <rect
                    key={kind}
                    className={kind}
                    x={6 + k * 15}
                    y={210 - p * 2}
                    width="13"
                    height={p * 2}
                  >
                    <title>{`${row.label} ${kind}: ${p}%`}</title>
                  </rect>
                );
              })}
              <text x="20" y="228">
                {mode === 'week' || mode === 'month' ? row.label.slice(8) : row.label.slice(2)}
              </text>
            </g>
          ))}
        </svg>
      </div>
    </>
  );
}
