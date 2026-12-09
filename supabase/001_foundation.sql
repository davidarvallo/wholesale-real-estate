-- Run against a dedicated project. No existing tables are modified.
begin;
create table public.properties (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 address text not null check (length(address) between 8 and 500),
 address_key text not null,
 data jsonb not null,
 revision integer not null default 1 check (revision > 0),
 updated_at bigint not null default (extract(epoch from clock_timestamp())*1000)::bigint,
 unique(owner_id,address_key)
);
alter table public.properties enable row level security;
revoke all on public.properties from anon,authenticated;
grant select,insert,update on public.properties to authenticated;
create policy property_owner on public.properties for all to authenticated
 using (owner_id=(select auth.uid())) with check (owner_id=(select auth.uid()));
create index properties_owner_updated on public.properties(owner_id,updated_at desc);
create table public.api_usage (
 owner_id uuid not null references auth.users(id) on delete cascade,
 month text not null,
 requests integer not null check(requests>0),
 primary key(owner_id,month)
);
alter table public.api_usage enable row level security;
revoke all on public.api_usage from anon,authenticated;
create function public.reserve_provider_request(request_cap integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare current_user_id uuid := auth.uid();
begin
 if current_user_id is null or request_cap not between 1 and 1000 then return false; end if;
 insert into public.api_usage(owner_id,month,requests)
 values(current_user_id,to_char(now() at time zone 'UTC','YYYY-MM'),1)
 on conflict(owner_id,month) do update set requests=public.api_usage.requests+1
 where public.api_usage.requests<request_cap;
 return found;
end;
$$;
revoke all on function public.reserve_provider_request(integer) from public,anon;
grant execute on function public.reserve_provider_request(integer) to authenticated;
commit;
