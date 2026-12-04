# PI Close-Out report (steps 1-6)

_Moved verbatim from CLAUDE.md on 2026-12-04. "Above"/"below" in these notes may point to a section now in another file — grep `docs/notes/` and `CLAUDE.md` for the heading._

### PI Close-Out — step 1 of 6 BUILT: the intake (Oct 2026)
The final deliverable to the client (for UDOT, the Region SCM), modelled on
Jeff's `pi-closeout-report` skill and the 19739 / 17894 packages. Table
`pi_closeouts` (`sql/2026-10-03_closeouts.sql`) — **one row per close-out, not
per project**: a Final plus optional interims ("Year 1"), Final listed first.
**Staff-only** (`not pi_is_portal_client()`, anon revoked): the intake holds
internal narrative pointers and is a working draft, never client-facing.
- **TYPE-DRIVEN.** `report_type` keys `CLOSEOUT_TYPES`; only
  `'udot-construction'` (UDOT Construction-Phase PI Close-Out) exists. ROW,
  water-use study and NEPA/EA close-outs are planned as further TYPES reusing the
  same field kinds (`project`, `reline`, `compass`, `rows`, `deliverables`,
  `newsletterCount`, `metrics`, plus plain inputs) — a new type is a config
  entry, not a schema change. Do not bend the construction type to fit them.
- **Counts are NEVER stored.** `_closeoutFacts(projId)` computes interactions,
  inbound calls (Phone · Incoming), stakeholders, archived PI reports, events,
  issues, commitments kept, deliverables live. The intake only holds what
  Cirrus Cc cannot know. A typed **override** is allowed per metric and is to be
  footnoted in the report as the consultant's figure.
- **Only recipient and signature are required.** An empty optional section reads
  "Left out of the report" — it is omitted, never padded. `_coSectionState` is
  the one rule; the tab card and the intake header both go through `_coOverall`
  so they can't disagree.
- **Newsletter edition count** comes from newsletter deliverables with a
  contracted quantity (sum of `deliveredCount`); `null` when none is tracked,
  and the intake then asks for a typed count and says why.
- **Delivery-against-scope wording defaults from the deliverable's status**
  (`_coDefaultWording`) so an untouched row can never claim "Delivered" for a
  deliverable Cirrus Cc has as Not started. Saved per deliverable id under
  `intake.deliverables[id] = {wording, evidence}`.
- New close-outs carry the **signature block** from this user's most recent
  close-out (signature keys only), suggest the **UDOT region** from the
  project's county (`UDOT_REGION_BY_COUNTY`; unknown county → no guess), and
  date to today.
- Autosave: `_coSet` → `_coSaveSoon` (700 ms) → `_coSave`, serialized; a failed
  save stays dirty and retries on the next edit or on leaving.
- Attachment stitching (weekly reports, logs, photos into one PDF) stays
  OUTSIDE the app — `merge_package.py` via the skill.
- **All six build steps are done** (step 6, charts, below), and the comm-log
  model is chosen (Sonnet 5.5, step 5). Tribal stays parked. A separate ROW close-out TYPE is planned for
  projects where ROW outreach is the whole engagement.
- Covered by `test/tests/55-closeout-intake.test.js` (50 checks).

### PI Close-Out — step 2 BUILT: the report document (Oct 2026)
"Report" (on the tab card, and "Report →" in the intake topbar) opens
`renderCloseoutReport()`: narrative slots on the left, a live page preview on the
right, letterhead select and **Export .docx** in the topbar. `S.coView`
(`'intake'`|`'report'`) picks which screen `renderReports` hands the view to.
- **ONE document model, two renderers.** `_coReportDoc(co)` builds the report
  as a list of blocks (`p` with runs, `section`, `title`, `break`, `todo`);
  `_coBlocksHTML` renders the preview and `_coBlocksDocx` the WordprocessingML.
  Nothing builds report content anywhere else — that is what keeps the preview
  and the client's file identical. Add a section by adding blocks in
  `_coReportDoc`, never by writing XML or HTML for it separately.
- **Prose lives in `intake.draft[slot]`**, one paragraph per line: `letter`,
  `hl-<id>` (seven PI Highlights, `CLOSEOUT_REPORTS[type].highlights`),
  `commlog`, `lessons` (a line `Heading: text` prints as a bold run-in heading).
  Steps 4–5 draft INTO these same slots, so the consultant always edits one
  place. `_coSet` handles `data-dr`.
- **Everything else is assembled from the intake**: address block, date
  (mm/dd/yyyy), Re: line, salutation (derived "Dear <name>," when none typed),
  signature, and the link lists under highlights — news, website + project
  email (mailto), newsletter editions WITH a link, social posts with an indented
  `comment sample:` line (`@user: text` → bold user). Links print as their
  label and are real hyperlinks (External relationships `rIdCoL<n>`, added to
  `document.xml.rels` at export); the raw URL never prints. `_coSafeUrl` only
  makes http(s)/mailto live — a `javascript:` or blank URL prints its label
  with a `[link missing]` flag rather than vanishing.
- The region select stores "Region One"; the letter prints "UDOT Region One",
  and an office address whose first line is the same region (either spelling)
  doesn't repeat it.
- **Placeholders are yellow highlights in both renderings** (`hl` runs):
  missing recipient, address, letter body, a highlight heading that has links
  but no text, the photo-gallery spot. Export counts them (photo spot excluded)
  and `confirm()`s before writing — finishing in Word is allowed, shipping one
  unnoticed is not.
- **Inclusion rule:** a highlight heading prints only with text or links; the
  highlights, comm-log and lessons sections only when they have content.
  Commitments to the Public only when the project has commitments. Each section
  shows an "In the report / Left out / Next step" pill with the reason.
- `todo` blocks marked what step 3 would build; step 3 replaced them all (the
  renderers still skip `todo` on export if one is ever used again).
- **Letterhead**: the skill's `SCM_CloseOut_Template.docx` is the SAME Sunrise
  letterhead as the embedded `_piDocxTemplate` (header/footer images byte-identical),
  so it is reused, not embedded again. Per close-out choice in
  `intake.letterhead` (default Sunrise; Sunrise Alt / UDOT / off). Off strips
  the header but keeps every hyperlink relationship. `_firstPageHeaderOnly`
  applies as everywhere else.
- File name `<PIN> <Route> PI Close-Out Report.docx` (interim: label instead of
  route). Ends with a page break, the photo placeholder and `<REPORT END>`, as
  the skill does. Attachment stitching stays in `merge_package.py`.
- Covered by `test/tests/56-closeout-report.test.js` (55 checks: preview AND
  unzipped .docx, every hyperlink resolving to an External relationship, three
  letterheads). Verified independently with **python-docx**: opens cleanly,
  first-page header only, 5 external hyperlinks, paragraphs in letter order.

### PI Close-Out — step 3 BUILT: the counted sections (Oct 2026)
`_coReportDoc` now builds four data sections as real tables (block type
`table`: `cols[{h,w twips}]`, `rows[[cell]]`, `boldCol`; a cell is a string or a
run array, so a placeholder can sit in a cell). `_coBlocksHTML` renders
`.co-doc-tbl`; `_coBlocksDocx` renders `<w:tbl>` with a repeating navy header
row (`tblHeader`), fixed layout, zebra rows, `cantSplit`. The `todo` block type
is no longer used.
- **PI Program at a Glance** (always): duration, PI reports, stakeholders,
  interactions + span, inbound calls, issues + resolved, events, commitments
  kept, website visits (last intake reading), subscribers, email updates,
  ROW parcels, custom metrics. **Every figure not counted by Cirrus Cc** (an
  override, an intake reading, a typed count, a custom metric) is marked **†**
  with a footnote, so the table says where each number came from.
- **Commitments to the Public** (only if any): counted intro sentence + table
  Commitment | Made to | Outcome ("Kept mm/dd/yyyy" / "Outstanding — due …").
- **Right-of-Way & Property Owner Outreach** (only if the project has parcels):
  optional narrative slot `draft.row` + a COUNTS-ONLY table from
  `_closeoutRowFacts()` (built on `_parcelStats`): parcels by take type, owner
  identified, party with authority to sign identified, distinct logged contacts
  with owners and their representatives, notice / legal description / design
  exhibit shared, sentiment counts. **No owner names or concerns, ever** — the
  report goes to the client; a closing line says the detail went to the ROW
  agents separately. Guarded by asserting no owner surname reaches the preview
  or the .docx.
- **Delivery Against Scope of Work** (only if deliverables): Committed
  Deliverable | Status | Evidence. Quantities read "(7 delivered)" — never
  framed as over/under. Missing evidence is a `[evidence not named]` placeholder
  IN the cell; `_coHoleCount()` counts table cells too, so export's
  placeholder warning includes them. Footnote cites the scope document + date.
- Verified independently with **python-docx**: four tables, correct headers
  and row counts. Covered by `test/tests/57-row-outreach-closeout.test.js`.

### PI Close-Out — step 4 BUILT: AI drafting for the PI Highlights (Oct 2026)
Each highlight box has **✦ AI Draft**; the PI Highlights box has **✦ Draft all
highlights**. Same discipline as the PI report editor — facts computed in code,
the model narrates, never counts.
- `_coHighlightFacts(co, hid)` → `{lines, notes}`. `lines` come from Cirrus Cc +
  the intake, per heading (`CO_HL_TASKS` holds each heading's task and word
  budget, taken from the reference reports: outreach ~180, website ~120,
  concerns ~120, coord ~70, email ~60, traffic ~60, social ~50). `notes` = what
  is already typed in that box, sent as AUTHORITATIVE ("include every point").
  That is how facts Cirrus Cc has no record of (a traffic-app alert, a
  press-release template) reach the paragraph: type two lines, then draft.
  Re-drafting a box therefore rewrites the current text, keeping its points.
- **Web and email addresses are never in the facts** — they print as links
  under the paragraph, and a model that has them repeats them. The hotline
  number IS a fact, since it prints nowhere else.
- Concerns facts: inbound count + by nature + by subject, issues escalated (or
  "No issues were escalated"), issue titles/status, and the intake's concerns
  and praise pointers. Inbound = `direction !== 'Outgoing'`, the same split the
  overall summary uses.
- **Refusal:** no facts and no notes → no call, a toast says to type notes.
- `_coCloseoutSystemPrompt()` — the Sunrise close-out voice from the skill:
  first-person plural ("our team"), past tense, warm, not boastful, 9th–10th
  grade, one paragraph, no invented numbers/names/quotes, no addresses, don't
  repeat the heading. Default model (`_claudeNarrative`'s Sonnet), like every
  other report narrative.
- `_coHighlightDraftCall()` is the ONE place a highlight is requested; both
  buttons go through it (parity by construction). Draft all drafts only EMPTY
  headings that have facts — never overwrites typed text in bulk — runs 4 at a
  time via `_mapLimit`, and confirms count + cost first.
- Output: a repeated heading is stripped, paragraphs become lines (the slot's
  one-paragraph-per-line format). A failed call leaves the box untouched.
- Covered by `test/tests/58-closeout-ai-highlights.test.js` (32 checks,
  `_claudeNarrative` stubbed).
- Not AI-drafted (yet): lessons and the ROW narrative stay typed. The
  Communications Log Summary is step 5 (below); the cover letter is below.
- **Cover letter ✦ AI Draft (DEV, Nov 2026, Jeff).** `coDraftLetter` →
  `_coLetterRequest` / `_coLetterFacts` (next to `coDraftCommlog`): three
  paragraphs (~280 words, max 340) in the reference letters' shape — thanks +
  what was built and why; public response and outcome; what follows. Facts:
  counts from `_coFactsFor`, inbound by nature, scope deliverable types, the
  intake's **Project description** (`projDesc`, new, Narrative pointers),
  praise and concerns, **What follows the letter** (`letterAttach`, new), the
  report's own sections (`_coLetterContents`, so it never names a left-out
  section) and the PI Highlights already written. The box's text is notes; a
  returned salutation/sign-off is stripped. **📎 Fill from the website PDF or a
  picture** (`coDescFromFile`) sends the file once to Claude as a document /
  image block and puts a 2–4 sentence description in `projDesc`; the file is not
  stored. Guarded by `test/tests/123-closeout-cover-letter.test.js` (fails on the old code).
- **Project documents — step 1 of the intake (LIVE, Nov 2026, Jeff).** The
  website page (saved as PDF), newsletters and flyers: what the public was
  told, whose CONTENT Cirrus Cc doesn't hold. Weekly PI reports and emails are
  left out on purpose (archived reports and the interaction log already have
  them). **📎 Add files** (`coAddDocs`, PDFs/pictures, ≤20 MB each, cost
  confirm from page counts) reads each file ONCE on `CLAUDE_TEXT_MODEL`
  (3 at a time) into `intake.docs = [{id,name,kind,date,summary}]`
  (`_coParseDoc`: KIND / DATE / SUMMARY / DESCRIPTION reply); the files are
  never stored. The first DESCRIPTION fills an empty `projDesc` (this replaced
  the one-file `coDescFromFile`). Summaries are editable / removable
  (`coDocEdit`, `coDocRemove`). `_coDocLines(it, kinds)` feeds the cover letter
  (all) and the highlights (outreach: website/flyer/other; website: website;
  email: newsletter; traffic: flyer/newsletter/website) — context, never counts.
  Pushed straight to LIVE on Jeff's word. Guarded by test 123.
- **Project documents fill the intake (LIVE, Nov 2026, Jeff).** Kinds
  (`CO_DOC_KINDS`): website, newsletter, flyer/mailer, press release, news
  article, scope of work / PI plan, construction schedule / traffic phasing,
  thank-you or commendation, survey or meeting summary, other (presentations
  and display boards left out on Jeff's call). The ONE read per file also asks
  TITLE / OUTLET / PRAISE / CONCERNS / ASSUMPTIONS (`_coParseDoc`; private
  people by role, officials may be named). `_coDocFill(it)` fills project
  description, praise, concerns, scope title/date/assumptions and deliverable
  evidence (`CO_DOC_EVIDENCE`: newsletter/flyer/press/website docs, named and
  dated, on the matching deliverable) — ONLY a box that is empty or still holds
  what it filled last time (`it.docFill`); typed text is never touched, and
  removing a document takes back only what it filled. News, press releases,
  newsletters and flyers get **＋ Add to Outreach log** (`coDocToOutreach`,
  the Outreach dialog prefilled; `_coDocOutreach` matches type + title or
  date → "✓ In the Outreach log") instead of a second list. The step's note
  says "Cirrus Cc reads each file…", never "Claude"; files over 25 pages are
  flagged in the cost confirm. `_coWorkProj()` = the close-out's project.
  Guarded by test 123 (fails on the old code).
- **A web address instead of a file (LIVE, Nov 2026, Jeff).** Under 📎 Add
  files: paste a URL → **🔗 Read web page** (`coAddDocUrl`). The link-preview
  function, asked `{url, text:true}`, returns the page's readable text
  (`pageText`: scripts/menus/headers/footers/forms dropped, `<main>`/`<article>`
  preferred, `TEXT_MAX` 20,000 chars) or, for a linked PDF, the PDF itself
  (base64, ≤ `PDF_MAX_BYTES` 10 MB) — same address rules, same staff check.
  It is then read once like a file; only the summary, `url` and `readOn` are
  kept (the card links to the page, "what it said then"). A page with under
  `TEXT_THIN` (300) chars or a sign-in wall comes back `thin` and is refused
  with "save it as a PDF". Function deployed: DEV v4, LIVE v2. Guarded by
  tests 92 (reader) and 123 (intake).
- **The intake's lessons print (LIVE, Nov 2026, Jeff).** Lessons typed in
  the intake (`it.lessons`) used to show only as a reference beside the
  report's empty Lessons box, and the section read "Left out". `_coReportDoc`
  now prints `draft.lessons` when it has text, else `it.lessons` (same
  "Heading: text" run-in rule); the editor says so. Guarded by
  `test/tests/124-closeout-lessons-from-intake.test.js` (fails on the old code).
- **The close-out counts external & public only (LIVE, Nov 2026, Jeff).**
  Seen on SR-201: the report package said 43 interactions, the close-out 56;
  the 13 were contacts marked Internal. `_coProjInts(pid, w, incInternal)`
  (`_intIsExternal`, links via `_coExtIds`; an anonymous caller counts) now
  feeds `_closeoutFacts` (interactions, inbound calls; stakeholders = external
  links), `_coFigures`, `_coHighlightFacts`, `_coCommlogFacts` and
  `_coLetterFacts`. Program metrics has **Include internal project-team
  contacts in the counts** (`it.includeInternal`, `coSetIncInternal`); ticked,
  the Glance table footnotes it. Events and outreach are counted either way.
  Guarded by `test/tests/125-closeout-external-only.test.js` (fails on the old
  code); tests 55/58/60/61/95/123 now expect external counts.
- **Dated outreach links (DEV, Nov 2026, Jeff).** Under the PI Highlights a
  logged social post prints "(Mar 6, 2026 – UDOT Instagram – 1,863 reactions ·
  29 comments)" and a logged news story "(date – outlet – title)" — the date
  first, from the Outreach log (`_coHighlightLinks`). Newsletter editions were
  already dated; typed intake rows print as typed. Counts read singular for one
  (`_outCountLabel`: "1 reaction", "1 share") everywhere counts print.
  Guarded by `test/tests/95-closeout-window-outreach.test.js`.

### PI Close-Out — step 5 BUILT: the Communications Log Summary (Oct 2026)
**✦ AI Draft** on the Stakeholder Communications Log Summary box. The one long synthesis in the app: the model READS the whole
interaction log for themes, notable exchanges and resolutions, outreach
cadence and tone — but still never counts it.
- `_coCommlogFacts(co)` → `{counts, issues, log, notes}`. **COUNTS are computed
  here** (total, span in words + months, outbound vs inbound, outbound/month,
  by channel / subject / nature / stakeholder type, distinct named
  stakeholders and organizations, unnamed public contacts) and sent as
  "authoritative; use exactly". The log follows, oldest first, labelled "Do
  not count from it". Issues go as their own authoritative block with status
  and resolution summary — that is where "how each was resolved" comes from.
- **Privacy by construction:** `_coWho()` names who a contact was by TYPE and
  ORGANIZATION only ("Business: Logan Auto Body", "Resident", "Member of the
  public") — a stakeholder's personal name is never put in the facts. Summaries
  are staff text and can still contain a typed name, so the task also says to
  refer to private individuals by role, never by name, phone or email. Guarded
  by asserting no linked stakeholder's name appears in any `who`; verified to
  FAIL when `_coWho` is made to return names.
- Summaries are trimmed to `CO_COMMLOG_SUMMARY_CHARS` (300) per line, so a big
  project's log stays affordable; the confirm shows the interaction count, the
  approximate tokens and an estimated cost before any call.
- **Effort `medium` for this section only** (`CO_COMMLOG_EFFORT`); every other
  narrative stays `low`. `_claudeNarrative(..., model, {effort})` and
  `_claudeRequest` let a caller's effort win, with thinking room by effort
  (`CLAUDE_HEADROOM_BY_EFFORT`: low 1500 / medium 4000 / high 8000). Length is
  ~350 words, ceiling 450, 3–5 paragraphs (each becomes a line in the slot).
- **Model: Sonnet 5.5, chosen Oct 2026.** A temporary "Compare models" tool
  drafted the same request on Sonnet 5.5 and Opus 5.5 side by side on a real
  project's log; Jeff picked Sonnet, and the tool (`coCompareCommlog`,
  `coPickCommlog`, `CLAUDE_STRONG_MODEL`) was removed. **To switch this one
  section back to Opus:** set `CLAUDE_COMMLOG_MODEL` to `claude-opus-5-5` — one
  line. `_claudeRequest` tunes whatever that constant names (effort, thinking
  room, fallback) and `_coCommlogCost` prices Opus by id, so nothing else
  changes; test 59's model-id list would need Opus added back. Opus is used
  nowhere else, so the reports keep one prose voice.
- Refusal: a project with no interactions makes no call and says why.
- **No API key → one message, first.** All three close-out AI buttons (the two
  highlight buttons and the log summary's AI Draft) call `_coHasKey()` before
  anything else. Seen live: without a key, Compare models asked the cost
  confirm and then opened a window of two empty "No draft returned" boxes,
  with the real reason only in a toast. The message names the Settings card
  ("Claude AI Narrative Generation"). Asserted in test 60.
- Covered by `test/tests/60-closeout-commlog.test.js` (33 checks, Messages API
  intercepted at the network layer: model, effort, max_tokens, identical
  compare requests, nothing changing until a pick).

### PI Close-Out — step 6 BUILT: Stakeholder Engagement in Figures (Oct 2026)
A computed section after the Communications Log Summary (`_coFigures(co, it)`,
next to `_coReportDoc`). Nothing to write; it prints whenever the project has
interactions or the intake has 2+ website readings. Contents, each omitted
(with the reason on the section pill) when there isn't enough data:
- **Figure: contacts per month**, outbound (blue) stacked under inbound
  (orange, 45° hatch) — `_coMonthly` fills empty months, switches to quarters
  past 36 months, and an undated-contacts note says how many were left out.
  Outbound = `direction === 'Outgoing'`, the same split everywhere else.
- **Table: contacts by channel** — Outbound / Inbound & in-person / Total, with
  a total row.
- **Figure: inbound and in-person contacts by subject** — inbound only (the
  team's own outreach topics are not what the public raised). Top 8 bars; the
  long tail is a "Plus N contacts across M other subjects" note, NOT an
  "other" bar (on the demo seed's free-text subjects it dwarfed every real bar).
- **Figure: contacts by type of stakeholder** — via `_coWho(...).split(':')[0]`,
  so types only, never a name (asserted).
- **Figure: cumulative website visits** — line from the intake's readings.
  `_coWhen()` reads only typed forms ("Oct 2025", "2025-10", "10/2025"…) —
  `Date.parse` alone accepts "Week 3" — and falls back to even spacing in the
  order entered, with a note saying so.
- **Table: issues escalated** — title, category, raised, outcome. Descriptions
  and resolution notes stay internal (titles are already in the portal).

**One drawing, two renderings.** Each chart is an SVG string in a `chart`
block: `_coBlocksHTML` inlines it; `_coBlocksDocx` emits an inline picture and
`exportCloseoutDocx` rasterizes the SAME string with `_coSvgToPng` (canvas,
3× → ~290 dpi), adds `word/media/coChart<n>.png`, `rIdCoImg<n>` relationships
and a png content type (the Sunrise template had none). `<wp:extent>` and
`<a:ext>` are written from one value — the letterhead-logo stretching bug was
those two disagreeing. Captions are `keepNext` so a figure never strands its
caption. Chart specs follow the dataviz rules: one y-axis, fixed series order,
4px rounded bar ends, 2px gap between stacked segments, one direct label (the
peak / the last reading), palette validated (blue `#2a78d6` / orange
`#eb6834`), hatch so the two series survive a black-and-white printer.
Verified with python-docx (4 inline shapes at 6.5"). Covered by
`test/tests/61-closeout-charts.test.js` (29 checks; verified to fail when the
subject chart counts outbound contacts or the two extents disagree).
