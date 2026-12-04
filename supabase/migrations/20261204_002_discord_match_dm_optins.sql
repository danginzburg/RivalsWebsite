-- Players who asked the bot to DM them on match days, with `/match-dms on`.
-- Keyed on the Discord user, since the choice is made in Discord; the reminder
-- (postMatchReminder in src/lib/server/discord/announce.ts) DMs only rostered
-- players whose linked profiles.discord_id is in here. `/match-dms off` deletes
-- the row.

create table if not exists public.discord_match_dm_optins (
  discord_user_id text primary key,
  opted_in_at timestamptz not null default now()
);

-- Server-only: read and written through the service role.
alter table public.discord_match_dm_optins enable row level security;
grant select, insert, update, delete on public.discord_match_dm_optins to service_role;
