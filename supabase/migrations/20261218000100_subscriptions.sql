-- Pro subscriptions. Clients may read their own plan but only the billing
-- Edge Function (service_role) can grant, renew or end it.
begin;

create table public.subscriptions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan text not null default 'pro' check (plan = 'pro'),
  status text not null check (status in ('active','past_due','canceled')),
  current_period_end timestamptz not null,
  cancel_at_period_end boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.subscriptions enable row level security;
revoke all on public.subscriptions from public, anon, authenticated;
grant select on public.subscriptions to authenticated;
grant select, insert, update, delete on public.subscriptions to service_role;
create policy own_subscription_read on public.subscriptions
  for select to authenticated using ((select auth.uid()) = user_id);

-- Card billing keys never leave the server.
create table public.billing_customers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  customer_key uuid not null unique default gen_random_uuid(),
  billing_key text,
  card_label text,
  created_at timestamptz not null default now()
);
alter table public.billing_customers enable row level security;
revoke all on public.billing_customers from public, anon, authenticated;
grant select, insert, update, delete on public.billing_customers to service_role;

-- Payment ledger. Rows outlive the account (user_id is cleared) because
-- transaction records must be kept after withdrawal.
create table public.billing_payments (
  order_id text primary key check (order_id ~ '^[A-Za-z0-9_=.-]{6,64}$'),
  user_id uuid references auth.users(id) on delete set null,
  period_end timestamptz not null,
  amount integer not null check (amount > 0),
  status text not null default 'pending' check (status in ('pending','done','failed')),
  payment_key text,
  failure text,
  created_at timestamptz not null default now()
);
create index billing_payments_user on public.billing_payments(user_id, created_at desc);
alter table public.billing_payments enable row level security;
revoke all on public.billing_payments from public, anon, authenticated;
grant select(order_id, period_end, amount, status, created_at)
  on public.billing_payments to authenticated;
grant select, insert, update, delete on public.billing_payments to service_role;
create policy own_payment_read on public.billing_payments
  for select to authenticated using ((select auth.uid()) = user_id);

-- Server-side entitlement check for RLS policies and RPC: true while the
-- caller has paid through now (past_due keeps a 3 day grace period).
create function public.has_pro() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.subscriptions s
    where s.user_id = (select auth.uid())
      and s.status <> 'canceled'
      and now() < s.current_period_end
        + case when s.status = 'past_due' then interval '3 days' else interval '0' end
  );
$$;
revoke all on function public.has_pro() from public, anon;
grant execute on function public.has_pro() to authenticated, service_role;

commit;
