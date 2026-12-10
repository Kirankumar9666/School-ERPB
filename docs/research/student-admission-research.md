# Student admission / entry — research report

Research-only. No code, schema, data or server changes are implied or made by this
document. The admission-number format (`ADM/0001`) is **closed** — this report does not
reopen it, it only records what real ERPs and Indian rules do so the build plan (G) and
the office questions (H) are grounded.

- Author: reviewer pass (assistant) — Nithin builds, Rahul looks.
- Date written: 3 November 2026.
- Scope: how students are admitted/entered into Indian schools, the fields real ERPs
  keep, the identifiers India issues, the DPDP rules that apply to a school holding a
  child's data, duplicates, bulk import, UX and failure stories — then how the app
  compares.
- Source labels: **OFFICIAL** (a government/regulator/court document), **VENDOR** (a
  commercial product's own docs), **COMMUNITY** (third-party analysis, blogs, forums).
- Rules followed: every factual claim has a source and a date; FACTS are separated from
  OPINION; where a page could not be fetched or the fact could not be confirmed we write
  **NOT FOUND** rather than guess. Where a gap is a *question for the school*, it is in H.
- We do **not** guess the board or state. The school's board and UDISE status are
  section-H questions, because they change D.

---

## A. Summary — ten findings

1. **The admission number is not the roll number, and the two must never be conflated.**
   Real ERPs and their glossaries treat the admission number as the permanent,
   school-lifetime identifier and the roll number as a per-year, per-class seat. The
   roll number is re-issued every year; the admission number never is. (FACT —
   Edutris glossary, VENDOR, fetched 3 Nov 2026.) This matches the app: `rollNumber` is
   unique per `(classId, academicYearId)` and re-derived each year, while `admissionNo`
   as decided is a single continuous sequence.

2. **A departed admission number must never be reused, and the sequence must stay
   continuous so old records still sort.** This is the exact rationale the project
   settled on for `ADM/0001` with no year segment: a year in the number defeats sorting
   once you cross a year boundary, whereas a bare continuous integer sorts forever.
   (FACT — Edutris glossary, VENDOR, 3 Nov 2026: *"keep the serial continuous so
   historical records still sort correctly"*; *"never reuse a departed number"*.)

3. **The Transfer Certificate (TC) is where the admission number has to appear, and the
   TC field list is the real proof the number must be permanent.** The standard Indian
   TC carries: child's name, father's and mother's names, **admission number and date of
   admission**, date of birth in figures *and* words, class admitted to and class last
   studied, working days and days present, fees paid/dues, conduct, reason for leaving,
   and a **separate TC number with its own issue date**, plus signature and seal. A
   reissue is marked **"DUPLICATE"**. (FACT — Edutris + AcadLynk + Toolvala TC templates,
   VENDOR, fetched 3 Nov 2026.) Consequence: the app's `admissionYear Int?` cannot print a
   *date*, so a `DateTime` admission/joining date is needed on the student (see E).

4. **Aadhaar is not mandatory for school admission.** UIDAI and the Supreme Court's 2018
   Aadhaar judgment (*K.S. Puttaswamy v. Union of India*, 2018 — the Aadhaar judgment, which
   builds on the 2017 *Puttaswamy* privacy judgment) hold that a child cannot be denied
   admission for want of Aadhaar, and schools may not make it a precondition. Any Aadhaar
   field must be optional and its absence must not block the form. (FACT — UIDAI position
   reported in GKToday / JagranJosh / India Today / New Indian Express, COMMUNITY reporting
   OFFICIAL position, fetched 3 Nov 2026.)

5. **APAAR is now explicitly consent-based and cannot be an admission precondition.**
   The Supreme Court, in *Abhishek Baxi v. Union of India*, W.P.(C) 832/2026, ordered on
   **20 July 2026** that the APAAR consent form must allow parents/guardians to refuse,
   pan-India, that APAAR student data must be handled strictly under the DPDP Act, and
   that APAAR cannot be made a precondition for admission. (FACT — reported in *Education
   for All in India*, COMMUNITY reporting the order, fetched 3 Nov 2026; the underlying
   order itself is OFFICIAL and should be pulled verbatim before any APAAR field is
   built.)

6. **UDISE+/PEN is government-issued and is *not* something the school invents.** PEN
   (Permanent Education Number) / APAAR are issued through the government's system, and
   the Edutris glossary explicitly distinguishes the school's own admission number from
   the government-issued PEN/APAAR. The school's own number and the government number
   are two different records and must not share a field. (FACT — Edutris glossary, VENDOR;
   education.gov.in SDMS is the official channel — **the exact UDISE+/PEN student field
   list could not be fetched: NOT FOUND**, see I and the note in D.)

7. **Under DPDP, the school is a Data Fiduciary and a child is anyone under 18.**
   The definition of "child" (under 18) has been in force since **13 November 2025**. The
   Fourth Schedule, Part A, entry 3 exempts "an educational institution" **only** for
   tracking/behavioural monitoring restricted to (a) educational activities or (b) safety
   of enrolled children, and that narrow exemption lifts only s.9(1) and s.9(3) — it does
   **not** lift s.9(2) (no processing with a detrimental effect on a child) and does
   **not** lift parental consent for admission forms, parent contact details, fee/health
   records, photographs or mailing lists. (FACT — dpdprules.org, COMMUNITY tracing each
   claim to the Gazette, verified 28 Oct 2026.)

8. **The s.9 consent rules bite from a defined date, and that date is not yet.** The
   children's-data commencement (s.9 and Rules 10–12) is computed at **18 months after
   publication → 13 May 2027** (interpretation until officially confirmed; corroborated
   by a MeitY press release). Until then the in-force date definition still matters, but
   the verifiable-consent mechanics do not yet bind. Plan for them; do not claim they are
   live. (FACT — dpdprules.org, COMMUNITY, 28 Oct 2026.)

9. **Every serious bulk-import tool does file → map → validate → submit, with a
   reviewable dry-run and row/field-level errors, and all-or-nothing atomicity.** Four
   validation layers are named: structural, type, constraint, semantic; and the standard
   test is re-uploading the same file to see whether duplicates are caught. (FACT —
   CSVBox, Quarro, Dromo, VENDOR, fetched 3 Nov 2026.) The app's Bulk Add already matches
   this shape (atomic, per-row errors, header row required) — see E.

10. **Duplicate handling in school ERPs is fuzzy-match + side-by-side compare + one-click
    merge with an audit trail.** The app's current identity match is name + guardian name
    + guardian contact with a `MatchConfidence` enum (exact/partial/ambiguous), which is a
    narrower but principled version of the same idea. (FACT — AI School ERP duplicate-merge
    page, VENDOR, fetched 3 Nov 2026; app model read from `schema.prisma`.)

---

## B. Field table — what a student record carries

Legend: **App?** = is the field present in this app today. Rows marked **GAP** are
missing; rows marked **OK** exist. "Source" is the evidence that the field is standard.

| # | Field | Why it exists | Real-world source | App? |
|---|-------|---------------|-------------------|------|
| 1 | Name | identity | all ERPs; Fedena, Gibbon | OK |
| 2 | Father's name | TC, records, parent link | TC standard; UDISE | **GAP** (only a single `guardianName`) |
| 3 | Mother's name | TC standard requires it | TC standard (Edutris/AcadLynk/Toolvala) | **GAP** |
| 4 | Date of birth | age eligibility, TC (figures + words) | TC standard; RTE age | OK (`dateOfBirth`) |
| 5 | Gender | enrolment reporting | UDISE | OK |
| 6 | Class admitted to | where they joined | TC standard | OK (`classId`) |
| 7 | Roll number | per-year seat | all ERPs | OK (`rollNumber`, per year) |
| 8 | **Admission number** | permanent school-lifetime id | all ERPs; TC standard | **GAP** (decided `ADM/0001`, not built) |
| 9 | **Admission / joining date** | TC prints "date of admission"; joining is when the seat began | TC standard | **GAP** — only `admissionYear Int?` (a year, cannot print a date) and `enrolledAt DateTime @db.Date` |
| 10 | Guardian name | contact + records | Fedena, Gibbon | OK (`guardianName`) |
| 11 | Guardian contact | initial password, emergencies | Fedena, Gibbon | OK (`guardianContact`) |
| 12 | Address | records, TC | Fedena, Gibbon | check — see E (mapStudent exposes it?) |
| 13 | Aadhaar (optional) | government records; **not** the school's id | UIDAI; not mandatory | **GAP** (deliberately absent — see D/H) |
| 14 | PEN / APAAR | government-issued id | Edutris glossary; SC order 2026 | **GAP** |
| 15 | UDISE+ school code | the *school's* number, not the child's | UDISE+ | **GAP** (no school identity anywhere — see E) |
| 16 | Category (GEN/OBC/SC/ST/EWS) | RTE 25%, reporting | UDISE; RTE | **GAP** — and the code has **no** caste field anywhere (a deliberate finding, not a bug) |
| 17 | Blood group | health/emergency | many ERPs | OK (`bloodGroup`) |
| 18 | Disability / CWSN flag | RTE, reporting | UDISE | **GAP** |
| 19 | Photograph | id, TC | most ERPs | OK (`photo`) |
| 20 | Previous school / TC from last school | transfer-in | Fedena, Gibbon | **GAP** |
| 21 | Sibling link | fee concessions, same-family detection | AI School ERP | **GAP** |
| 22 | Documents (birth cert, TC, Aadhaar copy) | admission file | `StudentDocument` | OK (`StudentDocument`) |

> Note on #16 and #13: the app stores `bloodGroup` but **no caste/category field at all**.
> That is recorded as a finding. Whether the school *needs* category is a section-H
> question (it depends on RTE applicability, which depends on the board/aid status).

---

## C. Small-school admission workflow (the process to model)

Drawn from Fedena's admission flow (VENDOR, fetched 3 Nov 2026) and Gibbon's admissions
lifecycle (open-source, VENDOR/COMMUNITY, fetched 3 Nov 2026), reduced to what a small
school actually does. This is the target shape for the app, not the app today.

**Stage 0 — Enquiry (optional).** Name, guardian contact, class sought, note. A lead, not
a student. (Fedena's Applicant stage; Gibbon's Admissions module.) The app has **no**
enquiry object — see E.

**Stage 1 — Application form.** The fields in B, minus the school-generated ones.
Aadhaar/APAAR optional. Category only if the school is required to collect it.

**Stage 2 — Documents.** Birth certificate (age proof), previous-school TC (if
transferring in), photograph, and a copy of whatever age/address proof the state accepts.
The app already has `StudentDocument`.

**Stage 3 — Approval / decision.** Someone (office/principal) accepts or rejects. Fedena
requires Admin privilege for the admission action.

**Stage 4 — Admission (the moment the numbers are generated).** This is the step the
project cares about. On the **same action** the office picks the **joining date**
(default today) and the system issues the **admission number** and the **first roll
number**. The admission number is generated in the same transaction in all four create
paths (Add Student, Bulk Add, Enter Past Data, seed).

**Stage 5 — Section/allocation and the register.** The child appears on the class roster at
their roll number; the admission number is read-only everywhere.

**Stage 6 — Life as a student.** Promotion, keep-back, TC/leaving. The admission number is
unchanged across all of these (assert in tests).

**Stage 7 — Leaving / TC.** A TC is issued, carrying the admission number and admission
date plus a *separate* TC number. `left_school` is the enrollment status for this. The app
has the status value but nothing writes it — see E.

---

## D. India rules that touch admission — table

| # | Rule | What it says | Label | Source | Date |
|---|------|--------------|-------|--------|------|
| D1 | Aadhaar not mandatory for school admission | A child may not be denied admission for want of Aadhaar; UIDAI + SC 2018 Aadhaar judgment (*K.S. Puttaswamy v. UoI*, 2018) | OFFICIAL position, COMMUNITY reporting | GKToday, JagranJosh, India Today, New Indian Express | fetched 3 Nov 2026 |
| D2 | APAAR consent + no precondition | SC order: consent form must allow refusal; data strictly under DPDP; APAAR cannot be an admission precondition | OFFICIAL (order), COMMUNITY (report) | *Abhishek Baxi v. UoI*, W.P.(C) 832/2026, reported by Education for All in India | order **20 Jul 2026** |
| D3 | DPDP "child" = under 18 | Definition in force | OFFICIAL (Gazette), COMMUNITY tracing | dpdprules.org | in force **13 Nov 2025** |
| D4 | DPDP s.9 + Rules 10–12 commencement | 18 months after publication → 13 May 2027 (interpretation until confirmed) | OFFICIAL + COMMUNITY | dpdprules.org; MeitY PRID 2261823 | computed **13 May 2027** |
| D5 | School as Data Fiduciary; Fourth Schedule entry 3 exemption | Exempts an educational institution only for tracking/behavioural monitoring limited to (a) educational activities or (b) safety; lifts s.9(1)/s.9(3) only | OFFICIAL (Fourth Schedule), COMMUNITY read | dpdprules.org schools-and-edtech | verified 28 Oct 2026 |
| D6 | No detrimental processing of a child (s.9(2)) | Survives for schools; the entry-3 exemption does not lift it | OFFICIAL | dpdprules.org | verified 28 Oct 2026 |
| D7 | Parental consent for admission forms, contacts, fees/health, photos, mailing lists | s.9(1) still applies — not exempted by entry 3 | OFFICIAL, COMMUNITY read | dpdprules.org | verified 28 Oct 2026 |
| D8 | TC field list | admission number + **date of admission (a full day/month/year date, printed as `__ / __ / ____`)**; DOB figures + words; working days/days present; separate TC number + issue date; DUPLICATE marker on reissue | VENDOR | Edutris TC template + generator, Leverage Edu | fetched 3 Nov 2026 |
| D9 | CBSE prescribes its own TC proforma; state boards vary | The TC layout is board-specific → the app must not hardcode one layout | VENDOR / OFFICIAL-adjacent | Edutris; CBSE proforma referenced but **not fetched — NOT FOUND** | 3 Nov 2026 |
| D10 | RTE 25% EWS/DG seats, age criteria, no capitation fee | Exists as a statutory scheme; exact state rules vary | Statutory (RTE Act 2009) — **full official text NOT FETCHED (403 on indiacode), state rules NOT FOUND** | attempted indiacode.nic.in (403), righttoeducation.in (stale index, no provision text) | 3 Nov 2026 |
| D11 | PEN / APAAR are government-issued, not school-issued | Keep them in a separate field from the school's own admission number | VENDOR (Edutris glossary) | Edutris | 3 Nov 2026 |
| D12 | UDISE+ school code + student data-capture fields | The official filed list | OFFICIAL channel is education.gov.in / SDMS — **the exact field list could not be fetched: NOT FOUND** | attempted education.gov.in PDFs (403/404), SDMS (blocked) | 3 Nov 2026 |

> **D9/D10/D12 caveat.** The exact CBSE proforma, the exact RTE state rules and the exact
> UDISE+ field list were **not successfully fetched**. They are load-bearing for a
> compliance-grade build, so section H asks the school for its board and UDISE status, and
> section G deliberately keeps the TC layout **editable** rather than hardcoded so a wrong
> guess cannot brick a TC.

---

## E. Gap analysis — app vs. the field list and the rules

Read from source at `3aebe7e` (schema `schema.prisma`; `admin.routes.js`; `services/mappers.js`).

**E1. Admission number — MISSING.** No `admissionNo` on `Student`. Decided format
`ADM/0001`: prefix `ADM/`, 4-digit zero-padded, one continuous sequence for the life of
the school, never restarts, never reused, no year segment, prefix and width in **one
exported constant** shared with the TC counter, automatic and read-only everywhere,
unchanged across promotion/pass-out/keep-back/TC, issued in the same transaction in all
four create paths. (This is decided, not a proposal — the report only records it.)

**E2. Admission/joining date — MISSING as a date.** `Student.admissionYear Int?`
(`schema.prisma:285`) stores a **year only** and cannot print "date of admission" for a
TC (D8). `Student.enrolledAt DateTime @db.Date` (`schema.prisma:306`) exists and is close,
but it is described as a school-enrolment stamp, not the office-picked joining date. The
project decision is: new admissions capture a joining date the office picks (default
today) generated **together** with the admission number; backfilled students use the
earliest year already on file. **The research (section J) resolves this: the TC prints a
full date, so a `DateTime @db.Date` column is required.** A year column alone cannot fill
the field.

**E3. Father's name / mother's name — MISSING.** One `guardianName` only. The TC standard
(D8) requires both father's and mother's names. GAP.

**E4. No school identity anywhere — MISSING.** There is no school name, address or
affiliation field; `Setting` is a generic key/value store and branding is the literal
string "School ERP". A TC is headed with the school's name and affiliation (D8/D9). GAP.

**E5. TC / leaving — MISSING.** `left_school` exists as an `EnrollmentStatus` value but
**nothing in the backend writes it**, and there is no TC/transfer action anywhere. The TC
number is to be a **second counter** sharing the one format module (see decisions doc).
The TC exclusion must **extend** the cycle filter F1's fix installed — not add a second one.

**E6. Delete Student contradicts a standing rule — REMOVE THE ROUTE.** `DELETE
/api/v1/admin/students/:id` (`admin.routes.js:1537`) hard-deletes the student **and** their
login. The only guard is a `P2003` FK error: a student with no attendance/marks/achievements
deletes **instantly and for real**, taking the account with it. For an admitted child this is
unrecoverable and destroys the admission number's meaning ("never reused" is impossible if
the row is gone). Rahul has already ruled: **never delete a student.** The code contradicts
that rule. This is **not an open question** — the step is to **remove the route** (and its
button). The leaving path is a TC, which the TC feature supplies; this small step needs no
schema change and is smaller than the format module.

**E7. Enquiry / applicant stage — MISSING.** No pre-admission enquiry object (C stage 0).
Acceptable for a small school; recorded, not urgent.

**E8. Duplicate detection — PARTIAL, and it matches the principled approach.** The app
matches on name + guardian name + guardian contact with `MatchConfidence`
(exact/partial/ambiguous). Real ERPs add fuzzy name + phone + DOB and a side-by-side merge
with audit (A10). The app has no merge. Recorded.

**E9. Bulk import — MATCHES best practice.** `POST /students/bulk` is atomic (validate all,
create none on any failure), derives roll numbers from the class/year seat set (not the
`Student.classId` pointer — `nextRollNumberFor`), requires a header row, and returns
failing row numbers and columns. Missing vs best practice: an explicit reviewable
**dry-run/preview** step and a "re-upload only corrected rows" affordance. Recorded.

**E10. No caste/category field.** A finding: the code has **no** caste/category anywhere.
Whether that is a gap depends on the board and RTE applicability → H.

**E11. Roll number model is sound.** `nextRollNumber` (`admin.routes.js:958`) derives
`STU-<year>-<NNN>` from the seats actually taken in `(classId, academicYearId)` — which is
the right source (the constraint is on the seats, not the pointer). Not an admission-number
concern, recorded because it is the sibling mechanism to the new counter.

---

## F. Top ten risks

| # | Risk | Why it bites | Mitigation |
|---|------|--------------|------------|
| F1 | A year inside the admission number | Historical sort breaks across a year boundary — the exact failure the format avoids | Format is closed at `ADM/0001`, no year; do not reopen before the first real child is admitted |
| F2 | A cancelled number gets reused | Two children share an identifier; TCs and records collide forever | Unique index is the guarantee; restricted catch-and-retry on collision; a cancelled number is never reused |
| F3 | Hard delete wipes an admitted child | Destroys the row the admission number points at; "never reused" becomes unenforceable | **Remove the route** — Rahul's rule is never delete a student; the path is a TC (E6) |
| F4 | Two counters drift | The admission number and the TC number must share one format module and one source of truth | One exported constant + one format module; TC is the second counter |
| F5 | Aadhaar made mandatory | Illegal (D1) and denies a child admission | Aadhaar optional everywhere; form never blocks on it |
| F6 | APAAR made a precondition | Explicitly forbidden by the SC order (D2) | Optional, consent-based, refusal allowed; no admission gate |
| F7 | TC layout hardcoded | Boards differ (D9) and the CBSE/state proforma could not be fetched | Editable TC layout, not hardcoded; office confirms the board (H) |
| F8 | Storing a child's data without the DPDP basis | School is a Fiduciary (D5); consent still needed for forms/contacts/fees/health/photos (D7); penalties are large | Do not model consent yet as if it were live — but design the fields so consent can be attached; section H records what the school already collects on paper |
| F9 | Bulk import silently duplicates | Re-uploading a file is the classic double-admit | Atomic import (already true) + a dry-run/preview; test re-upload (E9) |
| F10 | Admission number changed on promotion/keep-back/TC | Breaks every record that quotes it | Tests assert `admissionNo` unchanged across promotion, pass-out, keep-back and TC |

---

## G. Small-step build plan (for Nithin; the assistant reviews)

Ordered, each step small and independently testable. The assistant does **not** build.

1. **Format module.** One exported constant (`prefix = "ADM/"`, `width = 4`) and one
   formatter used by both counters. Unit-test the formatter (`1 → ADM/0001`,
   `12345 → ADM/12345` — decide overflow behaviour explicitly).
2. **Migration.** Add `admissionNo String? @unique` and `admittedOn DateTime? @db.Date` to
   `Student` in one migration. Backfill sets the stored `admissionYear` only (earliest year
   on file when backfilling a past year, otherwise current year) — it does **not** set the
   number. Restricted catch-and-retry on unique collision; the unique index is the real
   guarantee.
3. **Issue in all four create paths, same transaction.** Add Student, Bulk Add, Enter Past
   Data, seed. Joining date is selected by the office (default today) and the admission
   number is generated at the same moment.
4. **Mappers / API.** Expose `admissionNo` (read-only) and `admittedOn` on `mapStudent`
   (`mappers.js:165`). Read-only in every screen.
5. **Tests.** `admissionNo` unchanged across promotion, pass-out, keep-back and TC; the
   sequence is continuous and never reuses; both counters share the format module.
6. **UI.** Show the admission number and joining date in Add Student (read-only number) and
   on the student profile.
7. **Delete safety.** Remove the Delete button or demote it to "give TC" (user decision).
8. **TC feature (separate, later).** Editable layout; TC number as the second counter. The
   TC exclusion must **extend the existing pass-out cycle filter** (the one F1's fix
   installed in `eb48b48`) so a single filter governs both paths — **do not add a second,
   parallel guard**. Two guards over one concept is exactly how they drift apart.

**Not in this build:** enquiry stage, category/UDISE fields, Aadhaar/APAAR fields, merge —
each depends on H or on a separate decision.

---

## H. Questions for the office (≤15)

1. Is the school **CBSE** or a **state board** (which state)? This fixes the TC proforma.
2. Does the school have a **UDISE+ code**, and is the school required to file UDISE+ student
   data? (Fixes D12.)
3. Is the school **aided, unaided minority, or otherwise exempt** from RTE 25% admissions?
4. Does the school **currently collect category** (GEN/OBC/SC/ST/EWS) and CWSN/disability on
   its paper admission form? If yes, why (reporting vs. scheme)?
5. On the paper form today, is there a **father's name** and a **mother's name** as separate
   fields, or only one guardian?
6. What exactly does the school print as the **"date of admission"** on a TC today — a full
   date, or a year? (Research says the norm is a full date, section J — this just confirms
   what *this* school does, so the printed output matches its own history.)
7. Does the school issue **TCs** today, and who signs them? Is a TC number written by hand?
8. When a child leaves, what does the office do **in the app** today (given there is no TC)?
9. Are there **siblings** in the school today? Does the school give sibling concessions?
10. Does the school keep a **previous-school name / TC-received** record on transfer-in?
11. Which **age proof** does the school accept (birth certificate / other), per the state?
12. Does the school ask for **Aadhaar** at admission? (If yes, on what basis — D1 says it
    cannot be required.)
13. Does the school touch **APAAR** at all yet?
14. How many admission avenues exist: walk-in, bulk list from a feeder school, and
    "enter past data" for children already on roll?
15. Who is allowed to **admit** a student and who is allowed to **issue a TC** (Fedena gates
    admission behind Admin privilege — same question here)?

> Still unanswered from earlier: the board, and whether the school has a UDISE code. Those
> are 1 and 2.

---

## I. Source list (25+ distinct, labelled, with dates)

Fetched/verified 3 November 2026 unless a verification date is given.

**OFFICIAL / legal**
1. dpdprules.org — *Children's data under the DPDP Act: consent, bans and exemptions* — COMMUNITY (traces to Gazette). Verified 28 Oct 2026.
2. dpdprules.org — *DPDP Act 2023 and Rules 2025: what is in force in 2026?* — COMMUNITY (traces to Gazette). Verified 28 Oct 2026.
3. dpdprules.org — *DPDP for schools and edtech* — COMMUNITY (traces to Gazette). Verified 28 Oct 2026.
4. dpdprules.org — *DPDP commencement date* page — COMMUNITY. Verified 28 Oct 2026.
5. Supreme Court of India, *Abhishek Baxi v. Union of India*, W.P.(C) 832/2026, order dated 20 July 2026 — OFFICIAL order; read via COMMUNITY report (Education for All in India).
6. MeitY press release PRID 2261823 (16 May 2026) — OFFICIAL, referenced by dpdprules.org.
7. UIDAI position on Aadhaar in schools — OFFICIAL position reported by COMMUNITY outlets 8–10 below.
8. education.gov.in / SDMS (UDISE+/PEN official channel) — OFFICIAL; **could not fetch field list (403/blocked) → NOT FOUND**.
9. indiacode.nic.in, RTE Act 2009 (A2009-35) — OFFICIAL; **403, not fetched**.
10. righttoeducation.in (Centre for Civil Society RTE platform) — COMMUNITY; pages are 2013–2017 link indexes with **no provision text → low quality, not relied on**.

**COMMUNITY reporting**
11. GKToday — *Aadhaar mandatory for admission in schools?* — COMMUNITY.
12. JagranJosh — *No school admission without Aadhaar or Family ID? What RTE and the Supreme Court say* — COMMUNITY.
13. India Today — Aadhaar-not-mandatory coverage — COMMUNITY.
14. New Indian Express — Aadhaar-not-mandatory coverage — COMMUNITY.
15. Education for All in India (Prof. Arun C. Mehta) — *Supreme Court on APAAR: what parents and schools need to know* — COMMUNITY.

**VENDOR**
16. Edutris — admission-number glossary + TC template — VENDOR.
17. AcadLynk — TC generator / field list — VENDOR.
18. Toolvala — TC generator / field list — VENDOR.
19. schooldeck — TC generator — VENDOR.
20. Fedena Support — *How student admission can be done in Fedena* — VENDOR.
21. Fedena Support — *Complete guide — Applicants* — VENDOR (search snippet; article page attempted).
22. Gibbon Edu Docs — *Admissions* module guide — open-source VENDOR/COMMUNITY.
23. Gibbon Edu Docs — *Student Enrolment* tutorial — open-source VENDOR/COMMUNITY.
24. Gibbon Support Forum — *Fields in Admission form* thread — COMMUNITY.
25. AI School ERP Software — *Student Duplicate Detection & Merge for Schools* — VENDOR.
26. CSVBox Blog — *Show row-level error messages in imports* (26 Sep 2025) — VENDOR.
27. Quarro Blog — *CSV imports: build a dry run before changing business data* (6 Oct 2026) — VENDOR.
28. Dromo Blog — *How to Validate CSV Imports Before They Break Your Application* (11 May 2026) — VENDOR.
29. Mockitt — *CSV Import UX: Field Mapping, Validation, and Error Recovery* — VENDOR.
30. openSIS — student information / enrolment docs — **NOT FOUND via reliable fetch (search returned unrelated results)**.

**App source (project)**
31. `backend/prisma/schema.prisma` — `Student` (263–323), `StudentEnrollment` (345–398), `StudentDocument` (823), identity model (~400–415). Read at `3aebe7e`.
32. `backend/src/modules/admin/admin.routes.js` — Add Student create, `POST /students/bulk` (978), `nextRollNumberFor` (930), `nextRollNumber` (958), `DELETE /students/:id` (1537). Read at `3aebe7e`.
33. `backend/src/services/mappers.js` — `mapStudent` (165–180). Read at `3aebe7e`.
34. Edutris — *Transfer Certificate Format* template page — VENDOR. Fetched 3 Nov 2026.
35. Edutris — *Transfer Certificate Generator* (free tool) — VENDOR. Fetched 3 Nov 2026.
36. Edutris — *Admission Register* glossary — VENDOR. Fetched 3 Nov 2026.
37. Leverage Edu — *Transfer Certificate Guide: Format, Uses & Importance* (updated 23 Jan 2026) — COMMUNITY/VENDOR. Fetched 3 Nov 2026.

---

## J. Date of admission on the TC — full date or year only? (resolved 3 Nov 2026)

**Question asked:** does the TC print a full date of admission, or a year only? This decides
whether the app needs an `admittedOn DateTime @db.Date` column or can keep the year in
`admissionYear Int?`.

**Answer: a full date (day/month/year). The year alone is not enough. The app needs the
date column.**

### The evidence (independent publishers, all agree)

| Source | Label | What its TC field literally shows |
|---|---|---|
| Edutris — *Transfer Certificate Format* | VENDOR | `6. Date of admission: ____ / ____ / ______   Class admitted to: ________` — **three separate boxes** (dd / mm / yyyy), the same shape as the "Date of birth (in figures)" line above it |
| Edutris — *Transfer Certificate Generator* (live preview) | VENDOR | Identical line: `6.  Date of admission: ____ / ____ / ______   Class admitted to: ________` — the form describes its own inputs as "names, **the two dates**, attendance out of working days, dues, conduct" and formats "both as your register writes them" |
| Edutris — *Admission Register* glossary | VENDOR | The register records "...admission number, **dates** and personal details"; the admission number is entered "along with the **date of admission** and personal details" |
| Leverage Edu — *Transfer Certificate Guide* | COMMUNITY | Field list: `Date of Admission: [DD/MM/YYYY]` and `Date of Leaving: [DD/MM/YYYY]` — explicitly a `DD/MM/YYYY` date, sitting beside the admission number |

Every source that shows the field shows a **three-part date**, not a year. No source shows a
year-only "date of admission" field. (Image-search results were unusable — Bing/DuckDuckGo
image search returned unrelated images — so this rests on the fetched text of the formats
above, which is stronger than an image anyway because it shows the exact field wording and
its blank structure.)

### Why a year fails, concretely

1. **The TC has three paired date boxes.** "Date of admission" sits directly under "Date of
   birth (in figures)", which is `__ / __ / ____`. A receiving school reads them as the same
   kind of value. A year-in-a-date-box looks like an incomplete certificate.
2. **The certification value is the enrolment span.** The format explains "Date of admission
   & class admitted to — establishes the enrolment span the certificate certifies." A span
   needs two dates, not a date and a year.
3. **Mid-year admissions exist.** Children join in June, September, January. A year cannot
   distinguish a June joiner from a January joiner, and the admission register is the
   historical record the TC is verified against.
4. **The data is already available at the right moment.** The project decision is that the
   office picks a **joining date (default today)** at admission. That *is* the date. Storing
   only the year throws away a value the form already captured.

### Recommendation

- Add **one** column: `admittedOn DateTime? @db.Date` (or the equivalent nullable date), in
  the **same migration** as `admissionNo`.
- Keep `admissionYear Int?` as-is for any year-based reporting; it is not the TC field.
- The office picks the date at admission (default today); backfilled students use the
  earliest year already on file, hence `@db.Date` and nullable for legacy rows.
- The TC prints `admittedOn` formatted as `DD / MM / YYYY`, matching the template.

### What this does NOT decide

- The **exact board proforma** — CBSE prescribes its own TC (Edutris, and the report's
  earlier attempt at the CBSE bye-laws PDF returned nothing). The finding above says "a full
  date" across publishers; it does not say the app should hardcode one board's layout. The
  TC layout stays **editable**, per the standing decision.
- Whether the school's **own register today** writes a date or a year — that is section H,
  question 6.



### What was NOT verified (explicit)

- The exact **CBSE TC proforma** — not fetched. NOT FOUND.
- The exact **UDISE+/PEN student field list** — official PDFs 403/404, SDMS blocked. NOT FOUND.
- The **RTE Act 2009 full official text** and **state RTE rules** — indiacode 403; righttoeducation.in stale. NOT FOUND.
- The **openSIS** field documentation — search engines returned unrelated results. NOT FOUND.
- Several vendor pages reachable only as **search snippets**, not fetched-pages; those are
  labelled as such and not relied on for a load-bearing claim.
- DuckDuckGo and Bing were intermittently rate-limited or returned unrelated results during
  this pass; that is why several links are marked NOT FOUND rather than guessed.
