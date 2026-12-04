-- Ready check and per-match stand-in captains (docs/map-veto-integration-design.md).
-- veto_prep = { ready: [team ids], standIns: { team id: profile id } }
alter table public.matches
  add column if not exists veto_prep jsonb not null default '{}'::jsonb;

-- A change of format, teams or season resets the veto: the run and the ready
-- check are cleared, so the next veto needs a fresh ready check and coin flip.
-- Stand-ins are kept. Rescheduling keeps the veto.
create or replace function public.update_match_veto_revision()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if row(new.team_a_id, new.team_b_id, new.best_of, new.season_id)
       is distinct from row(old.team_a_id, old.team_b_id, old.best_of, old.season_id) then
    new.veto_run := null;
    new.veto_prep := new.veto_prep - 'ready' - 'coinWinnerId';
  end if;

  if new.veto_run is distinct from old.veto_run
    or new.veto_prep is distinct from old.veto_prep
    or row(new.team_a_id, new.team_b_id, new.best_of, new.season_id,
           new.status, new.approval_status, new.scheduled_at)
       is distinct from row(old.team_a_id, old.team_b_id, old.best_of, old.season_id,
                            old.status, old.approval_status, old.scheduled_at)
    or new.metadata->'map_vetoes' is distinct from old.metadata->'map_vetoes' then
    new.veto_revision := old.veto_revision + 1;
  else
    new.veto_revision := old.veto_revision;
  end if;
  return new;
end;
$$;
