# Dashboard, Projects view, PI team, Team view, groups, dialogs

_Moved verbatim from CLAUDE.md on 2026-12-04. "Above"/"below" in these notes may point to a section now in another file — grep `docs/notes/` and `CLAUDE.md` for the heading._

### Sidebar
Brand, then the Views nav box, then the footer. The **Active / On-Hold Projects
list was removed (Aug 2026)** — it was redundant with the project select five
views already carry in their topbar (`S.projectFilter` is the same state either
way), it grew unbounded as projects accumulated, and it truncated every name.
`buildProjList()` and the `.proj-btn`/`.proj-box`/`.proj-scroll` styles went with
it. `filterByProject()` stays — it is still called from project cards, the map,
and several views. "Import stakeholders" now sits in the nav box beside Settings.
The freed height is deliberately left to the nav box (`overflow-y:auto`) so the
Views list has room to grow.

### The dashboard project card is IDENTITY + EXCEPTIONS (Aug 2026)
`projCard()` (dashboard only — the Projects view builds its own cards) used to
carry a sentiment-mix bar, a NEPA checklist bar, and a row of contacts /
champions / opponents / interactions. **Every one of those is also on the
Projects view card**, which is where you go to compare projects. On the
dashboard they were duplicated detail costing four rows of vertical height per
card, and the dashboard is the one screen where height is the scarce resource.

What stays is what a dashboard is for: **how long since the client got a
report** and whether a client update is due — things going stale, which no
other screen surfaces at a glance. Card height 171px → 109px.

**"Last report: <date>" replaced "✦ Portal: <date>" (Oct 2026).** The old
chip counted only published AI Project Status Reports, so it was blank on
every project reported by shared PI report PDFs (live: 3600 West and SR-201,
4 and 2 shared PDFs, no chip) and showed only the demo seed's July dates.
`_lastClientReport(projId)` (next to `TEAM_STALE_DAYS`) = the newest of a
shared PI report (`archivedAt` — when it was issued; a later PDF
replacement must not move it — unshared ones never count) or a published status report; amber at `LAST_REPORT_STALE_DAYS` (30);
an active project with neither reads "No report shared yet". The Team view's
"No report 30+ days" column uses the same helper. Dashboard and Team refresh
`report_archive` + `client_summaries`. Guarded by
`test/tests/18-portal-chip.test.js`.

The footer row is omitted entirely when a project has neither, rather than
rendering an empty bordered strip. `fuTag` lost its `margin-left:auto` (it is
now the first chip, not the last) and the portal chip keeps its own, so the two
sit at opposite ends. The `psSt` / `champ` / `opp` / `ints2` scans went with the
markup — they ran per card on every render for numbers nothing displayed.

**The follow-up tag is gone (DEV, Nov 2026, Jeff).** "N overdue / open
follow-ups" (and its link, `_dashOpenFollowups`) crowded "Last report" and
"· client update due" into wrapping, so the card now carries the report chips
only. Follow-ups stay on the dashboard's stat cards and the Follow-ups view.
Guarded by `test/tests/131-dashboard-overdue-link.test.js` (asserts no tag).

### Client update briefing + the Projects card cleanup (DEV, Nov 2026, Jeff)
A short, staff-approved note at the top of the client portal Overview: what is
new since the last PI report the client received. Designed with Jeff from
mockups (Nov 21). `sql/2026-11-21_client_update_briefing.sql` adds
`pi_client_summaries.kind` ('status' = Project Status Report, every older row;
'update' = a published client update; 'kept' = "Keep the current one") and
`since_date`. Applied to DEV; **paste on LIVE before the code release**.
- **One rule for "Update due"** (`_cuState`, next to `revokePortalLink`):
  never within `CU_QUIET_DAYS` (7) of the last shared report / published update
  / keep; after that due on something significant (issue raised or resolved,
  commitment fulfilled or newly past due, event held, `CU_CONTACTS_SIGNIFICANT`
  (5)+ new public contacts); after `CU_ANY_DAYS` (21) due on anything; never
  with nothing new; Active projects only. Counts external + anonymous contacts
  only (`_intIsExternal`).
- **Review dialog** `openClientUpdate(projId)` — from the card's amber
  "Update due · N changes" (or green "Update current"), More → Review client
  update, the dashboard card's "· client update due", and Reports → Archive
  ("Client update…"). Left: counted facts since the last shared report
  (`_cuCounts`, `_cuFactLines`) + Coming up (`_cuComing`, 30 days). Right: the
  draft, made automatically on open when a key is saved (`cuDraft` →
  `_claudeNarrative(_claudeSectionSystemPrompt(), _cuRequest(...))`: ~150
  words, max 170, 2–3 paragraphs, counts authoritative, people by type via
  `_coWho`, never a name), editable; Preview as client (`_cuCardHTML`); Keep
  the current one (`cuKeep`, a 'kept' row); Publish (`cuPublish`, an 'update'
  row). The AI never publishes; opening the portal never calls the AI.
- **Portal** (`client-portal.html`): `_fetchSummaries` asks for `kind,
  since_date` and falls back to the old column list if the migration hasn't
  run. `clientUpdateCard()` replaces the "Latest PI report" strip on the
  Overview (it carries the latest report and its buttons); a report shared
  AFTER the update supersedes it. Project PI Reports shows status rows only.
  `_lastClientReport` and the archive's trend line count status rows only.
- **Projects view card cleanup:** stats line without champ./opp.; one Client
  strip (`_cuStripHTML`: "Client portal link on/No client portal link", last
  report date, the update button); one row Contacts · Interactions · Follow-ups
  · Deliverables · Edit · **More ▾** (highlighted, count badge) →
  `toggleProjMore`: two columns, Project tools (Map, Groups, Matrix, Export ·
  last date) | Client (Review client update, Copy / Turn off client portal link,
  or Create one). The old "✓ Active" / ✕ portal buttons and the export badge
  are gone from the card. `_portalLinks` (filled by `updatePortalButtons`) feeds
  the menu. **"Client portal link"** wording everywhere the app said "portal
  link" (Revoke → Turn off).
- The update text fills the card's width (`.cu-body` has no `max-width`; a
  72ch cap left half the card empty on a wide screen — Jeff, Nov 2026).
- Guarded by `test/tests/134-client-update-briefing.test.js` (fails on the old
  code); tests 70 and 73 now read the export date from More and find cards by
  Edit.

### Flags that updated only after a refresh (Oct 2026)
Reported live: exporting 1200 South Wastewater (PIN 700) left its card without
"Exported today" until a reload. `exportProject` / `exportPortfolio` wrote
`lastExported` to the cache and never redrew; both now call `render()`.
**A sweep of both apps** (every function that writes data, checked for a
redraw) found two shapes:
- **No redraw at all:** only the two exports. Everything else redraws, often
  through a helper (`_renderGroupsManager`, `selectIntStake`,
  `runIntegrityScan`, `openCloseoutIntake`, `_emailRerender`, `setView`).
- **Partial redraw, stale sidebar counts:** ~20 saves redraw just their own
  view (`saveIssue`/`deleteIssue`, `saveMeeting`/`delMeeting`,
  `saveComment`/`delComment`, `attachOwner`/`detachOwner`, bulk contact
  edits, unlinks, `_mvImportUntracked`…), but only `render()` refreshed the
  badges. Fixed centrally, not per call site: `_scheduleBadges()` (next to
  `_sbWrite`) runs `refreshBadges()` on the next tick after every `DB.set`,
  again when its sync settles, and after every `_sbWrite` — so a new save
  path is covered without remembering. A burst of writes costs one refresh.
- Mobile was clean: every save redraws its screen, and its two counts
  (`updateFUBadges`/`updateIssBadges`) run on every `showScreen`.
- Guarded by `test/tests/70-stale-flags.test.js` (7 checks; verified to fail
  on the old code).

### PI team list + project PI Lead + "My projects" (Oct 2026)
`sql/2026-10-09_team_and_project_lead.sql` — **must be pasted in the SQL Editor**;
until it runs the app works as before (the team list reads empty; `toSB` leaves
`lead`/`lead_history` out, gated on `window._leadCols`, which `fromSB` sets the
first time a fetched project row carries a `lead` key — so a save never 400s).
- **`pi_team_members`** — people, NOT logins (`pi_staff` is still the login
  list): name, initials (unique, case-insensitive), title, phone, optional
  email, active. Staff-only (closeouts pattern + `pi_staff_or_client`). A new
  hire goes on before they have an email. Deactivate, never delete — initials
  stay in logs and histories. Settings → **PI team** (`renderTeamCard`,
  `openTeamMemberModal`, `saveTeamMember`); "Initials in the logs with nobody on
  the list" offers one-click adds. **No staff names in the repo** (public).
- **Initials are the key**, as for `loggedBy`/`followUpAssignedTo`.
  `pi_projects.lead` = initials; `lead_history` = `[{from,to,date,by}]`
  (phase-history shape), appended by `saveProj` on change (a first lead on an
  existing project is recorded from `''`; a new project's starting lead is not).
  Changing a member's initials re-keys `lead` and history entries, passing the
  whole project record to `sbUpdate` (written while `toSB` still nulled omitted
  dates — see "Partial saves erased dates" below; harmless now).
- `_myInitials()` = the roster row whose email is the login, else
  `getLoggedBy()`. `_fuTeam()` now unions the active roster. Saving a member
  whose email prefix gives other initials warns ONLY if the typed initials have
  no logs yet (Jeff signs in on another address; the email is contact-only).
- **My projects | All** (`_projScope`/`setProjScope`/`_scopeProjects`,
  localStorage `cc_proj_scope`) on the dashboard's Active projects cards and
  both Projects tabs (tab counts follow the scope). No saved choice → "mine"
  only if you lead something. The dashboard's stats follow it too (below).
  Lead chip (`_leadChipHTML`) on both card kinds, highlighted when it's you.
- The portal does not select `lead` (explicit column lists).
- **The whole dashboard follows the toggle (Oct 2026).** `renderDash` builds
  `scopeProjs` = `_scopeProjects(Active + On hold)` and filters every data set
  by it (`inS`): stat cards, deliverables, sentiment, channels, swim lanes,
  feed, NEPA, comments/periods, LEP/EJ (stakeholders linked to scoped
  projects). "All" = every Active and On hold project. The toggle moved to
  the dashboard topbar; the project cards (Active + On hold) sit directly
  under the stat row. Lookups (`projs`, `stakes`) stay unscoped. Guarded by
  `test/tests/80-dashboard-scope.test.js` (fails on the old code).
- **Step 4 — the lead as default (Oct 2026):**
  - **Follow-ups:** the NEW interaction modal pre-selects the project's lead in
    Assign-to (`_fuDefaultToLead`, run on open and on project change), with
    the label saying so. Not when you are the lead or the lead is inactive
    (stays unassigned = whoever logged it). Once the picker is touched
    (`data-touched`) a project change leaves it alone. `_fuOwner` is
    unchanged, so existing follow-ups and mobile are untouched.
  - **Close-out signature** (`_coSeedIntake`): led by someone else → their
    team-list name/title/email/phone only (never mixed with your last
    signature); led by you → your last signature wins, team list fills gaps.
  - **Portal "Your PI contact"** (`loadPiContact` on the Overview, `.pi-contact`):
    `sql/2026-10-10_portal_pi_contact.sql` adds `pi_team_members.show_on_portal`
    (default true; "Show as Your PI contact" in the member dialog) and
    `pi_portal_contact(p_project)` — SECURITY DEFINER, returns name/title/
    phone/email of an ACTIVE, shown lead, only to a token holder of that
    project (`pi_portal_project_ids()`) or a client granted it. The team
    table stays staff-only. No row / function missing → no card, no error.
    `show_on_portal` is gated in `toSB` (`window._teamPortalCol`) like `lead`.
- **Step 5 — Team view** (`setView('team')`, nav "Team", `renderTeam`,
  `_teamWorkload`): a row per active member plus anyone (off-list or
  inactive) who still leads a project or owns an open follow-up — projects
  led (Active/On hold, buttons open the project dialog to reassign), open /
  overdue follow-ups by `_fuOwner`, interactions logged in 30 days, and how
  many of their projects' clients have had no report in 30+ days
  (`_lastClientReport` — shared PI report or status report, the dashboard
  card's "Last report" date). Banner
  lists active projects with no lead.
- **On hold projects are not "No report 30+ days" (DEV, Nov 2026, Jeff).**
  A paused project isn't expected to report. `_teamWorkload` sets them aside
  (`r.held`); the column counts Active projects only ("1 of 1" + a grey
  "1 on hold" line, or just "On hold" when that's all the person leads). The
  On hold project's button is dashed, never amber, and reads "· on hold".
  The dashboard card's "Last report" chip is unchanged. Guarded by
  `test/tests/133-team-on-hold-not-stale.test.js` (fails on the old code).
- The test REST shim's RPC now passes request headers as `request.headers`
  and returns rows for set-returning functions, as PostgREST does.
- Guarded by `test/tests/74-lead-defaults-and-team-view.test.js` (31 checks,
  role-switched for the function; verified to fail with each piece removed).
- Guarded by `test/tests/73-project-lead.test.js` (27 checks; verified to fail
  with the scope filter removed and with a partial-record re-key).

### Dialogs with Cancel ignore a click outside (DEV, Dec 2026, Jeff)
Seen on DEV: an edited interaction summary "didn't save" the first time — the
server log showed no save was sent at all. A single click on the dimmed
backdrop closed the dialog and discarded the edit, and nothing on screen told
that apart from a save. `_modalHasCancel()` (next to `closeM`): a dialog whose
buttons include "Cancel" closes only by Cancel, the ✕ or its own buttons;
dialogs without Cancel (read-only, "Close" only) still close on the backdrop.
No extra prompts or toasts (Jeff). Mobile sheets unchanged. Guarded by
`test/tests/144-modal-backdrop-cancel.test.js` (fails on the old code).

### Stakeholder groups: save waits for the real id; one name per project (Nov 2026)
Reported live: a second group saved with the same name, and Edit on it threw
"Cannot read properties of undefined (reading 'color')". `_saveGroup` drew the
list before the insert landed, so the Edit/Members buttons carried the
temporary id (the Quick Log race again); members added to a temporary id
could never save (`group_id` is bigint). Now `_saveGroup` is async, awaits
`DB.set`, refuses a double click (`_groupSaving`) and refuses a name already on
the project (`_groupNameKey`: case and spacing ignored). An id the cache no
longer has redraws the list with a toast instead of throwing. Guarded by
`test/tests/113-group-save-race.test.js` (fails on the old code).

### Layering and grouping: tabs, one footer, one status palette (DEV, Dec 2026, Jeff)
Jeff's standing rule (2026-12-05): use tabs and labelled Show filters to save
space; long edit pop-ups get tabs so nobody scrolls; before building a shared
component, say where it goes and show a preview (the approved preview had
four building blocks, A–D).
- **List tabs** — `_uiTabs(id,cur,tabs,onclickTpl,cls)`, `_uiSeg`, `_uiCount`,
  `_uiLbl` (before `renderCommitments`). Follow-ups and Commitments use them.
  `.ui-tabs>.hot-tab+.hot-tab::before` draws the thin vertical divider between
  tabs (Jeff asked for it); the Hotline view's `#hot-tabs` has the class too.
  Commitments (RELEASED 2026-12-05): tabs Overdue · Open · Fulfilled with
  counts, `S.commStatus` null = Overdue if any, else Open.
- **A · Dialog tabs** — `_dlgTabs(id,panes)` returns the strip + panes for an
  `openM` body; call `_dlgFit(id)` after `openM`. Every field stays in the
  page (hidden panes are `display:none`), so each save function reads its
  ids exactly as before and Save saves every tab. `_dlgFit` sizes every pane
  to the tallest (`.dlg-pane.on` is `display:flow-root` so a last field's
  margin counts — without it the window jumped 12px between tabs), capped at
  what the screen allows (only an over-tall pane, e.g. a long hotline menu,
  scrolls), then holds the window at that height (`m-body` gets a fixed
  height; `openM` clears it) so content that grows inside a tab scrolls
  rather than stretching the window — test 130's "row stays under the
  pointer" caught that. Save first runs `_dlgCheckRequired`: a tab with an empty field
  whose label ends in `*` gets a red dot and is shown. Save checks that are
  not "required" (bad e-mail, bad dates) call `_dlgShow(id,tab)` before their
  alert. `_dlgSetCount` keeps a tab's count live (Issue → Linked
  interactions). Tabbed: Event (Details · Attendees · Notes & actions),
  Commitment (Commitment · Parties & dates · Progress), Outreach (What was
  done · Description & note · Engagement), Public comment (Comment ·
  Commenter · Response), Project (Project · Timeline & NEPA · Website), Issue
  (Issue · Resolution · Linked interactions n), Hotline (Line · 1 Greeting ·
  2 Spanish · 3 Projects · 4 Ringing · 5 Voicemail · Preview — the old flow
  strip became the tabs; a skipped step's tab greys). Dialogs that already
  fit (stakeholder, deliverable, team member, link, comment period) are left
  alone. Tests that type into a field on another tab click that tab first,
  as a user would (93, 126).
- **B · One footer order** — `_normFooter` (called by `openM`): Delete on the
  left, a gap, then Cancel, then Save. Only moves buttons.
- **C · One status palette** — `UI_TONE` (next to `STATUS_COLORS`): red =
  overdue/high, amber = in progress/coming up/medium/on hold, sky =
  open/planned/active/monitoring, green = fulfilled/resolved/complete, grey =
  cancelled/not started/low. `_uiChip(text)` / `_uiChipCls(status)` use the
  existing `.badge b-*` classes; `STATUS_COLORS`/`PRIORITY_COLORS` derive from
  it. Applied to the Commitments cards, Issues, Deliverables, Events and
  Projects status chips. Changes on purpose: an Open issue is sky (was red),
  a Low priority grey (was green), an Active project sky and a Complete one
  green (were green / sky), Cancelled grey (was red). Reports, print, PDF and
  the portal keep their own colours.
- **D · Form grid** — short fields two or three to a row (`.fgrid .fg2f/.fg3f`).
  Edit interaction: Date/Channel/Direction and Subject/Nature/Link to issue
  rows (65px shorter); the follow-up box stays on the same page.
- **Commitment "Made to" list** opens only while you type in it (it used to
  open whenever the project changed).
