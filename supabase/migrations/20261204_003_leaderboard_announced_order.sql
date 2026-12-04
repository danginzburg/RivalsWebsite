-- The leaderboard order as of the last weekly standings post in Discord.
--
-- The /leaderboard page keeps teams in this order (stats stay live) so the
-- table only reshuffles when the Monday announcement goes out. One row per
-- season, replaced on every weekly post. `ranks` maps team id -> rank (ranks
-- restart within each group, as on the page).

create table if not exists public.leaderboard_announced_order (
  season_id uuid primary key references public.seasons (id) on delete cascade,
  ranks jsonb not null,
  announced_at timestamptz not null default now()
);

alter table public.leaderboard_announced_order enable row level security;

-- Supabase no longer auto-grants new tables (since 2026-10-30). Server only.
grant select, insert, update, delete on public.leaderboard_announced_order to service_role;
