-- Matches are scheduled from their Discord thread now: a player runs
-- /create-match there, then /set-time. Those take effect at once (match page,
-- Discord event, schedule post), so nothing last-minute waits on staff, and
-- are flagged here until staff review them (the Approve / Reject buttons the
-- bot posts in the thread, or Admin → Matches).
--
-- discord_review is null when nothing waits on review. Otherwise:
--   {
--     "match": { "by": "<discord user id>", "at": "<iso>" },          -- created from a thread
--     "time":  { "by": "<discord user id>", "at": "<iso>",
--                "from": "<iso>" | null, "to": "<iso>" }              -- time set from a thread
--   }
-- Either key may be missing. See src/lib/server/discord-bot/review.ts.
--
-- Only a new column on an existing table, so the table's grants already cover it.

alter table public.matches
  add column if not exists discord_review jsonb;

create index if not exists matches_discord_review_idx
  on public.matches ((discord_review is not null))
  where discord_review is not null;
