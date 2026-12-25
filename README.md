# Weekly Task Tracker

Single-user weekly task and challenge tracker with Telegram reports.
Stack: Next.js, NestJS, Prisma, PostgreSQL, Docker Compose.

**Status:** stage 1 of 5 (setup, database, login).

## Setup

1. Install Docker Desktop and enable "Start Docker Desktop when you sign in".
2. Copy `.env.example` to `.env` and fill it in.
3. First time only, create the initial database migration:

       docker compose build
       docker compose run --rm -v ./apps/api/prisma:/app/prisma api npx prisma migrate dev --name init

4. Start the app:

       docker compose up -d --build

Open http://localhost:3000. API documentation (log in first): http://localhost:3000/api/docs

Commit `apps/api/prisma/migrations` to Git. Never commit `.env`.
