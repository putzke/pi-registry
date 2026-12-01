-- Deliverable templates, shared by the whole PI team (Dec 2026).
--
-- The Template library (Deliverables → Template library) kept its templates
-- under the cache name "templates", which had no Supabase table: every save
-- went to /rest/v1/undefined and 404'd, so an edited, new or deleted template
-- was gone on the next reload, and Apply always used the four built-in ones.
--
-- One row per template; its deliverable items live in the jsonb column.
-- Applying a template COPIES the items into pi_deliverables — nothing links a
-- deliverable back to a template, so editing or deleting a template never
-- changes a project's deliverables. Nothing else is altered by this file.
--
-- Staff-only, like the Outreach log. Run on DEV first, then paste on LIVE.
-- Safe to run twice. Works on both: the two-step (aal2) condition on the
-- restrictive rule is copied from whatever pi_projects already carries, so
-- LIVE gets it and DEV doesn't.

create table if not exists pi_deliverable_templates (
  id           bigint generated always as identity primary key,
  name         text   not null,
  icon         text,
  sort_order   integer not null default 0,
  deliverables jsonb  not null default '[]'::jsonb,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

alter table public.pi_deliverable_templates enable row level security;
revoke all on public.pi_deliverable_templates from anon;
grant select, insert, update, delete on public.pi_deliverable_templates to authenticated;
grant usage, select on all sequences in schema public to authenticated;

drop policy if exists pi_deliverable_templates_staff_all on public.pi_deliverable_templates;
create policy pi_deliverable_templates_staff_all on public.pi_deliverable_templates
  for all to authenticated
  using (not pi_is_portal_client()) with check (not pi_is_portal_client());

do $$
declare needs_code boolean;
begin
  if exists (select 1 from pg_proc where proname = 'pi_is_staff') then
    select exists (select 1 from pg_policies
                    where tablename = 'pi_projects' and policyname = 'pi_staff_or_client'
                      and qual ilike '%aal2%')
      into needs_code;
    drop policy if exists pi_staff_or_client on public.pi_deliverable_templates;
    if needs_code then
      create policy pi_staff_or_client on public.pi_deliverable_templates as restrictive
        for all to authenticated
        using ((select pi_is_portal_client()) or ((select pi_is_staff()) and (select auth.jwt() ->> 'aal') = 'aal2'))
        with check ((select pi_is_portal_client()) or ((select pi_is_staff()) and (select auth.jwt() ->> 'aal') = 'aal2'));
    else
      create policy pi_staff_or_client on public.pi_deliverable_templates as restrictive
        for all to authenticated
        using ((select pi_is_staff()) or (select pi_is_portal_client()))
        with check ((select pi_is_staff()) or (select pi_is_portal_client()));
    end if;
  end if;
end $$;

-- The four built-in templates, once, only into an empty table.
insert into pi_deliverable_templates (name, icon, sort_order, deliverables)
select v.name, v.icon, v.sort_order, v.deliverables from (values
  ('Construction PI', 'C', 1, '[{"type":"Stakeholder database / registry","title":"Stakeholder registry","scopeType":"milestone","freq":"","contractedQty":1,"deliveredCount":0,"status":"Not started","progress":0,"milestoneStart":"Project kickoff","milestoneEnd":"","distList":"","notes":"Establish and maintain the project stakeholder registry."},{"type":"PI summary report","title":"Bi-weekly PI summary reports","scopeType":"recurring","freq":"Bi-weekly","contractedQty":6,"deliveredCount":0,"status":"Not started","progress":0,"milestoneStart":"Start of construction","milestoneEnd":"End of construction","distList":"PM, Client PM, RE","notes":""},{"type":"Notification flyer","title":"Pre-construction notice flyer","scopeType":"milestone","freq":"","contractedQty":1,"deliveredCount":0,"status":"Not started","progress":0,"milestoneStart":"Precon meeting","milestoneEnd":"","distList":"Adjacent property owners","notes":"Distribute 30 days before precon."},{"type":"Digital newsletter","title":"Construction update newsletter","scopeType":"fixed","freq":"","contractedQty":3,"deliveredCount":0,"status":"Not started","progress":0,"milestoneStart":"","milestoneEnd":"","distList":"Project mailing list","notes":""},{"type":"Final PI closeout report","title":"Final PI closeout report","scopeType":"milestone","freq":"","contractedQty":1,"deliveredCount":0,"status":"Not started","progress":0,"milestoneStart":"Project closeout","milestoneEnd":"","distList":"","notes":""}]'::jsonb),
  ('NEPA / Environmental', 'N', 2, '[{"type":"Public meeting","title":"Public scoping meeting","scopeType":"milestone","freq":"","contractedQty":1,"deliveredCount":0,"status":"Not started","progress":0,"milestoneStart":"30% design","milestoneEnd":"","distList":"Agency contacts + public","notes":"NEPA scoping requirement."},{"type":"Notification flyer","title":"Scoping notice flyer","scopeType":"fixed","freq":"","contractedQty":1,"deliveredCount":0,"status":"Not started","progress":0,"milestoneStart":"","milestoneEnd":"","distList":"All adjacent property owners","notes":"Distribute 21 days before scoping."},{"type":"Comment response matrix","title":"Public comment response matrix","scopeType":"fixed","freq":"","contractedQty":1,"deliveredCount":0,"status":"Not started","progress":0,"milestoneStart":"","milestoneEnd":"","distList":"","notes":""},{"type":"Agency coordination","title":"Agency coordination meetings","scopeType":"recurring","freq":"Quarterly","contractedQty":4,"deliveredCount":0,"status":"Not started","progress":0,"milestoneStart":"","milestoneEnd":"","distList":"FHWA, EPA, USACE, resource agencies","notes":""},{"type":"Digital newsletter","title":"Project update newsletter","scopeType":"fixed","freq":"","contractedQty":2,"deliveredCount":0,"status":"Not started","progress":0,"milestoneStart":"","milestoneEnd":"","distList":"","notes":""}]'::jsonb),
  ('Design Phase', 'D', 3, '[{"type":"Public meeting","title":"Design alternatives meeting","scopeType":"fixed","freq":"","contractedQty":1,"deliveredCount":0,"status":"Not started","progress":0,"milestoneStart":"30% design","milestoneEnd":"","distList":"","notes":""},{"type":"Notification flyer","title":"Meeting notice flyer","scopeType":"fixed","freq":"","contractedQty":1,"deliveredCount":0,"status":"Not started","progress":0,"milestoneStart":"","milestoneEnd":"","distList":"Adjacent property owners","notes":"14 days before meeting."},{"type":"Digital newsletter","title":"Design update newsletter","scopeType":"fixed","freq":"","contractedQty":2,"deliveredCount":0,"status":"Not started","progress":0,"milestoneStart":"","milestoneEnd":"","distList":""},{"type":"Website update","title":"Project website updates","scopeType":"recurring","freq":"Quarterly","contractedQty":4,"deliveredCount":0,"status":"Not started","progress":0,"milestoneStart":"","milestoneEnd":"","distList":"","notes":""}]'::jsonb),
  ('Full lifecycle', 'F', 4, '[{"type":"Public meeting","title":"Scoping open house","scopeType":"fixed","freq":"","contractedQty":1,"deliveredCount":0,"status":"Not started","progress":0,"milestoneStart":"","milestoneEnd":"","distList":"","notes":""},{"type":"Public meeting","title":"Design alternatives meeting","scopeType":"fixed","freq":"","contractedQty":1,"deliveredCount":0,"status":"Not started","progress":0,"milestoneStart":"60% design","milestoneEnd":"","distList":"","notes":""},{"type":"Public meeting","title":"Pre-construction open house","scopeType":"fixed","freq":"","contractedQty":1,"deliveredCount":0,"status":"Not started","progress":0,"milestoneStart":"Precon meeting","milestoneEnd":"","distList":"","notes":""},{"type":"Digital newsletter","title":"Project update newsletter","scopeType":"fixed","freq":"","contractedQty":4,"deliveredCount":0,"status":"Not started","progress":0,"milestoneStart":"","milestoneEnd":"","distList":"","notes":""},{"type":"Notification flyer","title":"Notification flyers","scopeType":"fixed","freq":"","contractedQty":3,"deliveredCount":0,"status":"Not started","progress":0,"milestoneStart":"","milestoneEnd":"","distList":"Adjacent property owners","notes":""},{"type":"PI summary report","title":"Weekly PI summary reports","scopeType":"recurring","freq":"Weekly","contractedQty":10,"deliveredCount":0,"status":"Not started","progress":0,"milestoneStart":"Start of construction","milestoneEnd":"End of construction","distList":"","notes":""},{"type":"Social media post","title":"Social media updates","scopeType":"recurring","freq":"Monthly","contractedQty":12,"deliveredCount":0,"status":"Not started","progress":0,"milestoneStart":"","milestoneEnd":"","distList":"","notes":""},{"type":"Comment response matrix","title":"Public comment matrix","scopeType":"fixed","freq":"","contractedQty":1,"deliveredCount":0,"status":"Not started","progress":0,"milestoneStart":"","milestoneEnd":"","distList":"","notes":""},{"type":"Final PI closeout report","title":"Final PI closeout report","scopeType":"milestone","freq":"","contractedQty":1,"deliveredCount":0,"status":"Not started","progress":0,"milestoneStart":"Project closeout","milestoneEnd":"","distList":"","notes":""}]'::jsonb)
) as v(name, icon, sort_order, deliverables)
where not exists (select 1 from pi_deliverable_templates);

notify pgrst, 'reload schema';

-- Verify (expect 4 rows; 2 policies; needs_code true on LIVE, false on DEV):
-- select id, name, jsonb_array_length(deliverables) as items from pi_deliverable_templates order by sort_order;
-- select policyname, (qual ilike '%aal2%') as needs_code from pg_policies where tablename = 'pi_deliverable_templates';
