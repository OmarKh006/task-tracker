import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import Board from './board';

export default async function Home() {
  const res = await fetch('http://api:3001/api/v1/auth/me', {
    headers: { cookie: (await cookies()).toString() },
    cache: 'no-store',
  });
  if (res.status === 401) redirect('/login');
  if (!res.ok) throw new Error('API unavailable');
  return <Board />;
}
