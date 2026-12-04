# Reports: quick reports, package, PI report editor, archive, status report, Claude AI

_Moved verbatim from CLAUDE.md on 2026-12-04. "Above"/"below" in these notes may point to a section now in another file — grep `docs/notes/` and `CLAUDE.md` for the heading._

### Reports view: report cards with pictures + a grouped portfolio (DEV, Nov 2026, Jeff)
Designed with Jeff on a canvas mockup (Nov 22; an "Insights" tab was tried and
dropped as overkill). Code next to `renderReports` (`RPT_GROUPS`,
`_rptQuickHTML`, `_rptCardHTML`, `_rptInsightHTML`, `_rptModel`, `_rv*`).
- **Quick Reports:** the stat row is gone; recipients, the internal-contacts
  toggle (`#rpt-include-internal`, now on the strip, state `S.rptIncInt`), the
  letterhead and **Report package · N ▸ Build** sit on one "Send to" strip.
  12 cards, 4 across, in Engagement / Public record / Scope & compliance, each
  with a small picture built from the app's own rules (`_qrFuState`,
  `_delProgress`, `_intIsExternal`, `_outreachStats`, `_parcelStats`). The
  Stakeholder map card went (a "Map ↗" link on the contact list card).
- **Period switch** (`RPT_PERIODS`, localStorage `cc_rpt_period`, default 90
  days) sets the window for the interaction log, comments, events and outreach
  pictures only; the rest show the project today. The printed reports are
  unchanged.
- **＋ Package** on a card (`rptPkgToggle`, `S.rptPkg`, per project) numbers
  the package dialog in click order (`_rptPkgPrefill`, after `openM`); the
  dialog, its ordering and every ✦ AI option are unchanged. PI compliance and
  NEPA cards have no ＋ Package (not package reports).
- **Insight ▾** (`RPT_INSIGHT_IDS`: interaction log, follow-ups, deliverables,
  comment matrix) opens a panel under that row. More cards one at a time.
- Colours: the dataviz-validated dark categorical order `RV_CAT` (blue, orange,
  aqua, violet, yellow); inbound orange / outbound blue; status `RV_ST`.
- **Portfolio** (no project picked, `_rptPortfolioHTML` / `_pfBodyHTML`): one
  table grouped by Client (or County / PI Lead), a header row per group with
  totals; a group starts COLLAPSED unless a project in it has an overdue
  follow-up or (Active) no report in `LAST_REPORT_STALE_DAYS`. Tiles filter
  (`S.pfQuick`: mine / overdue / issues / stale); search `S.pfQ`; Show
  Active & on hold (default) / Complete / All. Cross-project reports moved into
  one menu. UDOT regions stay separate groups (Jeff).
- **The project select always lists the project in scope** (even Complete),
  and its empty option reads "All projects — portfolio". Seen live on SR-201
  (Complete): the select read "— Select project —" over the project's cards,
  and picking it fired no change, so the portfolio was unreachable.
- **Card buttons keep your place** (`_rptRedraw`): Insight, ＋ Package, the
  period switch and the internal toggle redraw without jumping to the top, and
  an opened Insight panel is scrolled into view (Jeff: bottom-row panels opened
  off screen).
- Guarded by `test/tests/135-reports-cards-and-portfolio.test.js`.

## Reports module (most recently worked on)

### An anonymous interaction is EXTERNAL (`_intIsExternal`, Aug 2026)
Report sections that show "External only" filtered by membership of the
project's external contact list. An anonymous caller has no `stakeholderId`, so
`indexOf()` never matched and every one was dropped — the public was excluded
from the public-concerns section precisely because nobody took their name. The
only way to see them was to tick "include internal stakeholders", which then
pulled the project team into a report about public concern.

`_intIsExternal(i, externalIds)` is now the single rule: **no stakeholder id →
external**. It replaced eleven hand-rolled copies of the same filter across the
section tables, the AI facts builder, the report snapshot and `exportPIDocx` —
fixing one and not the others would have left the on-screen report and the
client's .docx disagreeing about how much public contact there was. That count
is a compliance figure, so under-counting is a reporting error, not a display
quirk. Guarded by `test/tests/30-anonymous-external.test.js`, which also asserts
no raw `externalIds.indexOf(i.stakeholderId)` survives in any of them.
`renderLivePreview`'s two COUNTS-label filters were the twelfth and thirteenth
copies — missed in the first pass because they build the "N interactions in
period" chip rather than a table, so the label under-counted the very rows
listed beneath it. Every `externalIds` array is now built with `String()` to
match the rule's own comparison; `project_id`/`stakeholder_id` types are mixed
across tables (see the schema-fidelity section), so that is not paranoia.

### Follow-up status section: resolved only within the period (DEV, Nov 2026, Jeff)
PI report section `auto-followups`: every OPEN follow-up shows (overdue ones
whatever their date); a RESOLVED one only when it was resolved inside the
report period — the section used to reprint every resolution since the project
began. `_fuForReport(items, pstart, pend)` (next to `TABLE_ELIGIBLE_TYPES`) is
the one rule, used by `_buildSectionPreviewTable` (so the live preview and the
archive snapshot), the .docx ("Open | Resolved in this period | Total") and the
AI draft facts. Date = `_fuResolvedOn`: "Date resolved", else the due date,
else the day logged. No period set → everything shows. The "since the last
report" lines and the at-a-glance open count are unchanged. Guarded by
`test/tests/122-followups-resolved-in-period.test.js` (fails on the old code).

### Report package executive summary — only the reports chosen (Oct 2026)
Quick Reports → **Build report package** → "Generate with AI". Reported live: a
package of Interaction log + Deliverables + Events opened with sentiment,
follow-up and issue facts — reports it didn't contain. `_buildPackageFacts`
gathered every report type regardless of the selection, and the call used
`_claudeSystemPrompt()` (capped at 2-4 sentences).
- `_pkgSelectedIds()` reads the numbered reports in package order;
  `_buildPackageFacts(projF, ids)` builds one fact block per CHOSEN report,
  each from that report's own scope (interaction log honours the internal
  toggle; follow-ups cover all interactions, as the report does).
  `_pkgSummaryRequest()` is the one place the call is shaped: an orienting
  sentence, then one paragraph per report in order, ~60 words each and ~140
  for the interaction log, under `_claudeSectionSystemPrompt()`.
- **The interaction paragraph reads the log** (newest `PKG_SUMMARY_LOG_LINES`
  = 60, trimmed to 220 chars), so it can say what contact was about, not just
  "recurring themes". Counts are computed and authoritative; outbound and
  inbound separate; who = `_coWho()` (type/organization, never a name); the
  project is "this project". Nothing numbered → no call, a toast says so.
- **Also fixed:** the Quick Reports' external filter (`generateReport`) was a
  raw `externalStakeIds.indexOf(i.stakeholderId)` — the Aug 2026
  `_intIsExternal` sweep missed it under that name — so every quick report
  and package dropped anonymous callers. Now `_intIsExternal`.
- Guarded by `test/tests/72-package-exec-summary.test.js` (18 checks;
  `_claudeNarrative` stubbed; verified to fail on the old code).

### Quick reports: headline numbers, charts, colours, ✦ AI summary (Oct 2026)
Jeff asked for the five working quick reports to print as something a client
reads at a glance. Interaction log, Follow-up status, Public comment matrix,
Issues tracker (`exportIssuesPdf`) and Events & outreach log now open with a
row of headline numbers (`_qrKpis`), one or two charts (`_qrFigure` around the
close-out's `_coSvgStacked` / `_coSvgHBars`, `_coMonthly`), then the table with
status colours (`_qrPill`, a coloured left rule per row). Helpers sit just
above `generateReport`; colours in `QR_TONE`.
- **Which charts (Jeff, after trying them):** interaction log = contacts per
  month + by channel; comment matrix = by response status + by topic; events =
  attendance by event only. Follow-ups and issues have NO charts — the tiles
  and the coloured table say it; "Events by type" was dropped too. Don't add
  them back without asking.
- The contacts-per-month chart passes `allTotals:true` to `_coSvgStacked`
  (a total over every column, taller, wider bars) and a caption names the
  busiest month and the average. The close-out keeps its single peak label.
- **Inline hex only** in report bodies: `_openRptPopup` turns
  `rgba(255,255,255,…)` into `#ccc` and a CSS variable means nothing in the
  frame. The comment matrix's comment rows used to print grey for that reason.
- One rule per state: follow-ups `_qrFuState` (Overdue / Due within
  `QR_SOON_DAYS` / Open / Resolved), events `_qrEventState` (Held / Upcoming /
  Cancelled / date passed), `QR_COMMENT_COLORS`, `QR_ISSUE_COLORS`. The table
  pill, the tiles and the chart all read the same rule.
- The follow-up table's last column is now **Owner** (`_fuOwner`), not Logged by.
- **✦ AI summary** (report frame toolbar, the five reports only —
  `QR_AI_REPORTS`): the report leaves `window._qrAINext` just before it opens;
  `showInlineReport` takes it as `_qrAICtx` and shows the button. `qrAISummary`
  sends `_buildPackageFacts(projF,[id])` through `_pkgSummaryRequest(f, true)`
  (the package's rules, worded for one report), then reopens the report with
  the text in the Summary block, which is `contenteditable` — an edit there is
  what prints. Issues: only from the project-scoped quick report, not the
  Issues view's filtered export. The package path is unchanged (it never sets
  the context). Follow-up facts gained due-soon, owners and the open items.
- **One rule set for one report and for the package (fixed on LIVE
  2026-10-24).** `_pkgSummaryRequest` kept its rules (word limit, "this
  project", counts authoritative, no private names, reading level) inside the
  package branch of a ternary, so a single quick report's ✦ AI summary got
  none of them, plus an ask for "what changed recently" with no change data.
  Now only the opening differs; the single-report opening also forbids naming
  the document or saying what data was missing.
- **The summary reads the TEXT, not just the counts (DEV, 2026-10-24, Jeff).**
  For `PKG_SUMMARY_TEXT_REPORTS` (comment matrix, issues, events) the facts
  carry the same text the report prints, newest `PKG_SUMMARY_TEXT_ITEMS` (40),
  each trimmed by `_pkgTrim` (220 chars): each comment's summary + formal
  response (from its affiliation, never the commenter's name), each issue's
  description + resolution, each event's notes. The request asks for themes,
  notable points and how the team responded; budget 110 words per such
  report (150 for one alone). Interaction log already read its log;
  follow-ups already sent the open actions.
- **The Interaction log's own summary scales with the log (DEV, 2026-10-24,
  Jeff).** `QR_INTLOG_TIERS`: up to 25 interactions → ~150 words (1-2
  paragraphs), 100 → 250 (2-3), 300 → 350 (3-4), more → 450 (4-5, the
  ceiling). `qrAISummary` builds facts with `{fullLog:true}`, so it reads the
  WHOLE log (each line trimmed as before), in a set order: where outreach
  stands, themes the public raised, notable exchanges and how they were
  handled, last 30 days vs earlier. Over `QR_INTLOG_DEEP_AT` (300): medium
  effort and a cost confirm first (`_coCommlogCost`). The report package keeps
  its ~140-word paragraph and the newest 60 lines.
- Guarded by `test/tests/91-quick-report-figures.test.js`.

### Report package: Project brief, parcel report, running header, team voice (DEV, Oct 2026, Jeff)
Modelled on a hand-built I-84 Weber Bridges PI summary Jeff liked.
- **Project brief** (`project-brief`, first in `PACKAGE_REPORTS`): a one-page
  overview over the brief's OWN period (Period from/to in the package dialog,
  default the last 30 days). `_briefModel` is the one set of numbers (brief,
  its AI facts `_briefFactLines`, the package summary): colour tiles
  (`_briefTiles`: contacts in/out, inbound phone/email, busiest day, outreach
  actions, newsletter reach or open issues), inbound contacts per day — per
  week past `BRIEF_WEEKLY_AFTER_DAYS` — with ▼ on days the Outreach log has an
  action (`_briefDailySvg`), "What people contacted us about" (Subject) — a typed "Volume by period" table was tried and removed (Jeff: too
  much; the daily chart already shows it) — the outreach timeline, social-post cards with counts and "as of", the
  optional "What the public conversation looks like" (one `Heading: text` per
  line; ✦ Draft with AI → `genBriefConvo` / `_briefConvoRequest`: outreach +
  inbound log via `_coWho`, no names, never counts), "Contact tone by topic"
  (`_briefToneSvg`: Subject × the Nature staff logged, grouped by
  `BRIEF_TONES` — counted, never AI-judged), and data notes (undated / no
  notes). Internal toggle = the Quick Reports one.
- **Right-of-Way parcel report** is in the package (`generateParcelReport`
  hands its body to `_rptCollector`; no parcels → nothing added, no alert).
  Sequence numbers now run to the number of reports.
- **Running header** (`_rptRunningStrip`, 6th arg `frameOpts` of
  `_openRptPopup`): project name + "PI Report Package | period" left, client ·
  PIN + report date right, orange rule — in `<thead>`, so on every page; the
  body title block is skipped then. `frameOpts.source` replaces the end line.
  No page numbers: the letterhead frame prints with zero page margins.
- **Team voice** `RPT_TEAM_VOICE` (Jeff: reports go to the client PM and every
  project team member; the firm grows by partnering): team-positive, credit
  coordination and responsiveness, never blame or criticize the client, a
  contractor or a partner — but report what the public raised honestly, never
  softened. Appended to `_claudeSectionSystemPrompt()` (PI report sections,
  package + quick-report summaries, the brief), `_coCloseoutSystemPrompt()`
  and the Project Status Report prompt.
- Guarded by `test/tests/106-package-brief.test.js`.

### The report-period label belongs to ONE section (`_periodLabel`, Aug 2026)
The counts chip under every auto section was prefixed "19-day report period · ".
Only **`auto-concerns`** is actually bounded by `pstart`/`pend`. Deliverables,
the contact list, commitments, issues and parcels show the project's CURRENT
state regardless of the header dates, so the prefix claimed a window that was
never applied — "19-day report period · 7 deliverables" is not a subset of
anything. `auto-intlog` was worse than noise: it lists interactions from BEFORE
`pstart`, i.e. exactly the rows the period excludes.

`PERIOD_SCOPED_TYPES` (next to `TABLE_ELIGIBLE_TYPES`, ~line 10260) is the list;
`_periodLabel(secType, pstart, pend)` is the only thing that builds the string.
It must stay the only one: `renderLivePreview` and `_buildReportSnapshot` both
call it, and if they drift the archived compliance record's header contradicts
the report that was on screen when it was issued. Guarded by
`test/tests/31-period-label.test.js`, which asserts both surfaces agree and that
neither hand-rolls the string.

### The report has ONE prose voice (`RPT_PROSE_CSS`, Aug 2026)
The overall summary printed 13px upright #222; every section narrative — which
is what the AI drafts — printed 12px **italic** #444. Same writer, same page,
type changing halfway down, so the AI-drafted sections read as a caption on the
table below them rather than as the report's own text. The `.docx` did the same
thing in Word run properties: `bodyRpr` (Arial 10pt upright #3B3838) for the
overall summary, `italicGrayRpr` (9pt italic #595959) for every section.

`RPT_PROSE_CSS` is the single declaration; `RPT_OVERALL_CSS` and
`RPT_SECSUM_CSS` append it to their own containers — the tinted box and the left
rule stay, because sameness of TYPE was the point, not sameness of container.
**Four surfaces carry this prose and all four must move together**: the live
preview, `_buildArchivedPreviewHTML`, `client-portal.html`'s
`renderArchivedReportHTML` (a fourth hand-written copy — the portal imports
nothing), and `exportPIDocx` (now `bodyRpr`, not `italicGrayRpr`).
`italicGrayRpr` is still correct for the things that ARE captions — the period
label, the "interactions prior to…" note, the export footer. Guarded by
`test/tests/32-report-prose.test.js`, which reads computed styles on the first
two, unzips the generated `.docx` for the third, and diffs the portal's copy as
text.

### The PI report prints in ARIAL everywhere (DEV, Oct 2026, Jeff)
`RPT_FONT` (next to `RPT_PROSE_CSS`). Before: the live preview was Georgia
(plus monospace block glyphs for the PI-compliance bars, now a CSS bar); the
archived copy, shown in a font-less iframe, fell to the browser default (Times);
the portal's copy and print window used the system font; the .docx set Arial on
paragraphs but on NO table cell, so Word drew every table in Calibri.
`_docxArial(xml)` gives every run in the generated body rFonts Arial (after an
rStyle) — applied in `_buildDocxWithTemplate` and both issue exports, never to
the template's own parts. The close-out keeps Calibri (its own document).
Same pass found `auto-parcels`' .docx branch calling `_parcelStats(projF)`
(undefined there): a report with Parcels could not export — fixed on LIVE.
Guarded by `test/tests/102-report-arial.test.js` (fails on the old code).

### Section titles landed on the wrong sections (fixed Oct 2026)
Seen on DEV: section 1 titled "Planned PI activities" but auto-populated as
concerns; section 3 titled "Recent public concerns" as a manual section.
`loadReportSections` moves `concerns` to the top AFTER writing its copy to
localStorage, so a draft where concerns had been moved down (▼) was drawn
concerns-first while `captureFormState` started from the raw localStorage
copy in the old order — and it matches inputs to sections BY POSITION, so
every title, narrative and table setting shifted. Now `captureFormState`
starts from `loadReportSections` (a copy), and concerns can't be moved off the
top (no ▼ on it, no ▲ on the section under it; `movePISection` refuses). LIVE
drafts checked: none affected. The DEV draft was repaired. Guarded by
`test/tests/103-report-section-titles.test.js` (fails on the old code).

### The concerns narrative is budgeted in WORDS, not sentences (Aug 2026)
`_sectionAIRequest('auto-concerns')` asked for "5-8 sentences". The model
complied on the count and blew past the intent — 265 words in six sentences of
40-plus words each, a wall of prose above a table that already carries the
detail. A sentence count cannot constrain length; it says nothing about how long
a sentence may be. Now: **about 175 words, hard ceiling 190**, `maxTokens` 900 →
450 (the headroom is so a slight overrun ends on a finished sentence instead of
being clipped mid-word).

**The cut must come out of elaboration, never out of topics.** The prompt says
"compress, do not omit" and still requires every distinct theme, because how
much public concern was raised is a compliance figure — a narrative that quietly
drops a theme to hit a word count is a reporting error. "Draft all sections"
reuses `_sectionAIRequest`, so both paths get the same instruction and budget;
keep it that way or the batched copy comes out a different length from the
per-section button's.

### Recent public concerns: length by volume + "at a glance" table (DEV, Oct 2026, Jeff)
Supersedes the fixed 175/190-word budget above. `_concernsStats(projF, pstart,
pend, includeInternal)` is the ONE set of numbers (next to `_buildConcernsAIFacts`):
inbound (`direction !== 'Outgoing'`) and outbound SEPARATE, inbound by subject /
nature, channels, team outreach by subject, and the **project to date**
(`toDate`, see below). Length grows with INBOUND volume
(`CONCERNS_TIERS`, the Interaction-log quick-report steps: ≤25 → 150 words,
≤100 → 250, ≤300 → 350, more → 450; ceiling ×1.1; reply words×1.6+200), paragraphs
split by a blank line. Order: what the public raised by theme with counts → how
the team responded → which themes are new this period vs raised before → ONE sentence on the
team's outreach. Facts name contacts by type/organization (`_coWho`), never a
person. **Follow-ups are left out when the report has the Follow-up status
section** (Jeff: redundant); otherwise one clause/row.
- **Comparison = PROJECT TO DATE, not a previous period (Oct 2026, Jeff).** A
  same-length "previous period" misled when report lengths vary. Every figure
  is set beside everything logged through the report's end; `_projToDate`
  starts it at the earlier of the project start date and the first logged
  interaction and `_toDateLabel` says which ("Project to date: … (from the
  project start date)."). **No percentages** (Jeff): a steady pace reads as a
  shrinking %. The AI gets `_concernsToDate` lines worked out in code ("15 this
  period, 210 project to date — also raised before this period" / "— new this
  period") — a draft once wrote "80 outbound, down from 52" when the model
  compared numbers itself.
- **"What the public raised most"** (`_concernsGlanceRows` / `_concernsGlanceHTML`;
  was "Interactions at a glance"): top 3 inbound subjects — this period and
  project to date (the in/out totals moved to "Report at a glance") — in the live
  preview, the frozen snapshot (`glanceHtml`, rendered by the archive and the
  portal) and the .docx, whether or not the data table is on (counts only).
  Charts stay in quick reports and the close-out (Jeff).
- Section narratives now print one Word paragraph per line in the .docx (they
  ran together as one paragraph).
- Guarded by `test/tests/104-concerns-summary.test.js` (fails on the old code);
  test 32's budget checks updated to the tiers.

### Project website updates — a report section (Oct 2026, Jeff; LIVE 2026-10-31)
`sql/2026-10-31_project_website.sql` (applied to DEV; Jeff pastes it on LIVE
— until then the website fields don't save, everything else works): `pi_projects.website_url`, `website_label` (what the analytics counts;
blank = "Website visits") and `website_readings` jsonb `[{date, visits, by}]`.
`toSB` leaves them out until a fetched row carries `website_url`
(`window._webCols`, the `_leadCols` pattern).
- **Edit project → Project website** (address, label, the kept counts with ✕ to
  remove a typo — `_projWebReadingsHTML`, `window._pwr`). `_webNormUrl` adds
  https:// and refuses non-web addresses.
- **Section `auto-website`** (`WEB_SECTION`, "Project website updates"):
  a DEFAULT only when the project has a website (`getDefaultSections(projF)`);
  entering a website on a project with a draft adds it once
  (`_rptAddWebsiteSection`, run only when the address is newly set, so a
  removed section stays removed); always offered under Add sections.
  Editor boxes (`_webEditorHTML`): address (required; from the project),
  count to date + as-of date (optional), the changes as bullet lines
  (`.rpt-sec-content`), plus the summary box — **no ✦ AI Draft** (Jeff: the
  bullets and table already say it; `RPT_NO_AI_TYPES`, which "Draft all" also
  skips). Saved on the section as `webUrl` / `webVisits` / `webAsOf`.
- **`_websiteModel(projF, sec, pend)` is the ONE model** — editor line
  (`_webDeltaText`), preview + frozen snapshot (`_websiteBlockHTML`, inline
  styled, carries the bullets because archive/portal print only `tableHtml`
  for auto sections), the .docx branch and the "Report at a glance" row
  (label: this period | to date).
  This period = count to date minus the latest kept count dated BEFORE the
  as-of date; last period from the two before that. No percentages (a % of a
  running total shrinks at a steady pace). A count lower than the last one
  (counter reset) leaves "this period" out and says so.
- **Archiving keeps the count** (`_webRecordReadings` in `_archiveReport`; one
  per date, re-archive replaces it). Writes the CACHED row — `DB.get` returns
  copies, so writing to its result changes nothing.
- **Website updates are no longer an Outreach type** (Jeff: a website change
  isn't outreach and leaves its fields empty). An entry already logged that
  way keeps its type and stays in the type filter. The close-out uses the
  project's website and kept counts when its intake leaves them blank
  (`_coWithProjWeb`, windowed for an interim).
- Guarded by `test/tests/110-report-website-section.test.js`.

### The report opens with "Report at a glance" — no AI overall summary (Oct 2026, Jeff)
The AI overall/executive summary was REMOVED (button, `generateOverallDraft`,
`_overallDraftCall`, `_overallAIFacts`, `_buildOverallDraft`,
`_claudeExecSystemPrompt`, its job in "Draft all", and tests 48/51/100). However
it was prompted it could only retell the section narratives in fewer words —
redundant by construction. History of the attempts (Sep–Oct 2026) is in git.
- **`_reportGlance(projF, {pstart, pend, sections, includeInternal, today})`**
  (next to `_concernsGlanceHTML`) is the ONE model, COUNTED, never AI: an intro
  ("This report covers <range>, during the <phase> phase, and includes: <section
  titles>."), key figures **This period | Project to date** (`_projToDate`, no
  percentages; a current-state row like open issues has one value) — ONLY
  for sections in the report (contacts in/out, outreach actions, events held +
  attendance, formal comments + answered, issues raised/resolved/open, open
  commitments, open follow-ups, deliverables, parcels noticed); a count zero
  this period and to date is left out — and **"Needs attention and coming up"**
  (past-due commitments, follow-ups and deliverables, open high-priority issues,
  events in `GLANCE_SOON_DAYS` (14), comment periods opening/closing within 30;
  max `GLANCE_ATTN_MAX`). The attention block shows only when the report has a
  section that could fill it; empty → `GLANCE_NONE`.
- **Items are NAMED only when that section's "Include data table" is on**,
  otherwise counted ("1 commitment to the public is past due.") — the checkbox
  promises no itemized records (test 50 caught the first version leaking).
- Rendered by `_reportGlanceHTML` in the live preview and frozen as
  `snapshot.atGlanceHtml` (archive + portal render it as issued); the .docx
  builds "Report at a Glance:" + table + bullets from the same model over the
  sections that print. The overall-summary box stays as an optional **"Note to
  the client"**, printed after the glance (and in the .docx without a heading).
- `getDefaultSections(projF)` still leaves out `auto-del` (not every project tracks
  deliverables that way).
- Guarded by `test/tests/105-report-at-a-glance.test.js` (fails on the old code).

### Events & outreach log: held in the window, planned since the start (DEV, Nov 2026, Jeff)
Seen live on 3600 West: the section listed every event the project ever had
and no outreach at all. `_eventsLogModel(projF, pstart, pend, sections, today)`
(next to `_reportGlance`) is the ONE model: events HELD (status Completed —
`_evIsDone` also reads the old "Complete") inside the window; outreach actions
dated in the window up to today; everything still PLANNED since the project
began (events not Completed/Cancelled, whatever their date; outreach dated
after today = "Scheduled"), a planned date that passed reading "date passed N
days ago" (`_evLateText`). Outreach is left out here when the report also has
the Outreach section (it would print twice). Used by the preview + snapshot
table (`_eventsLogTableHTML`, two groups in one table; `_buildSectionPreviewTable`
now takes `sections`), the counts chip (`_eventsLogCounts`, both surfaces), the
.docx, the AI facts (`_eventsLogFactLines` + its own `_sectionAIRequest` branch:
~150 words, held/done, then what is still planned and how long past its date,
never blaming) and the no-key sentences. Report at a glance: "Outreach
actions" also shows with this section (done only, not scheduled); attention
names a planned event whose date passed; **"Follow-ups resolved" (this period |
to date, `_fuResolvedOn`) replaced "Open follow-ups now"** (past-due follow-ups
stay in the attention list). Guarded by
`test/tests/128-events-log-and-followups-glance.test.js` (fails on the old code).

### "Since the last report" in the section drafts (DEV, Nov 2026, Jeff)
The ✦ AI Draft for Issues, Commitments, Follow-ups and Deliverables
(`RPT_SINCE_TYPES`) now says what changed since the last report the client got.
- **Comparison point = the most recent ARCHIVED report that included that same
  section** (`_rptPrevForSection`), so each section finds its own: Issues can
  compare with report 5 when reports 6–7 left Issues out. None → a line telling
  the model to make no comparison (first report).
- Every archive freezes all issues, commitments and deliverables in
  `trendFacts`, whatever it printed. Since Nov 2026 they carry `id`, and
  deliverables `delivered`/`contracted`; `followUpOpenIds` lists every
  open follow-up (ids only — notes can name a person). Matching is by id, by
  title for older archives; follow-ups on older archives are read from dates
  (`followUpResolved`, interaction date vs the archive date).
- `_rptSinceLines` works out the changes in code (resolved / new / status
  changed / still open; fulfilled / past due; completed / advanced 2 → 4 of 6;
  follow-ups closed / opened / carried — COUNTS only). Items are named only
  when that section's "Include data table" is on (`_rptSectionShowsTable`).
  `_buildSectionDraft` = `_buildSectionDraftBase` + these lines; the request
  asks the model to lead with the changes, name the earlier report by its date
  and never work out a change itself. Prose only — no new table column.
- Both draft paths `await _rptEnsureArchiveSnapshots` first (snapshots load
  lazily). Guarded by `test/tests/112-since-last-report.test.js` (fails on the
  old code).

### Sections with nothing to say; the draft fallback (DEV, Nov 2026, Jeff)
Seen live on 3600 West: with no API key in the browser, Commitments' AI Draft
pasted the "SINCE THE LAST REPORT … worked out already; use exactly as given"
block — instructions to the MODEL — into the summary, which then printed.
- **The fallback box text is `_buildSectionDraftBase` only** (plain
  sentences), on every path: no key, a failed call, and "Draft all". The
  since-lines stay in the AI request only.
- **`_sectionDraftBlock(secType)`** (before `generateSectionDraft`) returns the
  reason a section has nothing for an AI summary, else '': Follow-ups — none on
  the project, or none open and none resolved in the window (`_fuForReport`);
  Commitments — none recorded, or every one fulfilled/cancelled BEFORE the last
  archived report that included the section, with nothing new or changed since
  (a first report with all fulfilled is still drafted). The button is greyed
  with the reason as its tooltip (`data-blocked`), a click toasts it ("You can
  still type your own summary…") and writes nothing, and "Draft all" skips it.
- Empty tables read "No follow-up items to report." / "No commitments to
  report." (preview, snapshot, .docx for follow-ups).
- Guarded by `test/tests/127-section-draft-fallbacks.test.js` (fails on the old code).

### "Include data table" hid the table in the .docx, not the data (Sep 2026)
Every `TABLE_ELIGIBLE_TYPES` section's `.docx` renderer (`_buildDocxWithTemplate`)
had a THIRD state the checkbox never offered: `showTable` on printed a Word
table; off, with items present, fell back to a full **bulleted itemization of
every underlying record** — names, org, channel, one-line summaries, issue
descriptions and resolution text, even an issue's linked interactions —
instead of the "nothing beyond the narrative and the counts" the live preview
(`renderLivePreview`) and the archived snapshot (`_buildReportSnapshot`) both
correctly show when the box is unchecked. Affected: `auto-concerns`,
`auto-intlog`, `auto-followups`, `auto-del`, `auto-comments`,
`auto-comment-matrix`, `auto-events`, `auto-commitments`, `auto-issues` — nine
copies of the same shape. `auto-pi-compliance` was NOT affected — its
non-table fallback was already aggregate-only, no per-record leak, and stayed
untouched.

Reported live: a consultant unchecked "Include data table in report" on
auto-concerns, the Live Preview correctly showed no interaction list, and the
exported `.docx` still printed every named stakeholder contact as a bulleted
line. **That is a compliance/privacy defect, not a cosmetic one** — the
checkbox promised to keep individually identifying records out of a document
that gets distributed to a client, and silently kept them in, in a format
nobody previewed before export. `auto-issues` was the worst of the nine: its
fallback included the full issue description, resolution summary, AND every
linked interaction's name/channel/summary — none of which the table view ever
showed even when checked.

Fixed by removing each type's itemized-dump `else` branch entirely — matching
`auto-contacts`, which never had one. Where an aggregate summary line already
printed unconditionally above the branch (deliverable %, follow-up
open/resolved/total, commitment open/fulfilled/total, etc.), it stays; only
the per-record fallback went. `auto-issues` needed restructuring since its
"N issues total · M open" line used to be duplicated inside both branches —
hoisted to print once, unconditionally, ahead of the table-only block.

Guarded by `test/tests/50-docx-table-toggle-parity.test.js` (38 checks):
fabricates one marker-tagged record per affected type, exports twice (every
checkbox off, then every checkbox on) and asserts NONE of the itemized
markers appear in the off export while the aggregate lines still do, and ALL
of them appear in the on export (proving the checkbox still works, not that
the feature was removed outright). Two things this test turned up along the
way, matching a gotcha already documented elsewhere in this file:
`loadReportSections()` prefers a `_syncCache.reports`/Supabase draft over
localStorage, so a second export in the same session needs the FIRST
export's persisted `pi_reports` row deleted for real (not just the in-memory
cache cleared) or it silently wins over the second export's fresh section
config.

### The UDOT logo lives in TWO places — update both (Aug 2026)
Replaced Aug 2026 with the navy beehive mark (`UDOT_Logo_Blue.png`, 1000x258,
transparent, kept in the repo root as the source of record). It is embedded
twice and neither copy reads the other:
- **`window._srUdotLogo`** (~line 498) — a data: URI, used by `_rptBrandHeader()`
  for the HTML quick reports, the print package and the archived-report preview.
- **`word/media/image2.png` inside `window._piDocxTemplateUdot`** — the .docx.
  (`image3.png` in the same header is the product mark — Cirrus Cc since Oct 2026,
  swapped with `--drawing 2`; see "Brand: Cirrus Cc". Leave it alone when swapping UDOT.)

A client can receive both from one project on the same day, so a swap applied to
one and not the other ships two different UDOT logos under one firm's name. That
is what `test/tests/36-brand-logo.test.js` guards: it asserts both copies are the
**same bytes as the .png in the repo**, which survives a future logo change
without needing to be rewritten.

**`tools/swap-letterhead-logo.js`** does the .docx side —
`node tools/swap-letterhead-logo.js udot <logo.png>` (`--dry-run` to preview).
The data: URI is a plain base64 replace. **The .docx half is not just a byte
swap:** `header1.xml` pins the image to an explicit `<wp:extent>` in EMU, so a
replacement with a different aspect ratio gets stretched to the old box. The
tool keeps the template's HEIGHT (523745 EMU / 0.57", which is what keeps the
logo level with the product mark) and recomputes the width — 1615044 → 2030019
EMU here, since the new mark is 3.88:1 against the old 3.08:1. It finds the part
by following `header1.xml`'s first drawing through its relationship, never by
file name (numbering differs across the three templates), and refuses a format
change rather than producing a file Word will not open.

Resolution: 1000px drawn at 2.22" is **450 DPI**, up from 600px at 1.77" (340).
Upscaling the PNG would add pixels, not detail — only a higher-res original or
the vector source would. `client-portal.html` carries no UDOT branding at all.

**A picture in a .docx drawing is sized in TWO places, and the tool only ever
patched one — the UDOT logo shipped visibly stretched in Word (Sep 2026).**
`<wp:extent>` on the inline anchor and `<a:ext>` one level in, inside
`<pic:spPr><a:xfrm>`, are supposed to agree; Word actually draws from the
inner one. The tool's old code patched the inner `<a:ext>` by **searching for
the OLD `<wp:extent>`'s text** — a `.replace()` against a string that doesn't
occur is a silent no-op, not an error. On the real UDOT template the two had
already diverged for unrelated reasons before the tool ever ran (the inner
`<a:ext>` carried something close to the template's ORIGINAL pre-swap numbers,
not whatever `<wp:extent>` happened to say), so the outer extent got correctly
updated to the new logo's 3.88:1 ratio and the inner one silently kept
~3.08:1 — a real, visible distortion, reported by Jeff from the exported
.docx open in Word. `test/tests/36-brand-logo.test.js`'s existing aspect-ratio
check only ever read `<wp:extent>`, so it passed the whole time; it now also
reads the inner `<a:ext>` per drawing and asserts the two ratios agree —
confirmed to fail against the un-fixed file with exactly this symptom before
the fix, not just after.

Fixed by locating both extents **structurally** — wherever they actually sit
inside the FIRST `<w:drawing>...</w:drawing>` block — instead of assuming the
inner one's old value; the tool now also dies loudly (before writing anything)
if the rebuilt package's own two ratios still disagree, so this exact failure
mode can't ship silently again. Corrected in place by re-running
`node tools/swap-letterhead-logo.js udot UDOT_Logo_Blue.png` against the same
already-correct source file — the outer extent was untouched (it was right),
only the inner `<a:ext>` moved, from `1672304×542314` (3.08:1) to
`2030019×523745` (3.88:1, matching `<wp:extent>` exactly).

### The .docx letterhead is FIRST PAGE ONLY (`_firstPageHeaderOnly`, Aug 2026)
Word needs two things together: the letterhead registered as the **first-page**
header (`<w:headerReference w:type="first">`) AND `<w:titlePg/>` in the section
properties. Without `titlePg` a "first" reference is ignored and **no** header
prints anywhere — so the two must always be applied as a pair.

The **Sunrise** template was authored correctly. **UDOT and Sunrise Alt** carried
their letterhead as `w:type="default"` with no `titlePg`, so the full graphic
repeated at the top of every page of a ten-page report — including the copies
sent to clients. `_firstPageHeaderOnly(docXml)` rewrites the section properties
at export time (it does not touch the embedded templates): converts a default
header reference to `first`, drops it if a `first` one already exists, and
inserts `titlePg` **in schema position** — after `<w:cols/>`, before
`<w:docGrid/>`, or Word rejects the file. Idempotent, so it is safe over the
template that already complies.

- **FOOTERS are deliberately untouched.** A page number or firm line belongs on
  every page; the Sunrise template's default footer is intentional. Never
  generalise this helper to `footerReference`.
- Applied by all three template-based exporters — `_buildDocxWithTemplate` (the
  PI report) plus `exportIssuesSummaryDocx` / `exportIssueSingleDocx`, where it
  is a no-op today and insurance against a template swap.
- Letterhead **off** still strips everything: `_stripLetterheadFromZip` runs
  after and removes the references, `titlePg` and the header part.
- The HTML print package is a **separate, deliberate choice** — it repeats the
  letterhead on every printed page (see `_openRptPopup`). Don't "fix" it to
  match without asking.
- Guarded by `test/tests/33-docx-first-page-header.test.js` (39 checks), which
  exports a real file per brand and reads the section properties back out.
  Verified independently with **python-docx**: before the fix Sunrise Alt and
  UDOT report `different_first_page = False` with content in the every-page
  header; after, `True` with content in the first-page header and an empty
  every-page header, footers unchanged.

### "Draft all sections" makes the SAME calls as the section buttons (Aug 2026)
It used to be ONE batched call — every task concatenated into a single prompt
with a JSON reply contract — and it produced visibly shorter, thinner narratives
than pressing each section's own **✦ AI Draft**. Three causes, none visible in a
diff:
1. **The per-section retry used the wrong system prompt.** Whenever the JSON
   failed to parse, it re-drafted every section with `_claudeSystemPrompt()` —
   the GENERIC prompt, which caps output at *"2-4 sentence narrative
   summaries"*. `_claudeSectionSystemPrompt()` exists precisely because that cap
   truncates the richer sections. It also hardcoded 600/undefined tokens instead
   of the section's own budget.
2. **The overall summary was drafted under the SECTION prompt** rather than
   `_claudeExecSystemPrompt()`, from a near-copy of the individual button's
   instruction instead of the instruction itself.
3. **One response carrying N narratives as JSON** makes the model ration length
   however generous the shared ceiling is, and a reply clipped mid-JSON threw
   away every narrative in it.

**The batch's justification did not hold.** "The project context is sent once
rather than once per section" was never true: the facts are built PER SECTION
(`_buildSectionDraft` / `_buildConcernsAIFacts`), so batching only concatenated
the same text. Measured on a real 8-section report the entire saving was the
repeated system prompt — **~570 input tokens, about $0.002** at Sonnet pricing.
That is what the short narratives were being traded for.

Now: **one ordinary call per section, run concurrently** (`_mapLimit`, 4 in flight), each
identical to what its own button sends. `_sectionDraftCall()` and
`_overallDraftCall()` are the single place each kind of narrative is requested,
and BOTH entry points go through them — parity is by construction, not by two
code paths being kept in step by hand. A section with no facts is **skipped**,
exactly as its own button refuses one; the batch drafted them off an empty facts
block, which invites the model to invent engagement. Guarded by
`test/tests/34-draft-all-parity.test.js` (39 checks), which stubs
`_claudeNarrative`, drafts the same report both ways and asserts the system
prompt, instruction, token budget and model match **byte for byte** — plus that
the capped generic prompt reaches no report narrative.

### A drafted narrative is set as if TYPED (`_rptSetDraft`, Oct 2026)
Reported live: after changing the report dates and re-drafting the overall
summary, the live preview kept the old wording until another box was clicked.
Every draft path (overall, section ✦ Draft, Draft all, and the no-key template
fallbacks) set `ta.value` directly, which fires no `input` event — so the
editor's delegated listener (preview + `_scheduleRptSave`) never ran: the draft
was not autosaved, and the no-key path never refreshed the preview at all.
`_rptSetDraft(ta, text)` sets the value and dispatches `input`, the same path
as typing. The exact live lag did not reproduce in the harness with a key (that
path already called `schedulePreview`); the autosave and no-key gaps did, and
the fix makes a draft indistinguishable from typing. Guarded by
`test/tests/84-draft-shows-in-preview.test.js` (fails on the old code).

### Reports view tabs (S.rptTab)
- **`'reports'`** — summary stats bar, distribution group checkboxes, 10 report-type cards
- **`'pi-editor'`** — landing card with draft status + "Open editor" button (opens split-pane `openPIReport()`)
- **`'archive'`** — `_buildArchiveHTML()` output with AI trend button
- **`'closeout'`** — `_closeoutTabHTML()`, the PI Close-Out (below). While
  `S.coId` is set, `renderReports` hands the whole view to
  `renderCloseoutIntake()` or `renderCloseoutReport()` (by `S.coView`; own
  topbar, like the report editor); `setView` clears `S.coId`.

### PI Report Editor (openPIReport)
- Replaces full `#main` div (including topbar)
- Left pane `#rpt-editor-pane` (50%): header inputs + section list with move/remove/AI draft
- Right pane `#rpt-preview-pane` (50%): live preview via `schedulePreview()` → `renderLivePreview()` (350ms debounce)
- All inputs wired to `oninput="schedulePreview()"`
- Use `fmt(d)` for date formatting (NOT `fmtDate` — that doesn't exist)

### Report persistence
- `loadReportSections(projF)` — Supabase-first (`_syncCache['reports']`), localStorage fallback
- `savePIReportDraft()` — async, saves to `pi_reports` (insert or update) + localStorage key `pir4_pi_reports_{projId}`
- `resetPIReportDraft()` — async, deletes from Supabase + localStorage

### Report archive
- **The final, hand-edited .docx is the report of record (Sep 2026) —
  `sql/2026-09-16_report_final_docx_attachment.sql`.** The FROZEN SNAPSHOT below
  (July 2026) was treated as "the compliance record" for two months, but that was
  never actually true: the consultant downloads the exported .docx and hand-edits
  the prose — sometimes adding photos or reformatted tables the app has no model
  for — before delivering it to the client. The archived JSON snapshot and the
  document the client received have been two different artifacts since the
  feature shipped. The snapshot is demoted, not deleted — see below for what it
  still does.
  - `pi_report_archive.docx_path` (a Supabase Storage path, bucket
    `report-files`, `{project_id}/{archive_id}.docx`) and `docx_uploaded_at`.
    `uploadReportDocx(archiveId)` / `_doUploadReportDocx()` in the Report Archive
    panel (`_buildArchiveHTML`) upload via `POST /storage/v1/object/report-files/…`
    with `x-upsert: true` — re-uploading (a further hand-edit) overwrites in
    place rather than erroring, which is expected to happen more than once per
    report.
  - **A NEW share requires a real file attached, enforced twice.**
    `toggleReportShared()` refuses client-side with a toast if `!rec.docxPath`;
    the database ALSO enforces it — a trigger,
    `pi_report_archive_require_docx()`, blocks any `client_visible` false→true
    transition (or an insert already `true`) with no `docx_path`. The client-side
    check is a courtesy; the trigger is the real guarantee, verified directly
    against a real Postgres by role-switching (see
    `test/tests/49-report-docx-attachment.test.js`), not just asserted through
    the app.
  - **Grandfathered, on purpose — "yes, grandfather them in" was the explicit
    call.** The trigger only fires on a FRESH transition to `client_visible=true`;
    a row already sharing before this shipped is never re-validated (real
    Postgres triggers don't fire retroactively against existing rows either), so
    nothing already visible to a client was force-hidden. Both `_buildArchiveHTML`
    and the portal render the honest "no final .docx attached (shared before this
    was required)" state for those rows rather than pretending one exists — they
    keep the ORIGINAL in-browser snapshot preview, which is the only copy that
    has ever existed for them. The demo seed's own shared report rows simulate
    this the same way `test/tests/49-*` proves it: the trigger is disabled for
    just that one `insert into pi_report_archive`, since a seed INSERT can't be
    "already in the table" the way a real pre-migration row is — see the comment
    at that insert if you touch it.
  - **Download, not in-browser render, once a file exists.** The client portal
    drops the rendered-HTML preview for any shared report that has a
    `docx_path` — "Download report (.docx)" is the only action, via Supabase
    Storage's `POST /storage/v1/object/sign/report-files/{path}` signed-URL
    endpoint. That endpoint checks the CALLER's own RLS read access before
    issuing a URL, so no new permission check or RPC was needed — the Storage
    RLS policies below (mirroring `pi_is_portal_client()` /
    `pi_portal_project_ids()` from the isolation migration, same three-policy
    shape as every table there: staff / OTP client / token-link anon) ARE the
    access control. A report with no `docx_path` (grandfathered) keeps View +
    Print/PDF exactly as before.
  - **The anon Storage policy now scopes to the visitor's own link** — it calls
    `pi_portal_project_ids()`, which reads `x-portal-token` since Oct 2026 (see
    "Portal token links scoped to the token actually held"). Storage also needs
    `Authorization: Bearer <anon key>`; without it every token-link download
    failed with a 400 until that same change.
  - What could and could not be verified from this sandbox: `storage.objects`
    RLS is a documented, stable Supabase primitive (not a guessed third-party
    endpoint like the UGRC story below) — the policy logic was verified for
    real, role-switched, against a scratch Postgres with a stand-in
    `storage.objects`/`storage.buckets` schema (`test/lib/build-schema.js`,
    same technique as the `auth` schema stub). What could NOT be verified from
    here is the live Storage SERVICE itself (no network path to `*.supabase.co`
    from this sandbox) — test the real upload → share → sign → download round
    trip by hand once this ships.
  - **Caught only by actually running it against the live project — the
    migration originally ran `alter table storage.objects enable row level
    security` before its policies, and Jeff hit `ERROR: 42501: must be owner
    of table objects` running it in the Supabase SQL Editor.** `storage.objects`
    is owned by Supabase's own `supabase_storage_admin` role, not the
    `postgres` role the SQL Editor connects as, and Supabase already has RLS
    permanently enabled on it regardless — the ALTER was both forbidden and
    redundant. `CREATE POLICY` on `storage.objects` does not hit the same
    wall; that's Supabase's own documented pattern for managing storage
    policies from the SQL Editor. **The scratch-Postgres verification above
    could not have caught this**: a stub table's creator owns it there, so
    the same ALTER just quietly succeeded in the harness. Fixed by moving
    `enable row level security` OUT of the migration and INTO the harness's
    `storage.objects` stub itself (`test/lib/build-schema.js`) — that's where
    it belongs conceptually too, since it's reproducing a pre-existing fact
    about real Supabase's schema, not something this feature's migration
    should be responsible for turning on. Simply deleting the line without
    also enabling it in the stub would have silently left RLS OFF in the
    harness, which does not fail loudly — it just makes every row visible to
    every role regardless of policy, so `test/tests/49-report-docx-attachment.test.js`'s
    own role-switched assertions would have started passing for the wrong
    reason (nothing scoped, but nothing asked for more than one project's
    worth of data either) rather than actually failing. Re-verified after
    the fix: same role-switch test, same result.
- **The final report of record is a PDF (Oct 2026, Jeff's call).** New
  uploads are PDF only (`uploadReportDocx` → `.pdf,application/pdf`;
  `_doUploadReportDocx` refuses anything else, stores
  `{project_id}/{archive_id}.pdf` as `application/pdf`). It opens in any
  browser and in Gmail/Drive exactly as issued (UDOT runs Google Workspace),
  and reads as final. The column is still named `docx_path` (renaming it is a
  migration over live rows for no behavior); `_isPdfPath()` tells the two
  apart. A `.docx` attached earlier stays valid — labelled "Final .docx
  attached" with **Replace with PDF**; replacing deletes the old object from
  storage (best effort; staff hold delete via `report_files_staff_all`). The
  share rule and DB trigger are unchanged (any attached file counts).
  - Portal: a PDF shows **Open report (PDF)** (`openSharedReportPdf`: the tab
    is opened inside the click, then pointed at a 300 s signed URL — a window
    opened after an await is pop-up-blocked; falls back to a download). A
    .docx keeps **Download report (.docx)**. Both signing calls now send
    `{expiresIn}` in the JSON BODY, which Storage's sign endpoint reads — the
    .docx one used a query string and was never exercised live.
  - Status report: the newest `STATUS_PDF_MAX` (6) final PDFs go to Claude as
    `document` blocks (base64), each right after its `SOURCE: final delivered
    report (PDF)` label; older PDFs, unreadable files (or non-`%PDF-` bytes)
    and reports without a file use the archived wording with the reason.
    `.docx` reports still contribute paragraphs. The prompt is a plain string
    when no PDF is sent, content blocks when one is. The PDFs include tables
    that can name private individuals, so the system prompt forbids naming,
    quoting or describing one. Cost check counts pages (`/Type /Page`
    objects, else ~1 per 40 KB) × `STATUS_PDF_TOKENS_PER_PAGE` (2,500).
  - Guarded by `test/tests/77-final-report-pdf.test.js` (fails on the old code).
- **"Copy client link" — one report, one link (Oct 2026).** On a shared
  report with a final PDF (Report Archive card, beside Replace file;
  disabled until shared). `copyReportClientLink` copies
  `client-portal.html?token=<the project's portal link>&report=<archive id>`
  as rich text (`_copyRichLink`: `text/html` anchor whose text is
  `_reportLinkLabel` — "Project: Title #N, period (PDF)" — plus a
  `text/plain` "label: url"), so an email shows the report's name, not a
  bare URL. No portal link yet → `confirm()` then created
  (`_portalTokenFor`, cached per project); a refused clipboard write opens
  `_reportLinkDialog`. Nothing new is stored: revoking the portal link or
  unsharing the report stops it, and the holder can also open the portal.
  Portal, fast path (no dashboard flash, reported live): a `<head>` script
  adds `html.deep-report` when both `token` and `report` are in the URL, so
  only `#report-splash` ("Opening <title>…") ever paints — no sign-in screen,
  no dashboard. `openReportLinkFast` resolves the token, reads that ONE
  `pi_report_archive` row (shared, PDF), signs it (300 s) and
  `location.replace`s (`_goToUrl`, stubbable). Not shared / no PDF / any
  failure → drops the class and `bootFromToken(token, reportId)` →
  `openReportDeepLink` → Project PI Reports with a note.
  **Portal nav "Project Updates" → "Project PI Reports"**, reports listed
  first on that tab, and an Overview card (`latestReportCard`) with the
  newest shared report + "All PI reports (N)". The harness's
  `pi_portal_links.token` now defaults to `gen_random_uuid()` as the
  migration declares. Guarded by `test/tests/79-report-client-link.test.js`.
- **FROZEN SNAPSHOTS (July 2026).** An archived report is a point-in-time
  compliance record. `_buildReportSnapshot(projF, saved)` captures, at archive
  time, everything the report renders: `recipients` (the Distributed-To
  list), and per section the `countsLabel` + `tableHtml` (built with the SAME
  `_buildSectionPreviewTable` the live preview uses, so it matches exactly), plus
  `projName`/`projPid`/`periodLabel`/`brand`. Stored in `pi_report_archive.snapshot`
  (jsonb; migration `sql/2026-07-25_report_archive_snapshot.sql`).
  **NEVER recompute an archived report from live data** — a report issued in July
  must still read identically in September even if an interaction is later
  back-dated into its period, or the archive stops matching the .docx the client
  already has. Renderers: `_buildArchivedPreviewHTML` (desktop) and
  `renderArchivedReportHTML` (portal) both read the snapshot and fall back to
  narrative-only + an explanatory note when `snapshot` is null (pre-feature rows —
  their table data was never captured and cannot be recovered).
  The frozen `tableHtml` is inline-styled and self-contained so the portal renders
  it identically without duplicating desktop CSS. `_rptBrandHeader(modeOverride)`
  takes an optional brand so archived copies keep the letterhead they were issued
  under.
  **Demoted, not removed, as of Sep 2026** — see above. It is now the AI trend
  tool's input and the fallback render for a grandfathered report with no
  `docx_path`, not "the record" for a report that has a real file attached.
- **Project Status Report (replaced the AI trend analysis, July 2026).** Button in
  the Report Archive: `generateTrendSummary()` (name kept; UI says "AI: Project
  Status Report"). A trend gets vaguer as reports accumulate, so this reports
  POSITION instead: it compares three fixed anchors (baseline / last report / now)
  rather than N reports, so output stays constant-size at report 30.
  - `_buildStatusMetrics(projF, archives)` — schedule % elapsed vs deliverable %
    complete, pace verdict (on/slipping/behind), projected completion at the rate
    since project start, commitments fulfilled/outstanding/overdue, open issues +
    age of oldest, engagement delta vs previous period. Most rows compute from LIVE
    project data, so the scorecard works even with no archive history.
  - `_statusScorecardHTML(m)` — inline-styled TABLE (not flex/CSS classes) so it
    survives the print window, the portal and a paste into Word.
  - `_buildTrendComparison(archives)` — deterministic diff of the frozen
    `snapshot.trendFacts` across archives (issues closed / persisting / new,
    commitments fulfilled vs outstanding, deltas). **Matching and arithmetic are done
    in code, never by the model** — an LLM asked to diff lists mis-states which item
    closed, which a compliance document cannot carry. The model narrates computed
    facts it is told are authoritative.
  - `snapshot.trendFacts` (added to `_buildReportSnapshot`) freezes per-period:
    interactions + channel mix, open follow-ups, issues (title/status), commitments
    (text/status/due), deliverables (title/status/pct), sentiment split, external
    contact count, events. Archives predating it degrade to narrative-only and the
    prompt says so rather than inventing movement.
  - **Reads the final .docx (Oct 2026).** For each archived report with a
    `docx_path`, `_archiveDocxProse(rec)` downloads it
    (`/storage/v1/object/authenticated/report-files/…`, the staff session),
    unzips with the embedded JSZip and `_docxProseFromXml` keeps TOP-LEVEL
    body paragraphs only — tables (stakeholder names; the figures come from
    computed facts) and header/footer parts are never read. Capped at
    `DOCX_PROSE_MAX_CHARS` (8000, ~2k tokens) per report, cut on a word and
    flagged. No file, or an unreadable one → the archived wording. Every
    report in the prompt is labelled `SOURCE: final delivered report (.docx)`
    or `SOURCE: archived draft wording (no final .docx attached | could not be
    read)`, and the system prompt ranks the final file as the report of record
    and the computed facts above both. The period falls back to the
    snapshot's `periodLabel` when the columns are blank. The confirm states
    how many came from the final file and estimates tokens/cost from the
    actual text (Sonnet 5.5 $2/$10 per MTok). Measured sizes: archived
    digest ~250–600 tokens/report; .docx files are 165–275 KB, mostly images.
    Guarded by `test/tests/76-status-report-reads-docx.test.js`.
  - Delivery is deliberate: generated on demand, held in `_lastTrendResult`,
    editable, printable — persisted ONLY via `publishClientTrend()` to the portal.
    The status report is derived analysis; the archived reports are the record.
- **Report prompt architecture (July 2026).** Three distinct system prompts so the
  sections don't compete: `_claudeSystemPrompt()` (generic), `_claudeSectionSystemPrompt()`
  (defers to each task's stated length — the shared one's "2-4 sentences" cap was
  truncating richer sections). The executive-summary prompt went with the AI
  overall summary (Oct 2026, see "Report at a glance"). **The concerns section
  owns the reporting date range.** "Draft all sections" = one call per section.
- **`_fmtMDY(d)`** → mm/dd/yyyy for table cells; **`_fmtDateRange(a,b)`** → "July 6 –
  August 7, 2026" for prose/AI facts; `fmt(d)` → "Jul 6, 2026" for headers. Feeding
  raw ISO to the AI makes it echo ISO in the narrative.
- **`ARCHIVE_LIMIT = 50` per project** (10 → 30 → 50 during Aug 2026; this line
  claimed 50 long before it was true in code). The limit BLOCKS rather than evicting —
  an archived report is a compliance record, so nothing is auto-deleted.
  **Storage is not the constraint; the boot payload is.** `loadAllData()` fetches
  `report_archive` with `select=*`, so every frozen snapshot for every project is
  downloaded on every page load. Measured on the demo seed: ~6 kB raw per
  snapshot, up to 27 kB for a whole row, and a real report with a long
  interaction table will be bigger (the frozen `tableHtml` is inline-styled on
  purpose so the portal renders it standalone). **50 is only safe because the
  boot payload was fixed** — see the `SB_LAZY_COLS` note below. Do not put
  `snapshot` back into the bulk fetch.
- `_archiveReport(projF)` — async. **`exportPIDocx()` does NOT call it** (this
  line used to claim it did); archiving is deliberate, via the "Save to archive"
  button → `manualArchiveReport()`. Returns **true only if a snapshot actually
  reached the database**, and reports its own failure — the caller must not
  announce success on its own. It previously swallowed both the empty-draft and
  the failed-insert cases while `manualArchiveReport()` said "Draft saved to
  archive" regardless, i.e. it told the consultant a compliance record existed
  when none did.
- **Snapshots are fetched lazily** (`SB_LAZY_COLS` + `_sbSelect()`): the boot
  `sbGet` for `report_archive` selects every mapped column EXCEPT `snapshot`, and
  `_archiveEnsureSnapshots(recs)` pulls them by id when a report is previewed or
  the status report runs. `fromSB` leaves a lazy column's key **absent** rather
  than defaulting it, so callers can tell "not loaded" from "stored as null" (a
  null snapshot is a genuine pre-snapshot row and renders an honest note).
  Safe because `report_archive` never goes through `DB.set`/`DB._sync`, and
  `toSB` omits undefined values, so a partial `sbUpdate` (e.g. the share toggle)
  cannot null the column. Covered by `test/tests/08-archive-lazy.test.js`.
  **`client-portal.html` still fetches snapshots eagerly** — it only pulls
  `client_visible` rows for one project, so the payload is small, but the same
  treatment applies if that ever grows.
- **Save to archive freezes what is ON SCREEN (Nov 2026).** Found via test 38
  failing ~1 in 10 under load: a second report archived with the FIRST one's
  title. Three gaps: `_rptDoSave` returned at once while a save was in flight
  (so the localStorage copy `_archiveReport` read was never updated); a
  self-conflict retry was not awaited, and `_rptHandleConflict` bound itself to
  whichever editor was open by then; and the preview's re-capture
  (`captureFormState` → `loadReportSections`) writes the cached draft back over
  localStorage. Now the local copy is written even mid-save, a forced save
  waits for the one in flight (`e.savePromise`) and saves again, the conflict
  retry is awaited and tied to its own session, and `_archiveReport` uses
  `captureFormState()` when the editor is open for that project. Guarded by
  `test/tests/120-report-archive-waits-for-save.test.js` (fails on the old code).
- `deleteArchivedReport(archiveId)` — async, re-renders `#rpt-archive-panel` in place
- `_buildArchiveHTML(projF)` — renders archive list + AI trend button (shown when 2+ archives)
- `generateTrendSummary()` — async, sends all archived report digests to Claude Haiku, renders trend narrative in `#trend-result`

### Claude AI integration
- API key stored obfuscated (XOR+base64) in localStorage key `compass_claude_api_key_v2`
- `_getClaudeKey()` / `_setClaudeKey(key)` — read/write helpers
- `_claudeNarrative(systemPrompt, userContent, maxTokens, model)` — shared
  narrative wrapper; default model `CLAUDE_TEXT_MODEL`, length 400.
- **Models live in TWO constants only (Oct 2026):** `CLAUDE_TEXT_MODEL =
  'claude-sonnet-5-5'` (every narrative — PI report sections, overall and
  executive summaries, the Project Status Report, close-out highlights — plus
  the contact importer's image/PDF path) and `CLAUDE_FAST_MODEL =
  'claude-haiku-4-5'` (pasted-text contact import), plus `CLAUDE_COMMLOG_MODEL`
  (= the text model) for the close-out log summary — no Opus anywhere since the close-out comm-log comparison chose Sonnet (step 5).
  Upgraded from Sonnet 5 /
  `claude-haiku-4-5-20251001`, same price. All narratives on one model keeps
  the report's one prose voice — never switch a single call.
- **`_claudeRequest(key, body)` is the ONLY fetch to the Messages API.** For the
  text model it adds `output_config.effort = CLAUDE_EFFORT` ('low') and
  `CLAUDE_THINKING_HEADROOM` (1500) on top of the caller's `max_tokens`:
  Sonnet 5.5 always thinks (`thinking: {type:"disabled"}` is a 400 — never send
  it), and thinking counts against `max_tokens`, so without headroom a 400-token
  narrative could come back cut off or empty. Caller lengths are therefore the
  REPLY length; the prompts' word limits hold length, not max_tokens. No
  `temperature`/`top_p` (non-default values 400 on this model).
  It also opts into server-side fallback (`fallbacks: "default"`, header
  `anthropic-beta: server-side-fallback-2026-07-01`; CORS allows the header —
  checked against the live preflight). If the API rejects that option with a
  400, the call retries once without it and `_claudeNoFallback` stops sending
  it for the session. **A refusal** (HTTP 200, `stop_reason: "refusal"`) throws
  an Error with `.refusal` — narratives show it as a "declined (category)"
  warning, never as an API error, and write nothing. Fallback only retries
  `cyber` / `frontier_llm` declines; a `general_harms` false positive on PI
  text would surface as that warning. The fast (Haiku) path gets no effort and
  no fallback — Haiku rejects `effort`.
- Not verifiable from the sandbox (no API key): the PROSE on Sonnet 5.5. The
  request shapes and every failure path are covered by
  `test/tests/59-claude-model-requests.test.js` (32 checks, the Messages API
  intercepted at the network layer), which also asserts the model ids and the
  API URL appear nowhere else.
- CSP `connect-src` includes `https://api.anthropic.com`
- Confirmation dialog required before bulk AI calls (cost estimate shown)

## IN PROGRESS — Client reporting redesign (locked plan, July 2026)

**Problem being fixed:** the standalone **Client Summary tab** (in Reports)
regenerated "recent" + "full" AI narratives from raw project data — a second
pipeline parallel to the PI Report Editor, redundant with the reports the
consultant already emails clients, and redundant with the Report Archive's
"AI: Summarize PI trend". Confusing for consultant and client.

**New model (simpler):** the portal's summary area = (1) ONE current curated
**trend narrative** (consultant edits before publish) + (2) a list of **shared
PI reports** (consultant toggles which archived reports are client-visible),
rendered in-portal + downloadable. No section suppression — full transparency
(sentiment matrix, interaction notes all OK per Jeff). Kill the Client Summary
tab and its raw-data regeneration entirely.

**Locked decisions:** (1) reports both render in-portal AND download; (2) no
section-level curation — everything a report contains is client-safe; (3)
single current trend, prior ones kept as history.

**Data model:**
- `pi_report_archive` → add `client_visible boolean default false`; portal reads
  rows where true. (Remember the GRANT.)
- `pi_client_summaries` → repurposed with NO schema change: trend text in
  `content_full`, `content_recent` unused, latest `published_at` = current
  trend, older rows = history.

**Build order (ALL CODE SHIPPED — migration CONFIRMED run 2026-07-24):**
1. ✅ Migration: `sql/2026-07-06_portal_shared_reports.sql` — add `client_visible`
   + idempotent grants. **CONFIRMED applied 2026-07-24** — verified all three parts
   present (client_visible column, `anon_portal_read` policy, anon UPDATE grant).
2. ✅ Cirrus Cc Report Archive: "Share with client" toggle per archived report
   (`toggleReportShared()` flips `client_visible`); trend button → generate →
   editable textarea → "Publish trend to client portal" (`publishClientTrend()`,
   keeps human gate). Client-portal status line in archive header.
3. ✅ Removed Client Summary tab + `generateClientSummaryDraft()` +
   `publishClientSummary()`. Stale `S.rptTab==='client-summary'` normalized to
   'reports'.
4. ✅ Portal (`client-portal.html`): "AI Summary" nav → "Project Updates" (→ "Project PI Reports", Oct 2026);
   both boots fetch `pi_report_archive?client_visible=eq.true` into
   `_sharedReports`; `renderSummary()` → current trend (`content_full`) + trend
   history + shared-reports list. `renderArchivedReportHTML()` renders sections
   read-only (mirrors desktop `_buildArchivedPreviewHTML`); `printSharedReport()`
   opens a clean print window = v1 "download" (true .docx deferred).
5. ✅ **End-to-end test — DONE** (Aug 2026), automated rather than manual:
   `test/tests/38-client-reporting-e2e.test.js` (27 checks) archives two
   reports, shares ONE, publishes a trend, opens the portal by token and
   asserts the shared report and the trend render while the unshared one does
   not. Verified failing against three injected faults: a snapshot that
   recomputes instead of freezing, a share toggle that writes nothing (the
   migration-not-run case), and a portal that drops its `client_visible`
   filter — which leaks an unshared report to a client.
   **Its most valuable assertion is the freeze.** After archiving it
   back-dates an interaction INTO the archived period and asserts the stored
   `tableHtml` is byte-identical and the client still sees what was issued.
   That is the entire reason snapshots exist and nothing was checking it.
   Two things it turned up, both real:
   - `loadReportSections()` prefers the Supabase draft and writes it back over
     `localStorage`, so pre-seeding `pir4_pi_reports_<id>` is silently
     discarded once a draft exists. Drive the editor inputs instead.
   - `client_visible` is `not null default false` in production but has no
     default in the generated harness schema, so a fresh row is `null` there
     and `false` in the field. Benign direction, but assert "not true" rather
     than `=== false`, and pin the production shape by reading the migration.
   A manual walkthrough on real data is staged separately in
   `sql/sr154-report-test/` — three periods whose state MOVES between archives,
   because only `auto-concerns` is period-bounded and a trend over static data
   has nothing to diff.

**Cross-app:** reports module is desktop-only — mobile/importer unaffected.
