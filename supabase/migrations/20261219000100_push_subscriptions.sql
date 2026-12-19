-- Web Push subscriptions (iPhone home-screen app, browsers). One row per
-- device; the owner manages their own rows, the daily job reads them with
-- the server key.
create table public.push_subscriptions (
  endpoint text primary key check (endpoint ~ '^https://' and length(endpoint) <= 1000),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  p256dh text not null check (length(p256dh) <= 200),
  auth text not null check (length(auth) <= 100),
  device text check (length(device) <= 80),
  created_at timestamptz not null default now()
);
create index push_subscriptions_user on public.push_subscriptions(user_id);

alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from public, anon, authenticated;
grant select, insert(endpoint, user_id, p256dh, auth, device), update(p256dh, auth, device), delete
  on public.push_subscriptions to authenticated;

create policy own_push_read on public.push_subscriptions
  for select to authenticated using ((select auth.uid()) = user_id);
create policy own_push_create on public.push_subscriptions
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy own_push_edit on public.push_subscriptions
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy own_push_remove on public.push_subscriptions
  for delete to authenticated using ((select auth.uid()) = user_id);
