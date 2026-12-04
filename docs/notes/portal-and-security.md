# Client portal, portal access, RLS isolation, staff list, sign-in, two-step

_Moved verbatim from CLAUDE.md on 2026-12-04. "Above"/"below" in these notes may point to a section now in another file — grep `docs/notes/` and `CLAUDE.md` for the heading._

## PI Client Portal — BUILT (`client-portal.html`, ~2,100 lines)

**Status: shipped and working.** The strategic bet (the "third leg" no
competitor has — keeping the PI firm's client continuously informed) is live.
`client-portal.html` is a standalone read-only client app.

**Two access paths:**
- **Token link (primary)** — Projects view → "Portal" button → `sharePortalLink()`
  creates a `pi_portal_links` row (UUID token) → URL
  `client-portal.html?token=XXX`. `bootFromToken()` resolves the token to a
  project and renders. No client login. Copy/Revoke wired via
  `_renderPortalBtnActive/Inactive()` on `.portal-btn-container[data-proj][data-style]`.
- **Magic-link login** (`pi_client_access` + Supabase OTP) for multi-project
  clients — the portal side (project selector, `switchProject`, per-project
  data) is fully built. **Phase 1 provisioning admin SHIPPED** (July 2026):
  Settings → **Client Portal Access** grants access **by email** (no pre-invite).
  Migration `sql/2026-07-13_client_access_by_email.sql` adds an `email` column +
  a JWT-email read policy (`lower(email)=lower(auth.jwt()->>'email')`) + an
  anon SELECT policy so the admin UI can list grants. Provisioning is **Option C
  (manual)**: `renderClientAccessPanel()` / `caGenerateGrantSQL()` /
  `caGenerateRevokeSQL()` generate INSERT/DELETE SQL you paste into Supabase —
  the app never writes grants (anon has no insert, so clients can't self-grant).
  `_clientAccessFetch()` reads `pi_client_access` with an explicit anon Bearer.
  **Functional today** (data loads via existing permissive RLS); **not yet
  isolated** — per-table email-scoped RLS + an Edge Function for one-click
  invite are Phase 2/3. `client-portal.html` needs no change (bootApp reads
  grants via RLS).
  - **OTP login prereqs:** portal login uses `create_user:true` (grant-by-email
    self-provisions the auth user on first OTP login); Supabase must have email
    signups enabled + the portal URL in Auth Redirect URLs. Session persists in
    `localStorage` with refresh-token renewal (survives browser close / ~1h
    token expiry); last email is prefilled; a one-time "bookmark this page" tip
    shows after login.
  - **Custom SMTP — DONE on LIVE 2026-10-11 (Resend).** Sender
    `Cirrus Cc <no-reply@cirruscc.com>`, host `smtp.resend.com:465`, user
    `resend`, password = a Resend API key Jeff holds (never in the repo or a
    chat). Wix DNS on cirruscc.com: TXT `resend._domainkey` (DKIM), CNAMEs
    `send`/`rsend` → `*.forge.rmta.net`, TXT `_dmarc` = `v=DMARC1; p=none;`.
    Tested live: sign-in email arrived and the link worked, but in Hotmail's
    JUNK (new domain, bare default template). Open: a fuller Magic Link
    template; test at Gmail (UDOT is Google Workspace); **~2026-11-01 tighten
    DMARC to `p=quarantine`** if Resend shows clean sending. DEV still uses
    Supabase's built-in sender (no client logins there).
    **DEV portal testing uses token links, not email (Jeff, 2026-11-02).** The
    built-in sender allows only a few emails an hour on ANY plan ("email rate
    limit exceeded"), and DEV's Auth URL Configuration had no Site URL /
    redirect list, so a DEV sign-in link landed on `localhost:3000`. If email
    sign-in on DEV is ever needed: Site URL `https://dev.cirruscc.com`,
    Redirect URLs `https://dev.cirruscc.com/**` + `https://*.cirruscc-dev.pages.dev/**`
    (the `/**` matters — Cloudflare serves `/client-portal` without `.html`),
    and a separate Resend key in DEV's SMTP settings. (Site URL and both
    redirect URLs confirmed set on DEV 2026-11-05; the Resend key is not.)
  - **Sign-in email template: `email-templates/client-sign-in.html`** — the
    copy of record for Supabase LIVE → Authentication → Emails → Templates,
    pasted into BOTH "Magic Link" and "Confirm signup" (a client's first
    sign-in uses the latter). Subject: "Your Cirrus Cc sign-in link". Logo
    loads from `app.cirruscc.com/brand/png/cirrus-cc-lockup-horizontal-light.png`
    — never move or rename that file. Edit here first, then re-paste.
  - **`SUPPORT_CONTACT` = `support@cirruscc.com`** (Oct 2026) — the
    client-facing email on the "no access yet" screen (`_noAccessHTML`).
    It is a FORWARD, not a mailbox: ImprovMX (free; Jeff's account) forwards
    `support@` to Jeff's work inbox — change the destination there, never in
    code. Wix DNS root: `MX 10 mx1.improvmx.com` / `20 mx2.improvmx.com`, TXT
    `v=spf1 include:spf.improvmx.com ~all`. Replies go out from the
    destination inbox (sending AS support@ needs a paid plan). Test 65 asserts
    the address and that no @hotmail.com appears in the portal.

**Portal sections (NAV):** Overview (stats + "Needs Attention" panel),
Deliverables, Engagement (date-ranged), Issues, Commitments, Comment Periods,
and the AI Summary tab. Field curation is done per-fetch (only client-safe
columns queried).

### Portal demo polish (July 2026) — four additions, all on the client-facing side

1. **NEPA stage banner (`nepaBanner(p)`)** — colour-coded strip inside
   `projBanner()`, so it appears on EVERY tab. Reads `pi_projects
   .nepa_classification` + `.nepa_stage` (`nepa_process_stage` accepted as an
   alias). **Both boot paths now select those two columns** — if you add a
   project field the portal shows, remember there are TWO fetches to update
   (`bootApp` and `bootFromToken`). Palette: CE slate, EA amber, EIS teal,
   Post-NEPA/Construction green, N/A light gray; classification drives the
   colour EXCEPT that any project whose stage matches `/post-?nepa|construction/i`
   reads green regardless of how it cleared NEPA. The stage label strips the
   redundant `EA - ` / `EIS - ` prefix the desktop stores, so the banner never
   says "EIS … EIS - DEIS". Returns `''` when classification is unset — say
   nothing rather than guess. **No competitor models NEPA at all; this is the
   single highest-signal thing on the client's screen.**
2. **Deliverable progress** — a `.tile-meter` bar inside the Overview
   deliverables tile, plus an "Overall Progress" health card at the top of the
   Deliverables tab (`deliverableHealth(devs)`): big %, X-of-Y, teal bar, and a
   complete / in progress / not started legend.
3. **8-week engagement trend** (`engagementWeeks()` → `renderEngagementTrend()`)
   — ISO weeks (Mon–Sun), current partial week included as the last bar.
   Chart.js 4.4.1 from jsDelivr, loaded `defer` so it is always ready before
   the Overview renders. **`svgBarChart()` is a dependency-free fallback** that
   renders if `window.Chart` is missing or `new Chart` throws — the portal must
   never show a blank box at a conference because a CDN was unreachable. The
   Chart instance is held in `_trendChart` and destroyed before re-creating
   (project switch would otherwise leak canvases).
4. **Commitments tile** — 5th Overview tile: total, `N fulfilled · M open`.
   `.stat-row` is now `repeat(5, …)` with breakpoints at 980px (3-up) and
   768px (2-up); the print rule was updated to match.

   Two accuracy fixes came with this, both using data already fetched: the
   meetings query dropped its `limit=5` so the **Events** tile shows the real
   count (the activity list slices to 8 client-side), and the **Outreach** tile
   now shows the true 8-week contact count instead of the capped `5`. A
   `projAtFetch !== _projId` guard bails out if the user switches project
   mid-flight.

### Portal Overview: "Coming Up", not "Upcoming Deadlines" (Aug 2026)
The card sorted EVERY incomplete deliverable by `due_date`. But
**`pi_deliverables.scope_type` has three values and only one has a deadline**:
- `milestone` — one dated thing (pre-con open house, closeout report).
- `recurring` — a cadence (`freq` 'Bi-weekly', bounded by `milestone_start`/
  `milestone_end`, which are free **TEXT** like "End of construction").
- `fixed` — a quantity with no cadence (3 newsletters).

The last two carry the end of the CONTRACT WINDOW in `due_date`. On a
construction project most PI deliverables are one of those two, so the card
collapsed into the project end date printed three times — and got worse as
milestones completed. Seen live on PIN 15905: three rows, all "Oct 16, 2026",
against an Oct 31 project end.

**`devKind(d)`** is the rule. A declared `scope_type` wins; older rows (the demo
seed writes none) are inferred from the record's shape — a `freq` means
recurring, `contracted_qty > 1` means fixed — and it never guesses into
`milestone`, the one kind that would put a fake deadline back on a client's
screen.

- **Overview → "Coming Up — Next 60 Days"**, built in the async block after the
  fetches land (`#ov-coming`). Merges scheduled **events**, **milestone**
  deliverables, **commitments coming due** and **comment period** open/close
  dates. It is the ONLY forward-facing thing in the portal — Recent Activity and
  the trend chart look back, Heads Up is exception-based.
- **Division of labour with Heads Up:** Heads Up = wrong or urgent (overdue,
  high-priority, closing within 14 days). Coming Up = the neutral schedule.
  Past-due commitments are therefore excluded here, and a closing comment period
  Heads Up already named is skipped (`attnPeriodIds`) so one screen never prints
  the same line twice.
- **Deliverables tab: the "Due Date" column became "Schedule"** (`devSchedule`).
  Recurring shows cadence + window, fixed shows the contracted count (Progress
  already carries delivered-of-contracted), milestone still shows its date.
  `milestone_end` is printed **verbatim** — it is text, and `fmt()` rendered
  "End of construction" as an em dash and silently lost it.
- **Both boot fetches** now select `scope_type`, `freq`, `milestone_start`
  (and comment periods select `start_date`) — remember there are always TWO
  deliverable fetches to update, `bootApp` and `bootFromToken`.
- Guarded by `test/tests/35-portal-coming-up.test.js` (33 checks). Its recurring
  and fixed fixtures sit INSIDE the 60-day window on purpose, so their kind is
  the only thing keeping them out.

### Client portal data isolation — real, server-side RLS (Aug 2026)
`sql/2026-08-31_portal_client_isolation.sql`. Both portal access paths were
audited and found to be *worse* than "unscoped" in specific, concrete ways —
not just the general "permissive RLS" note this file already carried.

**What was actually found, before any fix:**
- **`pi_portal_links` was directly listable by anon.** Its `anon_select`
  policy was `for select to anon using (true)` — no filter. A bare
  `select token, project_id from pi_portal_links` with no WHERE clause handed
  back **every project's real token**, not a guess at anything. The
  "unguessable UUID" premise was moot the moment the table itself could just
  be listed with the public anon key.
- **`pi_parcels` / `pi_parcel_owners` / `pi_client_summaries`** carried
  `for all to anon, authenticated using (true) with check (true)` — anon
  could read **and write** any project's parcel data or trend narrative,
  no scoping at all.
- **`pi_report_archive`'s existing `anon_portal_read` policy never checked
  `client_visible`.** It scoped by project but not by share state, so a raw
  REST call that skipped the app's own `client_visible=eq.true` filter read
  every archived report for a project, shared or not.
- **The one piece of real per-table client scoping that predates this
  migration was dead code.** `pi_deliverables`' policy from
  `sql/2026-07-02_client_portal_step1.sql` matched on `user_id = auth.uid()`.
  `sql/2026-07-13_client_access_by_email.sql` switched grant provisioning to
  email-only and never backfills `user_id`, so that column has been NULL on
  every grant since. **The magic-link path has had zero real per-table
  enforcement since Phase 1 shipped** — isolation was client-side query
  filters in `client-portal.html` only.
- **The reason (that last one) couldn't be fixed by just adding a scoped
  policy**: an OTP-logged-in client and signed-in staff both land on the SAME
  Postgres role, `authenticated` (`index.html`/`mobile.html` always require
  login — `DEV_BYPASS` is `false`). RLS policies are OR'd and can only ever
  grant MORE access — a table's blanket `for ... to authenticated using
  (true)` policy (which staff need) stays fully open to a client's JWT no
  matter what scoped policy is added on top. The blanket policy itself had to
  be rewritten to exclude a client session.

**The mechanism.** `pi_is_portal_client()` (SECURITY DEFINER) is true iff the
caller's JWT email exists in `pi_client_access` — no new auth-side tagging
needed, that table already IS the client roster. Staff policies became
`using (not pi_is_portal_client())`; new client policies are
`using (pi_is_portal_client() and project_id in (their granted projects))`.
**Operational caveat: never grant portal access under a staff member's own
login email** — `pi_is_portal_client()` would then be true for their session
and every staff policy would stop applying to their own account. Use a
separate email, or the token link, to preview the client experience.

`pi_portal_links` itself is now revoked from anon entirely (SELECT included).
Two SECURITY DEFINER functions replace direct table access:
`pi_resolve_portal_token(uuid)` (the one lookup `bootFromToken()` needs — one
token in, its project_id out, or null) and `pi_portal_project_ids()` (lets
every other table's anon policy keep scoping by "this project has an active
link" without querying `pi_portal_links` directly, which a plain policy
subquery can no longer do once anon's grant on it is gone).

Thirteen tables get the same three-policy shape now: `<table>_staff_all` /
`anon_portal_read` / `<table>_client_portal_read`. `pi_tribal_consultations`
is staff-only, full stop — no anon or client policy at all, matching its
already-parked/hidden status (see the tribal section above) rather than
leaving a raw-REST path to it the UI was already built to avoid.

**A gap this does NOT close, documented loudly in the migration file itself:**
the anon policies still scope by "this project has SOME active portal link,"
not "the caller proved possession of THIS project's specific token" — Postgres
RLS can't see a different table's query-string filter. Closing it needs the
held token checked on every request (e.g. a custom header PostgREST exposes to
RLS via the `request.headers` GUC — a real, documented PostgREST mechanism).
**Not implemented**, because it could not be verified against the live
Supabase project from the sandbox that built this — this codebase already
shipped one integration wrong from search-result confidence instead of a live
check (see the UGRC endpoint story below) and this would be the same mistake
shape. **CLOSED Oct 2026** — see "Portal token links scoped to the token actually
held" below (live and verified). Project ids are small sequential integers, so this residual
gap is closeable by guessing, not just by holding a leaked token.

**Column-level exposure is also unchanged and out of scope here**: RLS gates
ROWS, not COLUMNS. A portal client with access to their own project's row
still gets every column PostgREST is asked for. If any of these tables ever
carry an internal-only column that shouldn't reach the client even for their
own project, that needs a view — a separate decision, not made here.

**Test harness note — this is the reason the whole thing could be verified at
all.** `test/lib/build-schema.js` now stubs a minimal `auth` schema
(`auth.users`, `auth.jwt()` reading `request.jwt.claims`, matching Supabase's
real implementation) — a bare Postgres cluster has neither, and this went
unnoticed for weeks: `run.js` swallows a migration's error per file, so
`sql/2026-07-13_client_access_by_email.sql`'s own `auth.jwt()`-referencing
policy had been **silently failing to even apply in the harness since July**,
harmless only because the harness's REST shim always queries as the
`postgres` superuser, which bypasses RLS entirely — no existing test could
tell a policy wasn't really there. Fixing that also surfaced that dashboard-
created tables in the synthetic schema had **no grants at all** (real
Supabase auto-grants both roles on those; the harness never replicated it
because nothing needed it before), fixed in the same file. `test/lib/
postgrest.js`'s shim gained minimal RPC support (`/rpc/<fn>?arg=val`, GET only
— what `pi_resolve_portal_token` needs) so `client-portal.html`'s new call
resolves through the shim like everything else.
`test/tests/47-portal-rls-isolation.test.js` is the one test in the suite
that actually switches Postgres role and JWT claims on a raw connection
(inside a transaction that is always rolled back, never committed, so nothing
leaks into the shared pool) and proves the isolation for real — anon and a
granted client each see only their own project, `client_visible` holds even
without the app's own filter, and neither can write. `test/tests/
17-grants.test.js` also changed: its "every policy must name both roles"
check assumed the one-policy-per-table shape every migration used before this
one; it's now a per-table coverage check (does every role holding a grant
have SOME applicable policy, not necessarily the same one) — which, as a side
effect of fixing a regex that couldn't parse quoted multi-word policy names,
also made it check `pi_client_access`'s policies for the first time ever.

**The same stub-schema technique was reused Sep 2026** for the final-.docx
attachment feature (see the Report archive section above). `build-schema.js`
now also stubs a minimal `storage` schema — `storage.buckets`,
`storage.objects`, and the `storage.foldername()`/`storage.filename()` helper
functions every Storage RLS policy uses — for the identical reason the `auth`
stub exists: without it, `sql/2026-09-16_report_final_docx_attachment.sql`'s
`insert into storage.buckets` and its `storage.objects` policies would fail
per-file under `run.js`'s swallowed errors, and no test could tell a Storage
policy wasn't really there either. `test/tests/49-report-docx-attachment.test.js`
follows the same role-switched, rolled-back-transaction pattern as
`47-portal-rls-isolation.test.js` to prove the trigger and the Storage
policies for real, not just through the app.

**Found only by running the migration's own verify query against the live
database — `sql/2026-08-31_portal_legacy_policy_cleanup.sql`.** Eight
policies existed in production that were in NO file in this repo:
`"client viewer can read own project <table>"` on `pi_comment_periods`,
`pi_commitments`, `pi_interactions`, `pi_issues`, `pi_meetings`,
`pi_projects`, `pi_public_comments`, and `pi_tribal_consultations` — applied
to role **`{public}`** (every role, anon included), using the same
`user_id = auth.uid()` condition as the one dead policy already known about
on `pi_deliverables`. Someone had evidently extended
`sql/2026-07-02_client_portal_step1.sql`'s pattern to the rest of
`sql/2026-07-04_portal_links.sql`'s nine tables directly in the Supabase SQL
editor, at some point, and never written it back to a migration — so nothing
in this repo's history, and no static audit of it, could ever have found
this. Confirmed inert (every `pi_client_access.user_id` is still NULL, so the
condition matches nothing today) but a real latent risk: `public`-role and
no `pi_is_portal_client()` check at all, so backfilling `user_id` on even one
grant row — a plausible future fix for the OTHER known gap, not a
hypothetical — would reactivate all eight instantly, `pi_tribal_consultations`
included, which this project deliberately made staff-only. Dropped by exact
name; the file's own verify query confirms zero policies anywhere still name
`public`. **The lesson for next time:** this migration's own design doc said
"the live database hides the mistake" as the reason for a verify-query step —
that step is what caught this, and it would not have been caught any other
way, including by everything in this session that came before actually
running it.

### Portal token links scoped to the token actually held — LIVE, verified (Oct 2026)
Closes the residual gap above. `sql/2026-10-05_portal_token_scoping.sql`
redefines **`pi_portal_project_ids()`** — the one function every anon policy
funnels through (all `anon_portal_read` policies plus the report-files Storage
policy) — to return only the project whose token arrives in the request's
**`x-portal-token`** header, read from `current_setting('request.headers')`.
No header, an unknown, malformed (compared as text, never cast) or revoked
token → no rows. Before: the anon key alone read any linked project by id.
`client-portal.html` keeps the link in `_portalToken` and `anonHdrs()` adds
the header, so every token-mode REST and Storage request carries it; login
mode never sends one.
**The probe also found that a token visitor's report download had never
worked:** Storage rejects (400) a request with only `apikey` and no
`Authorization`. `anonHdrs()` now sends `Authorization: Bearer <anon key>` as
supabase-js does (PostgREST still runs it as anon, so reads are unchanged).
Probe results, live: REST with header → the token, without → null; Storage
with header + Bearer → 200, without the header → 400. Staff and OTP clients are untouched (authenticated).
- **Verified live 2026-10-05:** in the SQL Editor (no header) anon sees 0
  projects; in a real token link's own tab, `pi_projects?select=id,name`
  returns exactly one row, that link's project (42, Logan City 400 North).
  Not yet exercised live: the .docx DOWNLOAD path, because the shared report
  used had no `docx_path` (grandfathered; it offers Print/PDF instead). Attach
  a final .docx to a shared report and download it via a token link to close
  that. Probe policy and function dropped 2026-10-05; the empty private
  `pi-header-probe` bucket may remain (Supabase refuses direct deletes from
  storage tables — remove it from the Storage page if wanted).
- **Rollout order mattered and was followed** (kept for the next such change). Hosted
  Supabase must (a) allow the header through CORS from putzke.github.io and
  (b) pass it to the database for BOTH PostgREST and Storage — none of which
  the sandbox can reach. `sql/probes/2026-10-05_portal_header_probe.sql`
  (a subfolder, so the harness never applies it) creates a temporary echo
  function, an empty private bucket and a policy matching only that bucket,
  plus a browser-console snippet run on the live portal page; then cleanup.
  Order: probe passes → push `client-portal.html` to `main` (an extra header
  is harmless to the old database) → run the migration (before the page is
  live it would blank every token link). Rollback SQL is in the migration.
  **Do not push the portal change to `main` before the probe passes** — a
  CORS rejection of the header would break every token link immediately.
- Covered by `test/tests/62-portal-token-scoping.test.js` (16 checks,
  role-switched on a raw connection like test 47): the right token sees its
  project across the portal tables and its report file; none, someone
  else's, a malformed or revoked token, or no `request.headers` at all sees
  nothing; staff unchanged; the page sends the token on every REST and Storage
  request. Verified to fail against the old function and against a portal
  that omits the header. Tests 47 and 49 now set the header as a visitor would.

### `pi_issue_interactions` was still open to the anon key (fixed Oct 2026)
A live audit on 2026-10-20 (Jeff asked "are our tables private?") found every
`pi_` table with RLS and the staff rule, and 13 anon policies all scoped to the
held portal token — except `pi_issue_interactions`: `anon_all` FOR ALL USING
(true) plus a full anon grant, so the public key could read, add or delete
issue↔interaction links on any project (id pairs only, no names). The portal
never reads it. `sql/2026-10-20_issue_interactions_lockdown.sql` revokes anon,
drops the three `using (true)` policies and adds a staff-only one (a portal
client sees none). Pasted by Jeff on DEV and LIVE 2026-10-20; verified after:
two policies, no anon grant, and no `using (true)` anon policy left anywhere.
Guarded by `test/tests/96-issue-interactions-lockdown.test.js` (role-switched;
verified to fail without the file).

### Staff are a LIST — `pi_staff` (Oct 2026)
`sql/2026-10-06_staff_allowlist.sql`. Found while building two-step sign-in:
every staff policy reads `not pi_is_portal_client()`, so "staff" meant ANY
authenticated session not in `pi_client_access`. The portal's email sign-in
sends `create_user: true`, so anyone could type any address, click the link in
their own inbox, and hold a session that every staff policy let in — every
project, contact and report file, and an INSERT into `pi_client_access` to
grant themselves a project. (Live check 2026-10-06: no stranger accounts
existed; the six auth users were staff, one real client, and the orphaned
`demo@horizoncompass.com`.) Enrolling an authenticator does not close it —
any user can enroll their own.
- `pi_staff(email)` + `pi_is_staff()` (security definer), and ONE
  **restrictive** policy `pi_staff_or_client` per RLS-enabled `pi_` table
  (`pi_is_staff() or pi_is_portal_client()`), plus `report_files_staff_or_client`
  on `storage.objects` scoped to the `report-files` bucket. Restrictive ANDs with
  the permissive policies, so none was rewritten and staff/clients see what they
  saw before. anon (token links) untouched.
- **Staff emails are never committed** (public repo). The file has a marked
  insert spot and refuses to run with an empty list. Add someone later:
  `insert into pi_staff (email) values ('name@example.com');` — lower-case.
- The policy goes only on tables with RLS ON. Production has it on all 24
  (checked 2026-10-06). The HARNESS builds dashboard-made tables
  (`pi_stakeholders`, …) without RLS, so role-switched tests count
  `pi_interactions`, not contacts.
- `test/run.js`'s `t.reset` re-inserts `staff@sunrise.example` after its
  truncate — the login every role-switched test (47, 49, 57, 62, 66) uses.
- Guarded by `test/tests/66-two-step-signin.test.js` (stranger sees nothing,
  cannot self-grant, cannot read report files; staff and clients unchanged).
- **RUN LIVE 2026-10-06** (pasted in the SQL Editor; the Supabase connector
  times out on writes). Verified through the connector: 25/25 RLS tables carry
  the rule, the storage rule exists, three staff logins listed; a role-switched
  stranger session reads 0 projects / contacts / interactions / report files
  while staff reads 6 / 257 / 969. `demo@horizoncompass.com` auth user deleted
  the same paste. `sunriseinput@gmail.com` is a portal-TEST login, not staff.

### Set / reset a password from an email link (DEV, Nov 2026, Jeff)
Found adding a new staff member: Supabase's **Send invitation** (and **Send
password recovery**) emails send the person to the Site URL with a one-time
session in the hash (`#access_token=…&type=invite|recovery`), and the app
ignored it — a new user landed on the sign-in screen with no password, and
there was no "Forgot password?" anywhere.
- One block, `// ── PASSWORD LINKS (begin)` … `(end)`, byte-identical in
  `index.html` and `mobile.html` (test 116): `_pwLinkFromHash` (reads the link,
  then wipes the hash from the address bar and history), `showSetPasswordOverlay`
  ("Welcome to Cirrus Cc" for an invite, "Set a new password" for a reset; names
  the account; `PW_MIN` = 8; `PUT /auth/v1/user {password}` with the link's
  token, then `mfaGate` → the app), `pwForgot` ("Forgot password?" under the
  password box: `POST /auth/v1/recover?redirect_to=CC_BASE/`; the same answer
  whether or not the address has an account), `_pwNote`. An expired/used link
  (`#error=…otp_expired`) opens the sign-in screen saying so.
- The link lands on `index.html`; the phone redirect at the top leaves an
  address with a hash alone, and after the password is saved a phone goes on
  to `mobile.html` (unless "Use full desktop site" is remembered).
- **Supabase settings it depends on:** Authentication → URL Configuration Site
  URL = the app's address (LIVE `https://app.cirruscc.com`; DEV
  `https://dev.cirruscc.com`, with redirect URLs `https://dev.cirruscc.com/**`
  and `https://*.cirruscc-dev.pages.dev/**` — confirmed set 2026-11-05).
  DEV's built-in sender allows only a few emails an hour.
- **Adding staff (today):** Supabase → Authentication → Users → Send invitation
  (or Create new user + Auto Confirm), plus `insert into pi_staff (email)…`
  on each database. **PLANNED (Jeff, Nov 2026), not built: manage logins from
  Settings, Jeff as the only admin** — needs an Edge Function holding the
  service-role key (Supabase's admin API: invite / remove a user) that checks
  the caller is an admin (e.g. a `pi_admins` table or an `is_admin` flag on
  `pi_staff`), adds/removes the `pi_staff` row in the same step, and is never
  callable by a portal client. Team-list members could then get an "Invite to
  sign in" button.
- Guarded by `test/tests/116-password-links.test.js` (fails on the old code).
- **With two-step sign-in required (Nov 2026)** a new hire's invite goes
  password → set up the authenticator → the app; a reset link still asks for
  the code. The harness's built-in staff session (`test/lib/app.js`) is aal2.

### Two-step sign-in — Microsoft Authenticator (Oct 2026, OPTIONAL for now)
Supabase Auth MFA (TOTP) over REST. Microsoft Authenticator gives a 6-digit
code ("Other account"); push approval would need Entra ID SSO — not used.
- **One block, three copies:** `// ── TWO-STEP SIGN-IN (begin)` … `(end)` is
  byte-identical in `index.html`, `mobile.html`, `importer.html` (test 66).
  `mfaGate(sess, done, cancel)` runs after the password and at boot for any
  stored session that is not `aal2` (read from the JWT by `_jwtClaims`). A
  verified factor → code step; the aal1 session sits in `_mfaPending` (memory
  only), so a reload at the code step goes back to the password. The verify
  answer is an aal2 session, stored before the app opens. An aal2 session
  boots with no extra call. The importer opened from the desktop gets the
  desktop's (already aal2) token in the URL and is not asked again.
- **Settings → Two-step sign-in** (desktop only — set-up is a desk job with
  the QR on screen): Set up (QR + typed key, then one code), Move to a new
  phone (new one verified FIRST, then the old factor deleted — never a moment
  with no way in), Turn off (hidden once required). GoTrue needs aal2 to delete
  a verified factor; the user has it after signing in with the code.
- **The QR code (fixed 2026-10-11):** live GoTrue sends `<?xml …?>` and an SVGo
  comment BEFORE `<svg>`; the escape step only matched a bare `<svg`, so the raw
  SVG went into `src` and drew nothing (Jeff typed the key by hand). Test 66's
  fake now uses the real shape.
- `friendly_name` must be unique per user (GoTrue 422s otherwise) — it carries
  a seconds timestamp; test 66 caught a per-minute one colliding.
- If Supabase Auth can't be reached at boot the gate opens as before — the
  database step below is the enforcement, not the client.
- **Rollout:** (1) run the staff allowlist; (2) everyone sets up in Settings;
  check with the query at the top of the pending file; (3) set
  `MFA_REQUIRED = true` in all three apps (a user with no factor is walked
  through set-up at sign-in) and push; (4) run
  `sql/pending/2026-10-06_staff_require_aal2.sql` — staff policies then also
  require `aal = 'aal2'`; portal clients and token links unaffected; staff sign
  out and back in. `sql/pending/` is not applied by the harness; test 66 runs
  it inside a rolled-back transaction.
  **Steps 1–3 done 2026-11-11** (every `pi_staff` login had one verified
  factor; `MFA_REQUIRED = true` in all three apps). Test 66 now runs the
  optional mode on a copy switched back to `false` — that is the rollback.
  **Step 4 done 2026-11-11** — Jeff pasted the pending SQL on LIVE; verified
  29/29 tables + the report-files rule, and a role-switched check: Jeff's
  login reads 0 projects at aal1, all at aal2. The file stays in
  `sql/pending/` (marked applied) so the harness doesn't apply it. **NOT on
  DEV** — dev logins have no authenticators; a "Reset dev" copies live's
  policies, so after one, dev needs an authenticator too (or re-run the
  allowlist file on dev to undo it there).
- **Lost phone:** `delete from auth.mfa_factors where user_id = (select id
  from auth.users where lower(email) = '…');` in the SQL Editor — confirm with
  the person first. They sign in with the password and set up again.
- Not verifiable here: Microsoft Authenticator scanning the QR (standard
  otpauth TOTP). Test once by hand. Test 66 fakes Supabase Auth statefully
  (users, factors, aal1/aal2 tokens, a good and a bad code, the aal2 rule for
  deleting a factor) via `openApp(file, {auth, session:false})`.

### Client Portal Access — staff can save directly now (Sep 2026)
`sql/2026-09-06_client_access_self_serve.sql`. The Settings → Client Portal
Access panel used to only generate copy-paste SQL (Phase 1, "Option C") — the
app itself could never write a grant, because `pi_client_access` only ever
granted `authenticated` SELECT, and before `pi_is_portal_client()` existed
there was no way to open write access to that role without also opening it to
every OTP-logged-in client (same shared-role problem the isolation migration
above solved for the data tables). With that function in place, staff and
client sessions can finally be told apart here too: `pi_client_access_staff_
insert`/`_delete` check `not pi_is_portal_client()`, so a client's own attempt
is rejected regardless of which project_id they try. `caSaveAccess()` /
`caRevokeAccess()` now write directly via the signed-in staff session
(`getAuthHeaders()`), with a `confirm()` summarizing exactly what will change
standing in for the old "read the SQL before pasting it" review step. If the
migration hasn't been run yet, the write fails and the panel falls back to
showing the equivalent hand-run SQL — the Phase 1 behavior, not a dead end.

**A DELETE-only policy silently did nothing, and this would have shipped
broken without live verification.** PostgreSQL requires a row to also pass an
applicable **SELECT** policy before an UPDATE/DELETE's own USING clause is
even consulted — a row must be "visible" to be modified. The pre-existing
`client reads own grants by email` SELECT policy
(`sql/2026-07-13_client_access_by_email.sql`) scopes to
`lower(email) = lower(auth.jwt() ->> 'email')`, correct for a client reading
their own row — but staff's own email never matches any grant row, so that
policy ANDs into every staff DELETE and zeroes it out. The delete reports
success (no error, 0 rows removed) — indistinguishable from "nothing to
delete" without checking. Caught with `EXPLAIN (ANALYZE)` against a real
Postgres before this shipped: the plan's Filter clause showed the unrelated
SELECT qual ANDed onto the DELETE's own. Fixed by adding
`pi_client_access_staff_select` (`for select to authenticated using
(not pi_is_portal_client())`) — OR'd with the existing client policy, so a
client session gains no additional visibility from it (their own
`pi_is_portal_client()` is true), while a real staff session can now see
every grant row, which both makes the DELETE work and lets `_clientAccessFetch`
read grants via a real staff login rather than only the anon key.
Verified against a real Postgres with the same `auth.jwt()` stub as the
isolation migration: staff insert+delete both work and are visible
immediately; a client's insert is rejected outright (RLS violation error) and
their delete of their own existing grant reports 0 rows affected; anon gets a
hard permission-denied on any write attempt.

**The anon-exposure trade-off is now closed too, same day —
`sql/2026-09-06_client_access_anon_lockdown.sql`.** The "admin lists grants
(anon)" policy from `sql/2026-07-13_client_access_by_email.sql` was a bare
`using (true)` — anyone holding the public anon key (embedded in
`client-portal.html`, which requires no login at all) could
`GET /pi_client_access?select=*` and list every client's email and which
projects they're granted, no exploit needed, just an unfiltered request.
Confirmed live before fixing it: a fresh Postgres with the pre-lockdown
policy really does hand back every row to `anon`. It existed only because
staff had no other way to see every grant at once; `pi_client_access_staff_
select` (added hours earlier by the self-serve migration) removed that
reason, so this migration revokes anon's `SELECT` outright and drops the
policy. `_clientAccessFetch` now reads via `getAuthHeaders()` (the signed-in
staff session) instead of the anon key. Re-verified after the fix: anon gets
a hard permission-denied on the same query that used to succeed; staff still
sees every row through their own login; a client still sees only their own
grant row, unaffected.
