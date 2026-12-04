-- Seasons can retire pool maps (seasons.metadata.map_pool_retired): they stay in
-- the season's pool but the veto skips them. Retiring or restoring a map changes
-- the veto pool, so open matches re-read it just like a pool edit.
drop trigger if exists bump_match_veto_pool_revision on public.seasons;
create trigger bump_match_veto_pool_revision
after update of metadata on public.seasons
for each row when (
  old.metadata->'map_pool' is distinct from new.metadata->'map_pool'
  or old.metadata->'map_pool_retired' is distinct from new.metadata->'map_pool_retired'
)
execute function public.bump_match_veto_pool_revision();
