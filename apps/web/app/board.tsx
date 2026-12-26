'use client';
import { useCallback, useEffect, useState } from 'react';
import { addDays, api } from './lib';

type Task = { id: number; title: string; slot: string; status: string };
type Entry = { entryId: number; challengeId: number; title: string; done: boolean };
type Day = {
  date: string;
  method: string | null;
  tasks: Task[];
  carried: Task[];
  challenges: Entry[];
};
type Score = { percent: number | null };
type Week = {
  startDate: string;
  weekNumber: number;
  status: string | null;
  drafts: { id: number; title: string }[];
  days: Day[];
  score: Score;
  challengeScore: Score;
};
type Run = (method: string, path: string, body?: object) => void;

const SLOTS: Record<string, string[]> = {
  ONE_THREE_FIVE: ['BIG', 'MEDIUM', 'SMALL', 'BONUS'],
  TOP_THREE: ['TOP', 'BONUS'],
};
const percent = (s: Score) => (s.percent === null ? 'no data' : `${s.percent}%`);
const dayName = (d: string) =>
  new Date(d).toLocaleDateString('en', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });

function Add({ label, onAdd }: { label: string; onAdd: (title: string) => void }) {
  const [title, setTitle] = useState('');
  return (
    <form
      className="row"
      onSubmit={(e) => {
        e.preventDefault();
        onAdd(title);
        setTitle('');
      }}
    >
      <input
        aria-label={label}
        placeholder={label}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        required
      />
      <button>Add</button>
    </form>
  );
}

function Title({ task, run }: { task: { id: number; title: string }; run: Run }) {
  const [draft, setDraft] = useState<string>();
  if (draft === undefined) {
    return (
      <>
        <span>{task.title}</span>
        <button type="button" onClick={() => setDraft(task.title)}>
          Edit
        </button>
      </>
    );
  }
  return (
    <form
      className="row"
      onSubmit={(e) => {
        e.preventDefault();
        run('PATCH', `/tasks/${task.id}`, { title: draft });
        setDraft(undefined);
      }}
    >
      <input aria-label="Title" value={draft} onChange={(e) => setDraft(e.target.value)} required />
      <button>Save</button>
    </form>
  );
}

function Draft({
  task,
  days,
  run,
}: {
  task: { id: number; title: string };
  days: Day[];
  run: Run;
}) {
  const [date, setDate] = useState('');
  const method = days.find((d) => d.date === date)?.method;
  return (
    <li className="row">
      <Title task={task} run={run} />
      <select aria-label="Day" value={date} onChange={(e) => setDate(e.target.value)}>
        <option value="">Day…</option>
        {days.map((d) => (
          <option key={d.date} value={d.date}>
            {dayName(d.date)}
          </option>
        ))}
      </select>
      <select
        aria-label="Slot"
        value=""
        disabled={!method}
        onChange={(e) => run('PATCH', `/tasks/${task.id}`, { day: date, slot: e.target.value })}
      >
        <option value="">{date && !method ? 'Set the day’s method' : 'Slot…'}</option>
        {method && SLOTS[method].map((s) => <option key={s}>{s}</option>)}
      </select>
      <button onClick={() => run('DELETE', `/tasks/${task.id}`)}>Delete</button>
    </li>
  );
}

function TaskRow({ task, run }: { task: Task; run: Run }) {
  const done = ['done', 'early', 'late'].includes(task.status);
  return (
    <li className="row">
      <label className="check">
        <input
          type="checkbox"
          checked={done}
          onChange={() => run(done ? 'DELETE' : 'PUT', `/tasks/${task.id}/completion`)}
        />
        <span className="sr">{task.title}</span>
      </label>
      <Title task={task} run={run} />
      <small>
        {task.slot} · {task.status}
      </small>
      {task.status === 'open' && (
        <button onClick={() => run('PATCH', `/tasks/${task.id}`, { day: null })}>Unassign</button>
      )}
    </li>
  );
}

export default function Board() {
  const [current, setCurrent] = useState('');
  const [start, setStart] = useState('');
  const [week, setWeek] = useState<Week>();
  const [error, setError] = useState('');

  const load = useCallback(
    async (date: string) => setWeek(await api<Week>('GET', `/weeks/${date}`)),
    [],
  );

  useEffect(() => {
    api<Week>('GET', '/weeks/current').then(
      (w) => {
        setCurrent(w.startDate);
        setStart(w.startDate);
      },
      (e) => setError(e.message),
    );
  }, []);
  useEffect(() => {
    if (start) load(start).catch((e) => setError(e.message));
  }, [start, load]);

  const run: Run = async (method, path, body) => {
    setError('');
    try {
      await api(method, path, body);
      await load(start);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  if (!week) return <p role={error ? 'alert' : undefined}>{error || 'Loading…'}</p>;
  const editable = start >= current;
  const challenges = [
    ...new Map(
      week.days.flatMap((d) => d.challenges).map((c) => [c.challengeId, c.title] as const),
    ),
  ];

  return (
    <>
      <nav className="row">
        <button onClick={() => setStart(addDays(start, -7))}>← Previous</button>
        <strong>Week {week.weekNumber}</strong>
        <button disabled={start > current} onClick={() => setStart(addDays(start, 7))}>
          Next →
        </button>
        <a href="/stats">Graphs</a>
        <button
          onClick={() => api('POST', '/auth/logout').then(() => window.location.assign('/login'))}
        >
          Log out
        </button>
      </nav>
      <p>
        Tasks: {percent(week.score)} · Challenges: {percent(week.challengeScore)}
      </p>
      {error && <p role="alert">{error}</p>}

      {editable && (
        <section className="card">
          <h2>Drafts</h2>
          <Add
            label="New task"
            onAdd={(title) => run('POST', `/weeks/${start}/tasks`, { title })}
          />
          <ul>
            {week.drafts.map((t) => (
              <Draft key={t.id} task={t} days={week.days} run={run} />
            ))}
          </ul>
          {week.status !== 'PLANNED' && (
            <button onClick={() => run('POST', `/weeks/${start}/confirm`)}>Confirm drafts</button>
          )}
          <h2>Weekly challenges</h2>
          <Add
            label="New challenge"
            onAdd={(title) => run('POST', `/weeks/${start}/challenges`, { title })}
          />
          <ul>
            {challenges.map(([id, title]) => (
              <li key={id} className="row">
                <span>{title}</span>
                <button onClick={() => run('POST', `/challenges/${id}/stop`)}>Stop</button>
                <button onClick={() => run('DELETE', `/challenges/${id}`)}>Delete</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid">
        {week.days.map((day) => (
          <section key={day.date} className="card">
            <h3>{dayName(day.date)}</h3>
            {editable && (
              <select
                aria-label="Method"
                value={day.method ?? ''}
                onChange={(e) => run('PUT', `/days/${day.date}/method`, { method: e.target.value })}
              >
                <option value="" disabled>
                  Choose method
                </option>
                <option value="ONE_THREE_FIVE">1-3-5</option>
                <option value="TOP_THREE">Top 3</option>
              </select>
            )}
            <ul>
              {day.tasks.map((t) => (
                <TaskRow key={t.id} task={t} run={run} />
              ))}
            </ul>
            {day.carried.length > 0 && (
              <>
                <h4>Carried over</h4>
                <ul>
                  {day.carried.map((t) => (
                    <TaskRow key={t.id} task={t} run={run} />
                  ))}
                </ul>
              </>
            )}
            {day.challenges.map((c) => (
              <label key={c.entryId} className="check">
                <input
                  type="checkbox"
                  checked={c.done}
                  onChange={() =>
                    run(c.done ? 'DELETE' : 'PUT', `/challenge-entries/${c.entryId}/completion`)
                  }
                />
                ★ {c.title}
              </label>
            ))}
          </section>
        ))}
      </div>
    </>
  );
}
