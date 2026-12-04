-- Rescheduling keeps the veto: the run, ready check and coin flip survive a
-- change to scheduled_at (clearing it pauses the veto until a time is set).
-- A change of format, either team or the season still clears them.
create or replace function public.update_match_veto_revision()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  pool_changed boolean := new.veto_revision is distinct from old.veto_revision;
  log_lines constant jsonpath := 'strict $[*] ? (@.type() == "string")';
  old_log jsonb := coalesce(jsonb_path_query_array(old.metadata->'map_vetoes', log_lines, '{}'::jsonb, true), '[]'::jsonb);
  new_log jsonb := coalesce(jsonb_path_query_array(new.metadata->'map_vetoes', log_lines, '{}'::jsonb, true), '[]'::jsonb);
  match_changed boolean := row(new.team_a_id, new.team_b_id, new.best_of, new.season_id)
    is distinct from row(old.team_a_id, old.team_b_id, old.best_of, old.season_id);
  schedule_changed boolean := new.scheduled_at is distinct from old.scheduled_at;
begin
  if match_changed then
    new.veto_run := null;
  end if;

  if new.veto_run is not null and new_log <> '[]'::jsonb
     and (new_log is distinct from old_log or old.veto_run is null) then
    raise exception using errcode = 'RV001', message = 'This match already has a site veto';
  end if;

  if match_changed or (new.veto_run is null and (
    pool_changed or new_log is distinct from old_log or old.veto_run is not null
  )) then
    new.veto_prep := new.veto_prep - 'ready' - 'coinWinnerId';
  end if;

  if match_changed or schedule_changed or pool_changed
    or new.veto_run is distinct from old.veto_run
    or new.veto_prep is distinct from old.veto_prep
    or row(new.status, new.approval_status) is distinct from row(old.status, old.approval_status)
    or new_log is distinct from old_log then
    new.veto_revision := old.veto_revision + 1;
  else
    new.veto_revision := old.veto_revision;
  end if;
  return new;
end;
$$;

-- A pool edit and the affected match revisions become visible together. An
-- active run keeps its pinned pool, but a concurrent reset must re-read it.
create or replace function public.bump_match_veto_pool_revision()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.matches
  set veto_revision = veto_revision + 1
  where season_id = new.id
    and approval_status = 'approved'
    and status not in ('completed', 'cancelled');
  return null;
end;
$$;

revoke execute on function public.bump_match_veto_pool_revision() from public, anon, authenticated;

drop trigger if exists bump_match_veto_pool_revision on public.seasons;
create trigger bump_match_veto_pool_revision
after update of metadata on public.seasons
for each row when (old.metadata->'map_pool' is distinct from new.metadata->'map_pool')
execute function public.bump_match_veto_pool_revision();
