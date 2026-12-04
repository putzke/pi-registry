# Parcels, ROW register and outreach, the Map, polygon draw, UGRC

_Moved verbatim from CLAUDE.md on 2026-12-04. "Above"/"below" in these notes may point to a section now in another file — grep `docs/notes/` and `CLAUDE.md` for the heading._

### Parcel ID (`pi_stakeholders.parcel_id` → `parcelId`)
The field a ROW/property-owner campaign is tracked by. Mobile (`#add-parcel`) and
the importer (auto-detects `parcel` / `apn` / `pin` headers) always wrote it, and
the stakeholder detail pane and CSV export always displayed it — but **index.html
had no input for it**. `saveStake()` read `v('f-parc')` and no element with that
id existed, so `v()` returned `''` and **every desktop save silently blanked the
parcel id**. Import a few dozen parcel numbers, edit one of those contacts on the
desktop, and the number was gone with no warning. Fixed Aug 2026: the input now
sits under Mailing address, and `parcelId` was added to the search filter in the
master list, the stakeholders view and `filterMasterList()` so a campaign can be
worked by parcel number. Guarded by `test/tests/12-parcel.test.js`.

### Parcels (`pi_parcels` + `pi_parcel_owners`, Aug 2026)
Right-of-way tracking. Migration: `sql/2026-08-07_parcels.sql`.
**Why a table and not the contact field:** a ROW campaign is a many-to-many —
one owner holds several parcels, one parcel has several owners (co-owners,
heirs, an LLC plus its manager). `pi_stakeholders.parcel_id` is one text column
on one side and cannot represent that. Worse, with several owners the number got
typed once per owner, so a single typo split the parcel into two groups that
never appeared together again. **And the compliance unit is the parcel**: "was
every affected parcel's owner noticed, and when" is a count over parcels, and
there was nothing to count.
- `pi_stakeholders.parcel_id` is deliberately KEPT as a column — it still
  displays (labelled "imported reference"), exports, and is written by the
  importer and mobile. But the **desktop input was removed** the same day it was
  added: two places to record the same fact diverge, and one text box can only
  ever be wrong for an owner holding several parcels. `saveStake()` now carries
  the value forward via `_existingParcelId()` rather than reading the missing
  element — reading it would return `''` and silently blank the column, which is
  precisely the bug that was fixed hours earlier.
- **`pi_parcels_proj_number_uniq`** on `(project_id, lower(trim(parcel_number)))`
  is the typo guard, enforced in the database as well as in `saveParcel()`. That
  duplicate-splitting is the failure the table exists to prevent.
- **Coordinates are first-class** (`latitude`/`longitude` text): unsubdivided
  land with no dwelling can only be designated by coordinates. Same fields the
  Map view and the planned Survey123 ingestion want.
- **Situs address uses Google Places** (`initAddressAutocomplete`, shared with the
  stakeholder modal). Worth more here than on a contact — the situs address is
  where the LAND is, which for an absentee owner is nowhere near their mailing
  address. It deliberately does **NOT** fill `latitude`/`longitude` from the
  picked place: a place gives an address centroid, which on an unsubdivided
  parcel is not where the parcel is, and a coordinate on this record is expected
  to come from survey. (Auto-fill was built, then removed on that reasoning — do
  not re-add it without asking.)
  `clearStakeAddress()` was generalised to `clearAddressField(inputId)` — the
  widget can't be cleared by the user, since the visible element is separate from
  the hidden input holding the value. If Places never loads the field stays an
  ordinary text input, so the modal still works offline.
- Owner attachment is parcel-first (`_parcelOwnerRowsHTML` re-renders in place
  inside the modal, so three co-owners cost one round-trip) and reads
  contact-first via `_parcelsFor(stakeholderId)` on the stakeholder detail pane.
  The picker only offers contacts already linked to the project.
- The nav badge counts parcels with NO owner attached — the one that silently
  misses a notice sweep.
- Search matches parcel number, situs address AND owner names.
- Covered by `test/tests/13-parcels.test.js` (18 checks, both directions).
- **Mobile reads, desktop manages** — same rule as follow-up assignment. Mobile
  loads both tables and shows a contact's parcels (number, location, status,
  notice date) read-only on the detail screen, which is what you want standing at
  the parcel. Its free-text parcel input was removed for the same
  two-sources-of-truth reason as the desktop's, and `_mobExistingParcelId()`
  carries the column forward so an edit can't blank it.
- **Importer: a third tab (`parcels`), Aug 2026.** Separate from the stakeholder
  and interaction imports because a parcel is a different record — **one row per
  PARCEL, not one per owner**. `parcState` / `PARCEL_FIELDS` / `PARC_AUTO_MAP`
  mirror the interactions wizard's shape; auto-detects `parcel`/`apn`/`pin`/
  `serial`/`tax id` headers. Guardrails, all covered by
  `test/tests/14-parcel-import.test.js` (36 checks):
  - a parcel number **already on the project is skipped**, never duplicated —
    that is the table's whole reason for existing;
  - a repeat **within the same file** is skipped and names the row it duplicates;
  - **owner attachment is EXACT-MATCH ONLY** (email, then normalised full name or
    org, and only when exactly one contact matches), against contacts already
    linked to the project. No fuzzy matching, no contact creation — same
    constraint as the quick-log picker. An unmatched owner still creates the
    parcel and is flagged amber, so it becomes a visible to-do rather than a
    silently wrong link.
  - Several owners on one parcel: import the parcel once, attach co-owners in the
    Parcels view. A second row with the same number is a duplicate by design.
  - **Hardened Oct 2026** (`test/tests/64-importer-safety.test.js`, 21 checks):
    - **A failed read stops the import, on all three tabs.** `sbGet` turned a
      401/500 into `[]`, so the duplicate and match checks saw nothing and every
      row looked new — an expired sign-in would re-import a second copy of
      everything already there. Reads a check depends on go through
      `cacheLoadStrict()` (throws, never caches a failure); the step-3
      transitions and the stakeholder import's link read catch it, alert
      "Nothing was imported", and stay put. Project dropdowns stay tolerant.
    - **Parcel numbers compare without separators** — `_parcNumKey()` drops
      spaces, dashes, dots, slashes and underscores but KEEPS letters, so the
      county's `120470001` (how a UGRC draw-area import stores it) and a
      spreadsheet's `12-047-0001` are one parcel, while `A-12`/`B-12` stay two.
      Used by the importer (existing + in-file) and desktop `saveParcel()`;
      the two copies are asserted identical. **The database unique index still
      compares `lower(trim())`** — normalising it is a migration over existing
      rows and has not been decided; the app-side checks cover the common path.
    - **Optional "Owner role" column** (`ownerRole`, matched exactly against
      `OWNER_ROLES_IMP`, a mirror of index.html's `OWNER_ROLES`, asserted equal);
      blank or unknown → `Owner`, which is what every link used to get. Not on
      the `.xlsx` template, deliberately — it is optional.
    - **Deliberately NOT importable:** outreach grading (can sign / sentiment /
      concerns — staff judgment in a staff-only table), UGRC results and
      `needs_review` (the app sets them), and no merging into "Property N"
      placeholders by address (a guess: owner or renter?).
- **Reporting (Aug 2026), two surfaces, one source of truth.** `_parcelStats(projId)`
  computes everything; the quick report and the report-editor section both read
  it, so they cannot disagree about coverage.
  - **Quick report** `generateParcelReport()` — card `parcel-status`. Answers the
    four questions asked in a ROW review, in order: how many parcels; is every
    owner identified; has every parcel been noticed and when; what is
    outstanding. Scoped to `S.projectFilter`, or every project with parcels.
  - **Report-editor section** `auto-parcels` — the full five-hook wiring a new
    section type needs: `getAvailableSections()`, `getSectionDesc()`,
    `_buildSectionDraft()` (AI facts), `_buildSectionPreviewTable()`, the counts
    label in **both** `renderLivePreview` and `_buildReportSnapshot` (they must
    match or an archived header contradicts the live one), and the `.docx`
    branch in `exportPIDocx`.
  - **Distinct owners, not links** — one person holding six parcels is one
    conversation, not six. Counts reflect that.
  - AI facts are computed and handed to the model as authoritative; the model
    narrates and never counts.
  - Covered by `test/tests/15-parcel-report.test.js` (27 checks).
- **Client portal: a "Right-of-Way" nav section** (`renderParcels` in
  `client-portal.html`). Shows coverage — parcels affected, owner identified,
  notice sent, with meters — then the register. **Owner NAMES are deliberately
  withheld**: a portal token link is unauthenticated, anyone holding the URL can
  read it, and the owners are private individuals, so the client sees an owner
  COUNT per parcel. Internal parcel `notes` are withheld for the same reason.
  The consultant has both in Cirrus Cc. Guarded by `test/tests/04-client-portal.test.js`,
  which asserts the owner's surname does NOT appear in the rendered section.
- **Map layer — BUILT (Aug 2026).** `S.mapLayer` (`contacts` | `parcels` |
  `both`) toggles a parcel layer on the Map view. Parcels are SQUARES coloured
  by acquisition status (`PARCEL_MAP_COLORS` / `_parcMapColor` — a hex per
  status, distinct from `_parcStatusColor`, which returns badge class names);
  contacts stay circles. **The point of it:** the contact layer plots MAILING
  addresses, which for an absentee owner, an LLC or three heirs is nowhere near
  the land being acquired.
  - **An earlier note here claimed parcels need NO geocoding. That is only true
    of the coordinate-carrying ones.** Because the situs field deliberately does
    not auto-fill coordinates from the Places pick, most parcels have an address
    and no `latitude`/`longitude`, and those geocode exactly like a stakeholder.
    `_parcHasLoc(p)` = coordinates OR situs address; stored coordinates are used
    as-is (no API call), address-only parcels are geocoded and cached by parcel
    id in `_mvParcCache` so changing a filter never re-bills.
  - A parcel with NEITHER is **named in `#mv-errors`, never silently dropped** —
    "we can't place this parcel" is itself a ROW finding. `_mvShowNoLoc()` runs
    before geocoding, since that fact is known from the data.
  - Stakeholder-only filters (support / type / influence / role / EJ / LEP /
    colour-by) are hidden on the parcels layer; an **Acquisition status** filter
    (`S.mapFParcSt`) replaces them.
  - **"Notice sent" the STAGE is not "has been noticed".** `PARCEL_STATUSES`
    tracks where a parcel is in the acquisition lifecycle, so a noticed parcel
    that has moved to Contacted or Acquired is no longer AT the Notice-sent
    stage — the map showed 1 while the Parcels view counted 6, and both were
    right. The Parcels tile now reads "Noticed · any stage" and the map filter
    is labelled "Acquisition status", both with tooltips. The compliance
    question gets its own option, `__nonotice` ("— No notice date yet —"), which
    no status value can express. Search matches parcel number, situs address
    and owner names.
  - **Markers are labelled with the PARCEL NUMBER**, drawn into an SVG data-URI
    icon (`_mvParcIcon`) as a chip under the square — not a Marker `label`,
    which is bare text over satellite imagery and often unreadable. An earlier
    P1…Pn sequence was replaced: it correlated with nothing a client holds, and
    renumbered itself whenever a filter changed.
  - **`_mvGroupByPoint()` merges parcels that geocode to the SAME point into
    ONE marker.** A rural grid address routinely resolves to a street or ZIP
    centroid, so several parcels land on one coordinate and stack — the count
    says six and three are visible, which reads as a rendering bug. The marker
    shows the count, the popup (`_mvParcGroupHTML`) lists every parcel number
    and status so the register still correlates, and it names the fix: a survey
    coordinate on the parcel record places it exactly and costs no geocode. A
    mixed-status group is slate, never any one status's colour.
    **`_mvPrecision(p)` says WHY.** The geocode result's `location_type` is
    kept (`ROOFTOP` / `RANGE_INTERPOLATED` = exact enough; `GEOMETRIC_CENTER` =
    street centre, house number not found; `APPROXIMATE` = area only), plus
    `partial_match`. Google answers a house number it cannot find by falling
    back to the street and returning that SILENTLY with a point, which is how
    four different addresses on one rural grid road arrive on one coordinate.
    Discarding that made a geocoder limitation look like a rendering bug. Both
    parcel popups now report it, and the group popup distinguishes "these
    addresses really are the same place" from "the house numbers were not
    resolved" — different problems, different fixes. Geocode calls also pass
    `componentRestrictions:{country:'US'}`. **The contact layer still discards
    precision** — same treatment applies there if it ever matters.
    **Nudging them apart was tried first and was wrong twice over** — at any
    normal zoom ~25 m is a couple of pixels so the chips still overlapped, and a
    radius large enough to separate them would put a parcel on the wrong side of
    the road, inventing precision the data has not got. Do not re-add it.
  - **The status line is rewritten after render** (`#mv-count`) to report what
    actually plotted, not what was placeable. It previously said "6 of 6" over
    three markers, which is how a geocode failure disguises itself.
  - **Color markers by → Group (DEV, Oct 2026, Jeff):** `_mvMarkerColor(g,'group')`
    = the contact's group colour on its project (`_getGroupColor`, first group in
    the project's order wins), grey `MAP_NO_GROUP_COLOR` when none; legend lists
    the project's groups (no project picked → "Pick a project"). The project
    card's own map already had "Color by: Group" (`_smapRecolor`, which now keeps
    the larger circle for two-digit numbers). Print still colours by support.
    The contact pop-up names the contact's groups (`_mvGroupLineHTML`; two groups
    → both, the first "sets the color"; "No group"). **EJ on the Map read
    `ejCommunity`/`ej`, which nothing writes** — the EJ filter, EJ colour and
    pop-up tag never fired; `_isEJ(s)` reads `underserved` (old names still count).
    Released to LIVE 2026-10-31.
    Guarded by `test/tests/108-map-color-by-group.test.js`.
  - `_mapPrint()` covers both layers. Static Maps takes no custom shapes and its
    label is a SINGLE character, so parcels are keyed 1-9 then A-Z
    (`_mvPrintKey`) and the printed table's first column carries the same key —
    map and table still correlate on paper.
  - Covered by `test/tests/19-map-parcels.test.js` (28 checks). Google Maps
    can't load in the harness, so it covers everything up to the map object.
- **ROW register export (Aug 2026)** — "Print register" and "Export .xlsx" on the
  Parcels view. The working document for the sponsor and a hired ROW agent.
  - **Two sheets, because two readers.** `Parcel register` = one row per PARCEL
    (coverage). `Mailing list` = one row per PARCEL x OWNER — what a notice
    mailing is run from. Three heirs make three rows; one owner across two
    parcels makes two. That is how several mailing addresses on one parcel
    resolve without stuffing them into a cell.
  - **The mailing address is the OWNER's** (`pi_stakeholders.address`) and is
    routinely nowhere near the situs. Both columns are carried side by side.
  - A parcel with **NO owner still gets a mailing row**, flagged. Dropping it
    would hide the case that matters most.
  - **The export ignores the search and status filters** — deliberately. A
    filtered file looks complete once it has been emailed.
  - **The Project column appears only when the export spans projects.** Scoped
    to one, it repeated the same value down every row; the project is named in
    the print header and the .xlsx filename instead. Unscoped it must stay or
    the rows are ambiguous. `_rowRegCols(withProj)` / `_rowMailCols(withProj)`
    build both shapes — index columns BY NAME, not position.
  - **Two print-only formats, via `_rowRegisterRows(forPrint)` / `_rowMailingRows(forPrint)`.**
    The .xlsx always carries raw values so the columns still sort and filter.
    - **Dates read mm-dd-yyyy.** The print view formats via `_rowDateUS()`. The
      .xlsx does NOT hold text: `_xlsxDateSerial()` writes a real Excel date
      serial with a `mm-dd-yyyy` numFmt (style 3), so it displays as asked AND
      still sorts as a date. Text reading "03-04-2026" sorts alphabetically —
      every March above every December — which is useless in a file whose whole
      point is to be sorted. The row builders still yield ISO; the sheet writer
      converts. **Only the ROW register was changed** (Aug 2026, deliberate
      scope): `fmt()` still gives "Mar 4, 2026" everywhere else and `_fmtMDY()`
      still gives mm/dd/yyyy in PI report tables.
    - **Notice sent** — `_rowNotice()`. A CHECKBOX was considered and rejected:
      URA/FHWA timelines run FROM the notice date, so "when" is the compliance
      fact and "whether" is only its shadow. What the date alone hid gets called
      out instead — a blank cell now reads `⚠ Not sent` (the row somebody has to
      act on), and a FUTURE date reads `(scheduled)` rather than looking
      identical to a sent one. `⚠` cells print bold red so they survive a
      black-and-white printer.
    - **Coordinates: full in the .xlsx, 3 decimals in the print view.** Free-text lat/lng can arrive with a float's full tail
    (41.241355781290835), which is unreadable in an on-screen table but is real
    data in a file the ROW agent works from, so a column width is not a reason
    to drop it. 3 dp is ~110 m: fine for reading, NOT enough to identify a
    boundary — never round the file.
  - `_xlsxBuild()` writes a real .xlsx on the **JSZip already embedded** for the
    .docx export (no new dependency, nothing fetched). Inline strings, no
    sharedStrings; frozen header + autoFilter; dates as ISO so they sort as text
    anywhere and import as dates in Google Sheets.
  - Covered by `test/tests/23-row-export.test.js` (44 checks) which unzips the
    blob and parses the XML. Verified separately against **openpyxl** — note
    LibreOffice is broken in the dev container and rejects even a textbook
    minimal .xlsx, so it is NOT a usable validator here.
  - **Google Sheets sync is NOT built and is staged deliberately.** Push
    (Cirrus Cc -> Sheet, `drive.file` scope, client-side OAuth) is safe; a
    read-back must be a REVIEWED import (diff -> human accepts), never
    bidirectional auto-sync — the register is a compliance record and an
    unattended writer has no attribution. Needs an OAuth client ID from Jeff.
- **The register's bottom line (LIVE 2026-12-04, Jeff).** Print register opens a
  dialog (`printRowRegister` → `_rowPrintGo` → `_rowPrintBuild`) and prints in
  the quick-report frame (`_openRptPopup`: letterhead, margins, running header):
  **Parcel register** (one row per parcel: owners, Can sign, **Reached**,
  notice, status, **Next step**), **Outreach history** (all parcels / only
  not yet reached / left out: every contact attempt by date, per parcel) and
  the **Agent briefing** (optional). The mailing list is .xlsx-only now; the
  .xlsx register gained Reached / Contacts logged / Last contact / Can sign /
  Next step (+ due, owner) and a fourth sheet, **Outreach history**
  (`_rowHistCols`/`_rowHistRows`). Rules, next to `printRowRegister`:
  `_parcIntsFor(p)` = interactions on the project with the parcel's attached
  people; `_parcReached` = an Incoming / In-person one, or a graded sentiment;
  `_parcNextStep` = the soonest-due OPEN follow-up on those, else the parcel's
  **Current status** (the Notes field, renamed in the dialog), else ⚠ No next
  step. Research tasks are deliberately NOT tracked (Jeff: not interactions,
  and not what a ROW lead reads); attach whoever you reach (a manager, a
  relative) to the parcel so their contacts count. Guarded by
  `test/tests/145-row-register-bottom-line.test.js`; tests 23 and 57 updated.
  The report package's running header strip (`_rptRunningStrip`) got the
  same side margins as the body (`RPT_BODY_SIDE_MM`) in the same release.
  SR-59 (PIN 23317, LIVE project 56) was loaded 2026-12-04 from DEV's data;
  its long pre-update parcel notes are for Jeff to trim to a current status.
- **Deliberately NOT in the PI report, and NOT in the client portal.** In the
  report a map would mean a Static Maps call plus a stored image; if a client
  asks, Print/export is the supplemental attachment. In the portal it would be
  worse than a cost: a portal token link is UNAUTHENTICATED, so every reload by
  anyone holding the URL would bill a dynamic Maps load plus geocodes, with no
  ceiling. If a portal map is ever wanted, persist the resolved coordinates
  first — in their OWN columns, not `latitude`/`longitude`, which are
  survey-grade — and render from stored points or a single cached static image.

### ROW outreach — for the ROW agents (Oct 2026)
`sql/2026-10-04_row_outreach.sql`. On ROW / easement work (including updating
or acknowledging PRE-EXISTING easements, e.g. sewer), PI staff trace each parcel
— often through property managers and several other numbers — to the party
with **authority to speak and sign**, share the legal (survey) description and
the design exhibit showing the take, and grade how the owner received it. The
ROW agents read that before negotiating.
- **`pi_parcel_outreach`** — one row per (parcel_id, stakeholder_id):
  `authorized_signer`, `sentiment` (`ROW_SENTIMENTS`: Willing / Has questions /
  Resistant / Won't engage; blank = not graded), `concerns`. **STAFF-ONLY**
  (same policy as `pi_closeouts`, anon revoked). It is a separate table, NOT
  columns on `pi_parcel_owners`, because a portal client signs in under the
  same `authenticated` role as staff and RLS gates rows, not columns — the
  portal reads owner links, so any column there is reachable by raw REST.
  Keyed by parcel+contact (not link id) so detach/re-attach keeps what was
  learned; `delParcel` removes them. Writes go through `setOutreach()`, chained
  on `_poChain` so quick successive edits create one row, not several.
- `pi_parcels.legal_desc_shared` / `exhibit_shared` (dates, in `DATE_FIELDS`).
- `OWNER_ROLES` gained **Property manager** (index.html only; no other app
  offers this list).
- Parcel modal: per contact — role, **Can sign**, sentiment, concerns, and
  "N logged · last date" (`_parcContactLog`: interactions on the project with
  that contact; derived, never stored). A trail line above names who can sign
  or flags "⚠ Nobody marked as able to sign yet". Parcels list badges show
  "signs" and the grade.
- **Agent briefing** — a third sheet in "Export .xlsx" and a third table in
  "Print register" (`_rowBriefCols` / `_rowBriefRows`): one row per parcel ×
  contact with Can sign (Yes / blank when another contact signs / "⚠ No signer
  yet"), sentiment ("Not graded" when blank), concerns, contacts logged, last
  contact, document dates. A parcel with nobody attached gets a "⚠ No contact
  identified" row. Separate sheet because the register is already as wide as a
  printed page allows.
- **No dollar figures** in PI notes: appraisal / offer amounts belong to the
  ROW agents and the negotiation (Uniform Act), not to PI records.
- Mobile shows parcels read-only and does not show outreach notes (desktop
  manages, as with the rest of the parcels module). The portal never reads
  `pi_parcel_outreach` (asserted).
- Covered by `test/tests/57-row-outreach-closeout.test.js` (58 checks),
  including a role-switched check that anon is refused and a granted portal
  client on that very project sees zero outreach rows.

## Google Maps API — standing deprecations (Aug 2026)

`loadGoogleMaps()` pins **no version**, so we ride the weekly channel and Google's
removals land on us without warning. That is how `DrawingManager` broke (see
Polygon Phase 1 below). **Maps cannot load in the test harness, so NO test can
catch one of these** — a removed Google library is indistinguishable there from
the library that never loads. They surface only in the browser console.

**`google.maps.Marker` — deprecated Feb 2024, NOT removed.** Console prints a
notice on every map init. Google's wording is deliberately soft: *not scheduled
to be discontinued, will keep getting fixes for major regressions, at least 12
months notice before discontinuation*. What is lost is fixes for existing minor
bugs. **Decision: left alone**, and the reason is not laziness —

- The replacement, `AdvancedMarkerElement`, **requires a cloud Map ID**, and a
  map with a `mapId` **ignores the inline `styles` array**. All three of our maps
  pass that array for the dark navy theme. Migrating therefore moves part of the
  app's appearance out of this repo and into a Google Cloud console setting, on
  Jeff's account — a real loss for a single-file app with no build step, and not
  something Claude can do.
- Advanced markers take a DOM element, not `icon`. The numbered contact circles
  (`SymbolPath.CIRCLE` + label) become styled divs; the parcel squares are the
  easy half, since `_mvParcIcon` already emits an SVG.
- Four call sites, all `index.html`: `_mvRenderMarkers` (contacts + parcels) and
  two other stakeholder maps. Static Maps (print/export) is a different API and
  is unaffected.

Revisit when Google announces an actual removal date, or when Jeff is in the
Cloud console anyway. **`Polygon`, `Polyline` and `InfoWindow` are core and are
not deprecated** — only the optional drawing library was removed.

## Map: Polygon Drawing + Property Query (3 phases — **Phase 1 SHIPPED Aug 2026**)

### What it is
User draws a freeform polygon on the map (minimum 3 clicks / triangle, unlimited
vertices, any shape — corridor, neighborhood, irregular boundary). On close, the
app queries all stakeholders and parcels within that polygon and returns a results
panel (Option C: panel on map + "View in contacts list" filter button).

A configurable acreage threshold prevents accidental queries of enormous areas
(e.g. warn if polygon exceeds 500 acres before running query).

### Why it matters
- Draw a project corridor influence area → instantly see every affected stakeholder
- Draw a neighborhood → see which residents haven't been contacted yet
- Draw around a sensitive receptor (school, HOA, hospital) → pull targeted outreach list
- For ROW campaigns: draw the acquisition corridor → get every parcel + owner in one step
- Directly supports NEPA EJ analysis: show LEP/EJ-flagged stakeholders inside impact zone
- No competitor (Dialog, PublicInput, Simply Stakeholders, Tractivity) offers this

---

### A project with nothing plottable yet showed no map at all (Sep 2026)
Found live, right after building draw-area placeholder contacts: open the Map
view for a project with zero geocoded contacts AND zero located parcels (a
brand-new canvassing project, say) and the map area was a blank dark box —
not a Google Map, just the empty `#mv-map` div with a "No parcels on this
project yet." message floating over nothing. Worse, "Draw area" — the one
control that lets you discover parcels or contacts from a drawn shape in the
first place, i.e. exactly the workflow for a project with nothing tracked
yet — refused outright with "Plot the map first," a dead end for its own
primary use case.

Three separate early returns, all before `window._mvMap` was ever
constructed:
1. `renderMapView` returned before calling `loadGoogleMaps()`/`_mvGeocode()`
   at all, whenever `withAddr.length===0 && parcPlot.length===0`.
2. `_mvGeocode`'s own "nothing could be located" guard returned before ever
   calling `_mvRenderMarkers`, once geocoding (of nothing) finished.
3. `_mvRenderMarkers` itself bailed with `if (!anchor) return` — no first
   plotted point to center on, no map, full stop.

Fixed by falling back to **`UTAH_MAP_CENTER`** (`{lat:39.3, lng:-111.6}`,
zoom 7 — a statewide view) at all three points instead of returning. Every
project in this app is UDOT/Utah county work, so a whole-US default (raised
as the first idea) would only make the user zoom in from the wrong place
every time; Utah-statewide is the genuinely useful default here. A real
plotted point still zooms in close (zoom 11, unchanged) — the fallback only
ever widens the view when there is truly nothing to anchor on. The "No
parcels on this project yet" message stays visible over the live map
(`#mv-loading` is `pointer-events:none`, so it doesn't block drawing) rather
than being replaced by a generic geocode-failure wording — that wording is
now reserved for when something real was actually attempted and failed to
locate, which is a different, genuine finding.

Guarded by `test/tests/53-map-empty-fallback.test.js` (14 checks). Google
Maps cannot load in the harness at all (see the standing note above), so —
same technique `test/tests/19-map-parcels.test.js` already uses — this stubs
`window.google.maps` completely and verifies the CONTROL FLOW: `loadGoogleMaps()`
is actually reached (fix 1), `_mvGeocode` with nothing to geocode still
constructs a map and preserves the accurate empty-project message rather than
overwriting it (fix 2), a genuine locate failure keeps ITS OWN accurate
message, `_mvRenderMarkers` centers on Utah at zoom 7 with no anchor but
still zooms to 11 on a real one (fix 3, both directions), and `window._mvMap`
ends up truthy — the exact precondition `_mvDrawPoly` was failing on.

**The Parcels view's own empty state now points at the fix (Sep 2026).**
Before this, a brand-new project's Parcels list offered exactly one path —
"+ Add parcel," correct for a single known parcel but the wrong tool for
"capture everything along this corridor." `_parcGoToMapDraw()` — a "Draw
area on the map" button shown only when the project has zero parcels —
switches to the Parcels map layer, navigates to the Map view, and carries
the same project over, landing the user directly on the now-always-live map
from the fix above, ready to draw. Covered by the addition to
`test/tests/13-parcels.test.js` (5 checks): the CTA renders on a genuinely
empty project and actually sets `S.view`/`S.mapLayer`/`S.projectFilter`
correctly when clicked.

---

### PHASE 1 — Internal polygon query — **BUILT (Aug 2026)**
"Draw area" on the Map toolbar → `_mvDrawPoly()` → shape → `#mv-poly-panel` over
the map. Covered by `test/tests/42-map-polygon.test.js` (58 checks).

- **`google.maps.drawing` is GONE — never depend on it again.** The Drawing
  library was deprecated Aug 2025 and **REMOVED in Maps JS v3.65** (June 2026).
  `loadGoogleMaps()` pins no version, so the weekly channel took it away on its
  own schedule: Phase 1 shipped working against the docs and "Draw area" threw
  *"The DrawingManager functionality … is no longer available"* in the live app
  a day later. **Nothing in the test suite could have caught it** — Maps cannot
  load in the harness, so a removed Google library looks exactly like the
  library that never loads there anyway. That is the standing limitation, not a
  gap to be closed.
  Google points at **Terra Draw**; rejected — a third-party dependency, a new
  CSP script host and a GeoJSON model, to replace "collect the clicks".
  The vertices are now collected in `_mvDraw` / `_mvDrawAddVertex` /
  `_mvDrawFinish` / `_mvDrawCancel` and rendered with `google.maps.Polyline`
  and `Polygon` — **core shapes, still fully supported** (only the drawing
  library was removed; `editable:true` on a Polygon covers vertex dragging).
  `libraries=drawing` is dropped from the loader; `places` must stay.
  The test asserts `DrawingManager` and `libraries=…drawing` appear nowhere.
- **The rewrite made the drawing testable**, which the DrawingManager version
  never was: the state machine is ours, so the harness drives a whole four-click
  drawing — corner counting, the "at least 3" refusal, the live acreage, the
  size-guard prompt in both answers, the query, and the teardown — without a map
  object. Only the click-event wiring is now out of reach.
- **Closing the shape: Finish button, double-click, or Enter** (Escape cancels).
  NOT "click the first vertex again" — that needs a pixel-distance test against
  the projection, which is zoom-dependent, fiddly, and untestable here.
  `disableDoubleClickZoom` is toggled during the drawing and restored after, or
  the closing double-click also zooms the map.

- **The maths is hand-written, NOT `google.maps.geometry`** — `_polyContains()`
  (ray casting) and `_polyAreaAcres()` (spherical excess). This is the single
  most important decision in the phase and it was deliberate: **Google Maps
  cannot load in the test harness at all**, so anything built on
  `containsLocation()` / `spherical.computeArea()` would have been untestable
  end to end. Both are exactly specifiable and total maybe 25 lines, so the
  whole query path — containment, area, layer scoping, equity counts, the
  panel, the hand-off — is reachable without a map object. Only the
  DrawingManager shell is not. **Do not "simplify" these back to the library.**
  The roadmap above originally specified `libraries=drawing,geometry`; only
  `drawing` is loaded, and `places` (the address autocomplete) must stay.
  Longitudes are compared raw — a hand-drawn shape never spans the
  antimeridian, and pretending otherwise would be untested code.
- **It queries what is PLOTTED, not what is stored** — `window._mvGeocoded` /
  `window._mvParcelsGeo`, the caches the map already filled. So the query costs
  no geocode and can never bill, and a record the map could not place is one the
  shape cannot honestly claim. The empty-result panel says exactly that and
  points at the `#mv-errors` list above the map. Do not "improve" this by
  geocoding on demand inside a drawn shape — an unbounded geocode loop behind a
  drag gesture is precisely the uncapped-cost shape the portal map was refused
  for.
- **`_mvPolyQuery` respects `S.mapLayer`.** Returning parcels on a screen
  showing only contacts is a wrong answer, not a bonus; both directions are
  asserted.
- **The panel calls out LEP and EJ explicitly.** "Who inside this impact zone is
  flagged LEP or underserved" is the EJ question a drawn boundary exists to
  answer, and counting badges by eye down a list is not an answer.
- **`POLY_AREA_WARN_ACRES = 500`** — a drag across the state is nearly always a
  slip. Warns and asks; never blocks.
- **Editing the shape re-runs the query** (`set_at`/`insert_at`/`remove_at`), so
  dragging a vertex updates the answer instead of leaving a stale panel beside a
  changed boundary.
- **The hand-off sets `S.polyIds` and the contacts list SAYS SO.** `setView()`
  does not clear `S.polyIds`, so without the banner (with "Back to map" and
  "Clear") the user carries an invisible filter around the app — the same
  failure class as the old Comments project-scoping bug, where the list filtered
  correctly while telling you it was showing everything.
- **Mobile: not built, deliberately.** Polygon drawing on touch is bad, and
  mobile is a logging tool.

---

### PHASE 2a — UGRC reconciliation — **BUILT (Aug 2026)**
The roadmap below originally planned Phase 2 as one design session covering a
boundary layer, a polygon-draw query against UGRC, and an Import button, all
together. Split instead into RECONCILE (2a, built now) and DISCOVER (2b, still
pending) — reconcile is the smaller, verifiable step and doesn't need the
design session the combined version did; discover still does (untracked-parcel
import creates records off a still-unproven-in-production integration, which
is exactly the kind of decision this file's other "design session first" notes
exist to gate).

**What 2a does:** "Reconcile with UGRC" (Parcels view toolbar, scoped to the
current search/status filters — clear them to check everything) and "Check
now" (inside the parcel modal, `#f-pc-ugrc`) look a tracked parcel's APN up
against UGRC's statewide parcel layer and record whether the county's own GIS
has that APN, cross-checking `OWN_TYPE` and address. **It never creates a
pi_parcels row** — that stays 2b's job. `_ugrcReconcileParcel` /
`_ugrcReconcileList` / `ugrcReconcileVisible` / `ugrcReconcileOne`, next to
`delParcel` in `index.html`.

- **Endpoint:** `https://services1.arcgis.com/99lidPhWCzftIe9K/arcgis/rest/services/UtahStatewideParcels/FeatureServer/0`
  — the statewide basic layer (all 29 counties, one mosaic), CC BY 4.0, no API
  key (ArcGIS Online hosted feature layers published for public access, unlike
  the separate key-gated `api.mapserv.utah.gov` UGRC API). Fields used:
  `PARCEL_ID`, `PARCEL_ADD`/`_CITY`/`_ZIP`, `OWN_TYPE`. **LIR enrichment
  (acreage, market value, property class) is deliberately NOT pulled in
  yet** — those live on UGRC's per-county LIR layers, a different endpoint per
  county, and are staged as a later enrichment step on top of this one, per
  the roadmap's own priority (statewide basic now, LIR later).
  **⚠ This was WRONG for the first day it shipped, and the wrong-ness was
  invisible in exactly the way the caveat below warned about.** The sandboxed
  build environment cannot reach `*.arcgis.com` at all, so the endpoint was
  picked from search-result corroboration — three independent hits naming the
  same org id and a layer called `Parcels_Utah` — and shipped without a live
  request. `Parcels_Utah` turned out to be a REAL service under the same org:
  correctly schemaed, fully populated (284,759 rows), and answering every
  query with a clean 200. It just isn't the statewide layer — its actual
  coverage, decoded from its own extent, is roughly the Salt Lake Valley
  (lng -112.13..-110.98, lat 39.83..40.65). Every test against it for Weber
  County came back a well-formed `{count:0}` — indistinguishable from
  "genuinely nothing here" without decoding the extent. Found live, in the
  field, by a user drawing a real polygon around real tracked parcels and
  getting nothing back — ruled out ring winding, missing `where=1=1`, and
  location specificity one at a time before checking the layer's total row
  count (non-zero) and finally its extent (wrong region) settled it.
  **The per-APN match in `_ugrcQueryByApn` was affected too, and more
  seriously** — it matches on the bare 9-digit `PARCEL_ID` with no county
  scoping, so a "match" against the wrong regional layer is not a near-miss,
  it is a **coincidental digit collision with an unrelated parcel** presented
  as a confirmed compliance fact. `ugrc_matched`/`ugrc_own_type` values written
  before this fix are unverified and should be re-checked, not trusted.
  Corrected via `gis.utah.gov`'s own dataset page → "View API Resources" →
  GeoService, confirmed live (non-zero statewide count, non-zero Weber County
  count, extent decoding to the whole state) before merging. The lesson isn't
  "verify endpoints" in the abstract — it's that **a live 200 response proves
  nothing about coverage**, and search-result corroboration cannot substitute
  for decoding the actual extent of whatever the URL turns out to point at.
- **Counties number parcels differently — ask as typed first (Dec 2026, Jeff).**
  Seen on LIVE: every Apple Valley (Washington County) parcel read "Not found
  in county GIS records". Weber stores digits only (`120470001`), Washington
  keeps letters and dashes (`AV-1313-A`, confirmed in the layer), and the
  digits-only rule searched for `1313` — which could also match an unrelated
  parcel elsewhere. `_ugrcApnCandidates` asks `PARCEL_ID IN ('AV-1313-A')` —
  the number as typed (trimmed, upper case), plus the digits-only form ONLY
  when the number has no letters; the typed match wins. Discovery keeps the
  county's own number (`apn` = raw `PARCEL_ID`) and compares with
  `_parcNumKey` (letters kept), so AV-1313-A and AV-1313-B stay two parcels.
  The layer also carries `ACCOUNT_NUM` (the county account number) and
  `CoParcel_URL` (the county's parcel viewer) — not used yet. A `LIKE` search
  on the layer is slow (it scans the state); exact `IN` is quick.
  Guarded by tests 44 and 45 (fail on the old code).
- **Check now in the parcel dialog fills its coordinate boxes (Dec 2026).**
  Seen on DEV (PIN 23317): every parcel matched but none got coordinates. The
  backfill WAS saved, but the open dialog's Latitude/Longitude boxes stayed
  blank and its Save wrote them back as ''. `_ugrcReconcileFromModal` now puts
  the coordinates in the boxes (only when both are blank); they are rounded to
  6 decimals. No dwelling or address is needed: the point is the middle of
  the parcel's shape. Guarded by test 44 (fails on the old code).
- **OWN_TYPE is not an owner name and never will be from this layer** — UGRC's
  own documentation says owner identity is withheld from parcel GIS sharing
  by design (a county data-sales protection). `ugrc_own_type` is a
  Federal/Private/State/Tribal cross-check field, nothing more; Phase 3 (county
  assessor APIs) is the only path to an actual owner name.
- **Matching is EXACT-MATCH ONLY**, same rule as the importer's owner
  attachment and for the same reason: a compliance-adjacent record either
  matches or is left for a human to resolve, never guessed into place.
  `_ugrcNormalizeApn` strips everything but digits (`pi_parcels.parcel_number`
  is free text like `"12-047-0001"`; UGRC's `PARCEL_ID` is a plain digit
  string) and queries for that exact value. No wildcard, no fuzzy fallback —
  a parcel number that doesn't reduce to a matching APN is a genuine
  not-found, not a bug to work around with a looser query.
- **A failed lookup is never recorded as "not found."** `ugrc_matched` is
  tri-state — `null` = never checked, `true`/`false` = a genuine answer was
  received. `ugrc_checked_at` is set ONLY alongside a real true/false. A
  network error, non-200, or an ArcGIS-level `{error:...}` payload throws and
  leaves both columns untouched. This app already paid for the alternative
  once, in production, when `sbGet` turned a 401 into an empty array
  indistinguishable from a table with genuinely no rows (see the "failed READ
  must never look like an empty table" note above) — the same shape of bug
  here would tell a consultant a parcel is missing from county records when
  the real story is "couldn't reach UGRC." `test/tests/44-ugrc-reconcile.test.js`
  asserts this by mocking a 500 and checking both columns stay `null`, then
  mocking success on the same parcel and asserting it recovers cleanly.
- **Coordinates are backfilled, never overwritten.** `latitude`/`longitude`
  are survey-grade by convention elsewhere in this app (see the map-layer
  notes above); reconciliation fills them from the matched feature's geometry
  bounding-box centroid ONLY when both are currently blank on the record. A
  centroid is an approximation, not a survey point, and is never allowed to
  replace one.
- **No boundary layer, no tile overlay, in this phase.** An always-on
  statewide tile answers a question nobody asked on most projects; a
  viewport-fetched boundary layer re-queries on every pan/zoom, which is the
  same unbounded-cost-behind-a-drag-gesture shape the portal map was already
  refused for (see the parcel map-layer section above). Rendering a real
  parcel boundary is worth doing only for a bounded set of parcels the app
  already has a reason to show — that stays with whichever later step
  actually returns one (2b's polygon-draw query, most likely).
- **Fully testable, unlike the polygon-draw feature it sits next to.** Phase 1
  (`_polyContains`/`_polyAreaAcres`) had to be hand-written because Google Maps
  cannot load in the harness at all. This feature is a plain `fetch()` with no
  map dependency, so `test/tests/44-ugrc-reconcile.test.js` drives the whole
  thing end to end — matched, genuine not-found, and the network-failure path —
  by intercepting the ArcGIS request the same way the harness already
  intercepts Supabase.
- Migration: `sql/2026-08-30_ugrc_reconciliation.sql` (4 nullable columns on
  `pi_parcels`; no grant change — existing table-level policies already cover
  new columns). CSP `connect-src` gained `https://services1.arcgis.com`
  (desktop only — mobile and importer don't touch parcel reconciliation, same
  "mobile reads, desktop manages" rule as the rest of the parcels module).

### PHASE 2b — UGRC discovery: untracked parcels in a drawn area — **BUILT (Aug 2026)**
On a drawn polygon (Phase 1), queries the same UGRC layer for every parcel
intersecting the shape, diffs against `pi_parcels` for the current project, and
appends an "Untracked parcels — UGRC" section to the polygon results panel
(`_mvDiscoverUntracked`, next to the reconciliation block in `index.html`).
Checkboxes, all checked by default; **Import creates nothing until pressed** —
the three open questions the roadmap left here were answered by the person
who'd actually use it (Jeff), locking scope BEFORE the build rather than
guessing:
- **Discovery only, not owner names.** UGRC has no owner identity to give —
  `OWN_TYPE` is Federal/Private/State/Tribal, never a name — so this phase
  answers "what's in this shape and is it already tracked," not "who do I
  contact." Getting an actual name means Phase 3 (county assessor APIs),
  which stays unbuilt and is its own decision.
- **Review before create.** Every checkbox starts checked, but nothing writes
  to `pi_parcels` until "Import checked" is pressed — same reasoning 2a
  already established for matching (never guess a compliance record into
  place), applied to creation this time instead of matching.
- **No boundary rendering.** 2a's reasoning against a tile/viewport layer
  holds here too — still an unbounded cost behind a drag gesture. What's new
  is only a bounded checklist of parcels UGRC returned, not a rendered shape.

**Bounded by a FEATURE COUNT, not acreage** — acreage doesn't bound parcel
count (a rural corridor can be huge and sparse, a city block small and dense),
and every result here costs a human a checkbox. `_ugrcCountInPolygon` asks
`returnCountOnly=true` FIRST; past `UGRC_DISCOVER_MAX_FEATURES` (300) the full
geometry+attribute query never runs at all — the same never-fetch-what-you're-
about-to-refuse discipline as 2a's own count-first design.

**`_mvDrawFinish()` stays synchronous** — test 42 asserts its return value
directly, and the whole point of the Phase 1 rewrite was a state machine the
harness can drive without a map object. So discovery is wired in as a
fire-and-forget async call made AFTER the synchronous point-in-polygon answer
is already shown (`_mvShowPolyResults` runs first; `_mvDiscoverUntracked` then
appends its own section once the network round-trip resolves) — the same
"answer sync facts immediately, patch in async ones as they land" pattern
`_mvGeocode` already uses for filling in markers after the synchronous
"no location" list.

**The diff normalizes both sides.** `_ugrcDiffUntracked` compares
`_ugrcNormalizeApn` on both the locally-tracked parcel numbers and UGRC's
`PARCEL_ID`, the same rule 2a's matching uses — a dashed local entry
("12-047-1001") and UGRC's undashed APN ("120471001") are recognized as the
same parcel, not two.

**A residual gap this makes more likely to bite, flagged rather than
silently fixed:** an imported row is stored under UGRC's raw undashed APN
(reformatting it into a guessed dash pattern would be exactly the kind of
guess this feature's own philosophy refuses). `saveParcel`'s duplicate guard
and the database's own unique index compare the RAW string, not a normalized
one — so a later hand-typed dashed entry for the same parcel would not be
caught as a duplicate by either. The import path's own re-check is normalized
(so a race against another import or a reconcile is caught), but the
general-purpose guards are not. That's a pre-existing gap this feature
increases the odds of hitting, not one it invents — normalizing `saveParcel`'s
guard and the unique index is a separate decision affecting every existing
row and hasn't been made.

**Outlines on the map, and a review-all convenience — both added after the
Aug 2026 endpoint fix, live-tested against real Weber County data (158
untracked parcels in a 162-acre corridor).** `_ugrcQueryPolygon` already asked
UGRC for full geometry (`returnGeometry=true`) to compute the centroid marker
position; `_ugrcRingToPath` keeps the outer ring too, and
`_mvDrawUntrackedBoundaries` draws each untracked parcel as an amber
`google.maps.Polygon` outline — a CORE shape, same as Phase 1's own drawing,
no new dependency. Inner rings (holes) are not drawn; a residential lot is
essentially never a donut, and the outline exists to orient the eye, not to
survey the parcel. Shapes are tracked in `_mvUntrackedShapes` and cleared on
every re-run (a vertex drag re-queries) and on `_mvClearPoly`, so they never
stack across shapes or survive a cleared drawing. **"Check all" / "Uncheck
all"** (`_mvSetAllUntracked`) sit above the checklist once a real corridor
turned up 158 candidates in one pass — reviewing each individually did not
scale. Because "Check all" makes a big batch one click away, **importing more
than 20 checked parcels asks for confirmation** naming the count, the same
size-guard spirit as the drawn shape's own acreage warning, just on the create
side instead of the query side.

Covered by `test/tests/45-ugrc-discover.test.js` (33 checks): both early-exit
guards (no project selected, contacts-only layer) make zero network calls; the
count-too-high guard refuses before the full query ever runs; a genuine zero
stays quiet rather than cluttering the panel; a count-check failure is
reported as a failure, never as "nothing found"; import writes only the
checked, genuinely-untracked parcel and never duplicates the already-tracked
one; `_mvDrawFinish` actually triggers discovery with the finished path; a
geometry-bearing feature carries an outline path in the same `{lat,lng}` shape
the rest of the app's map code uses; Check all / Uncheck all toggle every box;
and the >20 import confirmation is asked, named correctly, and actually gates
creation in both directions (decline creates nothing, accept creates all of
it).

---

### PHASE 3 — County assessor integration for owner name + mailing address
**What:** Auto-populate actual owner name and mailing address from county assessor
public REST APIs when importing parcels from UGRC

Utah county assessor data availability:
- Salt Lake County: robust public assessor API — owner name + mailing address
- Utah County: public parcel viewer with REST endpoint
- Weber County: public assessor data accessible via REST
- Cache County, Davis County: varying levels of API availability
- All 29 counties contribute to UGRC monthly — APN is the key to cross-reference

**What Phase 3 adds:**
- On UGRC parcel import: auto-query county assessor API using APN to get
  actual owner name and mailing address
- Auto-populate pi_parcel_owners record with assessor data
- Flag data source (UGRC / county assessor / manual) on each parcel record
- This completes the ROW campaign workflow: draw corridor → get all parcels →
  auto-fill owner contact info → import to HC → begin outreach

**Requires design session + county-by-county API mapping before build**
- Start with Salt Lake County and Utah County (highest UDOT project volume)
- Build county adapter pattern so adding new counties is additive not structural

---

### Draw-area placeholder contacts — BUILT (Sep 2026)
A small in-person canvass (walking a block of property owners door to door)
knows the situs address of a house before it knows who lives or owns there —
name, phone and email, several of which the app requires to save a contact,
simply aren't known yet at the moment of drawing the shape. "New contacts —
draw area" sits beside the existing "Untracked parcels — UGRC" section (Phase
2b, above) in the same polygon results panel, reads the SAME
UtahStatewideParcels layer for the same reason that section does (situs
addresses are already right there in county GIS records), and offers up to
10 addresses per capture with no linked contact yet, for reviewed creation.

**This is contact creation, not ROW/acquisition tracking — no pi_parcels row
is written, ever.** Confirmed explicitly before building: the feature
populates the project's ordinary contact list (`pi_stakeholders` +
`pi_project_stakeholders`), the same list `renderBulkAdd`'s AI contact
importer feeds, not the Parcels module. A canvassing project like this one
usually isn't a ROW/acquisition project at all, and the two modules track
different things — acquisition status and notice dates have no meaning here.

- **`DRAW_AREA_CONTACT_MAX = 10`** — a deliberate workflow-scoping choice
  (this is meant to be walked one small block at a time), not a technical
  ceiling like `UGRC_DISCOVER_MAX_FEATURES`. Softer than that cap too:
  candidates beyond it are simply not shown, with a note to draw a smaller
  shape, rather than refusing the whole result the way an oversized area
  refuses Phase 2b's discovery.
- **A SEPARATE UGRC query from `_mvDiscoverUntracked`, not a shared fetch.**
  UGRC is a public, keyless, free-to-query layer, so a second round trip when
  the layer is "Both" costs nothing that matters, and keeping the two
  features' queries independent means neither one's tests or gating rules
  have to account for the other. Mirrors Phase 2b's own count-first,
  never-silently-truncate, failure-is-never-silently-zero discipline exactly
  (`_ugrcCountInPolygon` before `_ugrcQueryPolygon`; a network error leaves
  the panel saying so, never "nothing found").
- **Layer gating is the mirror image of the untracked-parcels section's.**
  That section bails when the layer is contacts-only; this one bails when the
  layer is parcels-only (`(S.mapLayer||'contacts')==='parcels'`) — showing
  contact candidates while looking at a parcels-only map would be exactly the
  wrong-content-for-the-view mistake the other section's own rule exists to
  avoid, just in the other direction.
- **The candidate diff (`_mvContactCandidateDiff`) matches on the STREET
  address only**, normalized (`_normAddr` — lowercase, strip punctuation,
  collapse whitespace, compare the segment before the first comma), against
  every stakeholder already linked to the project. UGRC's city/zip
  formatting and whatever a contact's address was typed or Places-picked as
  don't line up closely enough to compare the whole string. A false negative
  here (offering a candidate that already has a contact) is safe — the human
  reviewing the checklist just unchecks it; a false positive (hiding a real
  gap) would not be, so the match errs toward showing more, never fewer.
- **Naming: `firstName` "Property", `lastName` a running number, scoped to
  the project and never restarting.** `_mvNextPropertyNum` counts what is
  already stored — the same rule `getAnonLabel()` already uses for anonymous
  interaction labels — so a second capture on the same project continues
  from Property 4, say, rather than minting a second "Property 1" that would
  collide with a different house's placeholder in the contact list.
- **`needs_review` (new `pi_stakeholders` column,
  `sql/2026-09-26_stakeholder_needs_review.sql`) is the flag, not the name.**
  Earlier drafts of this feature considered encoding "unverified" only in the
  placeholder name, and that was deliberately rejected: this app has already
  been bitten more than once by something that *looks* complete but silently
  isn't (the anonymous-interaction-as-internal bug, the docx table-toggle
  leak — both elsewhere in this file), and "Property 3" reads as a real
  logged contact the moment it appears in a report or export. The flag badges
  amber ("Needs review") in place of the normal role/type tag everywhere a
  contact renders — the project contact list row and the detail pane, which
  also shows a callout banner explaining the address is a situs address, not
  a confirmed mailing address, with a one-click "Edit contact" straight into
  the real edit modal. Placeholders are `is_master:false` — project-only,
  never added to the firm's master registry, since nothing about them has
  been confirmed yet.
- **The address IS populated immediately, deliberately — not left blank.**
  A live design question while planning this feature: should the mailing
  address stay blank until confirmed, matching the parcels module's owner-
  mailing-address-vs-situs split? Rejected for THIS feature specifically —
  without a linked `pi_parcels` row (there isn't one here) there is nowhere
  else on a plain contact record to put "which house this is," and the whole
  point of the capture is knowing where to knock. So `address` is filled with
  the situs address right away — often correct (the owner lives there) and
  when it isn't, `needs_review` plus the notes field it seeds say so loudly
  rather than leaving the field team with no address at all.
- **A renter answering the door is a SEPARATE contact, never a patch to the
  placeholder.** Discussed explicitly before building: if the person at the
  door turns out to be a renter, not the owner, they get logged as their own
  contact (type `Resident`, their own real address) rather than overwriting
  the placeholder meant to represent the owner — the placeholder still stands
  for "someone owns this parcel, needs review," and the renter conversation's
  detail (owner lives elsewhere, is unresponsive, whatever) goes in that
  interaction's summary, not into either contact record's static fields.
- **Sequential `sbAdd` per row, real id awaited before the next starts —
  never the lazier `DB.set`-with-a-temporary-id pattern** the untracked-
  parcels import next to it uses. This is the SAME race this codebase has
  already diagnosed and fixed once (see the "freshly logged interaction
  could open its own Edit modal blank" note above): a new row rendered
  before its real Supabase id lands can open blank if clicked within about a
  second. Reviewing a placeholder immediately after creating it — editing in
  the real name once you've spoken to someone — is the expected next action
  here, squarely inside that failure's risk window, not a hypothetical one.
  Mirrors the Bulk-add grid's own stakeholder-creation loop for exactly this
  reason.
- **Clearing the flag — added Oct 2026; until then NOTHING could.** Desktop
  `saveStake()` rebuilds the record from the form and never carried
  `needsReview`, so `toSB` dropped the key, the PATCH never touched the column,
  and the badge came back on every reload however complete the contact became.
  Now a flagged contact's edit form (desktop `#f-sneeds`, mobile `#add-needs`)
  shows a ticked **Needs review** toggle — rendered ONLY for a flagged contact,
  so nobody can flag an ordinary one by accident — and `saveStake()` always
  writes an explicit boolean (absent box = `false`), since `undefined` would be
  dropped again. Untick it once the name and mailing address are confirmed.
  Mobile is where this is mostly done: the canvass happens on the phone.
- Guarded by `test/tests/52-draw-area-contacts.test.js` (44 checks): both
  layer-gating guards (no project, parcels-only) make zero network calls; an
  address with an existing contact is excluded from the checklist; the
  10-per-capture cap trims the list and says so; the over-threshold and
  network-failure paths behave exactly as Phase 2b's own do; creation writes
  the checked candidates only, tagged `needs_review`, typed Property Owner,
  project-only; numbering continues across two separate captures on the same
  project rather than restarting; the "Needs review" badge and callout
  banner render on the created contact; and `_mvDrawFinish` actually wires
  discovery in.

**Two gaps found live, both fixed the same day, before this ever shipped to a
real canvass:**
- **A UGRC record with no `PARCEL_ADD` on file joins down to just "City,
  Zip"** (`_ugrcQueryPolygon`'s `[PARCEL_ADD, PARCEL_CITY, PARCEL_ZIP]
  .filter(Boolean).join(', ')` — a blank street just drops out). Seen live: a
  drawn shape offered several checklist rows reading only "Plain City,
  84404" — real UGRC parcels (vacant land, an ag parcel, a common/HOA strip),
  just none with a county-assigned street address. A placeholder contact for
  an address nobody can walk up to defeats the point of the feature, so
  `_mvHasStreetAddress(addr)` (`/^\d/.test(...)` — a real US situs address
  starts with a house number) filters those out of `_mvDiscoverContacts`
  before they ever reach the checklist, the same say-what-can't-be-placed
  instinct `_mvShowNoLoc` already applies to parcels the map can't locate at
  all. If EVERY leftover record in the shape fails this check, the section
  says so explicitly ("N parcels … have no street address … nothing to
  canvass") rather than silently disappearing, which would look identical to
  "every address already has a contact."
  **Deliberately scoped to contacts only — confirmed explicitly, not
  guessed.** `_mvHasStreetAddress` is called from exactly one place,
  `_mvDiscoverContacts`. `_mvDiscoverUntracked` (the untracked-PARCELS
  section right next to it) is untouched and still offers a streetless UGRC
  record for import — a vacant or unsubdivided parcel with no street address
  is a completely normal, trackable ROW/easement record, coordinates-only,
  which is the entire reason the Parcels module already treats coordinates
  as first-class (`_parcHasLoc` = coordinates OR situs address — a street
  address was never required for a PARCEL). The two sections read the same
  UGRC data and answer differently on purpose: a house needs a street
  address to be worth knocking on; a parcel does not need one to be worth
  tracking.
- **The candidate diff can never catch the OTHER half of the "might already
  have this contact" problem.** Raised live, working through the feature:
  what if the project already has a real contact — name, phone, email all
  captured — for one of these houses, but their `address` field was simply
  never filled in? `_mvContactCandidateDiff` only excludes a candidate when
  an *existing* contact's address matches; a blank address has nothing to
  match against, so a duplicate placeholder was a real, silent risk.
  **Not solved by better matching** — deliberately: there is no reliable
  signal to connect a bare situs address to a nameless-address contact
  without guessing by name, and this app has repeatedly rejected fuzzy
  matching for exactly this class of link (parcel-import owner attachment,
  UGRC APN matching — both exact-match-only, a human resolves the rest).
  A hard usage fence was considered and rejected too — gating the feature to
  "before this project has any contacts" would only ever allow ONE capture
  per project, contradicting `_mvNextPropertyNum`'s own design for repeat
  visits, and a "before any interactions" version doesn't close the gap at
  all (importing known contacts via Bulk-add first, then canvassing, is a
  completely normal sequence with zero interactions logged).
  `_mvAddresslessContacts(projId)` instead hands the reviewer a short, honest
  list — every project contact with a blank `address` — rendered as an amber
  warning inside the SAME checklist panel ("N contacts already on this
  project have no address on file — check the list below against them
  first: <names>"), so the one person who can actually make that judgment
  call (do I recognize this name) sees it right where the decision is being
  made. It does not suppress or alter any candidate; it is visibility, not
  an automated filter. If a duplicate slips through anyway, the fix is
  manual — copy the address onto the real contact, delete the placeholder —
  not worth building merge tooling for a 10-per-capture feature.
  **EXTERNAL only, found live the same day.** On a real 63-contact project
  the first version of this list came back 48 names — nearly the whole
  roster — because internal team members (agency PMs, engineering staff)
  almost never have an address on file either, for the ordinary reason that
  nobody bothers to add one for a colleague. An internal contact is
  essentially never who you'd meet walking a construction route, so
  including them buried the genuinely useful signal in noise a reviewer
  would just learn to skip past. `stakeholderRole` lives on the
  `pi_project_stakeholders` LINK, not the stakeholder record itself (a person
  can be Internal on one project and External on another), and blank/unset
  defaults to External — the same convention the contact list's own role
  badge already uses (`(lk.stakeholderRole||'External')`). `_mvAddresslessContacts`
  now excludes `stakeholderRole==='Internal'` before checking the address.

---

### Strategic note
This feature set directly addresses the FHWA AID Demonstration grant narrative —
geospatial querying for environmental review and public involvement is exactly the
"innovation in the environment phase of highway project delivery" FHWA wants to fund.
No competitor (Dialog, PublicInput, Simply Stakeholders, Tractivity, Borealis)
offers a polygon-draw-to-stakeholder-query capability. Dialog has a GIS layer
display but no interactive spatial query against stakeholder and parcel records.
