-- ════════════════════════════════════════════════════════════════════════════
-- HOTLINE GO-LIVE BUNDLE — paste ONCE in the LIVE SQL Editor (cirruscc-live).
-- Never on DEV (dev has no two-step sign-in requirement; this adds one).
--
-- The six hotline migrations, in order, unchanged, then one LIVE-only block:
-- LIVE requires the authenticator code (aal2) for staff
-- (sql/pending/2026-10-06_staff_require_aal2.sql, applied 2026-11-11), and the
-- hotline migrations were written for DEV, so they create the hotline tables'
-- staff rule and the hotline-audio storage rule WITHOUT that condition. The
-- last block gives them the same rule as every other table on LIVE.
--
-- Safe to re-run (every step is "if not exists" / "drop … if exists").
-- Nothing shows for staff until HOTLINE_ON is switched on in the app.
-- Test 140 asserts the six files below match the originals exactly.
-- ════════════════════════════════════════════════════════════════════════════

-- ┌── sql/2026-10-12_hotlines.sql (begin)
-- Project hotlines (Twilio voicemail → Hotline inbox → logged interaction).
-- Design agreed with Jeff 2026-10-11; see CLAUDE.md "Project hotlines".
--
-- pi_hotlines           one row per phone number. Greeting (computer voice text
--                       or an uploaded recording), Spanish option on/off, and
--                       a project for a single-project number (no menu).
-- pi_hotline_extensions menu choices on a multi-project number: a digit (1-8)
--                       sends the caller to a project. 9 is the Spanish
--                       option and 0 / no choice is the hotline's general
--                       mailbox, so neither can be an extension.
-- pi_hotline_messages   one row per voicemail. PENDING until a staff member
--                       logs it (an interaction is created) or dismisses it
--                       (hang-up, spam, duplicate). Nothing reaches a report
--                       until it is logged — the locked rule that interactions
--                       are entered deliberately.
-- pi_interactions.related_to  the interaction a call came out of, so a
--                       voicemail, the callback and the calls that follow
--                       read as one thread. Each still counts once.
--
-- The Twilio receiver (supabase/functions/hotline) writes messages with the
-- service role, which bypasses RLS. Everything here is STAFF-ONLY: anon and
-- portal clients get nothing — recordings and caller numbers are private.
--
-- Recordings live in the private `hotline-audio` bucket (messages/<id>.mp3,
-- greetings/<hotline>-<lang>.mp3), deleted 90 days after the message is logged
-- or dismissed (audio_purge_after). The transcript and summary stay.
--
-- Idempotent.

create table if not exists pi_hotlines (
  id                  bigint generated always as identity primary key,
  name                text    not null,
  phone_number        text    not null,          -- E.164, e.g. +18015550123
  project_id          text,                      -- single-project number (no menu)
  greeting_mode       text    not null default 'voice',   -- 'voice' | 'recording'
  greeting_text       text,
  greeting_audio_path text,
  spanish_enabled     boolean not null default true,
  spanish_greeting_text       text,
  spanish_greeting_audio_path text,
  active              boolean not null default true,
  default_assignee    text,                      -- initials; when the project has no active PI Lead, and for the general mailbox
  created_at          timestamptz default now(),
  updated_at          timestamptz default now(),
  updated_by          text
);
alter table pi_hotlines add column if not exists default_assignee text;
-- Ring-through (ring the project's PI Lead before voicemail). Blank = use the
-- all-hotlines default in pi_hotline_settings. ring_mode: 'on' | 'off'.
-- hours_days: 0 = Sunday … 6 = Saturday, comma-separated; times 'HH:MM'.
alter table pi_hotlines add column if not exists ring_mode    text;
alter table pi_hotlines add column if not exists ring_seconds integer;
alter table pi_hotlines add column if not exists hours_start  text;
alter table pi_hotlines add column if not exists hours_end    text;
alter table pi_hotlines add column if not exists hours_days   text;
create unique index if not exists pi_hotlines_number_uniq on pi_hotlines (phone_number);

create table if not exists pi_hotline_extensions (
  id          bigint generated always as identity primary key,
  hotline_id  bigint  not null references pi_hotlines(id) on delete cascade,
  digit       text    not null check (digit ~ '^[1-8]$'),
  project_id  text    not null,
  label       text,                              -- what the menu says: "the 400 North project"
  label_es    text,
  active      boolean not null default true,
  created_at  timestamptz default now()
);
-- A project on a menu hotline can have its own ringing and hours.
alter table pi_hotline_extensions add column if not exists ring_mode   text;
alter table pi_hotline_extensions add column if not exists hours_start text;
alter table pi_hotline_extensions add column if not exists hours_end   text;
alter table pi_hotline_extensions add column if not exists hours_days  text;
create unique index if not exists pi_hotline_ext_digit_uniq
  on pi_hotline_extensions (hotline_id, digit) where active;

create table if not exists pi_hotline_messages (
  id                 bigint generated always as identity primary key,
  hotline_id         bigint references pi_hotlines(id) on delete set null,
  extension_digit    text,
  project_id         text,                       -- null = the hotline's general mailbox
  language           text not null default 'en', -- 'en' | 'es'
  caller_number      text,
  call_sid           text,
  recording_sid      text,
  recording_path     text,                       -- hotline-audio bucket
  recording_seconds  integer,
  transcript         text,
  transcript_status  text not null default 'pending',  -- pending | done | failed | none
  status             text not null default 'pending',  -- pending | logged | dismissed
  assigned_to        text,                       -- initials, like follow_up_assigned_to
  assigned_by        text,
  assigned_at        timestamptz,
  received_at        timestamptz not null default now(),
  logged_interaction_id bigint references pi_interactions(id) on delete set null,
  closed_at          timestamptz,                -- logged or dismissed
  closed_by          text,
  dismiss_reason     text,
  audio_purge_after  timestamptz,
  audio_deleted_at   timestamptz,
  created_at         timestamptz default now(),
  updated_at         timestamptz default now()
);
-- Not partial: the receiver upserts on call_sid (on_conflict needs a plain
-- unique index). Nulls stay distinct, so rows without one never collide.
create unique index if not exists pi_hotline_messages_call_uniq
  on pi_hotline_messages (call_sid);
create index if not exists pi_hotline_messages_status_idx on pi_hotline_messages (status);

-- Calls placed FROM a hotline number with the dialpad (not recorded). Written
-- by the receiver (service role) before Twilio is asked; staff read them and
-- record afterwards whether the call was logged. Staff cannot insert or delete:
-- every row is a call that was really placed, by whom, to which number.
create table if not exists pi_hotline_calls (
  id                    bigint generated always as identity primary key,
  hotline_id            bigint references pi_hotlines(id) on delete set null,
  project_id            text,
  stakeholder_id        text,
  to_number             text not null,
  ring_number           text,                     -- the staff phone rung first
  placed_by             text,                     -- initials
  placed_by_email       text not null,
  call_sid              text,
  status                text not null default 'placing', -- placing | ringing | answered | connected | cancelled | failed
  outcome               text,                     -- null = not decided | logged | not_logged
  logged_interaction_id bigint references pi_interactions(id) on delete set null,
  decided_at            timestamptz,
  decided_by            text,
  created_at            timestamptz not null default now()
);
create index if not exists pi_hotline_calls_by_email on pi_hotline_calls (placed_by_email, created_at);
-- 'outbound' = placed with the dialpad; 'inbound' = a hotline call the PI Lead
-- answered (ring-through). Inbound rows hold the facts only — no recording.
alter table pi_hotline_calls add column if not exists direction text not null default 'outbound';
alter table pi_hotline_calls add column if not exists duration_seconds integer;

-- The all-hotlines defaults: one row, id 1.
create table if not exists pi_hotline_settings (
  id           integer primary key default 1 check (id = 1),
  ring_enabled boolean not null default true,
  ring_seconds integer not null default 12,
  hours_start  text    not null default '07:00',
  hours_end    text    not null default '18:00',
  hours_days   text    not null default '1,2,3,4,5',
  timezone     text    not null default 'America/Denver',
  updated_at   timestamptz default now(),
  updated_by   text
);
insert into pi_hotline_settings (id) values (1) on conflict (id) do nothing;

alter table pi_interactions add column if not exists related_to bigint
  references pi_interactions(id) on delete set null;

-- ── Policies: staff only ─────────────────────────────────────────────────────
do $$
declare t text;
begin
  foreach t in array array['pi_hotlines','pi_hotline_extensions','pi_hotline_messages','pi_hotline_calls','pi_hotline_settings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_staff_all', t);
    execute format($p$create policy %I on public.%I for all to authenticated
                      using (not pi_is_portal_client()) with check (not pi_is_portal_client())$p$,
                   t || '_staff_all', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('revoke all on public.%I from anon', t);
    if exists (select 1 from pg_proc where proname = 'pi_is_staff') then
      execute format('drop policy if exists pi_staff_or_client on public.%I', t);
      execute format($p$create policy pi_staff_or_client on public.%I as restrictive for all to authenticated
                        using ((select pi_is_staff()) or (select pi_is_portal_client()))
                        with check ((select pi_is_staff()) or (select pi_is_portal_client()))$p$, t);
    end if;
  end loop;
end $$;
grant usage, select on all sequences in schema public to authenticated;
-- Calls are placed only through the receiver: staff read and mark them.
revoke insert, delete on public.pi_hotline_calls from authenticated;
-- One settings row: edited, never added or removed.
revoke insert, delete on public.pi_hotline_settings from authenticated;
-- The hotline receiver (an Edge Function) runs as service_role: it reads the
-- hotline tables, the project's lead and the team list. Live and dev rebuilt
-- from live carry no service_role grant on pi_team_members / pi_staff.
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update on public.pi_hotlines, public.pi_hotline_extensions, public.pi_hotline_messages, public.pi_hotline_calls to service_role;
    grant select on public.pi_hotline_settings to service_role;
    grant select on public.pi_projects, public.pi_team_members, public.pi_staff to service_role;
  end if;
end $$;

-- ── Storage: private bucket, staff only ──────────────────────────────────────
insert into storage.buckets (id, name, public)
values ('hotline-audio', 'hotline-audio', false)
on conflict (id) do nothing;

drop policy if exists hotline_audio_staff_all on storage.objects;
create policy hotline_audio_staff_all on storage.objects
  for all to authenticated
  using (bucket_id = 'hotline-audio' and (select pi_is_staff()))
  with check (bucket_id = 'hotline-audio' and (select pi_is_staff()));

-- ── Verify (run after) ───────────────────────────────────────────────────────
--   select tablename, policyname, permissive from pg_policies
--    where tablename like 'pi_hotline%' order by 1, 2;
-- Expect *_staff_all (PERMISSIVE) and pi_staff_or_client (RESTRICTIVE) on all five.
--   select has_table_privilege('anon', 'pi_hotline_messages', 'SELECT');   -- false
--   select column_name from information_schema.columns
--    where table_name = 'pi_interactions' and column_name = 'related_to';  -- one row
--   select id, public from storage.buckets where id = 'hotline-audio';     -- false

-- └── sql/2026-10-12_hotlines.sql (end)

-- ┌── sql/2026-10-17_hotline_live_transcript.sql (begin)
-- Hotline voicemail transcripts from Twilio's LIVE transcription with
-- Deepgram Nova-3 (Oct 2026), replacing <Record transcribe> (English only,
-- two-minute cap, rough on names, $0.05/min vs $0.027/min).
--
-- Live transcription sends the message as several finished pieces while the
-- caller speaks, each with a sequence number, and they can arrive at the same
-- moment. pi_hotline_transcript_part() adds one piece and rebuilds the text in
-- ONE statement under the row lock, so two pieces arriving together can never
-- overwrite each other. It creates the voicemail row if the recording
-- callback has not arrived yet (both upsert on call_sid, as before).
--
-- Only the hotline function (service_role) calls it. Apply on DEV first.

alter table pi_hotline_messages add column if not exists transcript_parts jsonb;

create or replace function pi_hotline_transcript_part(p_call_sid text, p_seq integer, p_text text, p_row jsonb)
returns void
language plpgsql
set search_path = public
as $$
declare
  part jsonb := jsonb_build_object(p_seq::text, p_text);
begin
  if coalesce(p_call_sid, '') = '' or coalesce(trim(p_text), '') = '' then return; end if;
  insert into pi_hotline_messages
    (call_sid, hotline_id, extension_digit, project_id, language, caller_number, transcript_parts, transcript)
  values
    (p_call_sid, nullif(p_row->>'hotline_id', '')::bigint, p_row->>'extension_digit', p_row->>'project_id',
     coalesce(p_row->>'language', 'en'), p_row->>'caller_number', part, p_text)
  on conflict (call_sid) do update
    set transcript_parts = coalesce(pi_hotline_messages.transcript_parts, '{}'::jsonb) || part,
        transcript = (select string_agg(value, ' ' order by key::int)
                        from jsonb_each_text(coalesce(pi_hotline_messages.transcript_parts, '{}'::jsonb) || part)),
        updated_at = now();
end $$;

revoke all on function pi_hotline_transcript_part(text, integer, text, jsonb) from public;
revoke all on function pi_hotline_transcript_part(text, integer, text, jsonb) from anon, authenticated;
-- service_role exists on Supabase, not in the test harness.
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function pi_hotline_transcript_part(text, integer, text, jsonb) to service_role;
  end if;
end $$;

-- └── sql/2026-10-17_hotline_live_transcript.sql (end)

-- ┌── sql/2026-10-18_hotline_junk_cleanup.sql (begin)
-- Hotline clean-up of junk voicemails (Oct 2026, Jeff's choice "B").
--
-- A voicemail DISMISSED as "Spam / robocall" or "Hang-up / no message" is
-- deleted 90 days after it was dismissed. Nothing else is ever deleted:
-- logged voicemails are linked from their interaction, and a wrong number,
-- a duplicate or "Other" stays as the record that a call came in.
--
-- The rule lives HERE, in one SECURITY DEFINER function, so the app can only
-- ask for the clean-up — it cannot delete anything the rule doesn't cover.
-- Only signed-in staff (pi_is_staff()) get a result; anyone else deletes
-- nothing. A row whose recording has not been removed from storage yet is
-- left for the next run, so no audio file is ever orphaned.
-- The app calls it from _hotPurgeExpired (when the Hotline inbox opens, at
-- most hourly), right after removing expired recordings.
--
-- Mirrored in index.html as HOT_JUNK_REASONS / HOT_JUNK_KEEP_DAYS (test 83
-- asserts they agree). Apply on DEV first.

create or replace function pi_hotline_cleanup()
returns table (id bigint)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not pi_is_staff() then return; end if;
  return query
    delete from pi_hotline_messages m
     where m.status = 'dismissed'
       -- A typed note is stored after the reason ("Spam / robocall — note").
       and split_part(m.dismiss_reason, ' — ', 1) in ('Spam / robocall', 'Hang-up / no message')
       and m.closed_at < now() - interval '90 days'
       and (m.recording_path is null or m.audio_deleted_at is not null)
    returning m.id;
end $$;

revoke all on function pi_hotline_cleanup() from public;
revoke all on function pi_hotline_cleanup() from anon;
grant execute on function pi_hotline_cleanup() to authenticated;

-- └── sql/2026-10-18_hotline_junk_cleanup.sql (end)

-- ┌── sql/2026-10-19_hotline_menu_recording.sql (begin)
-- Hotline menu recordings (Oct 2026, Jeff).
--
-- A menu hotline can play an uploaded recording of its menu ("For the SR-154
-- project, press 1 … for anything else, press 0") instead of the computer
-- voice, in English and optionally in Spanish (heard after pressing 9).
-- "Para español, oprima 9" stays the computer's Spanish voice, between the
-- greeting and the menu. Everything after a key press stays computer voice.
--
-- *_for holds the exact menu script the recording was made for. The receiver
-- plays the recording only while the hotline's current script still matches;
-- once a project is added, removed or renumbered it falls back to the computer
-- voice on its own, so a caller never hears a wrong menu. The app shows the
-- recording as out of date with the new script to read.
--
-- No grant or policy change: pi_hotlines' existing staff-only policies cover
-- new columns. Apply on DEV first; paste on LIVE with the hotline release.

alter table pi_hotlines add column if not exists menu_audio_path         text;
alter table pi_hotlines add column if not exists menu_audio_for          text;
alter table pi_hotlines add column if not exists spanish_menu_audio_path text;
alter table pi_hotlines add column if not exists spanish_menu_audio_for  text;

-- └── sql/2026-10-19_hotline_menu_recording.sql (end)

-- ┌── sql/2026-10-25_hotline_voicemail_recording.sql (begin)
-- The voicemail prompt as a recording (Oct 2026, Jeff).
--
-- One recording for EVERY hotline, played wherever the computer voice used to
-- say "Please leave your name, your phone number and your message after the
-- tone…" — after an unanswered ring (where it also replaces "Sorry, nobody can
-- take your call right now"), after hours, and after a menu choice. The
-- greeting and menu already said which project the caller reached, so the
-- prompt is the same for all of them. English, and optionally Spanish (heard
-- by a caller who pressed 9). No recording = the computer voice, as before.
--
-- Files live in the private hotline-audio bucket at prompts/voicemail-<lang>.*
-- No grant or policy change: pi_hotline_settings' existing staff policies
-- cover new columns, and the receiver reads it as service_role.
-- Apply on DEV first; paste on LIVE with the hotline release.

alter table pi_hotline_settings add column if not exists voicemail_audio_path         text;
alter table pi_hotline_settings add column if not exists spanish_voicemail_audio_path text;

-- └── sql/2026-10-25_hotline_voicemail_recording.sql (end)

-- ┌── sql/2026-11-28_team_hotline_email.sql (begin)
-- Each PI team member chooses whether they get the "new hotline voicemail"
-- email (Jeff, Nov 2026). Default on, so nothing changes for anyone until
-- they untick "Email me about new hotline voicemails" in Settings → PI team.
-- The hotline receiver reads the row with select=*, so it works before this
-- runs (no column = emails on, as before).
alter table pi_team_members add column if not exists hotline_email boolean not null default true;

-- └── sql/2026-11-28_team_hotline_email.sql (end)

-- ┌── LIVE only: two-step sign-in (aal2) on the hotline tables and audio (begin)
do $$
declare t text;
begin
  foreach t in array array['pi_hotlines','pi_hotline_extensions','pi_hotline_messages','pi_hotline_calls','pi_hotline_settings'] loop
    execute format('drop policy if exists pi_staff_or_client on public.%I', t);
    execute format($p$create policy pi_staff_or_client on public.%I as restrictive for all to authenticated
                      using ((select pi_is_portal_client()) or ((select pi_is_staff()) and (select auth.jwt() ->> 'aal') = 'aal2'))
                      with check ((select pi_is_portal_client()) or ((select pi_is_staff()) and (select auth.jwt() ->> 'aal') = 'aal2'))$p$, t);
  end loop;
end $$;

drop policy if exists hotline_audio_staff_all on storage.objects;
create policy hotline_audio_staff_all on storage.objects
  for all to authenticated
  using (bucket_id = 'hotline-audio' and (select pi_is_staff()) and (select auth.jwt() ->> 'aal') = 'aal2')
  with check (bucket_id = 'hotline-audio' and (select pi_is_staff()) and (select auth.jwt() ->> 'aal') = 'aal2');

notify pgrst, 'reload schema';
-- └── LIVE only (end)

-- ── Check (run after; Claude also checks through the connector) ─────────────
select tablename, policyname, permissive,
       (qual ilike '%aal2%') as needs_code
  from pg_policies
 where tablename like 'pi_hotline%' or policyname = 'hotline_audio_staff_all'
 order by 1, 2;
