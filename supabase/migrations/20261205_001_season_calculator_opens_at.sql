-- When the team calculator (/team-balance) opens to players for a season.
--
-- Null keeps it closed. A past time means it is open; a future time schedules
-- it, and it opens on its own once that time passes (checked per request, so no
-- cron job is needed). The season that counts is the signup season, the one the
-- calculator builds rosters for. Admins can always open it.

alter table public.seasons
  add column if not exists calculator_opens_at timestamptz;
