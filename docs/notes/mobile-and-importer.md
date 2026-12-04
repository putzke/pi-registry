# Mobile app and importer

_Moved verbatim from CLAUDE.md on 2026-12-04. "Above"/"below" in these notes may point to a section now in another file — grep `docs/notes/` and `CLAUDE.md` for the heading._

## Mobile app (`mobile.html`)
Field companion for logging interactions, managing contacts, follow-ups, and issues. ~3,000 lines.
- **Status: current** — LEP, EJ (`underserved`), and `equityFormSubmitted` fields are all implemented
- Has its own `SB_TABLES`, `SB_TO_INT`, `toSB()`, `fromSB()`, `sbGet/Add/Update/Delete()`, `loadAllData()`
- Does NOT have the reports module — reports are desktop-only
- **Hotline screen (Oct 2026, DEV)** — replaces Dashboard in the nav once a hotline
  exists; see "The hotline on mobile" under Project hotlines.
- **Follow-up assignment (Aug 2026):** mobile maps `followUpAssignedTo` and has its
  own `_fuOwner()` that must stay identical to index.html's. Its "Mine" filter
  compared `loggedBy` only, so a follow-up a teammate assigned to you on the
  desktop never reached the phone — the exact case the feature exists for. The
  follow-up card now names the assignee and who assigned it. **Reassignment stays
  desktop-only**: mobile reads the assignment, it doesn't change it. Guarded by
  `test/tests/05-mobile.test.js`.
- **OCC participation (July 2026):** mobile stamps `updated_at`/`updated_by` on every
  write to the OCC tables (`stakeholders`, `interactions`, `issues`) via `_occStamp()`
  in `sbAdd`/`sbUpdate` — REQUIRED so desktop's optimistic-concurrency guard sees
  mobile edits instead of silently overwriting them. Mobile itself stays
  **last-writer-wins** (no conflict prompt — deliberately; you don't nag a field
  worker mid-log). Keep `OCC_TABLES` in sync with `index.html`. If symmetric
  conflict *detection* on mobile is ever wanted, mirror index.html's conditional
  PATCH + `_occResolveConflict` (mobile's `DB._sync` has the same `oldMap` baseline).
- **Catch-up, Oct 2026** (`test/tests/63-mobile-review-and-load.test.js`, 21 checks):
  - **Needs review** — mobile maps `needsReview`, badges a placeholder contact in
    the list (with its address, the thing to knock on) and on the contact screen
    with a short note, and its edit sheet shows a "Needs review" toggle **only
    for a flagged contact**; unticking clears the column. Both apps clear it the
    same way — see the draw-area section.
  - **A failed read is named, never shown as empty** — `sbGet(table,{strict:true})`
    throws on a non-404, `loadAllData()` loads each table on its own, keeps the
    last good copy on a reload (the import BroadcastChannel reloads), toasts
    which lists failed, and returns the failed table names. A 404 is still empty.
    Same rule as index.html's `_refreshData` fix.
  - **`saveInteraction` awaits `DB.set` before redrawing** (the sheet still
    closes at once) — otherwise the row just logged carried a `tmp_` id and
    tapping it did nothing. Same race as desktop's Quick Log fix.
  - The log toast read "Interactionsged ✓"; now "Interaction logged ✓" /
    "Interaction updated ✓".

- **Contacts in walking order (DEV, Nov 2026, Jeff)** — with a project picked,
  the Contacts list sorts by the Utah grid address (`_gridPos`: "354 N 300 W" =
  354 north, 300 west; a corner lot "287 W 200 N" = 200 north), along whichever
  axis the project's addresses spread most (`_addrOrder`): North → South or
  West → East, with a "· Address order: … ⇅" link in the caption that reverses
  it (localStorage `cc_addr_rev_<project>`) for the second walker. Contacts
  with no grid address follow, by name. The street part of the address prints
  large under the name (`.item-addr`, no city/zip); search matches addresses.
  Names sort with numbers in order (`_natCmp`; Property 2 before 10) on the
  master list and on desktop's project contact list. "Visited today" and
  direction buttons were mocked up and declined (too cramped). Guarded by
  `test/tests/114-mobile-address-order.test.js` (fails on the old code).

- **Follow-up card + issue view catch-up (Nov 2026, Jeff)** — mobile mirror of
  two desktop changes. Home's "Open F/U" card reads "N overdue F/U" when any
  are overdue and opens Follow-ups for the same project with ALL follow-ups
  (`_homeOpenFollowups`; overdue already sort first) — the desktop dashboard
  tag. An issue's linked interactions open the interaction (`editInteraction`).
  The read-only issue view also shows "Assigned to" (mobile now maps
  `assigned_to`; it still never writes issues) and escapes issue text. Checked
  the rest of the Nov work: reports, close-out, issue picker/30-char limit and
  deliverables are desktop-only on mobile. Guarded by
  `test/tests/132-mobile-fu-card-and-issue-links.test.js` (fails on the old code).

- **Same-day interactions in logged order (Nov 2026, Jeff)** — mobile's
  Dashboard, Interactions list and a contact's history sort newest first by
  date, then by `_intLoggedOrder` (a copy of desktop's, asserted identical):
  `_intNewestFirst`. Guarded by `test/tests/115-mobile-same-day-order.test.js`.

- **Contact count, failed saves, email check — Oct 2026**
  (`test/tests/68-mobile-contact-count.test.js`, 11 checks):
  - Home "Contacts" counted project LINK rows; desktop counts links whose
    contact exists and is active. They disagreed 66 vs 65 on 3600 West
    Reconstruction because production held one link with stakeholder_id
    `tmp_mrspoajt7fh` (link id 207, project 16, 2026-07-20) — a temporary id that
    never became a contact. Mobile now uses the desktop rule.
  - **How it got there:** both mobile "new contact" paths (`saveInteraction`'s
    new-caller block and `saveStakeholder`) linked `newS.id` after
    `DB.set`, but a failed insert leaves the `tmp_` id in place.
    `_mobNewStakeId(newS)` returns the real id or null; on null nothing is
    linked or logged and a toast says so.
  - **`DB._sync` deletes any stored row missing from the array it is handed.**
    Several save paths (mobile ×3, desktop `saveStake` + two bulk edits) handed
    `DB.set('stakeholders', …)` a `DB.getActive()` array, which would delete
    every ARCHIVED contact. Latent only: 0 archived rows, and no UI archives
    anyone yet. Now `DB.get`. Never pass a filtered array to `DB.set`.
  - `validateEmail` was `new RegExp('…\s…')` in a string, so `\s` was a
    literal "s": mobile refused any address with an "s" before the last dot
    (`jeff@sunrise.com`). Now the same regex literal as index.html.
  - Link row 207 was deleted by Jeff in the SQL Editor on 2026-10-08; verified
    after: zero `tmp_` or orphaned links anywhere, project 16 at 65 contacts.

- **Phones open the mobile app; names open contacts — Oct 2026**
  (`test/tests/69-mobile-redirect-and-contact-links.test.js`, 28 checks):
  - A small script at the top of `index.html`'s `<head>` sends PHONES
    (`iPhone|iPod|Android…Mobile|Windows Phone`) to `mobile.html` with
    `location.replace`. Tablets and computers stay: reports, the map and
    close-outs are desktop-only. "Use full desktop site" at the foot of the
    mobile Dashboard links `index.html?desktop=1`, remembered per device in
    localStorage `cc_prefer_desktop` (`?desktop=0` forgets it). Any other `?…`
    or `#…` on the address (a sign-in or reset link) is never redirected.
  - The contact's name on an interaction row (Dashboard, Interactions,
    Follow-ups) is its own tap target, `_stakeLinkHTML(s)` →
    `showContactDetail`, with `stopPropagation` so the row's edit tap does not
    also fire. The contact screen's Back returns to `window._detailBackTo`
    (the screen it was opened from), not always Contacts.
  - The floating "log interaction" button (`.fab`) is removed; its CSS had
    already gone, so it drew as a bare grey bar over the bottom nav. The top
    bar's "+ Log Interaction" and the Log nav item remain.
  - The harness's `openApp` now takes `userAgent` and `query`.

## Importer app (`importer.html`)
Bulk CSV import wizard for stakeholders and interactions. ~3,200 lines.
- **Updated this session**: added LEP and EJ/underserved field support:
  - `SB_TO_INT` pi_stakeholders: `lep` and `underserved` mappings added
  - `APP_FIELDS`: LEP and EJ appear in the column-mapping dropdown
  - `AUTO_MAP`: auto-detects headers `lep`, `limited english`, `underserved`, `ej`, `environmental justice`
  - Boolean parsing: `yes/true/1/y → true` for `lep`/`underserved` (same as `isMaster`)
- `sbAdd()` at line ~746 calls `r.json()` directly — safe because it uses plain POST (not upsert), so body is never empty
- **OCC participation (July 2026):** stamps `updated_at`/`updated_by` on writes to the
  OCC tables via `_occStamp()` in `sbAdd`/`sbUpdate` (the import can `sbUpdate` an
  existing stakeholder on match) — same rationale as mobile: keep imported changes
  visible to desktop's concurrency guard. Keep `OCC_TABLES` in sync with `index.html`.
