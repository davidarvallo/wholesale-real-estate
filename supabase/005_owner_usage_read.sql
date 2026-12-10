grant select on public.api_usage to authenticated;
grant select on public.fixer_search_usage to authenticated;

create policy api_usage_owner_read on public.api_usage for select to authenticated
 using (owner_id=(select auth.uid()));
create policy fixer_usage_owner_read on public.fixer_search_usage for select to authenticated
 using (owner_id=(select auth.uid()));
