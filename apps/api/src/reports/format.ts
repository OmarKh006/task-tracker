/** Pure message and graph builders. */
export interface Score {
  earned: number;
  planned: number;
  percent: number | null;
}
export interface TaskView {
  title: string;
  slot: string | null;
  status: string;
  doneOn: string | null;
}
export interface DayView {
  date: string;
  score: Score;
  tasks: TaskView[];
  carried: TaskView[];
  challenges: { title: string; done: boolean; doneOn: string | null; canTick: boolean }[];
}

export const scoreText = (s: Score) =>
  s.percent === null ? 'no data' : `${s.earned}/${s.planned} (${s.percent}%)`;

const MARK: Record<string, string> = {
  done: '✅',
  early: '✅ (early)',
  late: '🕘 (late, 0.5)',
  open: '⬜ still open',
  missed: '❌ missed',
};
const line = (t: TaskView) => `${MARK[t.status]} ${t.title}${t.slot === 'BONUS' ? ' [bonus]' : ''}`;
const section = (title: string, lines: string[]) =>
  lines.length ? `\n\n${title}\n${lines.join('\n')}` : '';

export function dailyText(app: string, day: DayView, early: TaskView[], today: string) {
  const challenge = (c: DayView['challenges'][number]) => {
    if (c.done) return `✅ ${c.title}${c.doneOn! > day.date ? ' (made up, 0.5)' : ''}`;
    if (day.date >= today) return `⬜ still open ${c.title}`;
    return `❌ missed ${c.title}${c.canTick ? ' (make up by Saturday)' : ''}`;
  };
  return (
    `${app}: ${day.date}\nTasks: ${scoreText(day.score)}` +
    section('Today', day.tasks.map(line)) +
    section('Carried over', day.carried.map(line)) +
    section(
      'Done early for tomorrow',
      early.map((t) => `✅ ${t.title}`),
    ) +
    section('Challenges', day.challenges.map(challenge))
  );
}

/** A simple bar chart of daily percentages. */
export function chartSvg(title: string, bars: { label: string; percent: number | null }[]) {
  const columns = bars.map((bar, i) => {
    const x = 40 + i * 80;
    const height = (bar.percent ?? 0) * 2.4;
    return (
      `<rect x="${x}" y="${310 - height}" width="50" height="${height}" fill="#4f7cff"/>` +
      `<text x="${x + 25}" y="${300 - height}">${bar.percent === null ? '-' : `${bar.percent}%`}</text>` +
      `<text x="${x + 25}" y="335">${bar.label}</text>`
    );
  });
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="360" font-family="DejaVu Sans" font-size="14" text-anchor="middle">` +
    `<rect width="100%" height="100%" fill="#fff"/><text x="300" y="30" font-size="18">${title}</text>${columns.join('')}</svg>`
  );
}
