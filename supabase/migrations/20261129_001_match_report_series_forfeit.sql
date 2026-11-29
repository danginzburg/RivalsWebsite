-- Captain submissions can report a whole-series forfeit (a no-show), not only
-- a single forfeited map. Shape: { "winnerTeamId": uuid, "reason": text|null }.
-- These always wait for an admin; approving records the match as a no-show
-- forfeit with no maps or stats, the same write the admin importer makes.
alter table public.match_reports
  add column if not exists series_forfeit jsonb;
