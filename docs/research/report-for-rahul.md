# Report to Rahul — student admission research

**To:** Rahul (second reviewer)
**From:** reviewer pass (assistant)
**Date:** 3 November 2026
**Build referenced:** `master` @ `3aebe7e`
**Companion documents:**
- `docs/research/student-admission-research.md` — the full research, sections A–J
- `docs/research/admission-number-decisions.md` — the decisions already on record

---

## 0. Why you are reading this

You gave me one job: **research student admission, do not build.** This report is the
result, written for you to check rather than to accept. Nithin builds; you look. Nothing in
here changes a line of code, a table or a byte of data, and nothing was pointed at live
Supabase.

Two things happened in this pass that you should know about up front:

1. The **format question is closed** (`ADM/0001`) and I did not reopen it. This research
   was to ground the *build plan* and the *office questions*, not to relitigate the format.
2. One open question — whether the TC prints a full **date of admission** or a **year** —
   you asked me to research and settle. It is settled: **a full date.** That changes the
   schema requirement, and it is the most consequential finding in this report (§3).

---

## 1. What I was asked to find, and what I found

The five things you wanted grounded, in one line each:

| Question | Finding |
|---|---|
| What fields do real ERPs keep on a student? | 22 standard fields; the app has some, misses the ones the TC needs (father's and mother's names, admission number, admission **date**, school identity) |
| How does a small school actually admit a child? | enquiry → application → documents → approval → **admission (numbers issued here)** → register → life → TC. The app has no enquiry stage and no TC |
| What do the India identifiers mean? | the school's admission number is **not** the roll number and **not** PEN/APAAR; Aadhaar is **not** mandatory; APAAR cannot be an admission precondition (SC, 20 Jul 2026) |
| What DPDP rules apply to a school holding a child's data? | the school is a Data Fiduciary; "child" = under 18 (in force 13 Nov 2025); s.9 consent rules bite from ~13 May 2027; the Fourth Schedule exemption is narrow |
| What are the real failure stories? | duplicate admission numbers, reusing a departed number, hard-deleting a child, Aadhaar/APAAR used as a gate, TCs withheld over dues, silent bulk-import duplicates |

---

## 2. The decisions that are already closed (for your reference)

These are not up for debate in this report; I am recording them so you can see the research
against them.

- Admission number `ADM/0001`: prefix `ADM/`, 4 digits, **one continuous sequence** for the
  life of the school, never restarts, never reused, **no year segment**.
- Prefix and width in **one exported constant**, shared with the TC counter.
- Issue **automatically**, read-only everywhere, unchanged across promotion, pass-out,
  keep-back and TC.
- Issue in the **same transaction** in all four create paths (Add Student, Bulk Add, Enter
  Past Data, seed).
- Two counters (admission + TC) share one format module; the unique index is the guarantee,
  with a restricted `.catch`-and-retry on collision.
- Joining date: the office picks it (**default today**), generated at the same moment as the
  number.

The one thing I want you to notice: **you conceded the year point yourself** — your
`ADM-2026-00001` example defeated its own sort because the year led. The research backs you
up here: the Edutris glossary, in its own words, says to "*keep the serial continuous so
historical records still sort correctly*." So the no-year decision is not just our
preference; it is what the vendor docs say too.

---

## 3. The finding you asked me to settle — date vs. year on the TC

**Question:** does the TC print a full date of admission, or a year only?

**Answer: a full date — day / month / year. The app needs the date column, not the year.**

### The evidence

I compared the exact field wording across independent publishers. Every one that shows the
field shows a **three-box date**, never a year:

| Source | Label | The literal field on the form |
|---|---|---|
| Edutris — *Transfer Certificate Format* | VENDOR | `6. Date of admission: ____ / ____ / ______   Class admitted to: ________` |
| Edutris — *Transfer Certificate Generator* (live preview) | VENDOR | Same line; the tool describes its inputs as "names, **the two dates**, attendance out of working days, dues, conduct" |
| Edutris — *Admission Register* glossary | VENDOR | the register records "...admission number, **dates** and personal details" |
| Leverage Edu — *Transfer Certificate Guide* (updated 23 Jan 2026) | COMMUNITY | `Date of Admission: [DD/MM/YYYY]` beside `Date of Leaving: [DD/MM/YYYY]` |

### On the TC images

You suggested I look at TC images online, which was a good idea — I tried. **It did not
work.** Bing image search returned completely unrelated images (a DeviantArt wallpaper, no
TC images at all), and DuckDuckGo is rate-limiting. What I used instead is **stronger than
an image anyway**: the fetched text of the actual formats, which shows both the exact field
wording *and* its blank structure (`__ / __ / ____`). An image would have shown the same
thing less precisely. I am telling you this so you know an image was **not** checked, rather
than leaving you to assume it was.

### Why a year is not enough

1. On the TC, "Date of admission" sits directly under "Date of birth (in figures)", which is
   `__ / __ / ____`. A receiving school reads them as the same kind of value; a year in a
   date box reads as an unfinished certificate.
2. The format's own explanation: "Date of admission & class admitted to — establishes the
   **enrolment span** the certificate certifies." A span needs two dates.
3. Mid-year admissions exist (June, September, January). A year cannot tell a June joiner
   from a January joiner.
4. The project already captures a **joining date** at admission. Storing only the year throws
   away a value the office already chose.

### What it means for the build

- Add **one** column: `admittedOn DateTime? @db.Date`, nullable for legacy rows, in the
  **same migration** as `admissionNo`.
- Keep `admissionYear Int?` for any year-based reporting — it is **not** the TC field.
- The TC prints `admittedOn` as `DD / MM / YYYY`.

### What this does *not* decide

It does not tell us to hardcode one board's TC layout. **CBSE prescribes its own proforma**
(and I could not fetch the bye-laws PDF — it returned nothing). The finding is "a full date
across publishers", not "one board's layout." The TC layout stays **editable**, per the
standing decision.

---

## 4. Gap analysis — app vs. the field list and the rules

Read from source at `3aebe7e`. The ones that matter for your review:

| ID | Gap / defect | Severity | Note |
|---|---|---|---|
| E1 | **Admission number missing** | — | decided (`ADM/0001`), not built |
| E2 | **Admission date missing as a date** | high | only `admissionYear Int?`; needs `admittedOn` (§3) |
| E3 | **Father's name / mother's name missing** | medium | one `guardianName` only; the TC needs both |
| E4 | **No school identity anywhere** | medium | no school name/address/affiliation; a TC is headed with them |
| E5 | **No TC / leaving** | — | `left_school` exists but nothing writes it; no TC/transfer action |
| **E6** | **Delete Student is unsafe** | **high** | see §5 — this is the one you should look at hardest |
| E7 | No enquiry/applicant stage | low | acceptable for a small school |
| E8 | Duplicate detection partial | low | name+guardian+contact with `MatchConfidence`; no merge |
| E9 | Bulk import matches best practice | — | atomic, per-row errors; missing a dry-run preview |
| E10 | No caste/category field | — | a finding, not necessarily a gap |
| E11 | Roll-number model is sound | — | not an admission-number concern |

---

## 5. The one defect that is remove-not-decide

**E6 — Delete Student.** `DELETE /api/v1/admin/students/:id` (`admin.routes.js:1537`)
hard-deletes the student **and** their login. The only guard is a `P2003` foreign-key error.
So a child with **no attendance, marks or achievements deletes instantly and for real**, and
their account goes with it.

Why this is serious for our feature specifically: the whole point of "a cancelled admission
number is never reused" is that **the row the number points at still exists**. A hard delete
destroys that row. You cannot honour "never reused" over a record you have deleted.

**You have already ruled: never delete a student.** The code contradicts that rule. So this
is **not an open question** — the step is to **remove the route** (and its button). The
leaving path is a TC, which the TC feature supplies. This small step needs no schema change
and is smaller than the format module.

---

## 6. The India rules that constrain the build (short version)

- **Aadhaar is not mandatory** for school admission (UIDAI + the Supreme Court's 2018
  Aadhaar judgment, *K.S. Puttaswamy v. Union of India*, 2018). It must be optional and its
  absence must never block the form.
- **APAAR cannot be an admission precondition.** The Supreme Court, *Abhishek Baxi v. Union
  of India*, W.P.(C) 832/2026, ordered on **20 July 2026** that the consent form must allow
  parents/guardians to refuse, pan-India; APAAR data must be handled strictly under the DPDP
  Act; and APAAR cannot be a precondition for admission.
- **School is a Data Fiduciary; "child" = under 18** (in force **13 Nov 2025**).
- **s.9 and Rules 10–12 commence ~13 May 2027** (interpretation until officially confirmed;
  corroborated by a MeitY press release). Plan for verifiable consent; do not claim it is
  live today.
- **The Fourth Schedule, Part A, entry 3 exemption is narrow.** It exempts an educational
  institution only for tracking/behavioural monitoring limited to (a) educational activities
  or (b) safety of enrolled children, and it lifts only s.9(1) and s.9(3). It does **not**
  lift s.9(2) (no detrimental processing of a child) and does **not** lift parental consent
  for admission forms, parent contacts, fee/health records, photographs or mailing lists.
- **PEN / APAAR are government-issued**, not school-issued — a separate field from our own
  admission number, never the same field.

Full table with citations in the research report, section D.

---

## 7. What I could not verify (so it is on the record, not hidden)

This is important for your review: several load-bearing things are **NOT FOUND**, not
guessed.

- The exact **CBSE TC proforma** — not fetched. NOT FOUND.
- The exact **UDISE+/PEN student field list** — official PDFs returned 403/404, SDMS was
  blocked. NOT FOUND.
- The **RTE Act 2009 full official text** and **state RTE rules** — indiacode returned 403;
  the righttoeducation.in pages are 2013–2017 link indexes with no provision text. NOT FOUND.
- The **openSIS** field documentation — search returned unrelated results. NOT FOUND.
- **Search engines were degraded throughout** this pass: DuckDuckGo rate-limited, Bing
  returning unrelated results (Flipkart, Instagram), Google showing a bot challenge. That is
  *why* several links are NOT FOUND rather than filled in.
- Several vendor pages were reachable only as **search snippets**, not fetched pages; those
  are labelled and not relied on for any load-bearing claim.

**Consequence for the build:** two section-H questions are now blocking for compliance-grade
work — **is the school CBSE or a state board** (fixes the TC proforma), and **does the
school have a UDISE code** (fixes the UDISE fields). Until those are answered, the TC layout
must stay **editable**, not hardcoded.

---

## 8. The build plan I would ask Nithin to follow (for your review of the order)

Small steps, each independently testable. I do not build.

1. **Format module** — one exported constant (`"ADM/"`, width 4) + one formatter for both
   counters; unit-test the formatter including overflow.
2. **Migration** — `admissionNo String? @unique` **and** `admittedOn DateTime? @db.Date` in
   one migration. Backfill sets `admissionYear` only, never the number.
3. **Issue in all four create paths, same transaction** — Add Student, Bulk Add, Enter Past
   Data, seed. Joining date picked by the office, number generated with it.
4. **Mappers / API** — expose `admissionNo` (read-only) and `admittedOn`.
5. **Tests** — `admissionNo` unchanged across promotion, pass-out, keep-back, TC; sequence
   continuous and never reused; both counters share the format module.
6. **UI** — show the number and joining date in Add Student and on the profile.
7. **Remove the Delete Student route** (§5) — remove-not-decide; closes a contradiction
   with an existing rule.
8. **TC feature (separate, later)** — editable layout; TC number as the second counter. The
   TC exclusion **extends the existing pass-out cycle filter** (F1's fix in `eb48b48`), so
   one filter governs both paths — **not a second, parallel guard**.

---

## 9. What I would like from you

1. **Confirm the date finding (§3).** If you disagree that the TC wants a full date, say so
   now — it is the one that changes the schema.
2. **Agree the order (§8)** — specifically that the delete route comes out as a small first
   step, and that the TC exclusion **extends** F1's existing cycle filter rather than adding
   a second guard.
3. **Note the NOT FOUND list (§7).** If you can get the CBSE proforma or the UDISE+ field
   list from your side, that closes two real gaps faster than I can.

---

## 10. Bottom line

- The format is closed and the research supports it; I did not reopen it.
- The TC prints a **full date of admission** — so the build needs `admittedOn`, not just the
  year. That is the one schema change this research forces.
- The one live correctness risk in the admission area is the **hard Delete Student** route.
- Several board/UDISE specifics are genuinely **NOT FOUND**, and the honest answer there is
  "ask the school", not "guess".
