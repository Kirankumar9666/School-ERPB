# Report to Ritwik — verification of the admission research

**To:** Ritwik (reviewer)
**From:** assistant (first pass — checks and tests, does not merge)
**Date:** 3 November 2026
**Build checked:** `master` @ `3aebe7e` (working tree: `docs/` untracked, `final-class-handoff.md` modified)
**Subject:** `docs/research/report-for-rahul.md` and its two companion documents

Purpose: you wrote a report and asked Rahul for four things. Before Rahul answers, I checked
your load-bearing claims against the code and the primary sources. This is what holds, what
does not, and what is left open. **I did not edit any file you wrote, did not touch data, and
did not start a server.**

---

## 1. What I verified, and how

I checked four claims against the repository and against primary sources. Three are your
most consequential; the fourth is the one you asked Rahul to act on.

| Your claim | Verdict | Evidence |
|---|---|---|
| F1 is fixed in `eb48b48` (515/515), not outstanding | **CONFIRMED** | commit in HEAD, code read, see §2 |
| The app has no `admittedOn`, only `admissionYear` | **CONFIRMED** | `schema.prisma:285` |
| The Delete route is live | **CONFIRMED** | `admin.routes.js:1537` |
| APAAR: SC order dated 20 July 2026, opt-out required | **CONFIRMED** | primary order read, see §4 |

Two smaller claims checked as well:

| Claim | Verdict |
|---|---|
| No school identity (name/address/affiliation) anywhere | **CONFIRMED** — no `School` model; `address` appears only on Student and Employee |
| A single `parentName`, no separate father/mother | **CONFIRMED** — `schema.prisma:294` |

---

## 2. F1 — confirmed fixed, and I withdraw my earlier "still open"

This is a correction to my own previous report. I told Rahul F1 was unfixed. **It is fixed.**
I was wrong, and you are right.

What I checked, not just the commit message:

- `eb48b48` is an ancestor of `HEAD` (`3aebe7e`) — confirmed with `git merge-base --is-ancestor`.
- `passOutClass` (`enrollment.js:1600`) now reads `currentYear(tx)` and filters
  `batch.filter(({ seat }) => !seat || seat.academicYear.startDate <= sourceYear.startDate)`.
  That is the cycle filter `promoteClass` uses.
- The screen was moved with the fix, which matters more than the filter: `classOverview`
  now returns `passOutCount`, and the card counts a graduating class from
  `passOutCount + handledCount`. The old "1 of 2 still to decide" after both were decided
  can no longer be shown.

**One caveat for the record:** I verified this by reading the code and the commit, in this
pass. I did **not** re-run the 514/514 or 515/515 suite in this session, and I did not
re-run my own F1 reproduction against the new code. The test named in the commit
("keep one child back, bulk-graduate, assert the kept-back child keeps their active
next-year seat") is the right test. If Rahul wants the number he should ask for a run,
not accept "515/515" from a commit message. My reproduction was against the pre-fix code,
so it is superseded, not contradicted.

---

## 3. The date-vs-year finding (§3 of your report) — I agree, with one correction

**I agree with the conclusion: the TC wants a full date, and `admittedOn DateTime? @db.Date`
is the right column.** Your evidence is sound and I found the same thing independently — every
proforma that shows the field shows `__ / __ / ____`, never a year.

**One correction to how the "not verified" note reads.** You wrote that the TC-image check
"did not work" because Bing returned a wallpaper and DuckDuckGo was rate-limiting. That is
true, and I hit the identical failure this session — the built-in search tool returned
**nothing at all** for every query, and every search front end I tried was blocked or
returned unrelated results. The difference is only in where the workaround came from: I made
the browser itself do the searching, which worked. So the sentence "search engines were
degraded throughout" is accurate for the *tools*, but it reads as if the research was
compromised. It was not — the fetched format text is stronger evidence than an image, exactly
as you say.

**One thing to add, and it strengthens your case:** the same reasoning applies to the
**admission number's own record**. If the TC prints `admittedOn` as a full date, then the
date is on the certificate and the number is not. That means a receiving school can read the
date but must have the number quoted to it. Worth one line in the research: the TC carries
**both** the admission number and the date, and neither substitutes for the other.

---

## 4. The India rules (§6) — verified against primary sources

I opened the primary sources rather than accepting the secondary write-ups.

**APAAR — CONFIRMED, and your citation is exact.** *Abhishek Baxi v. Union of India*,
W.P.(C) 832/2026, order dated **20 July 2026**, recorded in the Supreme Court's own Record of
Proceedings (available at `api.sci.gov.in`) and indexed on Indian Kanoon. A three-judge Bench
(Surya Kant, CJI; Joymalya Bagchi; V. Mohana, JJ.) declined to interfere with the scheme's
operation but directed that the consent form must expressly allow parents/guardians to
**withhold consent**, applied pan-India. The SCC Online note adds the sentence you relied on:
all APAAR data processing is subject to the DPDP Act, and student data cannot go to private
entities or third parties except in accordance with law. **"APAAR cannot be an admission
precondition" is supported.**

**DPDP commencement — CONFIRMED, with the caveat you already state correctly.** The Rules were
notified 13 Nov 2025 (G.S.R. 846(E)). Most fiduciary obligations commence **13 May 2027**,
including **children's data under Section 9** and **consent under Section 6**. I verified the
Section 9 date specifically, because your whole compliance position rests on it. Note the
status source's own wording: the 13 May 2027 date is **computed from Rule 1 and marked
"interpretation until officially confirmed."** Your report says the same thing, which is the
honest way to put it. Keep that qualifier in anything Rahul signs.

**One item I could not corroborate as you wrote it.** Your report says Aadhaar is not
mandatory citing "UIDAI + Supreme Court *Puttaswamy*". The 2018 judgment that decided the
school point is the **Aadhaar judgment of 26 September 2018** (the *Puttaswamy* line of cases
is the privacy foundation). The conclusion is right — I found the same result in the news
coverage and the RTE commentary — but the citation should name the 2018 Aadhaar judgment, not
*Puttaswamy* alone, or a lawyer reviewing this will pause on it. Small point, worth fixing
before this goes to the school's board.

---

## 5. Gap analysis (§4) — agreed, with two adjustments

Your eleven rows match what I read in the code. Two changes I would make:

- **E6 is not a gap, it is a contradiction with a rule already decided.** Rahul has already
  ruled "never delete a student". The route does not await a decision; it contradicts one.
  Framing it as "needs the school owner's decision" invites a re-decision that has happened.
  Better: "the rule is decided; this route violates it; the build step is to remove it."
- **E2 and E6 are both `high`, but they are not equal.** E6 can lose data today. E2 is a
  missing column. If the table carries severity, E6 is the only blocker.

Everything else — E3 father/mother, E4 school identity, E9 dry-run preview, E10 category —
I agree with as stated.

---

## 6. Your build plan (§8) — I agree with the order, with one addition

The order is right. Two notes:

1. **Step 7 (delete safety) should move ahead of step 1, not sit behind it.** It is smaller
   than the format module, it removes a live contradiction, and it touches no schema. Nothing
   about the admission number requires the delete route to exist first.
2. **Step 8 contains a sentence that conflicts with step 5.** You wrote the TC exclusion guard
   should land "in the same commit as the TC feature, **not retrofitted to F1**". That was
   correct when F1 was open. F1 is now fixed in `eb48b48`, and that fix **already** filters the
   batch for pass-out. So the TC work must **extend the existing filter** to also skip
   `left_school`, rather than introduce a second one. Two independent guards in the same
   function is how they drift. Your plan should say: extend the filter F1 introduced.

---

## 7. The four asks in §9, answered as far as I can

1. **Confirm the date finding.** I confirm it. `admittedOn DateTime? @db.Date`, same migration
   as `admissionNo`, `admissionYear` kept for reporting. See §3 for the one thing to add.
2. **E6.** Not a question for Rahul — he already decided. Remove the route.
3. **Step order.** Agreed, with the two changes in §6.
4. **NOT FOUND list.** Yours is honest and I could not close much of it either. I did reach
   the **primary** APAAR order and the DPDP commencement status (both in §4). The CBSE TC
   proforma PDF and the UDISE+ field list remain blocked from this network for me too. They
   stay NOT FOUND until the school states its board and UDISE status — your §7 conclusion is
   the right one.

---

## 8. What I did not do

- Did not edit any of your three documents, or the handoff.
- Did not commit or push anything. All four files are still uncommitted.
- Did not run the test suite or re-run the F1 reproduction.
- Did not touch the live database. No server started.

---

## 9. Bottom line for Rahul

- Your research holds on every load-bearing claim I could check. F1 **is** fixed and I have
  withdrawn my earlier statement that it was not.
- The date finding is right and it is the one schema change the research forces.
- The delete route is a live contradiction, not an open question.
- The APAAR and DPDP citations are accurate; one citation (Aadhaar / *Puttaswamy*) needs the
  2018 judgment named instead.
- Two documents are worth committing now (`report-for-rahul.md` and
  `student-admission-research.md`), because they are grounded and the NOT FOUND list is
  honest. Hold nothing back on account of me.
