begin;

create table if not exists public.geocode_cache (
  query_key text primary key,
  lat double precision not null,
  lng double precision not null,
  display_name text not null,
  created_at timestamptz not null default now()
);

delete from public.geocode_cache
where lat is null or lng is null or display_name is null;

alter table public.geocode_cache
  alter column lat set not null,
  alter column lng set not null,
  alter column display_name set not null;

alter table public.geocode_cache enable row level security;
revoke all on public.geocode_cache from anon, authenticated;
grant all on public.geocode_cache to service_role;

alter table public.routes
  add column if not exists origin_lat double precision,
  add column if not exists origin_lng double precision,
  add column if not exists destination_lat double precision,
  add column if not exists destination_lng double precision;

do $$
declare
  item record;
begin
  for item in
    select conname
    from pg_constraint
    where conrelid = 'public.routes'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%path_mode%'
  loop
    execute format('alter table public.routes drop constraint %I', item.conname);
  end loop;
end;
$$;

alter table public.routes
  alter column path_mode type text using path_mode::text;

-- Clear cached AI results so the new source label and response shape are applied.
delete from public.ai_cache;

-- Rebuild stored paths lazily from the new road-routing provider.
update public.routes
set polyline = null,
    path_mode = null,
    origin_lat = null,
    origin_lng = null,
    destination_lat = null,
    destination_lng = null;

commit;
