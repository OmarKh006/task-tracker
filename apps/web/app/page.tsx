import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

export default async function Home() {
  const res = await fetch('http://api:3001/api/auth/me', {
    headers: { cookie: (await cookies()).toString() },
    cache: 'no-store',
  });
  if (res.status === 401) redirect('/login');
  if (!res.ok) throw new Error('API unavailable');
  return <p>You are logged in. Weekly planning arrives in stage 2.</p>;
}
