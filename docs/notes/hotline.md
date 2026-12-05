# Project hotlines (Twilio)

_Moved verbatim from CLAUDE.md on 2026-12-04. "Above"/"below" in these notes may point to a section now in another file — grep `docs/notes/` and `CLAUDE.md` for the heading._

## Project hotlines (Twilio) — WORKING on DEV (Oct 2026), not released
Design agreed with Jeff 2026-10-11 (the decisions are listed at the end). Built
and tested end to end WITHOUT a Twilio account: the receiver is exercised in
the harness with requests signed exactly as Twilio signs them. What remains:
a Twilio trial + one number on DEV for a real call, then release.
- **`sql/2026-10-12_hotlines.sql`** — `pi_hotlines` (number, greeting text or
  uploaded recording, Spanish on/off, a project for a one-project number),
  `pi_hotline_extensions` (digit 1–8 → project, menu label; 0 = general
  mailbox and 9 = Spanish are reserved), `pi_hotline_messages` (one row per
  voicemail: caller, project or none, language, recording path, transcript,
  status pending | logged | dismissed, assigned_to initials, audio_purge_after),
  `pi_interactions.related_to` (threads), private bucket `hotline-audio`.
  All STAFF-ONLY (closeouts pattern + `pi_staff_or_client`; storage rule
  `hotline_audio_staff_all` uses `pi_is_staff()`). Applied to DEV 2026-10-12.
  `toSB` leaves `related_to` out until a fetched row carries it
  (`window._relCol`, the `_fuResCol` pattern).
- **Receiver: `supabase/functions/hotline/`** — `logic.mjs` holds everything
  (Node-runnable; the harness imports it), `index.ts` only calls
  `Deno.serve(createHandler(...))`. Deployed to DEV with **verify_jwt OFF**
  (Twilio can't send a Supabase token); every Twilio request must carry a
  valid `X-Twilio-Signature`, computed over the PUBLIC URL
  (`SUPABASE_URL/functions/v1/hotline/...`), not the internal one.
  **Unsigned requests (Oct 2026, Jeff's call):** the trial number set up via
  Voice → Overview → "Receive a call" posts with NO signature header at all.
  Such a request is accepted only if `confirmWithTwilio()` confirms it through
  Twilio's REST API with our credentials: our AccountSid, a real call, inbound,
  To = an active hotline, still live for /voice·/menu·/recorded; for
  /recording·/transcription begun within 24 h and the recording belonging to
  that call. A PRESENT but wrong signature is refused outright. Recordings are
  downloaded from `api.twilio.com/…/Recordings/<RecordingSid>.mp3`, never from
  the request's `RecordingUrl`. A trial account refuses `<Record>` ("not
  available on trial accounts") — the voicemail test needs an upgraded account. With no
  `TWILIO_AUTH_TOKEN`/`TWILIO_ACCOUNT_SID` secret it answers 503 to
  everything. Routes: `/voice` (greeting + menu TwiML, looked up by the `To`
  number; with Spanish on, "Para español, oprima 9" comes FIRST, right after
  the greeting, in the Spanish voice — Jeff, 2026-10-17), `/menu` (key → project;
  0 / none → general; a wrong key → menu once more, then general; 9 → Spanish when on), `/recorded` (thanks, hang up),
  `/recording` + `/transcription` (both UPSERT on `call_sid` with only their
  own fields, so they work in either order), `/notify` (app → email the
  assignee; checks the caller's session + `pi_staff`). Voices: Amazon Polly
  neural via Twilio `<Say>` (Joanna / Lupe). Recording limit 120 s (what the
  prompt promises).
  **Transcripts: Twilio LIVE transcription with Deepgram Nova-3 (Oct 2026,
  Jeff's call)** — `<Start><Transcription>` right before `<Record>`
  (`TRANSCRIBE_ENGINE`/`_MODEL`/`_LANG`: deepgram / nova-3 / en-US, es-US),
  caller's track only, so the greeting and menu aren't billed. Replaced
  `<Record transcribe>` (English only, 2-minute cap, rough on names;
  $0.05/min vs Twilio's listed $0.027/min). Spanish is now transcribed.
  Finished pieces post to `/transcription` (`TranscriptionEvent`
  transcription-content, `SequenceId`, `TranscriptionData` JSON) and go through
  `pi_hotline_transcript_part()` (`sql/2026-10-17_hotline_live_transcript.sql`,
  service_role only): one statement merges the piece into
  `transcript_parts` and rebuilds `transcript` in order under the row lock,
  creating the row if the recording callback hasn't landed. `transcription-
  stopped`/`-error` only PATCH an existing row (done / none / failed) — a
  hang-up never creates a voicemail. The inbox shows any text present and
  stops saying "on its way" after `HOT_TRANSCRIPT_WAIT_MIN` (10). Unsigned
  live-transcription events are confirmed by the call alone (no RecordingSid).
  The old `<Record transcribe>` callback is still handled for older messages.
  **The caller's number** comes from Twilio's record of the call
  (`callerOf` → `Calls/<CallSid>.json`) on `/recording`: neither the recording
  callback nor live transcription sends `From` (only the old transcribe
  callback did — every DEV voicemail between the Nova-3 switch and this fix,
  ids 23–39, has no number). `baseRow` leaves the number out when unknown, so
  no upsert can blank one already saved.
  Applied to DEV + function v15 on 2026-10-17; **not yet confirmed on a real
  call** — Spanish `es-US` with Nova-3 in particular.
  The audio is copied into `hotline-audio/messages/<id>.mp3`, then Twilio's
  copy is DELETED at once (the transcript no longer comes from it).
  The new-voicemail email (Resend API, `RESEND_API_KEY` secret, optional)
  names the project only — no caller number or transcript.
- **Secrets to add per project** (Supabase → Edge Functions → Secrets):
  `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, optional `RESEND_API_KEY`,
  `HOTLINE_FROM_EMAIL`, `APP_BASE_URL`. Twilio number webhook ("A call comes
  in"): `<SUPABASE_URL>/functions/v1/hotline/voice`, HTTP POST. Settings shows
  the exact URL.
- **App (index.html):** Settings → **Project hotlines** (`renderHotlineCard`,
  `openHotlineModal`, `saveHotline`; one project or a menu of extensions;
  greeting text or upload; Spanish on/off; "What callers hear" preview built
  by `_hotMenuText`, asserted equal to the receiver's `menuText`). A removed
  extension is switched OFF, never deleted. Nav **Hotline** (shown once a
  hotline or message exists; badge = pending mine + unassigned) →
  `renderHotline`: Waiting (Mine / Unassigned / All, oldest first) and Logged
  & dismissed. A general-mailbox message shows whatever the project scope.
  - **Log as interaction** = `hotLog` → the ordinary `openIntModal(null, opts)`
    PREFILLED (project, the day it was left, Phone, Incoming, transcript,
    a "Call back at …" follow-up due two working days later, assigned to the
    voicemail's assignee — prefilled but UNTICKED since 2026-10-18). The
    dialog also carries **📞 Call me now** (same `/callback` as the inbox
    card's Call back, which stays); the dialog stays open, so the call-back
    is then saved with "Save & log next contact". A contact whose phone matches is offered as a
    "Use …" button — never attached. Spanish: "mark the contact LEP" (ticked).
    `saveInt` then calls `_hotAfterLog` (status logged, `logged_interaction_id`,
    `audio_purge_after` = +90 days).
  - **Dismiss…** (reason list + note) — no interaction. **Reassign** saves and
    POSTs `/notify` with the user's session.
  - Recordings play from a 10-minute signed URL. `_hotPurgeExpired` (on inbox
    open, at most hourly) deletes recordings past `audio_purge_after` and sets
    `audio_deleted_at` — so audio is only removed when someone opens the inbox.
    A scheduled purge (pg_cron → function) is a possible later step.
- **Log next contact (any interaction):** `relatedTo` — one reply per
  interaction; see "Log next contact = ONE reply" under the follow-ups notes.
  Each interaction still counts once.
- **Go-live checklist (before release to LIVE):** (1) the new-voicemail
  email — a Resend key `RESEND_API_KEY` in the function secrets, and every PI
  Lead's email on the team list (Jeff, 2026-10-12: leave it off for the DEV
  trial, but it must be on before live); (2) confirm Spanish transcription
  with Twilio — now Nova-3 live transcription, confirm on DEV calls; paste
  `sql/2026-10-17_hotline_live_transcript.sql` and
  `sql/2026-10-18_hotline_junk_cleanup.sql` and
  `sql/2026-10-19_hotline_menu_recording.sql` and
  `sql/2026-10-25_hotline_voicemail_recording.sql` and
  `sql/2026-11-28_team_hotline_email.sql` on LIVE too; (3) ✅ `hotline-audio` joins the nightly backup (Jeff, 2026-10-26; `BUCKETS`
  in cirruscc-backups' `backup.sh`, files under `files/<bucket>/`);
  (4) paste `sql/2026-10-12_hotlines.sql` on LIVE, set the LIVE secrets and
  point the real number(s) at the LIVE function; (5) add Twilio to "Outside
  services" and the Service Map; (6) **not before a long stretch of DEV
  testing — Jeff, 2026-10-12: "we will want to test everything frequently in
  dev first"**; (7) Jeff's OWN Twilio account (he owns the product;
  decided 2026-10-25, confirmed 2026-10-26 — not a Sunrise account), upgraded from its Individual
  profile to a **Business profile with an EIN or DUNS** — CNAM and full
  SHAKEN/STIR need one; (8) the outgoing-call registrations (SHAKEN/STIR,
  Voice Integrity, CNAM) on that account. **CNAM rules (Twilio):** at most 15
  characters, starts with a letter, letters/numbers/spaces/periods/commas only,
  unique, not generic — so "Public Information" (18) is too long and a generic
  "PUBLIC INFO" is likely refused; something tied to the business (e.g. "CIRRUS
  CC PI") is the safe choice. Mobiles often don't show CNAM at all.
  **EIN obtained (Jeff, 2026-10-31)** — next: the Trust Hub Business profile
  (~24 h review), then SHAKEN/STIR (~72 h), Voice Integrity, then CNAM. Jeff wants the
  caller ID to read "Public Information CC" — 21 characters, over Twilio's
  15. Agree a ≤15-character version before registering (e.g. "PUBLIC INFO CC",
  14). Remind Jeff of this before any LIVE hotline step.
  **LIVE bundle (Nov 2026):** step B of the go-live is ONE paste,
  `sql/fixes/2026-11-28_hotline_live_bundle.sql` — the six hotline
  migrations unchanged and in order, plus a LIVE-only block: the migrations
  were written for DEV, so their `pi_staff_or_client` rule and the
  `hotline_audio_staff_all` storage rule lack LIVE's aal2 condition
  (two-step sign-in, applied 2026-11-11). Without it a password-only staff
  session could read the hotline tables and recordings on LIVE. Never paste
  it on DEV. Guarded by `test/tests/140-hotline-live-bundle.test.js` (fails
  without the block); rebuild the bundle if a hotline migration changes.
  **Steps B and C DONE 2026-11-28:** Jeff pasted the bundle on LIVE ("Run
  without RLS" — the script enables RLS itself; Supabase's checker only looks
  at the line after each create table). Verified through the connector: RLS on
  all five hotline tables, anon reads none, `hotline-audio` private, both
  functions present, the aal2 rule on all 34 `pi_` tables and none without it.
  The receiver is deployed to LIVE (v1, matched the repository); no secrets
  and no number point at it yet. Waiting on Twilio's Business Profile → the
  second (DEV) number → cutover. `HOTLINE_ON` still off on LIVE.
  **Numbers (Jeff, 2026-10-26):** the first LIVE hotline is the number
  already bought for testing, **(801) 683-1089** (DEV `pi_hotlines` id 1,
  "Test Hotline"). Moving it means pointing its webhook at the LIVE function,
  which leaves DEV with no number — buy a second, cheap number for DEV first.
  Sunrise's Teams hotline numbers are ported LATER, together, once Jeff has
  the porting PIN from Teams Admin (a reminder is scheduled for 2026-11-09;
  some of those numbers are still in use).
- **First real test, 2026-10-11/12 on DEV:** voicemail → transcript → inbox →
  Log as interaction → thread all worked. Bugs found and fixed: the trial
  number posts unsigned webhooks (see above); service_role had no read on
  `pi_team_members`/`pi_staff` on DEV (now granted in the migration, and a
  failed assignee lookup leaves the message unassigned instead of losing it);
  the page CSP had no `media-src`, so the player loaded nothing (now both
  Supabase projects). A trial account refuses `<Record>`; the account was
  upgraded. Twilio's built-in transcript is rough on names — staff listen
  before logging.
- **Call back from the hotline — BUILT on DEV (2026-10-12), NOT recorded.**
  **📞 Call back** on every Hotline inbox card (waiting and logged) →
  `hotCallBack` dialog ("Ring me at", prefilled from localStorage
  `cc_callback_phone`, else my PI-team phone) → POST `/callback` with the
  staff session (`pi_staff` checked) → Twilio REST `Calls.json` rings the
  STAFF phone FROM the hotline number → `/bridge` says "press 1 to call …"
  → `/connect` (Digits=1 only) `<Dial callerId=hotline>` the caller. The
  caller's number is read from the message row server-side, never taken
  from a request; both numbers must be +1 NANP (`callableNumber`, 900/976
  refused); no `<Record>` anywhere. Unsigned bridge legs are confirmed as an
  `outbound-api` call FROM a hotline number. Nothing is logged — staff log it
  themselves (+ Related contact). On mobile too (2026-10-18).
- **New call — the dialpad: release 1 BUILT on DEV (2026-10-12), NOT recorded.**
  **📞 New call** in the Hotline topbar → `hotNewCall` (Call from = active
  hotline · Project = that hotline's own or its menu's · Contact with a phone,
  optional, fills the number; typing another number drops it · Ring me at) →
  POST `/dial` (staff session + `pi_staff`). The receiver WRITES
  `pi_hotline_calls` first (who, email, to which number, project, contact),
  then rings the staff phone; `/bridge?c=<id>` reads the number from that row
  (never from the request) and only within `DIAL_BRIDGE_MINUTES` (10), and
  marks answered / connected / cancelled. `DIAL_DAILY_LIMIT` = 30 fresh calls
  per person per 24 h (429). Staff can read and update call rows but never
  insert or delete them. Afterwards: **Log this call** (`hotCallLog` → the
  ordinary dialog prefilled: project, contact, Phone, Outgoing; save marks
  `outcome='logged'` + `logged_interaction_id`) or **Don’t log**
  (`outcome='not_logged'`); undecided calls wait under the **Calls placed**
  tab and count on my badge. Release 2 (ON HOLD): a "Record this call" box
  chosen BEFORE dialling, with an announcement — see the recorded call-back
  note below; decide announcement wording, retention and AI summaries first.
  Also fixed: `openIntModal(preStake, {projectId})` blanked the preselected
  contact when it set the project.
  **A refused call says why (2026-10-13):** the first real dialpad test got
  a bare "Twilio refused the call (400)". `twilioRefusal()` now reads Twilio's
  error code + message and maps the common ones (21219 trial / unverified,
  21215 geo permissions, 21210 / 21212 caller ID, 21211 / 21217 / 21214 bad
  number, 20003 credentials) to what to do; the function log keeps the code.
  **US only, two locks (2026-10-13, Jeff's call):** Twilio → Voice → Settings
  → Geo permissions has ONLY United States ticked (21215 was the first test's
  refusal; ticking the whole North America continent also opens the
  Caribbean, ~$0.40–0.60/min, a toll-fraud target). And the code refuses the
  Caribbean and Bermuda +1 area codes itself: `NOT_US_AREA_CODES` in
  `callableNumber` (receiver) = `HOT_NOT_US_AREA` / `_hotCallable` /
  `_hotWhyNot` (app, which says why), asserted equal by test 83. US
  territories (Puerto Rico etc.) stay callable. Same Geo setting is needed on
  the Sunrise account at go-live.
  **"Press 1" is forgiving (2026-10-17):** a late or lost keypress (seen
  live: Twilio heard no digit on two tries; /connect never called) ended the
  call after 8 s with "No call was placed". `/bridge` now waits
  `BRIDGE_KEY_WAIT_SEC` (15) per prompt, says the prompt twice, and the
  goodbye says "We didn't hear a 1". Deployed to DEV as version 14.
  **First real dialpad call WORKED on DEV (2026-10-13):** after the Geo fix,
  Jeff's cell rang from the hotline number, he pressed 1, and his Teams
  number rang (a Teams calling-plan number takes PSTN calls normally). Rows
  on DEV: call 4 answered (no 1 pressed), call 5 connected; both "Don't log".
- **The hotline on mobile — BUILT on DEV (2026-10-18), plan of 2026-10-12.**
  The receiver, `/dial`, `/callback` and the call log are reused unchanged;
  the screen is mobile's own (`screen-hotline`, `renderHotline`).
  - **One bottom nav** (`renderBottomNavs`, `<nav class="bottom-nav"
    data-active="…">` on every screen; badges by `data-badge` via
    `_setBadges`). Once a hotline exists **Hotline replaces Dashboard** and the
    phone opens on it; badge = voicemails waiting on me + unassigned + my calls
    to decide (`updateHotBadges`). Dashboard and "Use full desktop site" are
    links at the foot of the Hotline screen. No hotline → the nav is as before.
  - Screen, top to bottom: **Calls to decide** (mine only — `_hotIsMe` on
    `placedBy`; Log this call / Don't log), **Voicemails waiting** ("Mine &
    unassigned" | "All waiting", oldest first; Play, transcript, Log, 📞 Call
    back, Dismiss). **📞 New call** in the top bar (sheet `sheet-hot-call`,
    shared with Call back; "Ring me at" remembered in localStorage
    `cc_callback_phone`). Reassign, history and settings stay desktop-only.
    Refreshes on show, on tab re-focus and every 30 s while open (not while a
    sheet is open or a recording is playing).
  - **Logging = mobile's own Log sheet, prefilled** (`_mobOpenLogPrefilled`,
    `window._logOpts`): same fields as desktop `hotLog`/`hotCallLog`, follow-up
    prefilled but unticked, phone matches offered as "Use …" (selects only;
    `saveInteraction` links the contact to the project on save), "📞 Call me
    now" inside the sheet, Spanish → "Mark the contact LEP". The button reads
    "Save — no call-back needed" on an inbound hotline log with no follow-up
    (`_mobSaveLabel`). **Save & log call-back** (`saveInteractionAndNext`)
    opens a next contact (Outgoing, same project/contact, `relatedTo` = the
    original; no follow-up box). `saveInteraction` now returns the real id or
    false, and says so when the insert failed (it used to toast "logged ✓").
  - Hotline writes are PARTIAL (`_hotPatch` → `sbUpdate`), never `DB.set`,
    which would send the whole row with blank timestamps as ''.
  - Mobile now maps `relatedTo` (gated by `window._relCol` exactly like
    desktop, and never sent as ''), loads `pi_team_members` (for
    `_myInitials`) and the four hotline tables (a 404 on LIVE before the
    hotline SQL is pasted reads as empty — no toast). CSP gained `media-src`
    for both projects. Helpers named `_hot*` mirror index.html's.
  - Not doing: in-browser calling (Twilio Voice SDK — bigger, unreliable on
    iPhone). Guarded by `test/tests/90-mobile-hotline.test.js` (45 checks;
    verified to fail without the call-back link).
- **Ring-through — BUILT on DEV (2026-10-12), not recorded.** Within business
  hours a caller who reaches a project (one-project number, a menu key, or
  Spanish on a one-project number) hears "Please hold…" while the project's
  PI Lead's phone rings (active team member with a callable phone, not the
  hotline's own number). The lead hears a whisper ("Call for the X hotline…
  press 1 to accept"); pressing 1 (`/accept`) writes an INBOUND
  `pi_hotline_calls` row (`call_sid` = the caller's call) and connects. No
  answer within the ring time, or the lead hangs up / doesn't press 1 →
  `/afterdial` plays "Sorry, nobody can take your call right now" and records
  a voicemail as before. Outside hours, ringing off, no lead or no phone, or
  any lookup error → straight to voicemail.
  - **Settings, three layers** (first one set wins): an extension on a menu
    hotline (its own hours/ring on-off; ⏰ on the extension row) → the hotline
    ("When someone calls": use defaults / custom) → global
    `pi_hotline_settings` (one row, id 1; Settings → Project hotlines →
    "When someone calls — defaults") → code defaults: ringing on, **12 s**,
    **7:00 am–6:00 pm, Mon–Fri** (days assumed — Jeff gave hours only),
    America/Denver. Ring time 5–60 s. `ringSettings`/`inHours` (receiver) and
    `_hotRingSettings` (app) are the same rule; test 83 asserts parity.
    `NULL_CLEARS_FIELDS` lets `toSB` send `null` to clear an override.
  - Calls tab ("Calls", was "Calls placed") lists answered inbound calls (⬇,
    who answered, duration) beside outbound ones (⬆); **Log this call** opens
    the dialog as Incoming with a phone-match suggestion (never attached).
    `DIAL_DAILY_LIMIT` counts outbound rows only.
  - Unsigned child legs (`/whisper`, `/accept`) are confirmed as an
    `outbound-dial` call whose live parent is an inbound call to a hotline.
  - Not yet: an in-app pop-up for incoming calls, ringing anyone but the lead,
    recording answered calls (same open decisions as release 2).
  - **Answered calls are NOT recorded or transcribed — a future release,
    deferred by Jeff 2026-10-17.** Live transcription runs only while a
    caller leaves a voicemail (caller's track). Twilio could transcribe both
    tracks of an answered call (Nova-3, ~$0.027/min per track); decide first:
    the announcement ("may be recorded and transcribed" — one-party consent
    in Utah, not in every caller's state), retention (GRAMA), whether it
    only displays or also prefills the Log form (never auto-logged), and
    transcript-only vs. keeping audio. Don't build until Jeff says go.
- **Menu recordings (2026-10-19, Jeff):** a MENU hotline can play an uploaded
  recording of its options ("For … press 1 … press 0") instead of the computer
  voice, English and (optional) Spanish after 9 —
  `sql/2026-10-19_hotline_menu_recording.sql` (`menu_audio_path/_for`,
  `spanish_menu_audio_path/_for`; applied to DEV, receiver v18). "Para
  español, oprima 9" stays the computer's Spanish voice between greeting and
  menu; everything after a key press stays computer voice. `*_for` = the exact
  script the recording was made for: the receiver plays it only while
  `menuRecordingPath` finds it equal to the current `menuParts().options`, so
  adding/removing/renumbering a project falls back to the computer voice on its
  own; Settings and the dialog say "out of date" and show the new script. The
  dialog shows the script to read (`_hotMenuOptions`, asserted equal to the
  receiver's), the upload (`menus/<id>-<lang>.mp3|wav`), and a Remove box.
  A wrong key replays the recording without the greeting. Guarded by
  `test/tests/89-hotline-menu-recording.test.js` (verified to fail without the
  staleness check). Paste the SQL on LIVE at the hotline release.
- **Voicemail prompt recording (2026-10-25, Jeff):** ONE recording for every
  hotline (`pi_hotline_settings.voicemail_audio_path` / `spanish_voicemail_audio_path`,
  `sql/2026-10-25_hotline_voicemail_recording.sql`; files `prompts/voicemail-<lang>.*`
  in `hotline-audio`). The receiver (`voicemailPrompt`, `voicemailUrl`) plays it
  wherever the computer said "Please leave your name…": straight to voicemail,
  after a menu choice, and after an unanswered ring, where it also replaces
  "Sorry, nobody can take your call". A Spanish caller hears the Spanish one or
  the Spanish computer voice — never the English recording. Settings → Project
  hotlines → "Voicemail prompt" (`_hotVmBoxHTML`, `saveHotlineVoicemail`,
  `hotPlayPrompt`; suggested wording `HOT_VM_SCRIPT`). Applied to DEV + receiver
  v19. Guarded by `test/tests/99-hotline-voicemail-recording.test.js` (fails on
  the old receiver). Paste the SQL on LIVE with the hotline release.
- **Waiting time on each voicemail (DEV, Nov 2026, Jeff).** Every waiting
  card (desktop and mobile) shows "Waiting 20 minutes / 3 hours / 5 days"
  (`_hotWaitPill`). Colour counts BUSINESS days (Mon–Fri) after the day it
  arrived (`_hotBizDaysSince`): same day plain, 1 amber (`HOT_WAIT_AMBER_BD`),
  2+ red (`HOT_WAIT_RED_BD`) — Friday's message is amber on Monday. One block,
  `// ── HOTLINE WAIT (begin)` … `(end)`, identical in both apps. Holidays are
  not counted. Guarded by `test/tests/137-hotline-wait-time.test.js` (fails on
  the old code).
- **Opt out of the voicemail email (DEV, Nov 2026, Jeff).**
  `sql/2026-11-28_team_hotline_email.sql` adds `pi_team_members.hotline_email`
  (default true; applied to DEV). Settings → PI team → a member → "Email me
  about new hotline voicemails assigned to me" (`#f-tm-hotmail`, shown only
  when `HOTLINE_ON`); the list reads "no voicemail email". `toSB` leaves it
  out until a fetched row carries it (`window._teamHotEmailCol`, the
  `_teamPortalCol` pattern). The receiver's `notifyAssignee` reads the member
  with `select=*` (works before the column exists) and skips `hotline_email
  === false`. Receiver v20 on DEV. Paste the SQL on LIVE with the hotline
  release. Guarded by `test/tests/138-team-hotline-email.test.js` and test 82.
- **Settings → Project hotlines: the list first (DEV, Nov 2026, Jeff).**
  `renderHotlineCard` draws the hotline table and "+ Add hotline" first
  (`#hot-list`), then "Settings for every hotline" (`#hot-all-settings`: the
  ring defaults `#hot-defaults` and the voicemail prompt). Nothing else
  changed. Guarded by `test/tests/139-hotline-settings-order.test.js`.
  "Mark urgent" on a voicemail card was offered and deferred to a later
  release (Jeff).
- **Edit hotline dialog in call order (DEV, Nov 2026, Jeff).** Basics (name,
  number, status) on top, then a flow strip ("What happens when someone
  calls": 1 Greeting → 2 Spanish option → 3 Where callers go → 4 Ring the PI
  Lead → 5 Voicemail; `HOT_STEPS`, colours per step, a chip greys out when the
  hotline skips that step and scrolls to it on click), one colour-ruled
  section per step (`_hotStepHTML`), and "What callers hear" as one coloured
  line per step. `_hotSyncVis()` shows only what applies (Spanish fields with
  Spanish on; the Spanish menu recording only on a menu hotline with Spanish;
  the extension rows drop their Spanish column with Spanish off). Field ids and
  `saveHotline` unchanged. Spacing fix: `.fr input{width:100%}` was stretching
  every radio button and checkbox — `.hl-modal` resets them; extension rows use
  `minmax(0,1fr)` columns with a header row, so they no longer push the dialog
  into sideways scrolling. Guarded by
  `test/tests/126-hotline-dialog-layout.test.js` (fails on the old code).
  **Dec 2026 (DEV, Jeff): the flow strip became the dialog's tabs** — Line ·
  1 Greeting · 2 Spanish · 3 Projects · 4 Ringing · 5 Voicemail · Preview
  ("What callers hear" + the Twilio webhook line). `_hotFlowStripHTML` and
  the `.hl-flow`/`.hl-chip` CSS are gone; `_hotPreview` greys the skipped
  steps' tabs (`#hl-tabs .hot-tab.off`). Step sections keep their
  `hl-step-*` ids. See "Layering and grouping" in
  `docs/notes/dashboard-projects-team.md`.
- **Settings page in colour-coded groups (DEV, Nov 2026, Jeff).** `renderSettings`
  wraps the same nine cards in `.set-group` sections with a jump strip
  (`.set-strip`, sticky): Your account (two-step, Claude key) · Team & client
  access (PI team, Client Portal Access) · Project hotlines (`set-g-phone`,
  hidden with its chip when `HOTLINE_ON` is false) · Data tools (integrity,
  duplicates) · About · Troubleshooting (was "Danger zone": its one button only
  reloads data, deletes nothing; now "Reload data"). Cards are `.set-card`
  (coloured left rule). Every card id kept. The ring fields
  (`_hotRingFieldsHTML`, Settings defaults + hotline + menu row) now have
  labelled boxes and day buttons (`.rf-day-l`, same `.rf-day` checkboxes).
  Asserted in test 126.
- **Fallback assignee (2026-10-12):** `pi_hotlines.default_assignee`
  (initials; "If the project has no PI Lead…" in the hotline dialog). The
  receiver assigns the project's active lead, else this person (also for the
  general mailbox), else unassigned.
- **Greeting:** `hotName()` / `_hotName()` drop a trailing "Hotline" so
  "Test Hotline" reads "the Test hotline" (receiver and app preview agree).
- **ON HOLD (Jeff, 2026-10-12: inbound voicemails first) — RECORDED call-back ("call me, then connect them"):**
  staff press Call back; Twilio rings the staff member's own phone, then dials
  the caller from the hotline number; the call is recorded (with a recording
  announcement) and lands in the Hotline inbox for REVIEW, then Log as
  interaction like a voicemail — never logged automatically. Twilio's `<Record
  transcribe>` stops at 2 minutes, so long calls need a different
  transcription (Twilio's Voice Intelligence, or another speech-to-text
  service) — choose before building. Open with Jeff: the announcement wording,
  retention of call recordings (GRAMA may apply; voicemails use 90 days), and
  whether an AI-drafted summary may prefill the Log form for review. Audio
  size: our voicemail was ~4 KB/s (~14 MB per hour) — storage is not a
  constraint, but the receiver copies audio through memory, so stream it
  rather than buffer it before supporting hour-long calls.
- Not in the portal (hotline data is staff-only); on mobile since 2026-10-18. The nightly
  off-site backup reads `report-files` only — decide whether `hotline-audio`
  should be added (`backup.sh` in cirruscc-backups).
- **Inbox layout (2026-10-14, Jeff's ask):** New call + project picker sit
  right after the title (`#hot-tools`). "Logged & dismissed" and "Calls" are one
  table (`_hotHistoryTable`, rows from `_hotClosedRow` / `_hotCallRow`):
  Date & time (newest first by default) · Caller (number + contact, or
  "matches …") · Project · Call · Outcome · buttons (Call back, Open
  interaction, Log this call / Don't log). Headings sort (`S.hotSort`,
  `hotSortBy`); "Group by caller" (`S.hotGroup`) puts a header row over each
  number, groups in the order of the current sort. Waiting stays as cards.
- **History view + junk clean-up (2026-10-18, Jeff's choice "B"):** "Logged &
  dismissed" and "Calls" show the last 30 days by default (`S.hotRange`,
  `HOT_RANGES`: 30 / 90 / year / all); older rows are HIDDEN, never deleted, and
  the toolbar says how many. A call still waiting for Log / Don't log always
  shows. Group: none / by date / by caller (`S.hotGroup` '' | 'date' |
  'caller'; an old `true` reads as caller). **Only junk is ever deleted:**
  `pi_hotline_cleanup()` (`sql/2026-10-18_hotline_junk_cleanup.sql`, SECURITY
  DEFINER, staff only, anon refused) deletes voicemails dismissed as "Spam /
  robocall" or "Hang-up / no message" (a typed note after the reason is fine)
  more than 90 days ago whose recording is already removed. Logged rows, wrong
  numbers, duplicates and "Other" are kept for good (GRAMA; the interaction
  links back). The app calls it from `_hotPurgeExpired` (inbox open, at most
  hourly) after the audio purge and drops the returned ids from the cache.
  `HOT_JUNK_REASONS` / `HOT_JUNK_KEEP_DAYS` mirror the SQL (test 86). Applied
  to DEV 2026-10-18; paste on LIVE with the other hotline SQL at go-live.
- **Phone match covers EVERY contact (2026-10-14, Jeff's call):**
  `_hotPhoneMatches` compares the last 10 digits of the caller's number with
  every active contact's phone — all projects and the master list — the
  call's own project first. Phone number ONLY: no transcript scanning, no
  caller-ID name (CNAM) lookup (cell phones return blank or the account
  holder). A match from elsewhere is labelled "— on <project>" / "master
  list" (`_hotWhereLabel`); a general-mailbox message (no project yet)
  always shows it, as the hint for which project to log under. In the Log dialog "Use …" (`_hotUseMatch`) only
  SELECTS; the link to a project is made by `saveInt` on Save, under the
  project the interaction is logged to — so a caller who meant another project
  (staff change the Project) leaves no stray link on the hotline's project.
  The pick survives a project change and the "(on …)" labels redraw
  (`#hot-use-btns`, `_hotUseBtnsHTML`, in `updateIntStakeholders`). `saveInt`'s
  link check now compares ids as strings. Never attached automatically.
  **Outbound calls too (2026-10-18, Jeff):** Log this call suggests the
  matching contact for an OUTGOING call to a typed number as well (it used
  to be inbound only); the mobile Calls-to-decide card says who it matches.
- Guarded by `test/tests/82-hotline-receiver.test.js` (122 checks; fails if the
  signature check is bypassed) and `test/tests/83-hotline-inbox.test.js` (87).
- **The Hotline view refreshes every 30 s** (2026-10-14, Jeff's call; other
  views stay at 60 s): `_bgRefreshTimer` runs every `BG_REFRESH_HOTLINE_SEC`
  and calls `_bgRefreshTick` only when that view's interval is due. A new
  voicemail still takes a little longer to appear: Twilio posts the
  recording seconds after hang-up, the transcript 30 s–2 min later.
- **Connector note:** on DEV, `execute_sql` / `apply_migration` time out on
  statements the connector treats as destructive (`drop …`) and on large
  multi-statement scripts — apply in small pieces. The DEV hotline tables were
  briefly readable by anon between create and `revoke` (Supabase grants new
  tables to the API roles); they were empty. Put `enable row level security`
  + `revoke … from anon` in the SAME statement as the create next time.
  DEV also carries a leftover partial index `pi_hotline_messages_call_uniq`
  beside the real `pi_hotline_messages_call_sid_key` (harmless; a dev reset
  clears it).

Decided with Jeff (2026-10-11): voicemail only to start; extensions for
multi-project numbers (UDOT runs four regional hotlines); Spanish option
switchable; Jeff's own recorded greeting preferred, computer voice as
fallback; review inbox, nothing counts until logged; phone match suggests
only; assigned to the PI Lead, manual reassign (no automatic vacation cover
for now); "call back" follow-up ticked by default; threads instead of a
separate follow-up table; audio kept 90 days after logging, transcript kept;
test on a NEW Twilio number — Sunrise's current hotlines are Microsoft Teams
numbers, which can be ported out (porting PIN in Teams admin) or forwarded
to Twilio; decide at go-live.

## The hotline is RELEASED to LIVE (2026-12-01)
`HOTLINE_ON = true` in index.html and mobile.html (test 98). Done the same day:
Twilio Business Profile approved; DEV moved to a second number,
**(385) 340-1460** (DEV `pi_hotlines` id 1; test voicemail #90 worked);
the four LIVE function secrets saved by Jeff (`TWILIO_ACCOUNT_SID`,
`TWILIO_AUTH_TOKEN` = the PRIMARY auth token, `RESEND_API_KEY` = a new
LIVE-only Resend key, `APP_BASE_URL`). Still to do: the LIVE hotline in
Settings, then point (801) 683-1089 at the LIVE function; SHAKEN/STIR, Voice
Integrity and CNAM for 683-1089; a TwiML Bin fallback on 683-1089; Twilio
auto-recharge. To hide the hotline again: `HOTLINE_ON = CC_ENV !== 'live'`.
**CUTOVER DONE 2026-12-01:** LIVE hotline id 1 ("General Hotline", one project
48, fallback PUT) on (801) 683-1089, webhook → the LIVE function. First LIVE
voicemail (#1) arrived with recording, caller number and transcript, assigned
to the project lead — which proves all four secrets. Twilio's "Outside
services" row: hotlines are now LIVE.
**Voice trust + fallback (2026-12-01):** 683-1089's backup handler is the
TwiML Bin "Hotline Fallback" (says sorry, records up to 120 s, then the bin
"Hotline fallback - thanks"). Voicemails left there do NOT reach the app —
after any outage check Twilio → Monitor → Logs → Call recordings and log them
by hand. SHAKEN/STIR registration "Cirrus Phone" approved under the Business
Profile (CIRRUS APPS LLC); Voice Integrity (use case Customer Service) and
CNAM (display name `CIRRUS PUB INFO`; fallback `CIRRUS CC PI` if refused)
submitted for 683-1089, notifications to info@cirruscc.com. Twilio
auto-recharge on (2026-12-01). The number stays on one project (48) for now.
**CNAM APPROVED (Jeff, 2026-12-04)**; Voice Integrity still pending.
**DEV vs LIVE check, 2026-12-04 — in sync.** Same columns on all five hotline
tables, `pi_interactions.related_to` and `pi_team_members` (incl.
`hotline_email`); both function bodies identical (LIVE has CRLF line endings
and one extra comment); the deployed receiver (LIVE v3, DEV v21) equals
`supabase/functions/hotline/` apart from `’` written as `’`;
`hotline-audio` private on both and in the nightly backup's `BUCKETS`.
Expected differences, leave them: LIVE's policies and storage rule carry the
aal2 condition; DEV's service_role has Supabase's default table grants (LIVE
has only what the migrations grant — the receiver never deletes rows or writes
settings, so nothing needs more); DEV still has the leftover
`pi_hotline_messages_call_uniq` partial index. LIVE setup at the check: one
hotline (General Hotline, project 48, Spanish on, assignee PUT), settings row
present, 4 active team members with a phone and the email on.

## Release 2026-10-24: everything on develop EXCEPT the hotline
`var HOTLINE_ON = CC_ENV !== 'live'` (index.html + mobile.html, right after the
ENVIRONMENT block, which stays byte-identical). Off = the hotline tables
(`HOTLINE_TABLES`) are not loaded, no Hotline nav, `setView('hotline')`
refuses, the Settings card is hidden, `_hotReload` does nothing, the
"Hotline: …" follow-up filter options are gone; mobile's `_mobHasHotline()`
is false. To release the hotline later: flip the switch to `true` (or delete
it) after the hotline SQL and secrets are on LIVE. `related_to` ("Log next
contact") was split out of the hotline SQL into
`sql/2026-10-24_interaction_related_to.sql` so it can go live alone. Guarded
by `test/tests/98-hotline-off-on-live.test.js`.

## Inbox redesign — tabs + "Show" filter (RELEASED to LIVE 2026-12-04)
Staff found the old row confusing: six identical buttons (Waiting / Logged &
dismissed / Calls | Mine / Unassigned / All), two lit at once, "Waiting (3)"
beside "All (3)", an "Oldest first" that looked clickable, and calls still
needing Log / Don't log tucked in a history-looking "Calls" tab. Now
(`renderHotline`):
- **Tabs** (`#hot-tabs .hot-tab`, underlined): **Voicemails to review**
  (`hotTab='pending'`) · **Calls to log** (`'calls'` — ONLY undecided calls)
  · **History** (`'closed'`). Counts are red when > 0, grey at 0
  (`.hot-count-on`); History has none.
- **"Show" filter** under the tabs (`#hot-filters .hot-seg-btn`, a lighter
  segmented control): Assigned to me / Unassigned / Everyone (`hotWho`) +
  **Sort** select (`hotOrder` oldest|newest — NOT `hotSort`, which is the
  history table's column sort). In History: Voicemails / Calls
  (`hotHistKind` vm|calls) + Period + Group; history calls keep the old rule
  (last N days, plus any still undecided).
- Empty "Assigned to me" offers what IS waiting ("… show them" /
  "show everyone's").
- Card: "Assigned to" moved into the action row (`.hot-acts`); a phone match
  carries a "Suggested contact" tag. Dismiss dialogs now point to "History".
- Mobile: section heads "Calls to log" / "Voicemails to review" with the same
  red/grey counts; Showing = "Assigned to me & unassigned" / "Everyone's".
  Nav, badges and the opening screen unchanged.
Guarded by `test/tests/146-hotline-inbox-layout.test.js`; tests 83 and 86
open History → Calls where they used the old Calls tab.

**Scheduled recording clean-up — deferred (Jeff, 2026-12-04).** Recordings
past `audio_purge_after` and old junk voicemails are still removed only when
someone opens the inbox (`_hotPurgeExpired`, at most hourly). A nightly job
(pg_cron → function) is wanted "at a later date" — before other firms use
the app. Teams number port: waiting on Sunrise IT (2026-12-04).
