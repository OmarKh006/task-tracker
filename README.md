# Weekly Task Tracker

A single-user weekly planner that scores your tasks and challenges and reports to Telegram.

**Stack:** Next.js · NestJS · Prisma · PostgreSQL · Docker Compose

## Features
- Plan each week: draft, confirm, then assign by **1-3-5** or **Top 3**, plus 2 bonus tasks a day.
- Unfinished tasks carry over; late completion earns half a point.
- Daily challenges with make-up until Saturday.
- Graphs for a week, month, chosen months and year.
- Telegram daily and weekly reports, a planning reminder, and catch-up after being off or offline.

## Quick start
Requires Docker Desktop (enable start on sign-in).

1. Copy `.env.example` to `.env` and fill it in.
2. Run `docker compose up -d --build`.
3. Open http://localhost:3000. API docs (after login): http://localhost:3000/api/docs

Database migrations are applied on startup. For Telegram, create a bot with @BotFather,
send it a message, and put the token and your chat ID in `.env`.

## Rules
| Case | Result |
| --- | --- |
| Task finished by 11:59 PM of its day | 1 point |
| Task finished later | 0.5, credited to its original day |
| Task from tomorrow finished today (max 1) | 1 point |
| Bonus task | Not scored; does not carry over |
| Challenge done the same day | 1 point |
| Challenge made up by Saturday | 0.5 |

Weeks run Sunday to Saturday. Week 1 starts on the year's first Sunday.

## Testing
- Unit tests: `docker compose run --rm --no-deps api npm test`
- End to end (Windows, temporary database): `powershell -ExecutionPolicy Bypass -File .\smoke-test.ps1`

## Data and backup
Data lives in the `pgdata` Docker volume. `docker compose down` keeps it; `down -v` **deletes it**.

    docker compose exec db pg_dump -U tracker -f /tmp/backup.sql tracker
    docker compose cp db:/tmp/backup.sql ./backup.sql

## Limitations
- Task titles can be edited only through the API.
- Sent report text updates for 60 days; graph images are not redrawn.
- A message may repeat if the app stops between sending and recording it.
- Containers run as root; harden this before hosting it anywhere.
- Out of scope: VPS or other hosting, and a mobile version.
