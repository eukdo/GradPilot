-- Recurring-payment consent and payment records kept after withdrawal.
begin;

-- Explicit consent to the recurring amount (전자상거래법 제13조). A price change
-- needs fresh consent: renewals only charge the consented amount.
alter table public.billing_customers
  add column account_id text,
  add column consented_at timestamptz,
  add column consented_amount integer check (consented_amount > 0);

-- Payment records stay 5 years after payment, even after withdrawal (user_id is
-- cleared by the FK; account_id keeps whose payment it was). Server-only:
-- authenticated users still read only order_id, period_end, amount, status,
-- created_at of their own rows.
alter table public.billing_payments
  add column account_id text,
  add column retain_until timestamptz not null default (now() + interval '5 years');
create index billing_payments_retain on public.billing_payments(retain_until);

create function public.purge_billing_records() returns integer
language sql security definer set search_path = '' as $$
  with gone as (
    delete from public.billing_payments where retain_until < now() returning 1
  )
  select count(*)::int from gone;
$$;
revoke all on function public.purge_billing_records() from public, anon, authenticated;
grant execute on function public.purge_billing_records() to service_role;

commit;
