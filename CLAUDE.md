# Cirrus Cc (formerly Horizon COMPASS) — Claude Code Context

## What this app is
Single-file FHWA/NEPA public involvement (PI) compliance platform. All code lives in **`index.html`** (~24,700 lines). No build step. Deployed on **GitHub Pages** at `https://app.cirruscc.com/` (custom domain since Oct 2026; the old `putzke.github.io/pi-registry/` address forwards). Backend is **Supabase** (REST API, no Supabase JS client).

Other files: `mobile.html` (mobile companion), `importer.html` (bulk data import), `seed-sample-data.js` (seed script run from browser console).

## Where the detailed notes live — READ BEFORE WORKING ON AN AREA
This file holds only what every session needs. Each feature's history, design
decisions, gotchas and guarding tests were moved verbatim to `docs/notes/` on
2026-12-04. **Before changing code in an area, read its notes file** — most of
them record a bug that was fixed once and must not come back.
| Working on… | Read |
|---|---|
| Brand, logos, letterhead, the app.cirruscc.com domain | `docs/notes/brand-and-domain.md` |
| Dashboard cards, Projects view, client update briefing, PI team / PI Lead / "My projects", Team view, stakeholder groups, dialog backdrop, badge refresh, dialog tabs + footer order + status-chip palette (`_dlgTabs`, `_uiTabs`, `UI_TONE`) | `docs/notes/dashboard-projects-team.md` |
| Reports view, quick reports, report package, PI report editor + sections, Report at a glance, .docx export, letterhead logos, archive + snapshots, final PDF, status report, Claude AI calls / models | `docs/notes/reports.md` |
| Interactions, Quick log, follow-ups, Assign-to, next contacts / conversations, issues + issue picker, events, `toSB` partial saves, AI contact import | `docs/notes/interactions-followups-issues.md` |
| Deliverables (progress, past due, periods, templates) and the NEPA checklist / classification | `docs/notes/deliverables-nepa.md` |
| Parcels, ROW register + outreach, parcel import, Map view, Google Maps deprecations, polygon draw, UGRC reconcile / discovery, draw-area contacts | `docs/notes/parcels-row-map.md` |
| PI Close-Out (intake, document, AI highlights, comm-log, figures) | `docs/notes/closeout.md` |
| Client portal, portal links + token scoping, RLS isolation, `pi_staff`, password links, two-step sign-in, Client Portal Access, demo-free LIVE | `docs/notes/portal-and-security.md` |
| Project hotlines (Twilio receiver, inbox, dialpad, ring-through, recordings, LIVE go-live) | `docs/notes/hotline.md` |
| Outreach log, campaigns, link-preview function | `docs/notes/outreach-log.md` |
| `mobile.html`, `importer.html` | `docs/notes/mobile-and-importer.md` |
| Public comments, comment periods, hearing-notice timing | `docs/notes/public-comments.md` |
| Roadmap, pending work, competitors, Survey123, demo site, multi-tenant | `docs/notes/strategy-and-plans.md` |
| Demo seed, the link-crawl test | `docs/notes/testing.md` |

Notes cross-reference each other by section name ("see X above"); grep
`docs/notes/` and this file for the heading. When you finish work in an area,
**add the new note to that area's file, not here** — only rules every session
needs belong in CLAUDE.md. Brand rule in one line: the name is "Cirrus Cc",
never "CC"; "PI Registry" is retired.

## Architecture

### Data layer
- `DB.get('table')` / `DB.getActive('table')` — reads from `_syncCache[k]`
- `DB.set('table', arr)` — writes cache and triggers `DB._sync()` to push to Supabase
- `_syncCache` is populated at startup via `loadAllData()`
- `SB_TABLES` maps internal names → Supabase table names
- `SB_TO_INT` maps Supabase column names → internal field names (used in `fromSB()`)
- `toSB(table, obj)` / `fromSB(table, row)` — serialization helpers
- `sbGet()`, `sbAdd()`, `sbUpdate()`, `sbDelete()` — Supabase REST helpers
- `DATE_FIELDS` Set — columns that must be `null` (not `''`) when empty
- `TEXT_PK_TABLES` — tables using app-generated text PKs (most use Supabase integer auto-increment)
- **Important**: `pi_projects` and `pi_stakeholders` use `GENERATED ALWAYS AS IDENTITY` integer PKs. Never pre-assign text IDs for these.
- **`OCC_TABLES`** Set (`stakeholders`, `interactions`, `issues`) — optimistic-concurrency
  guard for ordinary modal edits. `sbUpdate(table,id,obj,baseTs)` takes a 4th arg
  (the pre-edit `updated_at`); `DB._sync` passes `oldMap[item.id].updatedAt`. For OCC
  tables the PATCH is conditional (`&updated_at=eq.<baseTs>`, `return=representation`)
  — 0 rows back = a concurrent edit → `_occResolveConflict()` (self-write guard →
  silent force; else `confirm()` overwrite-vs-discard). `updated_at`/`updated_by` are
  read into the cache via a `fromSB` special-case (deliberately NOT in `SB_TO_INT`, or
  `toSB` would echo the stale baseline). Migration: `sql/2026-07-24_app_wide_occ.sql`.
  The PI report editor has its own richer OCC (presence + heartbeat, `_rptEdit`); this
  is the lightweight save-time version for everything else. To extend OCC to another
  table: add it to `OCC_TABLES`, add `updated_at`/`updated_by` columns via migration.
  **Fetch-fresh-on-open:** `_syncCache` is loaded once at startup and NOT auto-refreshed,
  so the three OCC edit modals (`openEditIntModal`, `openStakeModal`, `openIssueModal`)
  `await _occRefreshRow(table,id)` before populating — pulls the latest row from Supabase
  into the cache so a concurrent user's saved change shows immediately (no hard-refresh)
  and the OCC baseline is accurate-at-open. There is NO live presence warning on these
  modals (unlike the report editor) — that's by design, not a bug.
- **A failed READ must never look like an empty table (Aug 2026).**
  `sbGet(table, opts)` — pass `{strict:true}` and a non-404 error THROWS instead
  of returning `[]`. Returning `[]` for a 401 or a 500 makes a broken fetch
  indistinguishable from a table with no rows, and any caller that assigns the
  result into `_syncCache` then ERASES good data.
  That is exactly what happened: one background refresh got a 4xx (an expired
  token is the usual cause), `_refreshData` assigned `[]` over the stakeholder
  cache, and the app emptied in place — Master List badge 0, and every name in
  the PI report's interaction table resolving to "Anonymous" because the lookup
  had nothing left to find. The rows were in the database throughout.
  `_refreshData`'s comment had always claimed the cache was left alone on
  failure; that was only ever true for a thrown NETWORK error.
  `_refreshData` now uses strict, keeps the last good copy and warns once a
  minute (`_refreshFailed`). `loadAllData` stays tolerant — one unreachable
  table must not lock the app — but names what failed in a toast rather than
  showing a silent blank. A **404 is still an empty result**, not a failure: it
  means the table has not been created yet. Guarded by
  `test/tests/29-refresh-failure.test.js`.
- **Live data refresh** (`_bgRefreshTick`, near `loadAllData`) — `_syncCache` is
  loaded once at startup, so this keeps a DWELLED-on list view from going stale.
  **A refresh that overlapped a local save discards its result (Nov 2026):**
  `_refreshData` notes when it started and, if `_writesInFlight` or
  `_lastLocalWriteAt` shows a save happened meanwhile, keeps the cache — the
  fetched copy is older than the save. Before, a refresh begun by `setView`
  that landed after "Save & log next contact" wiped the call-back from the
  issue on screen until the next refresh. Found while chasing test 88's flake,
  which was separate: the Issues view fills `#issues-detail-pane` on the next
  animation frame (`renderIssuesPanel` in `requestAnimationFrame`), so a test
  reading it right after a save must wait for the frame, not read once.
  Guarded by `test/tests/119-refresh-vs-local-save.test.js`.
  Refetches only the current view's tables (`_viewTables(S.view)`) and re-renders
  ONLY if the data actually changed. Triggers: on nav (`setView`), on tab re-focus
  (`visibilitychange`), and a 60s interval. Stands down (`_bgRefreshOK`) when a
  refresh would disrupt: tab hidden, `_rptEdit` active, a modal open, an input
  focused, or a local write in flight / just made (`_writesInFlight`,
  `_lastLocalWriteAt` — both set in `_sbWrite`). Replaces arrays, so no memory
  growth. Views not in `_viewTables` (settings, map, reports) don't auto-refresh.

### State
```javascript
const S = {
  view: 'dashboard',       // current nav view
  projectFilter: null,     // active project ID (string)
  rptTab: 'reports',       // reports sub-tab: 'reports' | 'pi-editor' | 'archive'
  stakeTab: 'info',
  skView: 'list',
  // ... other UI state
};
```

### Supabase tables
```
pi_projects, pi_stakeholders, pi_project_stakeholders,
pi_interactions, pi_deliverables, pi_meetings,
pi_issues, pi_issue_interactions, pi_commitments,
pi_groups, pi_group_members, pi_dismissed_pairs,
pi_comment_periods, pi_public_comments,
pi_tribal_consultations,
pi_reports,         -- PI report drafts (one per project)
pi_report_archive   -- exported report snapshots (up to 50 per project)
```

### Project scoping per view
`S.projectFilter` is the **single** shared scope, written by the project select
on **interactions, followups, deliverables, reports, meetings, commitments,
parcels, issues and comments**. `master` is the cross-project list by definition
and is deliberately never scoped.

**Issues and Comments used to keep their own** (`S.issViewProj`, `S.cmtProj`),
and `setView()` cleared both on every navigation — so scoping Interactions to a
project and clicking Issues landed on "All projects". Comments was subtler: it
read `S.cmtProj || S.projectFilter`, so it filtered correctly while its select
still displayed "All projects", which is worse than not filtering because it
tells you you are seeing everything. Both keys are **removed**, not bypassed —
a leftover reference would silently reintroduce the split. Guarded by
`test/tests/28-project-scope.test.js`, which walks every scoped view and asserts
the select SHOWS the project, not just that the list is filtered.

The Comments "Clear" button no longer clears the project: the scope is shared
now, so clearing it there would unscope the whole app. If you add a list view,
give it a selector and wire it to `S.projectFilter` — nothing else.

### Navigation views
`dashboard | projects | master | stakeholders | interactions | followups | hotline | outreach | commitments | comments | tribal | deliverables | meetings | issues | map | team | reports | settings`

### Key functions (search `function <name>(` — line numbers drift with every edit, so none are kept here)
- `render()` — main dispatch
- `renderDash()`
- `renderMaster()` — stakeholder master list
- `renderStakeholders()`
- `renderInteractions()`
- `renderReports()` — Reports view with 3-tab layout (Quick Reports / PI Report Editor / Archive)
- `openPIReport()` — replaces main area with split-pane PI report editor
- `exportPIDocx()` — async, exports the Word file. Does NOT archive —
  archiving is deliberate, via "Save to archive" (`manualArchiveReport()`).
- `renderMeetings()`
- `renderTribal()`
- `renderComments()`
- `renderSettings()`

## Important conventions
- **No `fmtDate()`** — use `fmt(d)`
- **No build step** — edit `index.html` directly, syntax-check with:
  ```bash
  node -e "const fs=require('fs'),html=fs.readFileSync('index.html','utf8');const s=[];let m,r=/<script>([\s\S]*?)<\/script>/g;while((m=r.exec(html)))s.push(m[1]);try{new Function(s.join('\n'));console.log('OK');}catch(e){console.log('ERROR:',e.message);}"
  ```
- After every edit, run the syntax check before committing
- **Small fixes go straight to live; bigger changes wait (Jeff's rule, Oct 2026).**
  Jeff is the only developer — commit and push without asking. `develop` →
  dev.cirruscc.com; `main` → the live app. See "How we work" under Dev and live.
- **Text size and contrast (Dec 2026, WCAG 2.1 AA).** Every UI font size is
  written `font-size:calc(Npx*var(--fs,1))`, never a bare `Npx` — the Large
  text switch (Settings → Your account; a button on mobile and in the
  importer; `localStorage cc_text_size`) sets `--fs`. Smallest UI text is
  12px. Text colours on the dark desktop use the text-safe tokens
  (`--red-tx`, `--green-tx`, `--sky-lt`), never `var(--red)`/`var(--green)`,
  which are fills. Client documents (reports, print, PDF, the portal) are
  exempt. `test/tests/147-contrast.test.js` runs axe-core on every view at
  both sizes and must find nothing. Details: `docs/notes/brand-and-domain.md`.
- **Shared lists live in 4 places — update all together.** `index.html`,
  `mobile.html`, and `importer.html` are standalone; none imports the others,
  so any list a user picks from is duplicated — and the importer's embedded
  `.xlsx` template is a fourth copy. **`test/tests/06-shared-lists.test.js` now
  enforces this mechanically** (it decodes the base64 `.xlsx` and diffs every
  dropdown against `index.html`), so run `node test/run.js` after touching a
  list rather than relying on remembering. It caught the `.xlsx` offering
  `Letter`/`Text` channels the app never had while omitting `Public event`, and
  a missing `In-person` direction. Known duplicated lists:
  - **Stakeholder types** — canonical `STAKE_TYPES` in `index.html` (13: Business,
    Elected Official, Agency, Community Group, Contractor, Engineering, Media,
    Property Owner, Resident, Tribal, Utility, Non-profit, Other). Mirrored in
    mobile's `#add-type` dropdown, importer's `normalizeType()` + the `.xlsx`
    template's StakeholderType data-validation dropdown + its Legend sheet.
  - **Distribution groups** — `DIST_GROUPS` in `index.html` (Project team, Agency
    contacts, Media, Other). Importer normalizes to it (`normalizeDistributionGroups`)
    + `.xlsx` dropdown. Report filtering matches these strings exactly.
  - **Interaction channels + direction** — the `f-ic` / `f-idr` selects in
    `index.html` are canonical; mirrored in the `.xlsx` template (sheet3).
  - **Parcel status + acquisition type** — `PARCEL_STATUSES` in `index.html` is
    canonical (6 values); mirrored as `PARCEL_STATUSES_IMP` / `PARCEL_ACQ_IMP`
    in the importer and as the two dropdowns on the `.xlsx` **Parcel Import**
    sheet. A template offering a status the importer would reject does not
    error — `parcNormalizePick` silently falls back to "Not started" on every
    row that used it.
  - Editing the `.xlsx` template = decode the base64 in `downloadTemplate()`
    (importer), edit the sheet XML, re-zip, re-base64. Verify all sheets survive
    — the test asserts the entry count (**20**) precisely because a bad re-zip
    silently drops sheets. Sheets: How to Use, Stakeholder Import, Interaction
    Import, **Parcel Import** (sheet5, added Aug 2026), Legend & Defaults.
    Adding a sheet means four parts, not one: the sheet XML, `xl/workbook.xml`,
    `xl/_rels/workbook.xml.rels` and `[Content_Types].xml`. Validate the result
    with **openpyxl** — LibreOffice is broken in this container and rejects even
    a textbook-minimal .xlsx.
  - **All three importer tabs offer the same download.** The Parcels tab shipped
    without one (Aug 2026) — the wizard was complete and the workbook had no
    parcel sheet to point at, so the tab looked half-built next to the other
    two. `test/tests/06-shared-lists.test.js` now asserts the Parcels pane calls
    `downloadTemplate()`, that every header on the Parcel Import sheet
    auto-maps to a real field in `PARC_AUTO_MAP` (otherwise the template hands
    the user columns the wizard leaves on "— ignore —"), and that the sheet's
    two dropdowns match the app.
  - `normalizeType()` in the importer matches an exact canonical type first,
    then keyword rules, then falls back to `Other`. It used to return the raw
    input unchanged, which let `Nonprofit` or `Contracting` into the database as
    stakeholder types nothing could filter on.

## CSP (the `<meta http-equiv="Content-Security-Policy">` near the top)
```
connect-src https://ncfbblhlsiglxkoiounv.supabase.co https://maps.googleapis.com https://places.googleapis.com https://api.anthropic.com https://cdnjs.cloudflare.com https://services1.arcgis.com;
```
(`services1.arcgis.com` added Aug 2026 for UGRC parcel reconciliation — see the
Polygon Phase 2a section in `docs/notes/parcels-row-map.md`.)

### GRANT BOTH ROLES — every migration, every time
A table a migration creates starts with NO grants (only dashboard-created tables
get them automatically), and Supabase runs requests as one of two roles
depending on which app is asking:
- **`anon`** — `client-portal.html`, genuinely unauthenticated.
- **`authenticated`** — `index.html` and `mobile.html`. They sign in through
  Supabase auth, and `getAuthHeaders()` sends the user's access token instead of
  `SUPA_KEY` once a session exists.

So a new table needs `grant … to anon, authenticated;` **and** a policy naming
both roles. Miss one and the app using that role reads an empty table, silently
in both directions: RLS with no matching policy returns zero rows rather than an
error, and `sbGet()` turns even a hard 403 into `[]`. The view then renders
"nothing here yet" over a table full of data.

It has happened twice, once each way. `pi_client_summaries` shipped without
`anon` (`sql/2026-07-06_client_summaries_grant_fix.sql`). `pi_parcels` shipped
without `authenticated` — the rows were in the database and the portal displayed
them while the desktop Parcels view was blank
(`sql/2026-08-09_parcels_grant_fix.sql`). The second was written by someone
reading the first as a warning about `anon` specifically rather than about the
pair.

**Now enforced** by `test/tests/17-grants.test.js`, which parses every file in
`sql/` and holds each table a migration CREATES to the rule. It is static
because it has to be: the live database hides the mistake behind dashboard
grants, and the harness creates everything as `postgres`. Deliberate
asymmetries live in that file's `ALLOWED` map with the reason — `pi_portal_links`
(anon read-only, or anyone holding one link could mint others) and
`pi_client_access` (read-only to both; grants are pasted in by an admin so a
client cannot self-grant). `test/schema.sql` now creates both roles, so
migration grants actually apply in the harness — before that every one of them
failed and `run.js` swallowed the error, which is why nothing caught this.

## Product scope — applies to every change
Full competitive context: `docs/notes/strategy-and-plans.md`.

### THE CORE DISTINCTION

PublicInput  = built for the AGENCY to manage public input at scale
Granicus     = built for the AGENCY to talk to residents
Simply Stakeholders = general stakeholder relationship management

Cirrus Cc = built for the PI CONSULTANT's internal workflow +
                  FHWA/NEPA compliance documentation +
                  live reporting back to the PI consultant's CLIENT

Nobody builds that third leg. That is the moat. Never drift from it.

---

### SCOPE BOUNDARIES — NEVER CROSS THESE (locked)

- NO mass public engagement tools (surveys, SMS blasts, social monitoring)
- NO resident-facing input portals
- NO survey engine — ingestion BRIDGE only (pull from ArcGIS Survey123)
- NO AI auto-generation of interaction records — interactions are compliance
  claims, must be entered deliberately by the PI professional
- Mobile = logging tool only, NOT an import tool
- AI import = contacts only, desktop only, bulk-add grid only

---

### WHEN SUGGESTING OR BUILDING NEW FEATURES — ASK THESE QUESTIONS:

1. Does this strengthen the PI consultant's internal workflow OR the
   client portal transparency layer? → Good, build it
2. Does this compete on public engagement scale with PublicInput/Granicus?
   → Stop, do not build it
3. Does this only solve a Sunrise-specific workflow problem, or is it a
   pain point shared across PI consulting firms generally?
   → If Sunrise-only, flag it to Jeff before building
4. Does this require interactions to be auto-generated by AI without
   deliberate PI professional review? → Stop, never auto-generate
5. Does this add friction to the client portal login or client experience?
   → Redesign, frictionless client access is non-negotiable

---

## Test harness schema fidelity (Aug 2026)
`test/schema-columns.txt` carries **column TYPES**, not just names, and
`build-schema.js` reads them instead of guessing from the column name. That
guess is what let `pi_meetings.attendee_ids` through: production had it as
`text` while the name said `jsonb`, so the app's JSON array was accepted in the
harness and rejected with a 400 in the field, losing every attendee list a user
ticked (fixed by `sql/2026-08-14_meetings_attendee_ids_jsonb.sql`).

The dump settled several more the old inference had wrong:
- **`project_id` is MIXED** — `bigint` on `pi_client_access`,
  `pi_client_summaries`, `pi_commitments`, `pi_groups`, `pi_portal_links`,
  `pi_reports`, `pi_report_archive`; `text` everywhere else.
- **`stakeholder_id` is MIXED** — `bigint` on `pi_commitments`,
  `pi_group_members`; `text` on `pi_interactions`, `pi_project_stakeholders`,
  `pi_parcel_owners`.
- `meeting_id`, `interaction_id`, `linked_stakeholder_id` are **text**.
- `report_num`, `annual_report_year`, `milestone_start`, `milestone_end` are
  **text**, not numbers or dates.

Consequences to remember: any SQL that unions or compares `project_id` across
tables must cast (`::text`), and `pi_issue_interactions` has **no `created_at`**
— the stale mapping was removed from `index.html`.

Refresh the file with the query in `build-schema.js`'s header comment, then
`node test/lib/build-schema.js`. `test/tests/01-schema-drift.test.js` asserts
every column declares a type, that the built schema matches, and spot-checks the
nine that were previously guessed wrong.


## Supabase project
- URL: `https://ncfbblhlsiglxkoiounv.supabase.co`
- Anon keys for both projects live in the ENVIRONMENT block of each app (`CC_SUPA`)
- Tables use Row Level Security (anon key has read/write via policy)

## Dev and live (Oct 2026)
| | Live | Dev |
|---|---|---|
| Address | app.cirruscc.com (GitHub Pages, `main`) | dev.cirruscc.com + `*.cirruscc-dev.pages.dev` previews (Cloudflare Pages, `develop`) |
| Supabase | `cirruscc-live` · `ncfbblhlsiglxkoiounv` | `cirruscc-dev` · `oxbonrnilvadszgfctfl` (same org, us-west-1) |
| Data | real projects only | demo seed only — never a copy of live rows |
- **The switch is ONE block, byte-identical in all four apps** —
  `// ── ENVIRONMENT (begin)` … `(end)`: `CC_ENV`, `CC_SUPA {url,key}`,
  `CC_BASE` (where share links / sign-in redirects point), `CC_LIVE_BASE`, and
  an amber "DEV" tab on every dev page. **Only `app.cirruscc.com` and
  `putzke.github.io` are live; EVERY other hostname is dev** (previews, files,
  localhost, look-alikes) — an unfamiliar address can never touch real data.
  `SUPA_URL`/`SUPA_KEY`/`APP_BASE_URL` read from it. CSP `connect-src` lists
  both projects. The harness opens files, so tests run as dev.
  Guarded by `test/tests/81-dev-live-switch.test.js` (hostname table, key↔project
  match, identical copies; verified to fail with a loosened rule).
- **Database changes go to dev first**, then to live at release. Sign-ins are
  separate per database (and browser storage is per address).
- **Reset dev** (`putzke/cirruscc-backups` → Actions → Reset dev, type
  `RESET DEV`): wipes dev and rebuilds it from live's STRUCTURE (pg_dump
  --schema-only — never live rows), copies `pi_staff` + `pi_team_members`, loads
  the demo seed from `develop`, recreates the report-files bucket and its
  storage rules, then FAILS unless every column and every table/function
  permission matches live. (New dev tables inherit Supabase's "expose new
  tables" grants; the script revokes the API roles' rights and re-applies
  live's, because pg_dump records grants, not removals.) Refuses unless
  `DEV_DB_URL` is the dev project. Dev auth users survive resets. A migration
  not yet on live is wiped by a reset — re-apply it to dev afterwards.
- **CI:** `.github/workflows/tests.yml` runs the full `test/run.js` suite on
  every push to `develop`, `main` and `claude/**` (Postgres 16 + Playwright
  Chromium on the runner; `test/lib/app.js` uses `/opt/pw-browsers/chromium`
  only where it exists). **A red run on `develop` means: do not release.**

### How we work (agreed with Jeff, Oct 2026)
- **Bug reports come in a session** — where (live/dev + screen), the clicks,
  expected vs. actual, a screenshot, urgent or normal. NOT as GitHub Issues on
  this repo: it is public and a screenshot can carry a stakeholder's name.
- **Small vs. big — decide by this table, never by feel; unsure = big.**
  SMALL (straight to live): fixes something plainly broken, screens and steps
  unchanged for staff, NO database change. BIG (dev first, waits for Jeff's
  "release"): new features; a changed screen or workflow; ANY database change;
  anything changing what clients see in the portal or reports.
- **Fix loop:** look at live READ-ONLY via the Supabase connector → reproduce
  in the harness → a test that fails for the bug → fix → full suite green.
  SMALL: push the same commit to `develop` AND `main`. If `develop` carries
  unreleased big work, branch the fix from `main`, push it to `main`, then
  merge `main` back into `develop` — never let unreleased work ride out on a
  hotfix. BIG: `develop` only; tell Jeff what to click on dev.cirruscc.com;
  release = `git push origin develop:main` on his word.
- **Every finished piece of work ends with a status block**, in plain words:
  **Live:** what changed for staff (or "nothing") · **Dev only (waiting for
  release):** what to try and where · **Needs you:** SQL to paste / a check /
  nothing.
- **Live data repairs:** write the SQL (into `sql/fixes/`) for Jeff to paste in
  the live SQL Editor — the connector times out on writes, and a human check on
  anything that changes real data is the point. Confirm counts before/after.
- **Releases:** fixes whenever Jeff approves; larger changes bundled roughly
  weekly so staff aren't surprised mid-task. Each release with a database
  change lists the live SQL to paste, in order, BEFORE the code push.
- **Coach dev vs. live in every instruction.** Jeff and staff work on LIVE.
  Every step given to Jeff names where it happens — "on LIVE
  (app.cirruscc.com / the pi-registry Supabase project)" or "on DEV
  (dev.cirruscc.com / cirruscc-dev)". New features are tried on DEV; real
  work, staff set-up (two-step sign-in, team list) and client access on LIVE.
- **The connector writes to DEV fine** (only live writes time out), so dev
  migrations are applied directly; live SQL still goes to Jeff to paste.
- **Supabase advisor warnings that are deliberate** — leave them:
  "SECURITY DEFINER function executable by anon/authenticated" on
  `pi_is_staff`, `pi_is_portal_client`, `pi_portal_project_ids`,
  `pi_resolve_portal_token`, `pi_portal_contact`. RLS policies call the first
  three as the requesting role (revoking EXECUTE would break every policy),
  and the portal calls the last two by RPC. Each only answers about the caller
  or the token the caller holds.

## Outside services (keep this list current — Oct 2026)
| Service | Role | Down = |
|---|---|---|
| GitHub (putzke) | repos `pi-registry` (public), `cirruscc-backups` (private), `cirruscc-website`; CI + nightly backup | can't ship; backups pause |
| GitHub Pages | app.cirruscc.com, www.cirruscc.com | live app + site offline |
| Supabase (org "Sunrise Engineering PI", Pro) | `cirruscc-live` / `cirruscc-dev`: DB, auth, storage | live app dead |
| Cloudflare Pages | dev.cirruscc.com (`cirruscc-dev`) | dev only |
| Wix | registrar + DNS for cirruscc.com | every cirruscc.com address |
| Resend | client sign-in email (SMTP for Supabase LIVE) | client OTP links |
| ImprovMX | support@ and info@cirruscc.com → Jeff's work inbox (info@ alias added by Jeff in ImprovMX, 2026-10-12) | support/info mail |
| Twilio | project hotlines, LIVE since 2026-12-01: (801) 683-1089 → LIVE, (385) 340-1460 → DEV; voicemail + transcript, call-back, dialpad. Jeff's own account (Business Profile approved) | every hotline |
| Google Cloud | Maps/Places key (map, autocomplete, geocode) | map features |
| Anthropic | Claude API, per-user key in Settings | AI drafting |
No account: Microsoft Authenticator (staff phones), UGRC ArcGIS parcels,
jsDelivr / cdnjs / Google Fonts. Secrets only Jeff holds: backup passphrase,
DB passwords (live ≠ dev), Resend key (in Supabase SMTP), Twilio Auth Token
(in the hotline function's secrets), account logins.
Add a row whenever a new service is introduced — and to the Service Map
artifact (claude.ai/artifact/75xfp4KspXPBCKiSwipf5P).

## Backups (Oct 2026)
- **Supabase Pro** (upgraded 2026-10-10): daily backups kept 7 days, restored
  from the dashboard (Database → Backups). First thing to reach for.
- **Off-site nightly copy — `putzke/cirruscc-backups` (PRIVATE repo).** A GitHub
  Action at 09:17 UTC dumps `public` (schema, data, policies, grants),
  `auth.users`/`identities`/`mfa_factors` and `storage.buckets`/`objects` rows,
  downloads every `report-files` object, encrypts all of it with
  `BACKUP_PASSPHRASE` (gpg AES256), then **restores it into a scratch
  Postgres 17 and fails unless every public table's row count and every file
  match** — each night's backup is proven restorable. Kept 35 days as an
  Actions artifact. Secrets: `SUPABASE_DB_URL` (session pooler, port 5432 —
  GitHub runners are IPv4-only, the direct host is IPv6),
  `SUPABASE_SERVICE_ROLE_KEY`, `BACKUP_PASSPHRASE` (Jeff holds it; without it
  no backup opens). First live run 2026-10-10: 26 tables, 7 files, 3.9 MB.
- **Never put backup tooling or output in THIS repo** — it is public, and so
  are its Actions logs and artifacts.
- A failed night emails the repo owner. A table added to `public` is picked
  up automatically; a new Storage bucket is NOT (the script reads
  `report-files` only) — add it to `backup.sh` there.
