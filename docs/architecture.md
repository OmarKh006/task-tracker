# Architecture

    Browser -> web (Next.js) --/api--> api (NestJS) -> db (PostgreSQL)
                                        \-> Telegram

- Only `web` is published, on 127.0.0.1.
- Every API route needs a session cookie unless marked `@Public()`; login is rate limited.
- Business rules are pure functions in `apps/api/src/rules.ts`, covered by unit tests.
- Missed, late and carried states are calculated from a task's day and completion time, not stored.
- `ReportsService` checks every minute for due messages, so startup, wake-up and reconnection
  need no special handling. The `report` table prevents repeat sends.
- The `report.needs_update` column is currently unused.
