-- One atomic snapshot per account. Clients compare revisions before each update.
create table public.workspaces (
  user_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null check (
    jsonb_typeof(payload) = 'object'
    and payload ?& array['profile','courses','plans','active','target']
    and octet_length(payload::text) <= 4194304
  ),
  revision bigint not null default 1 check (revision > 0)
);

alter table public.workspaces enable row level security;
revoke all on public.workspaces from public, anon, authenticated;
grant select, insert(user_id, payload), update(payload) on public.workspaces to authenticated;

create policy own_workspace_read on public.workspaces
  for select to authenticated using ((select auth.uid()) = user_id);
create policy own_workspace_create on public.workspaces
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy own_workspace_edit on public.workspaces
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create function public.bump_workspace_revision() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.revision := old.revision + 1;
  return new;
end;
$$;
revoke all on function public.bump_workspace_revision() from public, anon, authenticated;
create trigger bump_workspace_revision before update on public.workspaces
  for each row execute function public.bump_workspace_revision();
