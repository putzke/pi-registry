-- Deliverables: which period a deliverable runs during (Nov 2026).
-- A project with design before construction (precon date AFTER the start
-- date) has two windows: Design = start date -> the day before the precon
-- date; Construction = precon date -> end date. 'design' / 'construction'
-- pick one; NULL = the whole project (every existing row; nothing changes for
-- them). The app leaves this column out of writes until a fetched row carries
-- it (window._delRunsCol), so it is safe to release the code first.
alter table pi_deliverables add column if not exists runs_during text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'pi_deliverables_runs_during_chk') then
    alter table pi_deliverables add constraint pi_deliverables_runs_during_chk
      check (runs_during is null or runs_during in ('design','construction'));
  end if;
end $$;
notify pgrst, 'reload schema';
