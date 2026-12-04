# Outreach log, campaigns, link preview

_Moved verbatim from CLAUDE.md on 2026-12-04. "Above"/"below" in these notes may point to a section now in another file — grep `docs/notes/` and `CLAUDE.md` for the heading._

## Outreach log (Part B) — steps 2b, 2c and 3 BUILT on DEV (Oct 2026), not released
Scoped with Jeff (Oct 2026): a dated log of outreach ACTIONS with campaigns,
a link + preview, and dated engagement readings. NO scraping, NO mention
monitoring, NO comment themes. Desktop only, staff-only. Not interactions —
nothing here counts as one (asserted). Steps: (2a) link test ✅ → (2b) table +
Outreach view ✅ on DEV → (2c) PI report section + quick report → (3)
close-out link-up — 2c and 3 ✅ on DEV (2026-10-20).
- **`sql/2026-10-20_outreach_log.sql`** (applied to DEV 2026-10-20; paste on
  LIVE at release): `pi_outreach_campaigns` (project, name; unique per project,
  case-insensitive), `pi_outreach_actions` (date, type, party = who did it,
  url, title, outlet, author, description, internal note, campaign),
  `pi_outreach_readings` (read_on, reactions / comments / shares / views —
  NULL = not shown, never 0 — and `source` automatic | screenshot | typed).
  Readings are added, never overwritten, so counts read "as of" a date.
  Staff-only (hotline pattern: `*_staff_all` + restrictive `pi_staff_or_client`,
  anon revoked). Types `OUTREACH_TYPES`, parties `OUTREACH_PARTIES` ('PI team' /
  'Client' / 'Media & third party').
- **"Client", not "UDOT" (2026-10-21, Jeff: the product will serve clients
  other than UDOT).** `party` stores 'Client'; every surface shows the
  project's own `client` (`_outPartyName` / `_outClientName` / `_outPartyTally`;
  "Client" when blank), so SR-154 reads "UDOT Region 2" and Logan "Logan City
  Engineering". A stored 'UDOT' reads as Client (`_outPartyKey`); the migration
  ends with an update renaming them (DEV row 1 renamed via the connector).
  **Non-UDOT close-out TYPES and out-of-state firms are deliberately deferred**:
  a general close-out type when the first non-UDOT final report is due (from a
  real past report), other states with the 2027 multi-firm work. The UDOT
  close-out type stays UDOT — never generalize it.
- **Outreach vs events (2026-10-22, Jeff).** EVENT = a gathering (people
  together at a set time, in person or live online: attendance, attendees,
  Title VI form). OUTREACH = something sent, posted or published (a flyer,
  mailer, newsletter, email, post, story). INTERACTION = one-to-one. A
  hand-delivered flyer is outreach; a talk at a door is an interaction. The
  event dialog says so under Type; the Outreach log view says it under its
  title (`#out-defn`), not the Log outreach dialog (Jeff, 2026-10-23). "Email distribution" left `MEETING_TYPES` (an
  older event keeps its type in its own dialog); `OUTREACH_TYPES` gained Email
  blast, Flyer / door hanger, Mailer / postcard, and "Shared with a partner to
  distribute" (renamed from "Agency/partner coordination"; the migration
  renames rows). New columns `delivery` (`OUT_DELIVERY`: Hand-delivered /
  Mailed / Emailed / Posted online / Posted on site) and `reach` (integer),
  both in `NULL_CLEARS_FIELDS`; `_outReachText` shows "Hand-delivered · 450
  reached" in the log, quick report, PI report table, .docx, AI facts
  ("Reach recorded on N of M … in all", `st.reached`) and close-out lines
  (`CO_OUTREACH_MAP.print` → outreach highlight, `.blast` → email highlight).
  The bulk-email tool's button is now **Log in Outreach** (`logEmailAsOutreach`:
  Email blast, Emailed, reach = addresses, recipients in the internal note,
  then OPENS the new entry so campaign/description are finished at once) —
  it used to make an "Email distribution" event that put every recipient
  under "Events attended". LIVE had 4 distributions logged as 0-attendance
  events (ids 172, 179, 206, 209, project 16): paste
  `sql/fixes/2026-10-22_move_flyer_events_to_outreach.sql` on LIVE AFTER the
  Outreach release. Guarded by `test/tests/97-outreach-vs-events.test.js`.
  **Email blast tip (2026-10-22, Jeff's wording):** a NEW entry with type Email
  blast shows "Send to project contacts? Suggest Email contacts for simple
  outreach." (`#f-out-emailtip`, `_outTypeTip`). The link (`outGoEmail`) goes
  to Email contacts for the same project IN THIS TAB, asking first if anything
  was typed — deliberately not a new window: a second copy of the app holds
  its own data copy, and logging there plus saving here would log one email
  twice.
- **Nav "Outreach"** → `renderOutreach` (scoped by `S.projectFilter`, filters
  `S.outType` / `S.outCampaign` / `S.outSearch`): tiles (actions, by party,
  with counts, latest reactions/comments/shares), table with the LATEST reading
  of each action, its date and source. `openOutreachModal` / `saveOutreach` /
  `delOutreach` (readings deleted first) / `outDelReading`; "＋ New campaign…"
  in the dialog (`outNewCampaign`).
- **Read link** (`outReadLink`) fills only EMPTY fields — never over what was
  typed; the date and type follow the link until someone changes them
  (`data-touched`); a Proofpoint-wrapped address is replaced by the real one;
  counts fill the first reading as "read from the link". **Read counts from the
  link** takes a new reading. **From a screenshot…** (`outScreenshot`) sends the
  image to `CLAUDE_TEXT_MODEL` with a json_schema (nullable ints; "never
  estimate"); the numbers fill the inputs for checking, marked "from a
  screenshot". The screenshot itself is not kept. Typing a count marks the
  reading "typed". No API key → a message, no call.
- **`supabase/functions/link-preview/`** (`logic.mjs` + `index.ts`, the
  hotline pattern; DEV v3, verify_jwt OFF, staff checked inside via
  `pi_staff`). Reads og:/twitter: meta, `<title>`, JSON-LD (headline, author,
  datePublished, `interactionStatistic`) and counts written in the description;
  X and YouTube via their public keyless oEmbed (Facebook/Instagram oEmbed needs
  a Meta app token — not called). `tidy()` shapes it for a record: Instagram
  post date from the page text and caption as title; X post text as title
  (attribution trimmed); titles over `TITLE_MAX` (140) cut at a word with the
  full text kept as the description; no outlet → the site's address
  (`siteFromAddress`); a social link with only a page name → `partial` ("page
  name only"). `unwrapLink()` unwraps urldefense v2/v3.
- **Honest reader:** User-Agent `LINK_UA` names Cirrus Cc; never pretends to be
  facebookexternalhit/Twitterbot (asserted). A sign-in wall is reported as such.
- **Address rules (`urlProblem`)** at EVERY redirect hop (followed by hand, max
  5): http(s) only, ports 80/443, no IP literals, localhost, internal names or
  supabase hosts; 2 MB / 10 s caps. Stores nothing.
- **CORS lesson (first live test, 2026-10-20):** the browser sent only the
  preflight because the request carried `Prefer` (from `getAuthHeaders()`),
  which the function didn't allow — every link read "could not be reached".
  Calls to our own functions send only Authorization / apikey / Content-Type
  (as the hotline calls do); test 93 asserts no `prefer` header.
- **What the live link test showed** (5 real links): UDOT Connect → title only;
  Facebook → page name only; Instagram → caption + reactions + comments; PI
  email via Proofpoint → title; X → author + exact date, no counts. So counts are
  automatic for Instagram only; Facebook and X counts come from a screenshot or
  typing.
- **Manage campaigns** (Jeff, 2026-10-20): "Campaigns" button on the Outreach
  view → `openCampaignsModal` (needs a project): rename (`outRenameCampaign`;
  a duplicate name in any capitals is refused), add (`outAddCampaign`), delete
  (`outDelCampaign`) — the campaign's actions stay in the log with no campaign;
  their `campaignId` is cleared FIRST, so no saved action points at a deleted
  campaign (the FK also sets null).
- **Step 2c — reports (2026-10-20).** `_outreachStats(projF, pstart, pend)` is
  the ONE set of numbers: actions dated in the window, each with its newest
  reading ON OR BEFORE `pend` (a September report never shows an October
  reading); totals, by type, by party, by campaign. `_outreachFactLines` (AI
  facts), `_outreachPreviewTable`, `_outTallyText`, `_outTotalsText`.
  - **Quick report "Outreach log"** (`generateReport('outreach-log')`, card on
    Quick Reports, in the package and `QR_AI_REPORTS`): headline numbers (actions,
    by party, reactions, comments & shares), a by-campaign table, then every
    action with its latest counts and when/how they were read. Whole project
    history. **The internal note never prints** (reports go to clients).
  - **PI report section `auto-outreach`** ("Outreach — releases, posts and
    coverage"): all five hooks — `getAvailableSections`, `getSectionDesc`,
    `_buildSectionDraft` + its own `_sectionAIRequest` branch (~110 words,
    counts as given and "as of", no URLs, no names), `_buildSectionPreviewTable`,
    the counts label in BOTH `renderLivePreview` and `_buildReportSnapshot`, and
    the `.docx` branch (aggregate lines always; titles only with "Include data
    table" — no itemized `else`). It is **period-scoped**: added to
    `PERIOD_SCOPED_TYPES` (test 31 updated) and `TABLE_ELIGIBLE_TYPES`.
- **Step 3 — the close-out link-up (2026-10-20, Jeff: "limit the counts to
  the dates too").** An INTERIM close-out has required "Dates this interim
  covers" (`intake.periodFrom` / `periodTo`, field kind `period` in section 1;
  changing them redraws the form, `_coSetPeriod`). `_coWindow(co)` (null for a
  Final) + `_coInWin(date, w)`; `_coFactsFor(co)` = `_closeoutFacts(projId, w)`
  + `interim`, and EVERY close-out path uses it: interactions/inbound calls by
  date, events by `meeting_date`, issues by `date_raised`, commitments by
  `date_made`, PI reports by `archived_at`, stakeholders = linked by the end
  date (`added_date`), duration = the window. `_coFigures`, `_coHighlightFacts`
  and `_coCommlogFacts` apply the same window; undated records are left out of
  an interim. The title prints "Covering <dates>" (a highlighted hole when an
  interim has none); Glance says "Period covered".
  - **Sections 3–6 fill from the Outreach log** (`_coOutreach`, field kind
    `outreach`, `CO_OUTREACH_MAP`): News coverage + Trucking/industry → news
    links; Social post → social links with the counts read on or before the
    window end; Newsletter → edition links and **Editions sent**
    (`newsletterSource` 'outreach'; a final with no logged newsletters falls
    back to the deliverables count; an interim falls back to the typed count);
    Website update → the website highlight's facts only (not links); Press
    release / 511 alert / Agency coordination / Other → the outreach / traffic /
    coord highlights' AI facts. Logged items show read-only in the intake with
    "Open Outreach" (`coGoOutreach`). The intake rows now add only what the log
    doesn't have; `_coHighlightLinks(kind, it, f)` prints the log first and a
    link in both ONCE (`_coUrlKey`: no protocol / www / trailing slash /
    #fragment; the query string is kept), with a typed comment sample placed
    under the matching logged post. Section pills read "From the Outreach log
    (N)" / "+ your entries". Glance adds "Outreach logged (releases, posts,
    coverage)".
- Guarded by `test/tests/92-link-preview.test.js` (reader),
  `test/tests/95-closeout-window-outreach.test.js` (interim window + close-out
  link-up; fails when the window is ignored),
  `test/tests/93-outreach-log.test.js` (the view and dialog) and
  `test/tests/94-outreach-reports.test.js` (campaign manager, stats window,
  quick report, section preview = snapshot, .docx table toggle; verified to
  fail when readings ignore the period end).
