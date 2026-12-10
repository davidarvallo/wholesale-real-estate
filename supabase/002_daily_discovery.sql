create table public.discovery_runs (
 owner_id uuid not null references auth.users(id) on delete cascade,
 scan_day date not null default ((now() at time zone 'UTC')::date),
 result jsonb,
 primary key (owner_id, scan_day)
);
alter table public.discovery_runs enable row level security;
revoke all on public.discovery_runs from public, anon, authenticated;
grant select, update(result) on public.discovery_runs to authenticated;
create policy discovery_read on public.discovery_runs for select to authenticated using (owner_id = (select auth.uid()));
create policy discovery_write on public.discovery_runs for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create function public.claim_daily_discovery(request_cap integer)
returns text language plpgsql security definer set search_path = '' as $$
declare
 owner uuid := auth.uid();
 today date := (now() at time zone 'UTC')::date;
begin
 if owner is null or request_cap is null or request_cap not between 1 and 1000 then return 'unavailable'; end if;
 insert into public.discovery_runs(owner_id, scan_day) values(owner, today) on conflict do nothing;
 if not found then return 'already_started'; end if;
 -- Reserve half the configured allowance for manual research and other shared requests.
 if not public.reserve_provider_request(request_cap / 2) then
   update public.discovery_runs set result = '{"status":"budget_reserved"}' where owner_id=owner and scan_day=today;
   return 'budget_reserved';
 end if;
 return 'claimed';
end;
$$;
revoke all on function public.claim_daily_discovery(integer) from public, anon, authenticated;
grant execute on function public.claim_daily_discovery(integer) to authenticated;
