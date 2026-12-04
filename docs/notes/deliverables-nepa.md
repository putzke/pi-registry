# Deliverables and the NEPA checklist

_Moved verbatim from CLAUDE.md on 2026-12-04. "Above"/"below" in these notes may point to a section now in another file — grep `docs/notes/` and `CLAUDE.md` for the heading._

### The deliverable +/- counter could set a status it never reverted (Sep 2026)
Reported live on **SR-201; 4 Structures Preservation**, the "Final PI closeout
report" row: 1 contracted, 0 delivered, progress bar correctly at 0% — and the
status badge reading **Complete**.

`renderDeliverables()`'s progress bar is never a stored field — it is
recomputed fresh from `d.contractedQty`/`d.deliveredCount` on every render, so
it always told the truth. `status`, on the other hand, IS stored, and `adjDel
(id, delta)` (the `+`/`-` buttons) set it with a ternary that only covered two
of three directions:
```js
const newStatus = pct>=100 ? 'Complete' : newCount>0 ? 'In progress' : all[i].status;
```
Click "+" on a qty-1 milestone: count goes to 1, `pct` hits 100, status is set
to `'Complete'` — correct. Click "-" right after: count goes back to 0, but
the third branch just **kept whatever status was already there** — it never
had an "and revert" case. `deliveredCount:0` with `status:'Complete'` is
exactly the screenshot: a live, and false, claim that a report had been
delivered.

**The fix cannot just always reset to `'Not started'` at count zero** — a
deliverable can independently be `'On hold'` or `'Cancelled'` (set via the
Edit modal's own status dropdown, nothing to do with the counter), and a
delivered count of zero says nothing about whether either of those is wrong.
Overwriting them on every stray `-` click would be a second, opposite bug.
`adjDel` now only reverts to `'Not started'` when the count lands on zero
**and** the existing status is one this same function could have set
(`'Complete'` or `'In progress'`) — never `'On hold'`/`'Cancelled'`, which
came from the modal and must survive a counter click untouched.

**This app has no live path to fix the actual corrupted row** — the sandbox
that builds this has no network route to `*.supabase.co` (see the UGRC and
Storage RLS notes elsewhere in this file for the same constraint). The
production "Final PI closeout report" row needs a manual correction — open
it in the Edit modal and set Status back to "Not started" — once this fix is
deployed; the fix only stops it happening again, it does not retroactively
correct data already written wrong.

Guarded by `test/tests/54-deliverable-status-revert.test.js` (19 checks): the
exact reported shape (qty-1, `+` then `-`, Complete reverts to Not started);
the same revert for a partial-then-emptied `'In progress'` count; `'On hold'`
and `'Cancelled'` both surviving an `adjDel` call that leaves the count at
zero; and a multi-step count-up/count-down sequence (`Complete` → `In
progress` → `Not started`) landing on the correct status at every step, not
just the two endpoints. `markDelDone`/`cycleDelStatus`, two adjacent-looking
functions called from nowhere, were removed in the Oct 2026 cleanup.

### A deliverable with no contracted quantity has no percentage (Oct 2026)
Reported live on SR-201: "Website update" (no contracted qty, 6 delivered) read
**50% · In progress**; "Lane closure graphic" (same) read **0% · Not started**.
Neither number was measured. With `contractedQty` 0 every surface fell back to
the stored `progress` field, which `saveDel()` fills with a placeholder from the
STATUS (`Complete` 100 / `In progress` 50 / else 0) — and `adjDel()` never
updates it. So the bar repeated the status back as a fake percentage.
- **No target → the count, never a %.** `_delOpenEnded(d)` / `_delNoTargetHTML()`
  (next to `adjDel`) on the desktop view ("no target"; all-projects table
  "6 delivered · no target"); `—` in the PI report preview table (which the
  archive freezes) and the `.docx`; no `(N%)` in the quick report; blank in the
  Excel export's Progress % column; and `progCell()` in `client-portal.html`
  prints "6 delivered" — that fake 50% was reaching the client. Sorting by
  progress puts open-ended rows together (-1) instead of by the placeholder.
- **`saveDel()` won't store `Not started` with something delivered** — it
  saves as `In progress`, the rule `adjDel()` already applied on "+". On hold /
  Cancelled / Complete are deliberate and kept. Not retroactive: existing rows
  correct the next time they are saved.
- `progress` is still written (backward compat) and still read by
  `snapshot.trendFacts` (`pct`) — left alone so archived trend diffs stay
  comparable.
- Guarded by `test/tests/67-deliverable-no-target.test.js` (13 checks; verified
  to fail against the old code).

### ONE rule for deliverable progress and past due (Oct 2026)
Reported live on SR-201: the Deliverables header bar read 100% (35 delivered
vs 13 contracted, capped — open-ended items and social posts at 6 of 2 inflated
it) while the AI summary said 55% (items marked Complete) and called two
deliverables past due that weren't (an open-ended press release; a recurring
report on pace whose contract-window date had passed). Now, next to
`_delOpenEnded`:
- `_delProgress(dels)` — progress = delivered vs contracted, each item counted
  up to its own target, open-ended items OUT of the % (reported as a count),
  cancelled items out; plus status counts, `over`, `pastDue`.
- `_delPastDue(d)` — only an item with a target, not Complete / Cancelled /
  On hold, not fully delivered, whose date has passed; a recurring item by its
  pace (`_delPace`, which the table's Pace column also uses), never an
  open-ended one.
- `_delFactLines(dels)` — the facts every AI narrative gets (section draft,
  overall summary, package/quick-report summary): the %, status counts, which
  items are ongoing (never "unfinished"), over-delivery as extra.
- A project where NO item has a target falls back to the share marked
  Complete (`completeShare`), labelled "N of M complete".
- Used by the Deliverables header, dashboard donut, Reports tab card, quick
  report, `_buildStatusMetrics`; the portal has the same
  rule as `devProgress()` (Overview tile, project cards, health card).
- Guarded by `test/tests/101-deliverable-progress-rule.test.js` (fails on the
  old code).
- **"Ongoing · no set number" = how many ITEMS have no contracted number**
  (Jeff, Nov 2026): the desktop tile showed the sum of their delivered counts
  (0 on SR-154) while the portal said "5 ongoing" (items). Both count items
  now; the tooltip lists each item's delivered count. The portal's Schedule
  column reads "3 contracted", not "3 issues" (it called a registry an issue).
- **An item's OWN % is never capped (DEV, Nov 2026, Jeff).** Reported live on
  3600 West: door hangers 8 of 1 read "8 (100%)" in the Deliverable / scope
  status quick report while the Deliverables view read 800% "+7 over".
  `_delPct(d)` (true %, null with no target) / `_delOver(d)` now feed the quick
  report (plus a "Beyond contract" tile), the PI report table + .docx (status
  "Complete (+7 over)"), the .xlsx Progress % and the portal's `progCell` (bar
  stays full). The OVERALL % is unchanged (each item up to its target). The
  stored `progress` field and archived `trendFacts` stay capped (comparability).
  Guarded by `test/tests/117-deliverable-overage.test.js` (fails on the old code).
- **Quick report column widths (DEV, Nov 2026, Jeff).** The report frame's
  `table-layout:fixed` split the eight columns evenly, so the Type badge
  wrapped while Contracted / Delivered / Due sat half empty. `QR_DEL_COLS`
  (next to `_delPct`) sets them: Type 21% · Title 18 · Scope 8 · Contracted 8 ·
  Delivered 10 · Status 15 · Due 8 · Milestone 12. Same in the package.
  Released to LIVE 2026-11-06.
- **All quick reports: tighter columns + a content margin (DEV, Nov 2026, Jeff).**
  Dates, channel, phone, by/owner columns narrowed; summary, action, title,
  notes and topic widened (interaction log, follow-ups, contact list, comment
  matrix, events, outreach log, issues + their linked interactions, parcels).
  **Printed content sat 8px from the paper's edge:** the frame's own
  `td{padding:5px 8px!important}` (meant for the data tables) also hit the
  `.rpt-body-cell` that holds the whole report, beating its 18mm padding.
  `.rpt-frame td.rpt-body-cell` now sets `RPT_BODY_SIDE_MM` (12) per side;
  the letterhead row is unchanged (Jeff: content only).
  Guarded by `test/tests/121-deliverable-report-columns.test.js` (fails on the old code).
- **Partnering meetings (DEV, Nov 2026, Jeff).** PI scopes read "up to X
  partnering/construction meetings attended in person, the rest remotely".
  `DEL_GROUPS` → Government & Agency gained **Partnering Meetings (In-person)**
  (Fixed quantity, contracted = X, so past X it reads "+N over") and
  **Partnering Meetings (Remote)** (tracking only; usually no contracted
  quantity → a count, never a %). The deliverable form has no title field, so
  the TYPE is the label everywhere — which is why "Other" was the wrong home.
  Log each meeting as an Event too (Partnering / Progress meeting) for dates.
  Guarded by `test/tests/118-partnering-meeting-types.test.js`.

### Deliverables that run during Design or Construction (DEV, Nov 2026, Jeff)
PIN 23317 is in design now and goes to construction in April 2027. On LIVE the
Precon date is the pre-construction meeting, set a couple of weeks BEFORE the
Start date, and recurring items paced from it. **A design period exists only
when the Precon date falls AFTER the Start date** (`_projHasDesignPeriod`) —
Design = start → the day before precon, Construction = precon → end. No LIVE
project had one (checked 2026-11-28), so nothing existing changes.
- `sql/2026-11-28_deliverable_runs_during.sql`: `pi_deliverables.runs_during`
  ('design' | 'construction' | null = whole project; in `NULL_CLEARS_FIELDS`;
  gated by `window._delRunsCol`). Applied to DEV; paste on LIVE at release.
- `_delPeriod` / `_delPace` (next to `_delPastDue`): an item paces from the
  start of its period and isn't counted past its end; before it starts, Next
  due reads "Starts with construction". Whole-project items on a two-period
  project pace from the Start date; on any other project the old rule
  (precon, else start) holds whatever the tag.
- Only on a two-period project: the **Runs during** column (`_delRunsTagHTML`),
  two period bars above the stat tiles (`_delPeriodBarsHTML`; whole-project
  items count in the overall % only), and the choice in the deliverable dialog
  (`_delRunsFieldHTML`, redrawn when the dialog's project changes).
- **The Precon date is always shown and kept** in the project dialog (it was
  hidden and wiped unless the phase was Precon / Construction / Closeout).
- **Report at a glance** names every phase the period ran through, from
  `phaseHistory` (`_phasesInPeriod` / `_glancePhaseText`): "during the Design
  and Construction phases".
- Guarded by `test/tests/141-deliverable-periods.test.js` (fails on the old code).

### Deliverable templates are saved for the team (LIVE, Dec 2026, Jeff)
Seen in F12 on LIVE: every visit to Deliverables → Template library posted to
`/rest/v1/undefined` (404, "Could not find the table 'public.undefined'") —
the cache name `templates` had no Supabase table. So an edited / new / deleted
template was gone on reload, and `applyTpl` read the built-in `TEMPLATES`, so
Apply never used an edited one either.
- `sql/2026-12-01_deliverable_templates.sql`: `pi_deliverable_templates`
  (name, icon, sort_order, deliverables jsonb), staff-only (anon revoked; the
  restrictive rule copies the aal2 condition from `pi_projects`, so the same
  file is right on DEV and LIVE), seeded with the four built-ins only into an
  empty table. Applied to DEV and LIVE 2026-12-01 (LIVE verified: 4
  templates, RLS on, anon refused, aal2 rule); released to LIVE the same day. Does NOT touch `pi_deliverables`: Apply COPIES items, nothing
  links a deliverable back to a template.
- `getTpls()` = the stored rows (by `sort_order`), else the built-in
  `TEMPLATES` (shown, never written just by viewing); the first save writes
  all of them so none disappear. The editor works on a copy (`S.tplDraft`,
  `tplEdit` / `tplCancel` / `tplSave`, awaited) — it used to write on every
  field change, and a NEW template could get no rows (looked up as `'__new__'`).
- Apply's dialog and `applyTpl` use `getTpls()`.
- Guarded by `test/tests/142-deliverable-templates.test.js` (fails on the old code).

### NEPA classification, stage and phase untangled (LIVE 2026-12-01, Jeff)
Seen on LIVE: PIN 23317 had Phase "CatEx / CE" but NEPA Classification N/A, so
no CE checklist showed — the classification sat in a collapsed section. Three
overlaps removed (no LIVE project used the NEPA fields; 23317 was the only
"CatEx / CE" phase, set back to Design by Jeff):
- `NEPA_STAGES` (next to `saveProj`) is the one list: CE = Pre-NEPA / CE in
  progress / CE approved / Post-NEPA; EA and EIS keep their steps; **no "N/A"
  stage** (N/A is a classification). `_nepaStageValue` opens an old "CE" stage
  as "CE in progress" and an old CE post-NEPA stage as "CE approved /
  Post-NEPA"; anything else unlisted is offered as-is (`_nepaStageOptions`).
- `PROJECT_PHASES` dropped "CatEx / CE" (project dialog and commitment
  dialog); `_phaseOptions(cur)` still offers a project's old phase so a save
  never changes it silently.
- The NEPA / Compliance section is always open, with a hint that CE / EA / EIS
  adds that checklist to Deliverables.
- Portal `nepaBanner`: a post-NEPA stage without "construction" reads "NEPA
  cleared · Post-NEPA" (it said "Construction Phase" for a CE approved in design).
- **Classification N/A sets the checklist aside, never erases it** (Jeff,
  Dec 2026). `saveProj` used to empty `nepaChecklist` on N/A, so a mistaken
  N/A lost every tick and date. Now items with work on them (ticked, started,
  N/A) are kept with `parked:true`; `_nepaLive` skips parked items, so every
  count, report and panel ignores them; choosing CE / EA / EIS again restores
  them (parked flag removed) like any carried-over item.
- Guarded by `test/tests/143-nepa-stage-and-phase.test.js` (fails on the old code).

### NEPA checklist: compact panel, editable dates, In progress, N/A (DEV, Nov 2026, Jeff)
Designed with Jeff on the canvas mockup (Nov 22). `_nepaPanelHTML(proj)` (block
`// ── NEPA CHECKLIST` before `renderDelAll`) replaced the long grouped list on
Deliverables: groups down the left (ring + count), the chosen group's items on
the right, one line each (key, short label — click for the full text — date
chip, N/A); filters All / Open / In progress / Check dates; Mark all done… on a
chosen date; Group not applicable; Next open item. The panel redraws alone
(`_nepaRedraw`), so the page keeps its place. **No new columns** — every new
field lives in `pi_projects.nepa_checklist` (jsonb).
- **Done** = `checked`, `checkedDate`, `checkedBy` (completed by). Ticking
  fills today with `dateAuto:true` and opens "Completed on … by …"; the date is
  flagged ("· ticked", amber, the Check dates filter) until someone saves one.
  Dates are editable any time and never later than today. Old items carry no
  `dateAuto`, so they are NOT flagged (Jeff's choice).
- **In progress** = `startedDate`, `owner` (PI team initials), `startedBy`, only
  on the longer items in `NEPA_DURATION_KEYS` (Claude's reading of the CE / EA /
  EIS wording, agreed by Jeff as a start; adjust the list there). Chip "In
  progress · N days · OWNER", amber past `NEPA_LONG_DAYS` (30); a finished item
  shows "took N days". Unticking a started item returns it to In progress.
- **Not applicable** = `na`, per item or whole group. `_nepaLive(cl)` drops N/A
  items and is now used by EVERY checklist count (dashboard, project cards,
  Reports card, PI summary, NEPA report, PI report section, snapshot, AI facts).
  `saveProj` keeps checked, started and N/A items when the classification
  changes. Start dates and owners stay internal (no report prints them).
- The header bar shows the % done beside it (`.nepa-pct`), the same figure as
  the summary line; bar segments are done and in progress out of the items that
  apply (N/A left out, as in the %).
- Guarded by `test/tests/136-nepa-checklist-compact.test.js`.
