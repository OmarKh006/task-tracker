# Architecture

`web` (Next.js) forwards `/api` to `api` (NestJS), which stores data in `db` (PostgreSQL).
Only `web` is published, and only on this computer (127.0.0.1).

All API routes require a session unless marked `@Public()`. The session is a signed,
HTTP-only, same-site cookie valid for 7 days. Login is limited to 5 attempts per minute.

Out of scope: VPS or other always-on hosting, and a mobile version.
