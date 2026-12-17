create table public.iq_islands (
  code text primary key,
  metadata jsonb not null,
  published_at timestamptz,
  updated_at timestamptz,
  first_seen timestamptz not null default now(),
  collected_at timestamptz not null default now(),
  error text
);
create index iq_islands_collected_idx on public.iq_islands (collected_at desc, code);
create index iq_islands_release_idx on public.iq_islands (published_at desc nulls last);
create table public.iq_daily (
  code text references public.iq_islands on delete cascade,
  bucket date not null,
  metrics jsonb not null,
  primary key (code, bucket)
);
create index iq_daily_bucket_idx on public.iq_daily (bucket, code);
create table public.iq_hourly (
  code text references public.iq_islands on delete cascade,
  bucket timestamptz not null,
  ccu integer not null check (ccu >= 0),
  primary key (code, bucket)
);
create table public.iq_thumbnails (
  code text references public.iq_islands on delete cascade,
  observed_at timestamptz not null,
  image text not null,
  primary key (code, observed_at)
);
create table public.iq_ecosystem (
  bucket date primary key,
  in_client integer,
  in_match integer
);
create table public.iq_collection_runs (
  id bigint generated always as identity primary key,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  details jsonb not null default '{}'
);
create table public.iq_collection_state (
  singleton boolean primary key default true check (singleton),
  lease_until timestamptz not null default '-infinity',
  cursor text
);
insert into public.iq_collection_state (singleton) values (true);
create table public.iq_reports (
  report_date date primary key,
  body jsonb not null
);
create table public.iq_research (
  owner uuid not null references auth.users on delete cascade default auth.uid(),
  kind text not null check (kind in ('notes', 'watch', 'rule', 'filter', 'thumbnail', 'settings', 'notice', 'classification')),
  item_key text not null check (length(item_key) between 1 and 160),
  body jsonb not null check (octet_length(body::text) <= 100000),
  updated_at timestamptz not null default now(),
  primary key (owner, kind, item_key)
);
alter table public.iq_research enable row level security;
create policy own_research on public.iq_research for all to authenticated
  using ((select auth.uid()) = owner) with check ((select auth.uid()) = owner);
grant select, insert, update, delete on public.iq_research to authenticated;

do $$
declare tab text;
begin
  foreach tab in array array['iq_islands','iq_daily','iq_hourly','iq_thumbnails','iq_ecosystem','iq_collection_runs','iq_collection_state','iq_reports'] loop
    execute format('alter table public.%I enable row level security', tab);
    execute format('revoke all on public.%I from anon, authenticated', tab);
    execute format('grant select, insert, update, delete on public.%I to service_role', tab);
  end loop;
end $$;
grant usage, select on sequence public.iq_collection_runs_id_seq to service_role;

create function public.iq_claim_collection() returns boolean
language sql set search_path = '' as $$
  with claim as (
    update public.iq_collection_state set lease_until = now() + interval '3 minutes'
    where singleton and lease_until < now() returning 1
  ) select exists(select 1 from claim);
$$;
revoke all on function public.iq_claim_collection() from public;
grant execute on function public.iq_claim_collection() to service_role;

create function public.iq_record_island(record jsonb) returns void
language plpgsql set search_path = '' as $$
declare
  item jsonb := record->'island';
  island_code text := item->>'code';
  report_time timestamptz := (record->>'at')::timestamptz;
  artwork text := item->>'image';
  previous_image text;
begin
  insert into public.iq_islands (code, metadata, published_at, updated_at, collected_at, error)
  values (island_code, item, (item->>'publishedAt')::timestamptz, (item->>'updatedAt')::timestamptz, report_time, record->>'error')
  on conflict (code) do update set
    metadata = iq_islands.metadata || jsonb_strip_nulls(excluded.metadata),
    published_at = coalesce(iq_islands.published_at, excluded.published_at),
    updated_at = greatest(iq_islands.updated_at, excluded.updated_at),
    collected_at = excluded.collected_at,
    error = excluded.error
  where iq_islands.collected_at <= excluded.collected_at;

  insert into public.iq_daily (code, bucket, metrics)
    select island_code, (value->>'date')::date, value
    from jsonb_array_elements(record->'daily')
    on conflict (code, bucket) do update set metrics = iq_daily.metrics || jsonb_strip_nulls(excluded.metrics);

  insert into public.iq_hourly (code, bucket, ccu)
    select island_code, (value->>'timestamp')::timestamptz, (value->>'value')::int
    from jsonb_array_elements(record->'hourly')
    where value->>'value' is not null
    on conflict (code, bucket) do update set ccu = excluded.ccu;

  select image into previous_image from public.iq_thumbnails where code = island_code order by observed_at desc limit 1;
  if artwork is not null and artwork is distinct from previous_image then
    insert into public.iq_thumbnails values (island_code, report_time, artwork) on conflict do nothing;
  end if;
end;
$$;
revoke all on function public.iq_record_island(jsonb) from public;
grant execute on function public.iq_record_island(jsonb) to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('iq-research', 'iq-research', false, 5242880, array['image/jpeg','image/png','image/webp']) on conflict (id) do nothing;
create policy iq_owned_screenshots on storage.objects for all to authenticated
  using (bucket_id = 'iq-research' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'iq-research' and (storage.foldername(name))[1] = (select auth.uid())::text);
