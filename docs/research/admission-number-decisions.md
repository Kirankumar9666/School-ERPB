# Admission number — decisions on record

Status: **format CLOSED** (do not reopen before the first real child is admitted).
Reviewer: assistant. Builder: Nithin. Second reviewer: Rahul.
Companion: `docs/research/student-admission-research.md`.

This document records decisions already taken. It is not a proposal and it does not
build anything.

---

## 1. The format

- `ADM/0001` — prefix `ADM/`, then a 4-digit zero-padded number.
- **One continuous sequence** for the life of the school. It never restarts, never has a
  year segment, and a cancelled number is **never reused**.
- **No year in the number.** A year defeats sorting once you cross a year boundary;
  stripping it means the bare sequence sorts forever. (Rahul conceded this; the earlier
  `ADM-2026-00001` example defeated its own sorting because the year led.)
- Prefix and width live in **ONE exported constant**, shared with the TC counter.
- Issued **automatically**, **read-only everywhere**, and it **never changes** on
  promotion, pass-out, keep-back or TC issue.
- Issued in the **same transaction** in all four create paths: Add Student, Bulk Add,
  Enter Past Data, seed.
- The unique index is the actual guarantee; a restricted `.catch`-and-retry handles a
  collision.

## 2. Two counters, one format module

- Admission number and **TC number** share the one format module.
- The TC number is a **second counter**, independent of the admission counter.
- A cancelled number from either counter is **never reused**.

## 3. Joining / admission date (confirmed by the user)

- New admissions capture a **joining date the office picks** (default: today), generated
  at the **same moment** as the admission number.
- Backfilled students use the **earliest year already on file**.
- A **cancelled number is never reused**.

## 4. Backfill

- Backfilling sets the stored **Admission Year** field only (earliest year on file when
  backfilling a past year, otherwise current year).
- Backfill has **no effect on the number**.

## 5. Tests

- Assert `admissionNo` is **unchanged** across promotion, pass-out, keep-back and TC.
- Assert the sequence is continuous and never reuses a value.
- Assert both counters use the one format module.

## 6. Corrections now folded in

6.1. **Schema needs a date, not just a year.** `Student.admissionYear` is `Int?`
     (`schema.prisma:285`) and **cannot print a date**. The TC standard prints "date of
     admission" as a **full day/month/year date** (`__ / __ / ____`) — confirmed against
     independent publishers (Edutris TC format and generator, Leverage Edu field list; see
     research report section J). So the admission-number migration must also add a
     `DateTime @db.Date` column (e.g. `admittedOn`, nullable for legacy rows). A year-only
     field is **not** sufficient. See research report E2 / J.

6.2. **Stale line numbers replaced with function names.** Refer to
     `nextRollNumberFor` / `nextRollNumber` in `admin.routes.js`, not to line numbers.

6.3. **F1 is already fixed.** The F1 defect (`passOutClass` now applies the same cycle
     filter as `promoteClass`) was fixed and pushed in `eb48b48` (suite 515/515). F1 is
     **closed**. The TC exclusion must therefore **extend that same existing cycle filter**,
     not add a second one.

## 7. Not open — the delete route

- **Delete Student** (`admin.routes.js:1537`) is **remove-not-decide**. Rahul's rule is never
  delete a student; the code contradicts it. Remove the route (and its button). The leaving
  path is a TC. No schema change, smaller than the format module.

## 8. Resolved since first drafted

- **Does the TC print a full date of admission, or a year only?** — **Resolved: a full
  date.** Independent TC formats (Edutris template + generator, Leverage Edu) all show
  `Date of admission: __ / __ / ____` as a day/month/year field, paired with "Date of
  birth (in figures)" of the same shape, and the admission register is described as
  recording "the date of admission". Consequence: the app needs a `DateTime @db.Date`
  column (`admittedOn`), not the year alone. Full comparison in research report section J.
