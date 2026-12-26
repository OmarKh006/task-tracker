'use client';
import { FormEvent, useState } from 'react';

export default function LoginPage() {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget))),
      });
      if (res.ok) return window.location.assign('/');
      setError(
        res.status === 429
          ? 'Too many attempts. Wait a minute.'
          : res.status === 401
            ? 'Wrong username or password.'
            : 'The server is not ready. Try again.',
      );
    } catch {
      setError('Cannot reach the server.');
    }
    setBusy(false);
  }

  return (
    <form onSubmit={submit}>
      <label>
        Username
        <input name="username" autoComplete="username" required />
      </label>
      <label>
        Password
        <input name="password" type="password" autoComplete="current-password" required />
      </label>
      {error && <p role="alert">{error}</p>}
      <button disabled={busy}>Log in</button>
    </form>
  );
}
