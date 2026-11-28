# Admission numbers — prompt for Nithin

**Prepared by:** assistant ⬥ **Reviewed by:** Ritwik (delete-removal review, 4–5 Nov 2026) ⬥ **Approved by:** Rahul
**Rule this implements:** every admitted child gets one admission number at creation — `ADM/0001`, `ADM/0002`, … — a hard sequence, never reused, never renumbered.
**Scope:** one step. One migration, one column pair, THREE production create paths, one issuing helper. No UI redesign.

> **Decided, not open.** The format `ADM/0001` is closed. The full-date finding is agreed:
> the TC prints a full date of admission, so the schema needs `admittedOn DateTime? @db.Date`,
> not the year alone. Do not reopen either. If something in the code contradicts what is
> below, change the code — not the decision.
>
> **Line numbers verified current at `0016250`.** The cited lines were checked against the
> live tree: the roll-number helpers at `930`/`953`/`958`, the bulk create at `1303`, the
> single Add at `1398`, `admissionYear` at `schema.prisma:285`. The remove-delete commit
> deleted lines *after* `~1522`, below everything this prompt cites, so nothing here moved.
> Read before editing as ordinary care — but the numbers are good, not stale.
>
> **⚠️ DECIDED (item 8):** `admittedOn` is **Option A** — the office MAY type the
> admission date on create, and it defaults to the creation day when left blank. Chosen
> by Rahul, 28 Nov 2026. Do not reopen.

---

## The prompt (verbatim, paste-ready)

```
Every student gets an admission number when their row is created. The school's rule
is that this number is issued once, at admission, and is never changed and never
reused — a child who leaves keeps their number, and the next admitted child gets the
next number, whatever happens to the row in between.

This closes a real gap. Today `admissionYear` records only the year, so a TC cannot
print a date of admission, and there is nothing durable on the row that identifies
one admission — the number everyone quotes on letters and registers.

WHY THIS SHAPE
- `admissionNo` must be a hard sequence, not derived from the row id and not derived
  from the count of students. Deriving it is how numbers get reused: a deleted or
  mis-created row shifts every number after it, which breaks "never reused".
- The only correct source of the next number is the highest number already issued.
- `admittedOn` is the full date of admission (day/month/year), because the transfer
  certificate prints the full date, not the year. `admissionYear` stays where it is —
  do not remove it, and do not try to derive one from the other.

SCHEMA
1. Add to `model Student` (backend/prisma/schema.prisma, around line 285, beside
   `admissionYear`):
     admissionNo  String?  @unique
     admittedOn   DateTime? @db.Date
   Both NULLABLE — the ~30 existing rows have no number yet and must not fail the
   migration. Do not give either a @default.
2. One migration for both columns and the unique index. Do not split it. Do not
   write a backfill that invents numbers for existing rows — see WHAT THIS DOES NOT
   SOLVE below for where existing rows are handled.

THE ISSUING HELPER
3. Write ONE function that returns the next number, and use it from every create
   path. Put it beside the roll-number helpers it parallels (`nextRollNumberFor`,
   `nextRollNumber`, `rollNumbersTakenIn` — admin.routes.js around lines 930–964),
   and follow their shape: read the taken numbers inside the caller's transaction
   handle, derive the next, return it.
   - Read the highest existing `admissionNo` with the same `ADM/NNNN` shape. The next
     number is that plus one. When no number exists yet, the first issued is
     `ADM/0001` — but write the helper to ADVANCE FROM THE MAXIMUM, never to assume
     `ADM/0001` is free (item 3's own test reads the current max for this reason).
   - Padding is FOUR digits, zero-filled, minimum: `ADM/0001`, `ADM/0012`, `ADM/9999`.
     Past 9999 it becomes `ADM/10000` — keep incrementing, do not wrap, do not
     truncate.
   - A malformed or NULL `admissionNo` on some row must not break the read: select
     only rows matching the pattern, ignore the rest.
   - Do NOT derive the next number from a count, from `id`, or from `admissionYear`.
   - Do NOT allocate it outside the transaction that creates the row.

THE CREATE PATHS — all of them, or the rule is already broken
4. Issue the number in every path that creates a Student row, inside that path's
   existing transaction, at the same point the row is inserted. There are THREE
   production create sites (verified against the current tree):
   (a) POST /students — the single Add Student create. admin.routes.js, the
       `tx.student.create` at :1398, inside the `prisma.$transaction` at ~1380.
   (b) POST /students/bulk — the bulk import create. admin.routes.js, the
       `tx.student.create` at :1303, inside the 3-attempt retry loop (:1297).
       Both the file path and the JSON path go through this one loop — confirm,
       do not assume; the loop at ~1270-1334 is a single create site, so if it is
       the only one, the JSON path is covered by (b).
   (c) "Enter Past Data" — the historical-student create. services/enrollment.js,
       the `tx.student.create` at :2324. This is PRODUCTION code, it creates a
       real Student row, and it is reached from the admin "Enter Past Data" flow.
       It sets `enrolledAt: year.startDate` because it records a child for a year
       that is already over — so it needs the NEXT number on the same sequence,
       and its `admittedOn` is genuinely in the past (item 8 applies here most of
       all). A child entered this way getting no number is the exact gap this
       step exists to close.
   Backstop: search `student.create(` and `student.createMany(` under backend/src
   and account for every hit. If a create site exists that is not (a), (b) or (c),
   it needs the number too. A create path with no number is a hole in the rule, not
   a follow-up.
   OUT OF SCOPE BY NAME — do NOT add numbers to these:
   - backend/prisma/seed.js (a fixture)
   - backend/scripts/qa-seed.js (a fixture; uses createMany)
   - any file under backend/tests/
   These create rows for testing, not for admission. Giving them admission numbers
   would be wrong and would break the sequence. Leave them alone.

4b. RETRY RULE — state it exactly, because the obvious wording is wrong.
   On retry, RE-READ and RE-DERIVE the next number from fresh DB state, and do
   NOT carry the failed attempt's number forward.
   - A failed attempt that ROLLED BACK consumed nothing: the number is free and
     the fresh read returns the same next number. No gap.
   - A failed attempt whose response was LOST after the row COMMITTED (the bulk
     retry's whole reason for existing, :1292-1295) means that number is gone:
     the fresh read returns the next available. No reuse.
   Do NOT write "a retry must not reuse the number the failed attempt consumed"
   as if the failed number must be burned — that reading would skip a number on
   every transient DB error and punch gaps in the sequence. The rule is
   re-read-and-re-derive, nothing more.

4c. CONCURRENT COLLISION — an admissionNo P2002 is not a duplicate child.
   Two simultaneous admissions can both read max=0006 and both compute 0007; one
   commits, the other hits the `admissionNo` unique index with P2002. That is a
   RACE, not a duplicate admission, and it must be RETRIED with a fresh read and
   re-derivation — the same shape the bulk roll-number retry uses (:1297-1331,
   3 attempts).
   Do NOT report it to the user as a duplicate/admission conflict: the child is
   not a duplicate, and a spurious 409 on a perfectly good admission is a bug.
   Distinguish it from the real DUPLICATE_IDENTITY refusal (which IS a 409 and
   must stay one). Only P2002 whose target is the `admissionNo` index is retried;
   P2002 on `rollNumber` is already handled by the existing loop; anything else
   propagates.

5. The single Add and the bulk import must agree on what "next" means, exactly as
   they do for roll numbers. Same helper, same read, same transaction.

6. Issue on CREATE only. Never on edit. `PUT /students/:id` must not touch
   `admissionNo` or `admittedOn`, even if the client sends them. See item 7's schema
   note — there is ONE shared schema, so this is not achieved by editing it directly.

READ-ONLY EVERYWHERE ELSE
7. `admissionNo` and `admittedOn` are read-only after creation:
   - Expose both in the student mapper (`backend/src/services/mappers.js`, the
     student map that already returns `admissionYear` at :171).
   - ⚠️ SCHEMA HAZARD — there is no separate UPDATE schema. `studentSchemaRefined`
     (admin.routes.js:413, refined from `studentSchema` at :335) is used by FOUR call
     sites: bulk :1128 and :1165, POST create :1368, and PUT update :1446. So you
     CANNOT make the schema "reject `admissionNo`/`admittedOn` on update" by editing
     that schema — any edit to it also changes bulk and create.
     Do it correctly by ONE of these, and say which in your summary:
       (i) strip the two fields in the PUT handler after parsing (delete them from
           `parsed.data` before the update write), so the shared schema is untouched; or
       (ii) split the schema — a create variant that accepts `admittedOn`, and an
            update variant that accepts neither, both refined from the same base.
     Either is fine; silently editing the shared schema is not, because it would
     break create and bulk. This is the same trap as the shared <ConfirmModal> in the
     delete step: one shared thing, used by callers you are not changing.
   - The create path must NEVER accept `admissionNo` — that is issued, not typed. If a
     client could type an admission number, two children could be given the same one
     and the sequence would be broken by hand.

8. DECIDED — `admittedOn` on create is OPTION A: typeable, defaulting to the
   creation day when blank. Chosen by Rahul (28 Nov 2026); do not reopen.
   - The create schema ACCEPTS `admittedOn`. When the office leaves it blank, it
     defaults to the creation day. A school routinely enters a child weeks after they
     joined, and the TC must print the REAL admission date, not the day someone typed
     the row in.
   - The create schema must still NEVER accept `admissionNo` — that is issued, not
     typed (see item 7).
   - On UPDATE, NEITHER field is accepted — but not by editing the shared schema.
     See item 7's SCHEMA HAZARD: strip the fields in the PUT handler, or split the
     schema. Editing `studentSchemaRefined` in place would break create and bulk.

SCHEMA SAFETY — this step touches the live schema, unlike every step before it
9. The migration must be run against the TEST database first, end to end, before it
   goes anywhere near live. Order, no exceptions:
   (a) run the migration on `schoolerp_test` (backend/.env.test, 127.0.0.1);
   (b) run the suite and the backfill check there;
   (c) only then is it a candidate for live — and a snapshot (`scripts/snapshot.js`)
       is taken first, outside this prompt.
   Do NOT run any migration or seed against live in this step. The prompt's tests run
   against `schoolerp_test` only. If you find yourself with a live `DATABASE_URL` in
   the shell, stop.
10. The UI hazard, stated so nobody trips on it: the running app writes to whichever
   database the SERVER was started against, not to whatever the form was opened in. A
   bare `node src/server.js` with `backend/.env` writes to LIVE. Before clicking Add
   Student against a manually-started server, confirm `/health` returns `env: "test"`.
   If it does not, you are on live — stop.
   NOTE: that check is PER SERVER START, not per session. Restarting the server
   without the test environment re-arms the hazard — re-check `/health` after every
   restart, not once for the task.

TESTS
- A new student (Add Student) gets the next number when the table is empty of
  numbers, and the one after takes the following. Do NOT hardcode "the first is
  ADM/0001": read the current maximum `admissionNo` first and assert the new row is
  max+1, exactly as the roll-number tests do. A fixture or another test may already
  have issued a number, and a hardcoded 0001 would then fail for the wrong reason.
- Bulk import of several rows issues consecutive numbers, and the numbers are the
  same sequence the single Add uses (interleave one single Add between two bulk
  rows and assert the numbers are consecutive in issue order).
- "Enter Past Data" (the historical-student path, enrollment.js:2324) issues a
  number too, on the same sequence as the other paths.
- `admissionNo` is unique: a second row cannot take an existing number (P2002 on
  the unique index is caught and retried for a genuine race; it must not surface
  as a 500, and it must NOT be reported as a duplicate child).
- Edit does not change `admissionNo` or `admittedOn` — send them in a PUT and assert
  the stored values are unchanged.
- `admittedOn` round-trips as a DATE (no time), the same way `enrolledAt` does, and
  defaults to the creation day when the create omits it.
- Report the suite count as BEFORE / AFTER. Name every test that moved the number —
  added, collapsed or rewritten — with its file and line. A number that moves with
  no named cause is treated as a missing test: STOP and say so. A test that now
  passes for a different reason must be named too.

HOUSEKEEPING
- Do not point the tests at the live database. `npm test` against the test database
  only, as every other suite does.
- Run the frontend oxlint and vite build as well; the mapper change is shared.
- Do not commit. Show the diff and the BEFORE/AFTER count first.

DO NOT
- Do not add a soft delete, a voided flag, an isDeleted column, or reopen the
  student-delete question. That step is closed (`0016250`).
- Do not remove `admissionYear`, and do not derive `admittedOn` from it.
- Do not renumber, backfill or "tidy" existing rows.
- Do not derive the number from the row count, the id, or the year.
- Do not change the TC feature, class delete, employee delete, or anything else.
- Do not add a settings screen or a "next number" input for the office to edit.
  The number is issued, not chosen.

WHAT THIS DOES NOT SOLVE, AND WHERE THOSE CASES GO
- Existing rows (~30 on live) have no `admissionNo`. This step does NOT backfill
  them. The column is NULL for them and stays NULL until the office works through
  them; that is a separate small step, and it must not be invented here. Raise it,
  do not build it.
- A row created by mistake (accidental Add, bad bulk row) keeps its number forever,
  the same as a real child — that is what "never reused" means. The remedy stays
  Edit Student today and the TC path later, exactly as in the delete removal. Do not
  invent a renumber or a release.
- The TC form itself is not in this step. When it lands, it prints `admissionNo` and
  `admittedOn`; nothing here prints them.
```

---

## Review notes (not part of the paste)

**Ritwik's second review, 28 Nov 2026 — three fixes applied (A wording, B leftover, C schema
hazard). All verified against the tree at `0016250`.**

- **C — schema hazard, CONFIRMED and made a named item.** `studentSchemaRefined`
  (`admin.routes.js:413`, refined from `studentSchema:335`) has **four** call sites, not two:
  bulk `:1128` and `:1165`, POST create `:1368`, PUT update `:1446`. So "the UPDATE schema must
  not accept them" was unachievable as written — there is no UPDATE schema, and a naive edit to
  the shared one breaks create and bulk. Item 7 now gives the two correct routes (strip in the
  PUT handler, or split the schema) and names the shared-`<ConfirmModal>` trap as the precedent.
  Item 6 and item 8 both now point at it.
- **A — first-number wording, fixed.** "The FIRST number is `ADM/0001`" now reads "the first
  issued when none exist is `ADM/0001`; advance from the maximum, never assume `ADM/0001` is
  free." Same class of error as the retry wording — a sentence that reads one way, means another.
- **B — leftover stale caveat, removed.** Item 7 still said "Verify the line; it has shifted
  since this prompt was drafted" — the last surviving instance of the caveat deleted elsewhere.
  Replaced with the verified line: `mappers.js:171`.

**Ritwik's first review, 28 Nov 2026 — four fixes applied. Verified against the tree at
`0016250`, not taken on trust.**

- **Third create path — CONFIRMED and added.** `services/enrollment.js:2324` really is a
  `tx.student.create` in production (`grep student\.create` returns exactly three sites:
  `admin.routes.js:1303`, `:1398`, `enrollment.js:2324`). It is the "Enter Past Data"
  historical-student path; it sets `enrolledAt: year.startDate` (:2336) because the year is
  already over. The prompt now names it as path **(c)** and adds a test for it.
- **Retry wording — CONFIRMED and fixed.** The bulk loop's own comment (:1292-1295) says the
  retry exists because "a dropped pooler connection can lose the response AFTER the row
  committed" and that it "re-derive[s] the next free roll number from fresh DB state." The old
  wording ("must not reuse the number the failed attempt may have consumed") implies the
  failed number must be burned, which would skip a number per transient error. Replaced with
  **item 4b**: re-read and re-derive, do not carry the failed number forward.
- **Concurrent P2002 — CONFIRMED and added as item 4c.** The unique index stops collisions but
  a lost race would otherwise surface as a spurious 409 on a valid admission. Now: retry the
  same 3-attempt shape, and distinguish a real `DUPLICATE_IDENTITY` (a 409 that stays a 409)
  from an `admissionNo` P2002 (a race that is retried).
- **Line-numbers caveat — REJECTED, and removed.** Ritwik checked and the numbers are current:
  helpers at 930/953/958, bulk create 1303, single Add 1398, `admissionYear` at
  `schema.prisma:285`. The remove-delete commit deleted lines *after* ~1522, below every cited
  line. The "verify, do not trust" warning was solving a problem that does not exist and would
  have made the genuinely-wrong reference (the missing third path) easier to wave through.
  Replaced with a "verified current" note.
- **Seeds/tests out of scope by name — added.** `prisma/seed.js`, `scripts/qa-seed.js` and
  `backend/tests/**` are fixtures, not admission paths; the prompt now says so explicitly so
  Nithin does not "account for" them by adding numbers to fixtures.
- **Fixture-independence in the tests — added.** Tests must read the current max and assert
  max+1, not hardcode `ADM/0001`, exactly as the roll-number tests do.
- **Item 10 clause — added.** The `/health` check is per server *start*, not per session.

- **Helper placement** mirrors `nextRollNumberFor`/`nextRollNumber`/`rollNumbersTakenIn`
  (`:930`/`:953`/`:958`) deliberately: the roll number is the same problem (a per-run number
  read from taken values inside the transaction), so the admission number reuses the proven
  shape rather than inventing a second one — the same "one filter, not two guards" principle
  Ritwik applied to the TC exclusion.
- **Unique index is the real guarantee.** The helper picks the next number; the `@unique` on
  `admissionNo` is what makes "never reused" enforced by the database even if two requests
  race. P2002 on that index is a race to retry (item 4c), not a duplicate to report.
- **`admittedOn` — RESOLVED.** Rahul chose **Option A** on 28 Nov 2026: typeable on create,
  defaults to the creation day when blank. Item 8 is now DECIDED in the paste block.
