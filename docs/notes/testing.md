# Demo dataset and the link crawl

_Moved verbatim from CLAUDE.md on 2026-12-04. "Above"/"below" in these notes may point to a section now in another file — grep `docs/notes/` and `CLAUDE.md` for the heading._

### Demo dataset — `sql/2026-07-26_udot_conference_demo_seed.sql`
**REMOVED FROM LIVE (Oct 2026, Jeff's call).** The live database now holds real
projects only. `sql/fixes/2026-10-10_remove_demo_and_test_projects.sql` deleted
the three demo projects plus `1200 South Wastewater` (PIN 700, a staff test
project) and their 156 project-only contacts. **Never run the seed on live
again** — it belongs on the dev database once that exists. The tests still use
it (the harness's own Postgres), unaffected.

Three realistic Utah projects with ~63 stakeholders, ~586 interactions,
deliverables, events, issues, commitments, a comment period with 23 public
comments, portal links and grant-by-email rows:
- **SR-154 / UDOT Region 2** — EA, NEPA/Environmental phase
- **Logan City 400 North** — CE, construction phase
- **3600 West Corridor Widening (`25-3W-DESIGN`) / Weber County** — CE, **design
  phase**, added Aug 2026 for right-of-way testing. Design is when acquisition
  actually happens and neither other project covered it. **7 parcels**, shaped to
  exercise every case the module handles: two co-owners on one parcel, three
  heirs on an unprobated estate, one owner across two adjacent parcels, an LLC
  plus its manager, one parcel with **no owner identified**, one unsubdivided
  parcel located by **coordinates only**, and a spread of acquisition types and
  statuses. Its 7 property owners are **project-level (`is_master = false`)** —
  they belong to this acquisition, not the master registry. Counts are asserted
  in `test/tests/02-seed-and-migrations.test.js`, so a re-run has to reproduce
  them exactly.
Built for the UDOT conference demo.
- **Idempotent** — re-running purges its own prior output (matched on project
  number `25-154-001` / `25-LC-400N`) and rebuilds. Demo-only stakeholders are
  deleted only when they are not linked to any other project; their ids are
  captured BEFORE the link rows are deleted (that's what identifies them) and
  deleted AFTER (foreign key).
- **Recent interactions are dated relative to `date_trunc('week', current_date)`**,
  not to fixed calendar dates, so the engagement chart is always full whichever
  week the seed is run. Everything before 2026-01-31 uses fixed dates tied to
  real milestones. **Re-run it the week of any demo** — safe to run any number
  of times.
  - The relative block generates **45 weeks** but the INSERT filters out any
    week landing on or before the fixed-history end (`2026-01-31`). Surplus
    weeks are discarded on an early run and materialise on a later one, so the
    seam between the fixed and relative blocks never opens into a gap and never
    double-counts. Verified gapless for run dates through **early Dec 2026**;
    past that a hole appears in Feb 2026 and the generator needs a wider window
    (bump `range(45)` in the generator, or move the fixed-history cutoff).
  - **Re-running wipes anything created against these two projects** —
    `pi_reports` drafts, `pi_report_archive` rows (including `client_visible`
    shares), `pi_client_summaries` trends, and any stakeholder added to a demo
    project and not linked elsewhere. Do report-editor / share / publish-trend
    demo prep AFTER the final re-run. Portal tokens and grant emails are fixed
    literals in the file, so those survive re-runs and bookmarks keep working.
- All organizations are real Utah entities; all individuals are fictional and
  use non-routable `demo`/`@demo-…` email domains.
- Validated by running it against a local Postgres 16 with a schema derived
  from `SB_TO_INT`, then rendering the portal against the result headless.
- Project A is classified EA per spec but carries DEIS/FEIS-flavoured
  artifacts; a commented-out block at the bottom of the file converts it to a
  full EIS (and to the 45-day DEIS comment period) in one paste.

**Security note — the residual token gap described here was CLOSED in Oct
2026** (see "Portal token links scoped to the token actually held"). Original
note kept for history: **UPDATED Aug 2026, see the "Client portal data isolation"
section below.** This used to say token isolation was client-side and RLS was
blanket-permissive. That is now real, server-side, per-table RLS for both
portal access paths — see `sql/2026-08-31_portal_client_isolation.sql`. One
piece of the old note is still true and is NOT closed by that migration: a raw
REST call scoped to a project the caller never received a token for, but which
has SOME active portal link, still passes anon's RLS today (the policy checks
"this project has a link", not "the caller holds THIS project's specific
token" — Postgres RLS can't see a different table's query-string filter).
Closing that needs the caller's token checked on every request, e.g. via a
custom header PostgREST exposes to RLS as a GUC, which is documented as the
next step in that migration file rather than shipped, because it could not be
verified against the live Supabase project from the sandbox that built it.

## Link crawl (`test/tests/27-link-crawl.test.js`, Aug 2026)
Walks every view and exercises every link. Written because four bugs in one
session were the same shape — a control that rendered fine, threw nothing, and
quietly did the wrong thing. Two layers, because the click surface is lopsided
(~1,700 clickable elements, only ~51 distinct handlers, 1,218 of them the rows
of one list):
1. **Static, total coverage** — every `onclick` in every view is parsed and every
   function it names must exist. String literals are blanked first, or prose
   inside a toast (`showToast('API key saved (obfuscated)')`) reads as a call to
   a function named `saved`.
2. **Behavioural, sampled** — one element per (view, scope, handler) is clicked
   and must not throw, blank `#main`, or leave `S.view` invalid. Run **twice per
   view**: unscoped and scoped to a project, since several controls only exist
   when a project is selected.

Crawl-specific rules learned the hard way:
- **Identify the element by WHAT IT CALLS, never by index.** The first version
  recorded an index while planning and reused it after a click had changed
  `S.projectFilter`; the view re-rendered with different controls and the crawl
  silently clicked the wrong button — skipping the very handler a deliberately
  injected fault was meant to catch.
- **`window.open` must return a window-ish object, not `null`.** `openImportTool`
  treats `null` as "popup blocked" and falls back to same-tab navigation, which
  destroys the test context. Correct app behaviour turned into a fake bug.
- `blob:` URLs are the .docx/.xlsx downloads, not popups.
- Writes are stubbed and `confirm()` answers no, so a crawl cannot delete a demo
  record. The crawl tests wiring; what each handler DOES has its own test.
- **Verify it can fail.** Injecting a renamed handler and a throwing handler is
  the only way to know it works — the second injection is what exposed the index
  bug above.
