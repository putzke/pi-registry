# Public comments, comment periods, hearing notices

_Moved verbatim from CLAUDE.md on 2026-12-04. "Above"/"below" in these notes may point to a section now in another file — grep `docs/notes/` and `CLAUDE.md` for the heading._

### Public comments — ONE vocabulary over the table (Aug 2026)
`saveComment()` built its record with names that were **absent from
`SB_TO_INT.pi_public_comments`** — `commentText`, `topic`, `commentMethod`,
`submittedDate`, `commenterName`, `commenterOrg`, `commentPeriodId`,
`commentPeriodType`, `commenterEmail`, `respondedBy`, `notes`. `toSB()` drops
what it cannot map, so a comment logged through the UI persisted as
`project_id` + `response_status` and nothing else. It painted into the list from
the cache, then vanished. **On a NEPA comment period the public comments ARE the
formal record**, so those were blank rows on a compliance artifact.

One table, two vocabularies: the form wrote and read one set, while the report
sections read `c.summary` / `c.category` — the columns that exist. Seeded
comments showed in reports and were blank in the form's views; form-created ones
were shells no report counted. Fixed by collapsing to the **mapped** names
(8 renames in `index.html`; the other apps never touched these fields), plus
`sql/2026-08-25_public_comments_missing_columns.sql` for the three that had no
column at all — `commenter_email` (the reply-to for a formal response),
`responded_by` (attribution), `notes` (internal, deliberately not selected by
the portal).

**Section names are a trap here.** `auto-comments` does NOT read
`pi_public_comments` — it reads INTERACTIONS whose channel is Comment card /
Public meeting / Mail / In-person. Only **`auto-comment-matrix`** reads the
comments table. Two different things both called "public comments" in the UI.

### A text-PK upsert reported every success as a failure (Aug 2026)
Found while fixing the above. `sbAdd()` sent `Prefer: resolution=merge-duplicates`
for the three `TEXT_PK_TABLES`, which **replaces** the
`Prefer: return=representation` default from `getAuthHeaders()`. PostgREST then
answered 201 with an EMPTY body, `sbAdd` read no rows and returned `null`, and
`DB._sync` counted a perfectly good insert as *"rejected by the database"* —
rolling the optimistic cache entry back out from under a row sitting in the
database. Affected every insert into `pi_comment_periods`, `pi_public_comments`
and `pi_tribal_consultations`. The header now carries **both** values. (The
importer has always been safe here: its `sbAdd` uses a plain POST, not an
upsert.) Both bugs guarded by `test/tests/40-public-comments.test.js`, which
asserts every key `saveComment` writes is mappable — the check that would have
caught the original.

### Hearing notices are timed against the HEARING DATE (Aug 2026)
**Utah Admin Code R930-2-5** governs newspaper notice for a UDOT project public
hearing: at least two notices in a daily paper with statewide circulation, the
**first ≥14 days before the hearing**, the **second 5–10 days before** it. Not
against the comment-period close, and not against a request-for-hearing
deadline.

The comment-period form labelled both fields *"(≥15 days before deadline)"* /
*"(≥7 days before deadline)"* without naming which deadline, and validated
nothing. That phrasing came from the app's own NEPA checklist (CE-11 / EA-26),
which cites UDOT MOI Ch. 4.5(A)(4)(a) and says **"request-for-hearing
deadline"** — a DIFFERENT NEPA step (23 CFR 771.111(h): offering the
*opportunity* of a hearing, which applies when no hearing is held). That
deadline is **not a column on `pi_comment_periods`**, so the label pointed at a
date the app does not store. The checklist text is left alone — it is correct
for its own scenario.

- `_cpAdCheck()` (next to `savePeriod`) reports the interval against the hearing
  date, live on edit and on modal open. **Advisory, never blocking** — a notice
  published late is still a fact that must be recorded truthfully.
- With **no hearing date** it declines to judge and says why, rather than
  applying R930-2-5 to a record the rule does not cover.
- **The demo seed was non-compliant** and is corrected: the SR-154 hearing sat
  on 2025-10-22 with a single 10-15 ad — seven days of notice. Now the hearing
  is 2025-11-05 with ads on 10-15 (21 days) and 10-28 (8 days), which also keeps
  the first ad on the comment-period start date, as the EA NOA guidance asks.
  Moving the hearing rippled to the `pi_meetings` row, the period description
  and the transcript commitment — all updated together.
- Guarded by `test/tests/41-hearing-notice-timing.test.js` (20 checks), which
  asserts the seeded record complies and that the old dates would be flagged.
