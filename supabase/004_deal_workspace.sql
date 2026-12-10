create table public.deal_workspace (
 owner_id uuid primary key references auth.users(id) on delete cascade,
 revision integer not null default 1 check (revision > 0),
 data jsonb not null check (jsonb_typeof(data) = 'object')
);
alter table public.deal_workspace enable row level security;
revoke all on public.deal_workspace from public, anon, authenticated;
grant select, insert, update on public.deal_workspace to authenticated;
create policy deal_workspace_owner on public.deal_workspace for all to authenticated
 using (owner_id=(select auth.uid())) with check (owner_id=(select auth.uid()));
