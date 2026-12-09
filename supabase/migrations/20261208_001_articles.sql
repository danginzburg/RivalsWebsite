-- Articles: posts written on the site by profiles with role 'writer' (or admins).
-- Shown at /articles and /articles/<slug>, and the newest in the home-page
-- sidebar. The body uses the same light formatting as
-- the rulebook and FAQ (src/lib/content/format.ts), parsed on render, never
-- injected as HTML.
--
-- Writers edit only their own articles; admins edit all of them. That is
-- enforced in the server (src/lib/server/articles), which reads and writes
-- through the service role.

create table if not exists public.articles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 80),
  title text not null check (length(title) between 1 and 200),
  summary text not null default '' check (length(summary) <= 400),
  body text not null default '' check (length(body) <= 60000),
  -- Object path in the article-media bucket.
  cover_image_path text,
  status text not null default 'draft' check (status in ('draft', 'published')),
  pinned boolean not null default false,
  author_profile_id uuid references public.profiles(id) on delete set null,
  -- Set the first time it is published; kept across unpublish/republish.
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists articles_published_idx
  on public.articles (pinned desc, published_at desc)
  where status = 'published';

create index if not exists articles_author_idx on public.articles (author_profile_id);

drop trigger if exists set_articles_updated_at on public.articles;
create trigger set_articles_updated_at
before update on public.articles
for each row execute function public.set_updated_at();

-- Server-only: read and written through the service role.
alter table public.articles enable row level security;
grant select, insert, update, delete on public.articles to service_role;

-- Images placed in article bodies and covers. Public, like team-logos; every
-- object path is a fresh UUID, so URLs never change and cache for a year.
-- No SVG: these come from non-admin writers.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('article-media', 'article-media', true, 5242880,
   array['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
on conflict (id) do nothing;

-- Every article gets a discussion thread.
--
-- Swapping the constraint needs an exclusive lock on comments, which waits
-- behind any open transaction touching the table. Fail fast instead of
-- queueing forever (and blocking every comment read behind us); just re-run.
-- NOT VALID keeps that lock brief: existing rows are checked afterwards by
-- VALIDATE, which does not block reads or writes.
set lock_timeout = '10s';

alter table public.comments
  drop constraint if exists comments_entity_type_check;

alter table public.comments
  add constraint comments_entity_type_check
  check (entity_type in ('match', 'player', 'season', 'article')) not valid;

alter table public.comments validate constraint comments_entity_type_check;

reset lock_timeout;
