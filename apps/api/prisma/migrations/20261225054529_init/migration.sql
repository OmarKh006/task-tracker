-- CreateEnum
CREATE TYPE "WeekStatus" AS ENUM ('DRAFT', 'PLANNED');

-- CreateEnum
CREATE TYPE "Method" AS ENUM ('ONE_THREE_FIVE', 'TOP_THREE');

-- CreateEnum
CREATE TYPE "Slot" AS ENUM ('BIG', 'MEDIUM', 'SMALL', 'TOP', 'BONUS');

-- CreateEnum
CREATE TYPE "ReportType" AS ENUM ('PLANNING', 'DAILY', 'WEEKLY_TASKS', 'WEEKLY_CHALLENGES');

-- CreateTable
CREATE TABLE "week" (
    "id" SERIAL NOT NULL,
    "week_year" INTEGER NOT NULL,
    "week_number" INTEGER NOT NULL,
    "start_date" DATE NOT NULL,
    "status" "WeekStatus" NOT NULL DEFAULT 'DRAFT',

    CONSTRAINT "week_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "day_plan" (
    "date" DATE NOT NULL,
    "week_id" INTEGER NOT NULL,
    "method" "Method" NOT NULL,

    CONSTRAINT "day_plan_pkey" PRIMARY KEY ("date")
);

-- CreateTable
CREATE TABLE "task" (
    "id" SERIAL NOT NULL,
    "week_id" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "day" DATE,
    "slot" "Slot",
    "completed_at" TIMESTAMPTZ,

    CONSTRAINT "task_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "challenge" (
    "id" SERIAL NOT NULL,
    "week_id" INTEGER NOT NULL,
    "title" TEXT NOT NULL,

    CONSTRAINT "challenge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "challenge_entry" (
    "id" SERIAL NOT NULL,
    "challenge_id" INTEGER NOT NULL,
    "date" DATE NOT NULL,
    "completed_at" TIMESTAMPTZ,
    "notified_at" TIMESTAMPTZ,

    CONSTRAINT "challenge_entry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "report" (
    "id" SERIAL NOT NULL,
    "type" "ReportType" NOT NULL,
    "period_key" TEXT NOT NULL,
    "telegram_message_id" TEXT,
    "sent_at" TIMESTAMPTZ,
    "needs_update" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "report_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app_state" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "installed_on" DATE NOT NULL,

    CONSTRAINT "app_state_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "week_start_date_key" ON "week"("start_date");

-- CreateIndex
CREATE INDEX "task_day_idx" ON "task"("day");

-- CreateIndex
CREATE UNIQUE INDEX "challenge_entry_challenge_id_date_key" ON "challenge_entry"("challenge_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "report_type_period_key_key" ON "report"("type", "period_key");

-- AddForeignKey
ALTER TABLE "day_plan" ADD CONSTRAINT "day_plan_week_id_fkey" FOREIGN KEY ("week_id") REFERENCES "week"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task" ADD CONSTRAINT "task_week_id_fkey" FOREIGN KEY ("week_id") REFERENCES "week"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "challenge" ADD CONSTRAINT "challenge_week_id_fkey" FOREIGN KEY ("week_id") REFERENCES "week"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "challenge_entry" ADD CONSTRAINT "challenge_entry_challenge_id_fkey" FOREIGN KEY ("challenge_id") REFERENCES "challenge"("id") ON DELETE CASCADE ON UPDATE CASCADE;
