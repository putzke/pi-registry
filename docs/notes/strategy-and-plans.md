# Roadmap, competitive positioning, future plans

_Moved verbatim from CLAUDE.md on 2026-12-04. "Above"/"below" in these notes may point to a section now in another file — grep `docs/notes/` and `CLAUDE.md` for the heading._

## Pending / next tasks

**⚠ This list drifts — VERIFY in code before treating anything as "not built."**
On 2026-07-24 a reconciliation found four items marked pending were already
shipped. Grep the actual functions before planning work off this list.

### Roadmap — agreed with Jeff, 2026-10-11 (this order; supersedes older lists below)
**Now — foundation:**
1. ✅ Dev/live switch released to live (2026-10-11).
2. ✅ Cleanup (2026-10-11): dead deliverable/event code removed; stale line
   numbers dropped from this file; `pi_report_archive_require_docx` search_path
   pinned (`sql/2026-10-11_…`); leaked-password protection is a dashboard
   toggle on BOTH projects (Authentication → Sign In / Providers → Email).
3. Two-step sign-in rollout — ✅ all 4 staff logins enrolled on LIVE
   (checked 2026-11-11) → ✅ `MFA_REQUIRED = true` pushed 2026-11-11 →
   ✅ `sql/pending/2026-10-06_staff_require_aal2.sql` pasted on LIVE
   2026-11-11 (see the two-step section).
4. Client email sign-in readiness — ✅ custom SMTP on live (Resend, see the
   portal section); ✅ branded sign-in email (both templates); ✅
   support@cirruscc.com forward + `SUPPORT_CONTACT`. Open: tighten DMARC to
   `p=quarantine` ~2026-11-01; an automatic invite email on grant (needs an
   Edge Function) is a candidate, not started.

**Conference — UDOT, 2026-10-27:** a demo site for other PI firms (see "PLANNED — Conference demo site"). ON HOLD until Jeff says go; keep it minimal.

**Next:** Twilio project hotlines — working end to end on DEV (2026-10-12); NOT for live until Jeff has tested it on DEV for a good while · desktop dialpad (release 1) WORKING on DEV (first real call 2026-10-13) · the hotline on MOBILE BUILT on DEV (2026-10-18) · outbound recorded call-back on hold ·
Survey123 ingestion (blocked on a sample export) · ROW close-out TYPE.

**Later:** county assessor owner lookup (Phase 3) · Google Sheets push ·
parcel-number uniqueness normalized in the DB index · tribal stays parked.

**2027:** talk to 3–5 PI managers at other firms first, then multi-tenant
(`org_id`, AI gateway, metering).

**Recently completed (verified in code, 2026-07-24):**
- ✅ **Manual "Save to archive" button** — `manualArchiveReport()` → `_archiveReport()`.
- ✅ **NEPA checklist progress bar on project cards** — dashboard + cards render
  per-project checklist %; portfolio avg in `renderDash` (`avgNepaPct`).
- ✅ **NEPA Compliance section in PI Report Editor** — section type
  `'auto-nepa-compliance'` in Add Section; auto-populates checklist progress +
  comment-period compliance; AI-draft path; also a standalone quick report
  (`generateNepaComplianceReport()`).
- ✅ **AI contact importer Phase 2 (vision)** — image/PDF → Sonnet (now 5.5), in the
  Bulk-add grid (see the AI contact importer section above).

**Live / open:**
1. ✅ **Absorb popup report windows — DONE** (verified 2026-08-17). The only
   `window.open` left in `index.html` launches `importer.html`, which is a
   separate app, not a report. Reports all go through `showInlineReport()`.
2. **AI cross-report trend summary testing** — needs 2+ real exports to test fully.
3. ✅ **LEP/EJ + equity + public comments — DONE** (Aug 2026).
   `test/tests/39-title-vi-fields.test.js` (23 checks) covers what worked:
   both stakeholder checkboxes render, `saveStake` reads ids that exist, the
   flags round-trip, **survive an unrelated edit**, untick cleanly, stay
   findable via the filters, and reach `auto-pi-compliance`. Plus the meeting
   equity toggle. `test/tests/40-public-comments.test.js` (25 checks) covers
   the comment form — which turned out to be losing every field; see the
   "Public comments — ONE vocabulary" section above.
4. **Tribal consultation tracker — PARKED, deliberately hidden (Aug 2026, Jeff's
   call).** Built (`renderTribal()`, `openTribalModal()`, `pi_tribal_consultations`)
   but **not reachable**, and that is the decision, not an oversight. It was never
   fully tested or validated, and tribal consultation is a government-to-government
   process under EO 13175 / UDOT 08A2-07 and Section 106 — a half-validated tracker
   for THAT is worse than none, because it invites a consultant to treat an untested
   record as the consultation file.
   The gate is **one line in `setView()`**: `v==='tribal'` toasts "not available yet"
   and returns. `S.view` is assigned only after it and is never restored from
   storage, so the view cannot be reached. The nav item is a greyed `<div>` with no
   handler, so nothing invites a user in either.
   **Do not remove that line while tidying**, and do not "fix" the render dispatch at
   `S.view==='tribal'` as unreachable code — it is the re-enable switch. The module
   is parked, not dead: enabling it later should be small, not a rebuild.
   Guarded by `test/tests/43-tribal-hidden.test.js` (16 checks), which asserts the
   gate holds, that nothing calls `setView('tribal')`, and that the module is still
   present to re-enable.
5. **Client reporting redesign — end-to-end test** (redesign section below, step 5):
   confirm `sql/2026-07-06_portal_shared_reports.sql` was run, then share a report +
   publish a trend and confirm both render in the portal. Shipped-but-untested; client-facing.
6. **Debug logging — index.html is clean (July 2026).** The four routine
   `console.log` calls are gone: the `SB UPDATE sending:` / `SB UPDATE response:`
   pair in `sbUpdate()`, the `AI draft-all:` diagnostic, and the session-refresh
   happy path. They printed whole request/response bodies — a stakeholder's
   name, email, phone, address and LEP/EJ flags on every save — and the harness
   now gives better instrumentation (`shim.calls`, `VERBOSE=1`) without shipping
   it to users. **All 45 `console.error`/`console.warn` paths were kept
   deliberately**; they only fire on failure and are how a silent failure stays
   diagnosable. Do not "tidy" them away.
   ✅ **`importer.html` cleaned too (2026-08-17)** — `[sbAdd]`, `[sbAdd] OK`,
   `[Int insert]` and `[Auto-link]` are gone. Higher exposure than the
   index.html pair, because a bulk import printed every contact in the file.
   **Now enforced**: `test/tests/01-schema-drift.test.js` asserts zero
   `console.log` in all three apps, and that each still has failure logging.
7. **Closeout report generator — deprioritizes `_buildTrendComparison()`'s
   archive-diffing, decided but NOT designed or built (Sep 2026, Jeff's call).**
   Prompted by the same conversation that produced the docx-attachment feature
   above: once the real delivered document is the .docx (not the frozen JSON
   snapshot), diffing several archived snapshots against each other to produce
   a trend is solving a problem that matters less than it did — what the
   consultant actually wants at project close is one strong report built from
   the FULL live project history, not a summary-of-summaries stitched from
   whatever got archived along the way. `_buildStatusMetrics` /
   `_buildTrendComparison` / `generateTrendSummary()` stay as they are for
   now — nothing here has been touched — this is a placeholder for a future
   session to actually design the closeout report (what it pulls from, how it
   differs from a regular PI report, whether it also gets the same
   docx-attachment/portal-download treatment) before building it.

**Idea:** Jeff floated a built-in survey tool (prompted by QuestionPro). Decision:
**do NOT build a survey engine.** The survey-builder market (QuestionPro,
Qualtrics, SurveyMonkey, Alchemer, Typeform) is mature/commoditized — 80+
question types, AI generation, panels, dashboards. Rebuilding it lands us at a
worse QuestionPro and repeats the "don't compete on engagement scale" trap.

**What IS strategically sound — an ingestion bridge, not an engine.** Every
survey tool is generic; NONE ties responses to a NEPA comment period, Title
VI/LEP/EJ documentation, or the consultant's system of record. That linkage is
the Cirrus Cc thesis. So: pull survey responses via API into
`pi_public_comments` / `pi_comment_periods`, carrying the equity flags we
already have (`lep`/`underserved`/`equityFormSubmitted`) + response-status
tracking → a NEPA-documentable compliance record no survey vendor produces.
Fraction of the build vs. an engine; owns the compliance layer on top of
whatever tool the firm already runs.

**Candidate API sources (in priority order):**
1. **ESRI ArcGIS Survey123 — STRONGEST. The company already owns ArcGIS**, so
   no new procurement, and Survey123 is **geospatial** — responses carry
   coordinates, which ties directly into the existing stakeholder **Map view**
   (map public comment geographically). This is the differentiated angle;
   pursue this one first.
2. QuestionPro API / SurveyMonkey API / Google Forms API — generic fallbacks if
   a firm already standardized on one.

**Optional native piece (only if validation demands it):** a single narrow
purpose-built **meeting feedback / equity-intake form** (Title VI/LEP/EJ tied to
a specific meeting) — NOT a form builder. If it ever goes native, house it in a
separate **Horizon Interactive Technologies** app to keep Cirrus Cc's focus clean.

**GATE (do before any build):** validate with 3–5 PI managers at other firms —
ask specifically *"when you collect public comment during a NEPA comment period,
where does it live today and what's painful about documenting it?"* Build the
bridge only if the pain is "getting responses into a defensible record." If the
agency already owns that workflow, build nothing and stay focused.

## Competitive positioning (researched June 29, 2026)

**Only direct competitor: PublicInput.com.** Founded by former transportation
planning consultants, used by 12 state DOTs + major MPOs + 200 consulting
firms. Functions as a public-facing engagement CRM (geo-targeted outreach,
multi-channel input collection, meeting/hearing management, analytics).
Enterprise SaaS, agency-wide contracts, likely $20K–$100K+/yr.

**Not direct competitors** (different category/buyer):
- **CivicPlus** — municipal CMS/resident self-service (permits, FOIA, 311), not PI/transportation-specific
- **Granicus** — citizen-facing engagement hubs/dashboards, not an internal PI consultant tool
- **OpenGov** — government finance/budgeting/transparency platform, community feedback is a minor module

**Second-tier competitor: Simply Stakeholders.** Modern AI-equipped stakeholder
RM platform, ~30 years founder experience, real clients (Glencore, NZ Transport
Agency, etc.), cheap entry pricing for small teams. General-purpose — not
transportation/NEPA-specific. Also note the wider field of established
infrastructure stakeholder tools: Tractivity (UK regulated infrastructure),
Borealis (large NA programs), Jambo (entry-level NA logging), EngagementHQ/
Granicus, Syrenis SMART, Citizen Space (UK compliance/consultation). **None of
these — including Simply Stakeholders — are purpose-built for FHWA/NEPA-
regulated U.S. transportation PI.** No NEPA stage tagging, no U.S. Title VI/EJ
compliance fields, no UDOT-specific workflow. That gap is real and is Horizon
Cirrus Cc's defensible niche.

**Core distinction driving all product decisions:** PublicInput is built for
the *agency* to collect public input at scale. Cirrus Cc is built for
the *PI consultant* (the Sunrise-style firm) to manage stakeholder
relationships, commitments, issues, and FHWA/NEPA compliance documentation
as their actual daily internal workflow. Compliance in PublicInput is a
byproduct of engagement data; in Cirrus Cc it is the product itself.

**Differentiation priorities (do NOT build toward #1):**
1. Do not compete on public engagement scale — no mass SMS/social campaigns, no survey tooling. PublicInput owns this; not worth contesting.
2. Own the consultant's internal system of record — this is the underserved buyer.
3. Compliance docs (NEPA stage tagging, tribal consultation, LEP/EJ flags, comment periods) should stay daily-use workflow tools, not just report outputs.
4. AI report drafting (`_claudeNarrative()`) is a genuine wedge — no competitor researched offers this.
5. Win on price/speed of adoption vs. PublicInput's agency procurement cycle — sell to the consultant/firm, not the state.

**Strategic framing for any UDOT-facing pitch:** position Cirrus Cc as
*complementary to* existing PublicInput contracts a DOT may already have,
not a replacement. Full positioning brief: `HC_Competitive_Positioning_Brief.docx`
(not in this repo — held by Jeff).

**Realistic market assessment (why this is winnable, not just defensible):**
1. No researched competitor is purpose-built for FHWA/NEPA-regulated U.S.
   transportation PI — this gap is real and currently unaddressed.
2. The builder is the buyer — every competitor was built by a software
   company selling to PI professionals from the outside; Cirrus Cc is
   built by a working PI professional living the daily workflow. This shows
   up in design details (report distribution groups, anonymous contact
   logging, bulk import) shaped by real friction, not guesswork.
3. Winnable segment is small-to-mid PI consulting firms (Sunrise and similar
   regional firms doing UDOT/county/municipal work), NOT enterprise agency
   contracts — competitors sell agency-wide enterprise deals with long
   procurement cycles; this product should stay fast-to-adopt for an
   individual firm or PI manager.
4. The win condition is staying laser-focused on the niche, not becoming a
   general-purpose stakeholder platform. Going general-purpose loses against
   better-capitalized, longer-tenured competitors (PublicInput, Simply
   Stakeholders, Tractivity). Staying NEPA/UDOT-specific keeps the moat.

**Open validation step (not yet done):** talk to 3–5 PI managers at other
firms (not just Sunrise) to confirm NEPA/UDOT pain points are shared
industry-wide before investing further in feature build-out. Treat this as
a prerequisite check before large new feature commitments — if a proposed
feature only reflects Sunrise's specific workflow rather than an
industry-wide PI pain point, flag it for Jeff to validate first.

**De-prioritized (keep, but don't deepen further — commodity ground already
served well by competitors):** influence map / stakeholder engagement
matrix visualizations, sentiment tracking / bulk sentiment update,
group/coalition management. Do NOT build mass public engagement tooling
(surveys, SMS blasts, social monitoring, resident-facing input portals) —
that's PublicInput/Granicus/EngagementHQ territory; Cirrus Cc stays
internal-facing.

## FUTURE — ArcGIS Survey123 Integration (DESIGN LOCKED, blocked on a sample export)

**Status (July 2026): waiting on a sample Survey123 CSV export.** A real project
is coming where ESRI runs the survey and produces its own reports. Building the
column mapping without a real export means guessing, so this is parked until
Jeff can supply one — even a header row is enough.

**The validation gate in the PARKED section above is considered MET for the
ingestion direction**: a live project with a paying client where ESRI is
already the survey vendor is stronger evidence than 3–5 interviews. Keep the
build thin anyway — it validates the need on one project, not industry-wide.

**Framing — do NOT rebuild ESRI's analytics.** ESRI answers "what did the public
say" and will do it better. Cirrus Cc answers "what did we do about it, and can we
prove it to FHWA". ESRI is the instrument; Cirrus Cc is the system of record.

**Locked design decisions:**
1. **Target table is `pi_public_comments`, NOT `pi_interactions`.** It already
   has `period_id`, `category`, `sentiment` and `response_status` — the last of
   which is the compliance hook ("23 received, 18 responded") that no survey
   tool models.
2. **CSV first, API later.** Survey123 exports CSV natively and `importer.html`
   already has a column-mapping wizard. No API keys, no ArcGIS procurement, no
   OAuth; runs on the live project in days. The API pull is the same mapping
   logic with a different source, so nothing is wasted. Build the API only after
   the CSV path is proven against real responses.
3. **The invariant columns are the anchor.** Per-question columns vary by survey
   design, but `GlobalID`, `CreationDate`, `Creator` and the `x`/`y` coordinate
   columns do not. Auto-detect those; let the wizard handle the rest.
4. **Geometry is the differentiator.** `pi_public_comments` has NO lat/lng —
   needs a migration adding `latitude`/`longitude` (plus probably a `source`
   column so survey-imported rows are distinguishable from hand-logged ones).
   Plotting public comment on the existing stakeholder Map view is the thing
   ESRI has the coordinates for but will never show alongside your commitments
   and issues.
5. **Then a portal "Public Input" section** — volume, themes, geography, and
   responded-vs-outstanding. That is the peer-to-ESRI client reporting story:
   one link showing the survey AND what the PI team did with it.

**Build order:** CSV ingestion → geometry + map layer → portal section → API pull.

## PLANNED — Conference demo site (for the UDOT conference, 2026-10-27; ON HOLD)
Agreed with Jeff 2026-10-14: a third environment where other PI firms try the
app risk-free and leave feedback. **Not started — wait for Jeff's go, and build
the MINIMAL version.** Decisions so far:
- **demo.cirruscc.com**, served from `main` (always the live release, never
  `develop`'s unreleased work), by Cloudflare Pages (GitHub Pages serves one
  domain per repo and that slot is live's). Wix DNS CNAME for `demo`.
- **Its own Supabase project** (e.g. `cirruscc-demo`, ~$10/mo on Pro) with
  live's structure and the demo seed only. Never real data; never dev (dev is
  our test bed and is reset at will).
- **The ENVIRONMENT block gets a third answer**: `demo.cirruscc.com` → the
  demo project + an orange "DEMO" tab. Keep the rule that every unknown
  hostname is dev; test 81 must cover the new row.
- **Nightly reset** — a scheduled copy of "Reset dev" (in cirruscc-backups)
  pointed at the demo project, reloading the demo seed.
- **AI OFF on demo, every AI button shows a note** (what it does, that it is
  on in the real product) instead of calling Claude — no API key, no proxy.
- **Google Maps/Places ON** (map + address lookup — not AI): add
  `https://demo.cirruscc.com/*` to the key's referrers and set a daily quota
  cap in Google Cloud (Jeff, in the console).
- **Hotline off** (no Twilio), **no sign-in emails**; portal shown through
  ready-made token links.
- Still to decide at build time: sign-in (likely a few shared demo logins,
  two-step sign-in off on demo only), a "fictional data, resets nightly, don't
  enter real stakeholders" notice on the sign-in screen, and a "Send feedback"
  button (to the demo database or info@cirruscc.com).
- Order: Supabase project + schema + seed → Cloudflare + DNS → ENVIRONMENT
  block + AI-off notes + tests → nightly reset → Maps referrer → walk-through.
  Leave a few days before the 27th for Jeff to try it.

## FUTURE — Multi-tenant launch readiness (plan captured July 2026, not started)

**Context:** the app today is single-firm / pilot-grade. Before onboarding the
FIRST paying client, several things must be in place. This section captures the
agreed sequence and the human-vs-Claude split so a future session picks it up
cold. Do NOT start any of this without Jeff's explicit go — it's a deliberate,
staged project, not incremental work.

**The API-key ceiling (why this exists):** AI features are gated on a BYO Claude
key in `localStorage` (`compass_claude_api_key_v2`, per-browser, per-device) —
see `_getClaudeKey()`. Fine for internal/pilot use. NOT acceptable for paid
clients: (a) making clients paste raw API keys is bad onboarding, and (b)
hard-coding Horizon's own key in the static page would publish it (browser can
read anything it sends → extractable → uncapped charges, no per-client
tracking). The answer is a **server-side proxy**, not either of those.

**Build sequence (do in this order):**
1. **Multi-tenant data isolation — the long pole.** Add `org_id` to every table;
   replace today's permissive anon RLS ("anon can read/write everything") with
   tenant-scoped policies. This is the real gate on a paid launch, not the AI
   proxy. This is a DIFFERENT axis from the portal client-isolation migration
   (Aug 2026, see Client Portal section) — that one scopes a single firm's
   clients to their own project within the firm's data; this one scopes an
   entire FIRM's data from another firm's, for when more than one firm shares
   this Supabase project. The portal work did not need to wait on this, and
   this still hasn't started.
2. **Unified AI/API gateway (Supabase Edge Function).** Browser calls a Horizon
   endpoint, NOT `api.anthropic.com` / Google directly. The function holds the
   single key server-side, checks the caller's Supabase JWT (which tenant), and
   forwards. One pattern reused per provider (Claude, Google, later transcription
   vendors). Only app-side change is redirecting the `_claudeNarrative()` fetch
   target — one narrow call site. CSP `connect-src` updates to the Horizon
   endpoint instead of `api.anthropic.com`.
3. **Per-tenant metering.** A `pi_ai_usage` table logged by the gateway (tenant,
   provider, model, tokens, timestamp) → usage visibility, quotas, alerts,
   billing basis. Calls here are cheap (~400-token Haiku/Sonnet narratives,
   fractions of a cent) — small COGS to price into the subscription.
4. **Transcription receivers** (voicemail / live phone; ArcGIS Survey123) — same
   webhook → Edge Function → interaction-record pattern, built once the vendor is
   chosen. Rides the same gateway + metering rails.
5. **Security review** over the whole thing before go-live (Claude can do a pass;
   a human security check is strongly recommended given multi-client data).

**Human-only (Claude CANNOT do these — they're account/config/decisions):**
provider accounts + billing (Anthropic, Google Cloud, phone vendor); pasting keys
into **Supabase Edge Function secrets** (dashboard only); vendor + pricing
decisions; **custom SMTP** setup (already a standing portal prereq); domain; any
client procurement/legal/security sign-off.

**Split in one line:** Claude writes essentially all code, migrations, and Edge
Functions; Jeff makes the vendor/billing/account decisions and holds the actual
secrets. When Jeff says "we're ready to scale," walk him through the sequence
above end to end.


## PRODUCT DIFFERENTIATORS & COMPETITIVE CONTEXT (July 2026)

This section gives Claude Code the strategic context needed to make good
decisions when building new features, prioritizing work, and designing UX.
Always reference this before suggesting new features or architectural changes.

---

### WHO HORIZON Cirrus Cc IS COMPETING AGAINST

**1. PublicInput (direct competitor — most important)**
- Built for the AGENCY to collect public input at scale (surveys, SMS, hotlines,
  geo-targeted outreach, meeting management)
- Used by 12 state DOTs, 200+ consulting firms, enterprise SaaS $20K–$100K+/yr
- Their compliance value is a BYPRODUCT of engagement data
- DO NOT build: mass public engagement tools, SMS blasts, survey engines,
  social monitoring, resident-facing input portals — PublicInput territory
- Strategic framing: position HC as COMPLEMENTARY to PublicInput, not a
  replacement. A DOT already running PublicInput is an easier sell.

**2. Granicus (adjacent — not direct)**
- Massive government IT platform: 7,000+ govt orgs, 330M people connected
- EngagementHQ does online consultation hubs on agency websites
- Reporting flows: AGENCY → PUBLIC (broadcast to residents)
- HC Client Portal flows: PI CONSULTANT → AGENCY CLIENT (curated live view)
- These are fundamentally different relationships — Granicus is NOT a threat
- A DOT using Granicus for its public website + HC for its PI consultant's
  workflow is the IDEAL joint-customer scenario — lean into this framing

**3. Simply Stakeholders (second-tier)**
- AI-equipped, general-purpose, ~30yr pedigree, NZ/AU focus, cheap entry pricing
- No NEPA stage tagging, no U.S. Title VI/EJ compliance, no UDOT workflow

**4. Not competitors: CivicPlus, OpenGov, Tractivity, Borealis, Jambo**
- Different buyer, different category, different budget line entirely

---

### THE PI CLIENT PORTAL — PRIMARY DIFFERENTIATOR

No competitor — PublicInput, Simply Stakeholders, Tractivity, Borealis,
Granicus, EngagementHQ, Jambo, or Citizen Space — offers a live
client-transparency layer between the PI consulting firm and their agency
client. This is a structural product advantage, not a feature advantage.

**Why this matters vs. Granicus specifically:**
Granicus helps the DOT talk TO residents. HC Client Portal helps the PI
consultant keep the DOT informed about the work being done ON THE DOT'S
BEHALF. Especially valuable during construction when physical impacts are
greatest and the client most wants visibility without a manual reporting cycle.

**Portal improvements that would beat Granicus in the client-reporting space:**

1. NEPA STAGE BANNER — visible indicator of current NEPA stage in the portal
   ("Currently in: Construction Phase / Post-NEPA" or "EA Comment Period open
   through [date]"). Granicus has zero NEPA concept. High priority.

2. DELIVERABLE PROGRESS WITH % — completion percentage + due dates so the
   client knows a deliverable is 80% done before the PI manager sends it.
   Granicus shows published documents only — not work in progress.

3. COMMITMENT VISIBILITY — expose commitments made to the public back to
   the agency client in the portal. Granicus has no data model for this.

4. INTERACTION VOLUME TREND LINE — weekly engagement trend chart in the
   portal ("23 interactions this week, up from 14 last week"). Granicus
   shows agency outreach analytics — nobody shows the agency what the
   consultant's team is doing in the field week over week.

5. FRICTIONLESS ACCESS — the magic-link OTP login (already built) is the
   right pattern. Never add friction to client portal login. Granicus
   requires agency to be a Granicus customer with IT-provisioned access.

---

### WINNABLE MARKET SEGMENT

Small-to-mid PI consulting firms (2–15 person teams) doing UDOT, county,
and municipal infrastructure work. Fast adoption, no IT procurement cycle,
$50–150/seat. Multi-tenant org_id isolation is the gate on paid launch.
Target: 2027 availability.
