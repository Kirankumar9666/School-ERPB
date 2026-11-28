-- The admission number and the date of admission.
--
-- ADDITIVE ONLY: two NULLABLE columns and one unique index. No existing row is
-- rewritten, renumbered or backfilled, and the behaviour of the app today is
-- unchanged for every row that already exists (both columns read as NULL).
--
-- WHY THE COLUMNS ARE NULLABLE
-- A live school already holds ~30 students who were admitted before this step.
-- A NOT NULL column would fail the migration on the first of them; a default
-- would invent a number for every one of them, which is exactly the hand-
-- assignment this step exists to prevent. NULL says the honest thing: no number
-- issued yet. Filling them in is a separate step and is deliberately not done
-- here.
--
-- WHY `admissionNo` IS UNIQUE
-- "Issued once, never reused" is a data rule, so the database enforces it, not
-- merely the service that picks the number. Two admissions that read the same
-- maximum at the same instant would otherwise both compute the next number and
-- both write it; the second now fails on this index. That failure is a RACE �?"
-- retried with a fresh read �?" not a duplicate child, and the create routes
-- distinguish the two (a P2002 on this index is retried; a DUPLICATE_IDENTITY is
-- reported to the office).
--
-- WHY A PLAIN UNIQUE (not partial)
-- A partial index (`WHERE "admissionNo" IS NOT NULL`) would allow any number of
-- NULL rows, which is what we want today, but so does a plain UNIQUE in Postgres:
-- NULLs are not considered equal to each other, so every not-yet-issued row may
-- coexist. A plain UNIQUE is the simpler statement of the same rule, and it is
-- what Prisma's `@unique` emits.
--
-- WHY `admittedOn` IS A DATE (not a timestamp)
-- The transfer certificate prints a calendar date of admission. A timestamp would
-- drag a time and a timezone into a fact that has neither. Matches `dob` and
-- `enrolledAt`, which are `@db.Date` for the same reason.

ALTER TABLE "Student" ADD COLUMN "admissionNo" TEXT;
ALTER TABLE "Student" ADD COLUMN "admittedOn" DATE;

CREATE UNIQUE INDEX "Student_admissionNo_key" ON "Student" ("admissionNo");
