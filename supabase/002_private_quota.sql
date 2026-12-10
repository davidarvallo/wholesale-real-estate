begin;
create schema wholesale_private;
revoke all on schema wholesale_private from public, anon, authenticated;
grant usage on schema wholesale_private to authenticated;
alter function public.reserve_provider_request(integer) set schema wholesale_private;
create or replace function wholesale_private.reserve_provider_request(request_cap integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare current_user_id uuid := auth.uid();
begin
 if current_user_id is null or request_cap is null or request_cap not between 1 and 1000 then return false; end if;
 insert into public.api_usage(owner_id,month,requests)
 values(current_user_id,to_char(now() at time zone 'UTC','YYYY-MM'),1)
 on conflict(owner_id,month) do update set requests=public.api_usage.requests+1
 where public.api_usage.requests<request_cap;
 return found;
end;
$$;
revoke all on function wholesale_private.reserve_provider_request(integer) from public,anon;
grant execute on function wholesale_private.reserve_provider_request(integer) to authenticated;
create function public.reserve_provider_request(request_cap integer)
returns boolean language sql security invoker set search_path = '' as $$
 select wholesale_private.reserve_provider_request(request_cap);
$$;
revoke all on function public.reserve_provider_request(integer) from public,anon;
grant execute on function public.reserve_provider_request(integer) to authenticated;
commit;
