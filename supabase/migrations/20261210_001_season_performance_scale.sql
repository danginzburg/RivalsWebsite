-- The performance scale a season's signup scores were locked with.
--
-- Signup scores lean on a scale built from every signup in the season (see
-- src/lib/signups/formula.ts), so adding, removing or re-ranking one signup
-- moves everyone a little. Ratings lock when the team calculator opens
-- (calculator_opens_at): the first scoring after that saves the scale here and
-- every later scoring reuses it, so nobody's rating drifts once teams are
-- being built. Clear it to unlock.

alter table public.seasons
  add column if not exists performance_scale jsonb;
