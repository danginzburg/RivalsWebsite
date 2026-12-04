alter table public.matches
  add column if not exists veto_run jsonb,
  add column if not exists veto_revision integer not null default 0;

-- Match edits and veto commands compete on the same row. A configuration
-- change that invalidates a run clears it in the match edit itself.
create or replace function public.update_match_veto_revision()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if row(new.team_a_id, new.team_b_id, new.best_of, new.season_id)
       is distinct from row(old.team_a_id, old.team_b_id, old.best_of, old.season_id) then
    new.veto_run := null;
  end if;

  if new.veto_run is distinct from old.veto_run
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

drop trigger if exists update_match_veto_revision on public.matches;
create trigger update_match_veto_revision
before update on public.matches
for each row execute function public.update_match_veto_revision();

-- Broadcast only an invalidation signal. The endpoint still controls access
-- to the snapshot. Other match metadata stays off this channel.
create or replace function public.broadcast_match_veto_revision()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.veto_revision <> old.veto_revision and new.approval_status = 'approved' then
    perform realtime.send('{}'::jsonb, 'change', 'veto:' || new.id, false);
  end if;
  return null;
end;
$$;

drop trigger if exists broadcast_match_veto_revision on public.matches;
create trigger broadcast_match_veto_revision
after update on public.matches
for each row execute function public.broadcast_match_veto_revision();
