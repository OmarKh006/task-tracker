/** Calls the API. Sends the user to the login page if the session has ended. */
export async function api<T = unknown>(method: string, path: string, body?: object): Promise<T> {
  const res = await fetch(`/api/v1${path}`, {
    method,
    cache: 'no-store',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401) window.location.assign('/login');
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error([data?.message ?? 'Request failed'].flat().join(', '));
  return data as T;
}
export const addDays = (date: string, n: number) =>
  new Date(Date.parse(date) + n * 86_400_000).toISOString().slice(0, 10);
