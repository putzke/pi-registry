# Interactions, follow-ups, conversations, issues, events, AI contact import + Quick log

_Moved verbatim from CLAUDE.md on 2026-12-04. "Above"/"below" in these notes may point to a section now in another file — grep `docs/notes/` and `CLAUDE.md` for the heading._

### A freshly logged interaction could open its own Edit modal blank (Aug 2026)
`saveQuickLog()` and `saveInt()` push a new row into the cache under a
**temporary local id** (`DB.uid()`, prefixed `tmp_`) before the real Supabase
insert has happened, then call `DB.set(...)` — which starts that insert in the
background — **without awaiting it**, and immediately call `render()`. The
interaction table's "Edit" button is drawn with the id in the cache **at that
exact moment**, i.e. the temporary one. Moments later the insert resolves and
`DB._sync` swaps the temporary id for the real one **inside the cache**, but
nothing re-renders to match — so the button already on screen keeps pointing
at an id the cache no longer has. Click Edit on a row logged within roughly
the last second (which, for a small quick-log batch, is easily faster than
moving the mouse to the button) and `openEditIntModal(id)`'s lookup finds
nothing, falls back to `{}`, and opens the modal with every field blank
rather than the interaction you just logged.

Reported live as "the interaction log window was blank" right after logging a
batch of interactions through Quick Log — nothing to do with the data itself,
and the row edits correctly on any later attempt, once a fresh `render()` has
drawn from the now-settled cache. That "works the second time" pattern is the
signature of this exact race, not a data problem.

Fixed by making both save functions `async` and `await DB.set(...)` before
`render()` — the id baked into the DOM is then always the final one.
`delInt()` does not create a new row, so the race does not apply to it and it
was left alone. **This is a narrow, scoped fix, not a sweep** — roughly 50
other `DB.set(...)` call sites in `index.html` don't await it either, and any
of them that immediately re-render after creating a NEW row (not just
updating an existing one) could have the same latent race. Only the two
functions this bug actually hit were changed.

Guarded by `test/tests/46-interaction-save-id-race.test.js` (9 checks):
asserts the id baked into a freshly-rendered Edit button is the real numeric
id, never `tmp_...`, for both Quick Log and the single Log Interaction modal;
separately demonstrates the failure mode itself (opening the modal by an id
the cache genuinely doesn't have really does blank every field), so the
regression this guards against is unambiguous rather than a coincidental
pass. Verified against the actual bug by reverting the fix locally and
confirming the test fails with exactly the reported symptom before
re-applying it.

### Follow-up Assign-to = the PI team list; threads warn on two open tasks (Oct 2026)
Jeff's worry: a follow-up assigned to someone who doesn't sign in gets lost.
- **Assign to** (both interaction dialogs and the Follow-ups table) offers
  ONLY active PI team members (`_fuAssignees` / `_fuRosterOptions`), "Name (INI)".
  "＋ Someone else…" and initials scraped from old logs are gone (`_fuTeam()`
  still exists for the Team view etc., not for the picker). A member with no
  email is labelled "· no email"; picking an off-list, inactive or email-less
  person shows `_fuAssignWarn` under the picker. An EXISTING off-list
  assignment stays selected, labelled "· not on the team list" — never dropped
  by a save. The PI Lead / voicemail assignee is added via `_fuEnsureOpt`.
- **"Assigned to me"** = `_fuIsMine(i)`: owner equals my email initials
  (`getLoggedBy`) OR my team-list initials (`_myInitials`). Used by the
  Follow-ups filter, its counts, and both badges.
- **Log next contact = one conversation, one follow-up (Oct 2026; settled
  with Jeff after the What's-next threads were "far too complicated").** A
  conversation is the ORIGINAL interaction plus its next contacts, each linked
  straight to the original (`relatedTo` = original id; `_intRoot` follows older
  chains back). **The follow-up lives only on the original**; next contacts
  have none (their edit dialog hides the box and points to the original).
  `logRelatedInt` (on the original AND on any next contact) opens Outgoing,
  project locked, contact defaulting to the ORIGINAL's but changeable (a
  spouse, the contractor called first); an anonymous original keeps its label
  if left anonymous. While the original's follow-up is open the dialog shows
  **"This resolves the follow-up"** (`f-irelres`, ticked): ticked closes it
  ("Replied by <channel> on <date>."), unticked leaves it open (a voicemail
  left). **Save & log next contact** (`saveIntAndNext`) is on EVERY new
  interaction (since 2026-10-18): from a next contact it opens another; from a
  new one, the one just saved becomes the original. `saveInt` returns the real
  id (after `await DB.set`) or false. Something genuinely new = a new
  interaction with its own follow-up.
  Both dialogs list the conversation (`_intPairHTML`, "Conversation · N
  contacts", open follow-up flagged). Removed: What's next? (`f-inext`),
  `_intThread`, `_threadOpen`, `_threadElsewhere`, `#fu-own`.
- Guarded by `test/tests/85-followup-assign-team.test.js` (fails on the old code).
- **One entry is a whole two-way record (Jeff, Oct 2026).** An interaction's
  summary describes the inquiry AND the result; staff close the loop in one
  entry. Log next contact is optional, for a later separate contact only.
- **Conversation order = date, then the order LOGGED (DEV, Oct 2026, Jeff).**
  No time field: `_intLoggedOrder` compares the database's increasing ids AS
  NUMBERS (text put "100" before "99"); a tmp_ id counts as newest. Used by
  `_intConversation`, the thread index and `sortInts` (same-day rows keep
  logged order). The dialog's conversation is a numbered timeline, oldest
  first, ⬇ in / ⬆ out, summary cut to one line (`.int-seq`); the log tags read
  "Conversation · 1 of N" and "↳ Next contact · n of N" (`T.pos`). Guarded by
  `test/tests/111-conversation-order.test.js` (fails on the old code).
- **Follow-up vs. next contact, and "no call-back needed" (Oct 2026, Jeff).**
  A follow-up is a DATED task with an owner; a next contact is history (no
  due date, owner or overdue). The box reads **"Requires a scheduled
  follow-up"** (both dialogs). Logging a hotline voicemail opens it prefilled
  (note, due, assignee) but UNTICKED. An inbound hotline call (a voicemail, or
  an answered call — `_intIsHotlineInbound`) saved with neither is a deliberate
  choice: the primary button reads **"Save — no call-back needed"**
  (`_intSaveLabel`, re-run when the box changes; never on a next contact).
  Tags under the summary in the Interactions table and the contact's history
  (`_intThreadIndex` once per render, `_intCallbackState`,
  `_intThreadTagsHTML`): "Called back · date" (a hotline original with an
  OUTGOING next contact), "No call-back needed" (a hotline original with no
  next contact and no open follow-up), "Conversation · N contacts",
  "↳ Next contact", and in the table "⏳ Follow-up due/overdue · date" /
  "Follow-up resolved". The Follow-up filter adds "Hotline: called back" /
  "Hotline: no call-back needed". "Hotline original" = the interaction a
  logged voicemail or a logged inbound call points to. Guarded by
  `test/tests/87-callback-threads.test.js` (verified to fail on the old code).
- **An issue's linked interactions open the interaction (Oct 2026, Jeff; on
  DEV, ships with the hotline release).** On both issue screens (Project
  contacts → Issues and the Issues view) each linked-interaction card
  (`_issLinkedIntHTML`, `.iss-int`) opens `openEditIntModal`; the issue stays
  selected. A next contact inherits the ORIGINAL's issue link (`f-iissue`
  prefilled in `openIntModal` when `_parent` is linked), so a call-back lists
  under the issue. The issue .docx/print exports are unchanged. Guarded by
  `test/tests/88-issue-linked-int-open.test.js` (verified to fail without it).

### Issue "Assigned to" stays open text, capped at 30 (DEV, Nov 2026, Jeff)
Discussed with Jeff: the field is a free-text label for who owns getting the
issue resolved — not tied to the team list or contacts, not used by any
filter, badge or Team view; it prints in the issue exports and quick report
(not the portal). Kept open (a team picker / "owner + being handled by" split
was offered and deferred). Placeholder "PI contact or Project team member";
`ISS_ASSIGNED_MAX` (30, next to `INT_SUBJECTS`) as the input's maxlength and
in `saveIssue` (trimmed, sliced) because it fills a report column; the stored
value is now escaped in the box. LIVE's longest on 2026-11-19 was 22. Guarded
by `test/tests/129-issue-assigned-to-limit.test.js` (fails on the old code).

### Edit issue: linked-interaction picker; Notes folded into Description (DEV, Nov 2026, Jeff)
The "Link interactions" Ctrl/Cmd multi-select (unusable past a few dozen
interactions) is replaced by a picker (`_issPick` state, `_issPickRender`,
`_issPickSet`, `_issPickToggle`, next to `openIssueModal`): a "Linked to this
issue" list with ✕, a search box (name, organization, summary, subject), a
sort (newest / oldest / by name) and "+ Add" per row; clicking a name narrows
the list to that person; at most `ISS_PICK_SHOW` (60) rows show, with a
"type to narrow" note. `saveIssue` rewrites the issue's links whenever the
picker was open — it used to skip an empty selection, so the last link could
never be removed. **Notes box removed:** `_issDescWithNotes` shows an issue's
old notes appended to Description ("Notes: …"); the next save stores them
there and clears `notes`. Displays and exports still print `notes` for issues
not re-saved (LIVE had 2 on 2026-11-19). Guarded by
`test/tests/130-issue-interaction-picker.test.js` (fails on the old code).
**+ Add / ✕ update in place (Jeff, Nov 2026):** redrawing the whole picker
sent the search list back to the top after every click. `_issPickToggle` now
redraws only the linked box (`#iss-pick-linked-box`, `_issPickLinkedHTML`) and
the clicked row, and scrolls the dialog by however much the linked box grew,
so the row stays under the pointer. Same test asserts it.

### Follow-ups view: tabs (RELEASED 2026-12-04, Jeff)
Same layout as the Hotline inbox, which staff liked. Tabs **Overdue · Coming
up · Resolved** (`#fu-tabs .fu-tab[data-tab]`, values `overdue` / `upcoming` /
`resolved` in `S.fuStatus`), counts red / amber / grey. Overdue + Coming up
= the outstanding set = the sidebar badge (when Show is "Assigned to me"), so
the counts add up — the old tiles ("Open & overdue", "Overdue of those N")
existed to explain that they did NOT. Opens on Overdue when anything is late,
else Coming up. `S.fuStatus='all'` still works (no tab lit); old `'notdue'`
maps to `upcoming`, old `'open'` to the default.
Below the tabs a labelled **Show** filter (`#fu-filters .fu-seg-btn`, `S.fuUser`):
Assigned to me (`_fuIsMine`) / Not assigned (no `followUpAssignedTo` — it
falls to the logger) / Everyone, each with its outstanding count; with
nothing of mine outstanding it opens on Everyone. "I logged" was dropped.
Search stays; sorting is by column heading. Empty tabs offer the other set
("3 coming up — show them"). Mobile Follow-ups uses the same words: heads
"Overdue" / "Coming up" with count pills; Showing = "Assigned to me" /
"Everyone’s". Guarded by `test/tests/21-followups-counts.test.js` (rewritten).

### Follow-up resolution note (Oct 2026)
`sql/2026-10-11_followup_resolution_note.sql` adds `pi_interactions.follow_up_resolution`
(`followUpResolution`) — **must be pasted in the SQL Editor**; until then `toSB`
leaves it out (`window._fuResCol`, set by `fromSB` on a row carrying the key,
the `_leadCols` pattern) and the box says it won't save yet.
`follow_up_note` is the ACTION; this is HOW it was resolved, optional. Both
interaction dialogs show a "How it was resolved" box (`_fuResNoteHTML`) only
while "Follow-up resolved" is ticked. One-click **Resolve** is unchanged (no
note). `saveInt` clears it when unresolved/follow-up off; `reopenFollowUp`
clears it with the date. Shown (`_fuResNoteLine`) under the action in the
Follow-ups view, the contact's log and the Follow-ups quick report; the
Follow-ups search matches it. Mobile does not map it (its edits leave it
alone). Guarded by `test/tests/78-followup-resolution-note.test.js`.

### Partial saves erased dates (`toSB`, fixed Oct 2026)
`toSB()` (index.html AND mobile.html) turned every ABSENT date column into
`null`, so any `sbUpdate` with a partial object wiped the record's other
dates. Found live from "No period set" on archived PI reports: attaching the
final .docx (`{docxPath, docxUploadedAt}`) blanked `period_start`/`period_end`
on 5 reports, and the Share switch (`{clientVisible}`) had the same shape;
"Reconcile with UGRC" (`_ugrcReconcileParcel`'s patch) blanked 5 demo
parcels' `notice_date`. Now an absent key is left OUT of the write; a date sent
as `''` or `null` still clears (the edit dialogs rely on that). The Aug 2026
note under Report archive claiming partial updates were safe was true for
lazy `snapshot` but never for dates. Live data repaired by
`sql/fixes/2026-10-09_restore_erased_dates.sql` (periods recovered from each
snapshot's `periodLabel`; parcel dates from the demo seed). `sql/fixes/` is
not applied by the harness. Guarded by
`test/tests/75-partial-update-keeps-dates.test.js` (verified to fail on the
old `toSB`).

### Events do NOT create follow-ups (Aug 2026)
The Edit-event modal's "Action items" textarea used to create a `pi_interactions`
row per line. Removed — the field is now documentation on the event record only.
Reasons, in order of severity:
- **The edit path deleted data.** It ran
  `DB.get('interactions').filter(x=>x.meetingId!==S.editId)` before recreating
  from the textarea, so re-saving an event destroyed every interaction linked to
  it (including hand-logged ones) and resurrected resolved follow-ups as open.
- **It inflated a reported metric.** Nothing anywhere excluded these rows, so
  every action item counted as an interaction in the log, the dashboard stat and
  PI report interaction tables.
- The rows had **no `loggedBy`**, so `_fuOwner()` returned `''` and the follow-up
  belonged to nobody — it could never appear in anyone's "Assigned to me".
- **No due date** (never overdue, never sorted), **no stakeholder** (rendered
  "Anonymous"), and `direction:'Inbound'` — not one of the app's three direction
  values, so the interaction filter couldn't select them.
- The hint said only the first line was tracked; the loop ran over every line.

**A follow-up belongs to an interaction or an issue** — those carry a
stakeholder, an owner and a due date. Events stay independent.
Guarded by `test/tests/11-events.test.js`.

**No data was ever created this way.** Checked against production on 2026-08-07:
zero rows match `summary like 'Event action item:%'`, `direction='Inbound'`, or
`meeting_id is not null`. The action-items text visible on demo events comes from
the seed, which writes `action_items` straight into `pi_meetings` and never runs
`saveMeeting()` — so the modal promised a follow-up that never materialised,
which is the likeliest source of the staff confusion that prompted the removal.
`meetingId` is still MAPPED (the column exists) but nothing writes or reads it.
The "N open actions" event-card badge and `delMeeting`'s interaction cascade
were removed in the Oct 2026 cleanup (live had 0 linked rows on 2026-10-11).
Never re-add a cascade: deleting an event must not delete interactions —
`test/tests/11-events.test.js` now asserts it.

## AI contact importer + interaction-logging scope (LOCKED, July 2026)

**Phase 1 SHIPPED** — text-path AI import built into the Bulk-add contacts grid
(`renderBulkAdd` in `index.html`). A paste box → `_aiParseContacts()` calls
Claude Haiku (`claude-haiku-4-5-20251001`) with a `json_schema` structured-output
contract → `aiExtractContacts()` populates the grid rows for human review before
Save. `BULK_ROWS` is now dynamic (`let`, cap `BULK_ROWS_MAX = 50`), resets to 10
on `openBulkAdd()`, grows to fit extracted contacts, plus a "+ Add rows" button
(`bulkAddMoreRows`). Helpers: `_bulkAIPanelHTML`, `_bulkSetRow`,
`_bulkRestoreRows`, `_bulkUnlockRow`. Panel carries an explicit PII/API notice;
extract button disabled with a hint when no Claude key is saved. Nothing saves
without review.

**Phase 2 SHIPPED** — vision path for the SAME desktop grid. `_bulkAIPanelHTML()`
has a "📎 Add image / PDF" file input (`accept="image/*,application/pdf"`, multi);
`_bulkFilesChanged()` shows attachments. `aiExtractContacts()` routes by input:
text-only paste → Haiku; any image/PDF attached → **Sonnet 5.5** (`CLAUDE_TEXT_MODEL`)
vision. `_aiParseContacts(content, model)` takes either a string (text) or an
array of content blocks — images as `{type:'image',source:{type:'base64',…}}`,
PDFs as `{type:'document',source:{type:'base64',media_type:'application/pdf',…}}`
(helper reads files as raw base64). Still lands in the review grid; PII/API
notice covers uploaded images. Models come from `CLAUDE_FAST_MODEL` (text,
`claude-haiku-4-5`) and `CLAUDE_TEXT_MODEL` (vision, Sonnet 5.5) — see the
Claude AI integration section.

**LOCKED SCOPE BOUNDARIES (do not cross without Jeff's explicit say-so):**
1. **Image/scan AI import → CONTACTS ONLY, DESKTOP ONLY.** The Bulk-add review
   grid is the only surface. A contact is just a name — misreads are trivially
   fixable in the grid, and import is additive/low-stakes.
2. **Interactions → MANUAL ENTRY ONLY. No AI scan/extract into interactions,
   ever.** An interaction is a compliance claim (date, who, what, logged-by)
   that can flow into an FHWA/NEPA report; it must be entered deliberately and
   attributed, not guessed from a scan. Rationale asymmetry: contact import =
   onboarding speed (low stakes); interaction logging = compliance integrity
   (the product itself).
3. **Mobile stays a logging tool, NOT an import tool.** Do not add scanners or
   AI importers to `mobile.html`. Field logging in the moment is its job.

**Quick-log interaction grid — SHIPPED (Aug 2026), desktop only.** "Quick log"
button on the Interactions view (shown only when a project is selected) →
`openQuickLog()` → `renderQuickLog()` replaces `#main`. 12 rows, cap
`QL_ROWS_MAX = 50`, "+ Add rows" **appends to `#ql-body` rather than
re-rendering** (a re-render would wipe everything typed).
- Columns: date · stakeholder typeahead · channel · direction · subject ·
  nature · summary · logged-by. `⇩` on date/channel/direction/subject/nature/
  logged-by copies down to every row below. Enter advances a row, Shift+Enter
  is a line break.
- **Every one of those six columns opens pre-filled** (today / Phone /
  Outgoing / General / Inquiry / your initials). The `⇩` is for propagating a
  CHANGED value — set row 1 to yesterday's date, click ⇩ — not for the initial
  state, so date is treated no differently from Channel. Blanking rows 2+ was
  considered and rejected: it costs a click or twelve date entries in the
  common "today's batch" case, and save requires a date (correctly — it's a
  compliance field, so silently defaulting a blank one would mis-date the
  record). `_qlDnRefresh()` hides the arrows on whichever row is last, since
  they'd copy to nothing, and re-runs after "+ Add rows".
- **Direction defaults to Outgoing (Sep 2026; was Incoming at ship).** The
  primary use of this grid is bulk INITIAL outreach on a new project — the
  team accumulating external contacts from scratch and then reaching out to
  all of them at once (a mass flyer email, a round of referral calls pointing
  people at the project website) — not fielding inbound contact. Outgoing
  matches that reality; a genuinely inbound batch still overrides per row.
- **Subject and Nature became real per-row columns in the same change**
  (previously hardcoded to `General`/`Inquiry` on every row, matching
  `saveInt()`'s own defaults when its selects are left untouched — see the
  "Deviation from the original spec" history below). They still default to
  General/Inquiry, `INT_SUBJECTS`/`INT_NATURES` (shared with the Log/Edit
  interaction modals' `f-isub`/`f-inat` — one list each, not three copies) —
  but a bulk-outreach batch is usually a `Notification`, not an `Inquiry`, and
  now that's a one-click ⇩ copy-down on row 1 rather than an `Log interaction`
  detour. `Notification` itself is a Sep 2026 addition to `INT_NATURES` for
  exactly this case (email/mail/newsletter reaching out to say something,
  as opposed to fielding one). `mobile.html`'s own `#log-nature` list — a
  hand-typed, not-cross-app-tracked subset that already happened to mirror
  desktop's other seven values — got `Notification` added too: a PI staffer
  physically handing a notice to a property owner in the field is the exact
  same outbound-outreach case, on the one app built for logging in the field.
- **Deviation from the original spec, historical:** the spec said direction
  blank, `subject`/`category` blank, `sentiment` 'Neutral'. `pi_interactions`
  has no `sentiment` and no `category` column (it's `nature`), and a blank
  direction renders as an empty badge in the interaction list — hence
  defaulted selects instead of blanks, from the start.
- **Locked constraints held:** the picker only offers stakeholders ALREADY
  linked to the project (no create, no master-list link, no fuzzy matching), so
  a save never touches `pi_project_stakeholders`. Blank stakeholder = anonymous.
  No follow-up, no issue link — those stay on the full modal. Nothing is scanned
  or AI-extracted; every field is typed.
- **Anonymous labels carry a batch counter.** `getAnonLabel()` counts what is
  already STORED, so calling it per row hands every anonymous row in one batch
  the same label. `saveQuickLog()` seeds a counter once and increments it.
- Validates the whole batch before writing any of it — a partial save leaves the
  consultant guessing which rows made it in.
- `_bgRefreshOK()` now stands down while either entry grid is open
  (`S.showQuickLog || S.showBulkAdd`); both hold unsaved rows in the DOM, and the
  60s refresh would re-render them away the moment focus left a field. That
  hazard already existed for bulk-add.
- Covered by `test/tests/07-quick-log.test.js` (42 checks), including that the
  picker never offers an unlinked contact, the new columns default correctly
  (Outgoing / General / Inquiry), and ⇩ copy-down works on Nature.
