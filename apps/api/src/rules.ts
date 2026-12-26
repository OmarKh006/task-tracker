/** Pure business rules. Dates are 'YYYY-MM-DD' strings, which compare correctly as text. */
export const addDays = (date: string, n: number) =>
  new Date(Date.parse(date) + n * 86_400_000).toISOString().slice(0, 10);
export const sundayOf = (date: string) => addDays(date, -new Date(date).getUTCDay());

/** Week 1 starts on the first Sunday of the year. */
export function weekInfo(sunday: string) {
  const weekYear = Number(sunday.slice(0, 4));
  const dayIndex = (Date.parse(sunday) - Date.UTC(weekYear, 0, 1)) / 86_400_000;
  return { weekYear, weekNumber: Math.floor(dayIndex / 7) + 1 };
}

export const LIMITS: Record<string, Record<string, number>> = {
  ONE_THREE_FIVE: { BIG: 1, MEDIUM: 3, SMALL: 5, BONUS: 2 },
  TOP_THREE: { TOP: 3, BONUS: 2 },
};

export function taskStatus(day: string, doneOn: string | null, today: string) {
  if (!doneOn) return day < today ? 'missed' : 'open';
  return doneOn < day ? 'early' : doneOn > day ? 'late' : 'done';
}
export const taskPoints = (day: string, doneOn: string | null) =>
  !doneOn ? 0 : doneOn <= day ? 1 : 0.5;

/** A challenge day can be ticked from that day until the end of its week. */
export const challengeOpen = (date: string, today: string) =>
  date <= today && today <= addDays(sundayOf(date), 6);

export function score(points: number[]) {
  const earned = points.reduce((a, b) => a + b, 0);
  return {
    earned,
    planned: points.length,
    percent: points.length ? Math.round((earned / points.length) * 100) : null,
  };
}
