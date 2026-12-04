begin;

alter table public.profiles add column if not exists settings jsonb not null default '{}'::jsonb;

-- Convert the earlier recipient_id/read_at schema into the API contract.
do $$ begin
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='notifications' and column_name='recipient_id')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='notifications' and column_name='user_id') then
    alter table public.notifications rename column recipient_id to user_id;
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='notifications' and column_name='read_at')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='notifications' and column_name='is_read') then
    alter table public.notifications add column is_read boolean not null default false;
    update public.notifications set is_read = read_at is not null;
    alter table public.notifications drop column read_at;
  end if;
end $$;

alter table public.notifications add column if not exists comment_id uuid references public.comments(id) on delete cascade;
alter table public.notifications add column if not exists stars integer;
alter table public.notifications alter column route_id drop not null;
alter table public.notifications drop column if exists dedupe_key;

drop trigger if exists comments_notify_route_author on public.comments;
drop trigger if exists ratings_notify_route_author on public.ratings;
drop function if exists public.notify_route_author_of_comment();
drop function if exists public.notify_route_author_of_new_rating();

alter table public.notifications enable row level security;
drop policy if exists "Users read their own notifications" on public.notifications;
drop policy if exists "Users mark their own notifications read" on public.notifications;
create policy "Users read their own notifications"
  on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy "Users mark their own notifications read"
  on public.notifications for update to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
drop index if exists public.notifications_recipient_unread_idx;
create index if not exists notifications_user_unread_idx
  on public.notifications (user_id, created_at desc) where is_read = false;
revoke all on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;
grant update (is_read) on public.notifications to authenticated;
grant all on public.notifications to service_role;

commit;
