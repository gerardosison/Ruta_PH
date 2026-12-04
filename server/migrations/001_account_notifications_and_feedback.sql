create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  route_id uuid not null references public.routes(id) on delete cascade,
  type text not null check (type in ('comment', 'rating')),
  dedupe_key text not null unique,
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create index if not exists notifications_recipient_unread_idx
  on public.notifications (recipient_id, created_at desc)
  where read_at is null;

alter table public.notifications enable row level security;

drop policy if exists "Users read their own notifications" on public.notifications;
create policy "Users read their own notifications"
  on public.notifications for select to authenticated
  using (recipient_id = (select auth.uid()));

drop policy if exists "Users mark their own notifications read" on public.notifications;
create policy "Users mark their own notifications read"
  on public.notifications for update to authenticated
  using (recipient_id = (select auth.uid()))
  with check (recipient_id = (select auth.uid()));

grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant all on public.notifications to service_role;

create or replace function public.notify_route_author_of_comment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  route_author_id uuid;
begin
  select author_id into route_author_id
  from public.routes
  where id = new.route_id;

  if route_author_id is null or route_author_id = new.user_id then
    return new;
  end if;

  insert into public.notifications (recipient_id, actor_id, route_id, type, dedupe_key)
  values (route_author_id, new.user_id, new.route_id, 'comment', 'comment:' || new.id::text)
  on conflict (dedupe_key) do nothing;

  return new;
end;
$$;

drop trigger if exists comments_notify_route_author on public.comments;
create trigger comments_notify_route_author
  after insert on public.comments
  for each row execute function public.notify_route_author_of_comment();

create or replace function public.notify_route_author_of_new_rating()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  route_author_id uuid;
begin
  select author_id into route_author_id
  from public.routes
  where id = new.route_id;

  if route_author_id is null or route_author_id = new.user_id then
    return new;
  end if;

  insert into public.notifications (recipient_id, actor_id, route_id, type, dedupe_key)
  values (route_author_id, new.user_id, new.route_id, 'rating', 'rating:' || new.route_id::text || ':' || new.user_id::text)
  on conflict (dedupe_key) do nothing;

  return new;
end;
$$;

drop trigger if exists ratings_notify_route_author on public.ratings;
create trigger ratings_notify_route_author
  after insert on public.ratings
  for each row execute function public.notify_route_author_of_new_rating();

create table if not exists public.account_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  category text not null check (category in ('bug', 'idea', 'other')),
  message text not null check (char_length(message) between 10 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists account_feedback_created_at_idx
  on public.account_feedback (created_at desc);

alter table public.account_feedback enable row level security;
grant all on public.account_feedback to service_role;
