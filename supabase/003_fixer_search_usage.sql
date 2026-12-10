create table public.fixer_search_usage (
 owner_id uuid not null references auth.users(id) on delete cascade,
 month date not null,
 requests integer not null check (requests between 1 and 30),
 primary key (owner_id, month)
);
alter table public.fixer_search_usage enable row level security;
revoke all on public.fixer_search_usage from public, anon, authenticated;

create function public.reserve_fixer_search()
returns boolean language plpgsql security definer set search_path = '' as $$
declare
 owner uuid := auth.uid();
begin
 if owner is null then return false; end if;
 insert into public.fixer_search_usage(owner_id,month,requests)
 values(owner,date_trunc('month',now() at time zone 'UTC')::date,1)
 on conflict(owner_id,month) do update set requests=public.fixer_search_usage.requests+1
 where public.fixer_search_usage.requests<30;
 return found;
end;
$$;
revoke all on function public.reserve_fixer_search() from public, anon, authenticated;
grant execute on function public.reserve_fixer_search() to authenticated;
