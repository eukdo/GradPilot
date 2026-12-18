-- Monthly auto-billing is replaced by one-time passes: 학기 이용권 (6 months)
-- and 평생 이용권 (no end). Existing monthly members keep Pro until their paid
-- period ends and are never charged again.
begin;

-- Entitlements. plan 'pro' is the legacy monthly plan.
alter table public.subscriptions drop constraint subscriptions_plan_check;
alter table public.subscriptions alter column plan drop default;
alter table public.subscriptions alter column current_period_end drop not null;
alter table public.subscriptions
  add constraint subscriptions_plan_check
    check (plan in ('pro','semester','lifetime')),
  add constraint subscriptions_lifetime_end
    check ((plan = 'lifetime') = (current_period_end is null));
update public.subscriptions set cancel_at_period_end = true, updated_at = now()
  where plan = 'pro' and not cancel_at_period_end;

-- No more stored card keys or recurring-payment consent.
alter table public.billing_customers
  drop column billing_key,
  drop column card_label,
  drop column consented_at,
  drop column consented_amount;

-- Each payment records which pass it bought and when the buyer agreed to the
-- terms and the withdrawal limits shown at checkout.
alter table public.billing_payments drop constraint billing_payments_status_check;
alter table public.billing_payments
  add column plan text not null default 'pro'
    check (plan in ('pro','semester','lifetime')),
  add column agreed_at timestamptz,
  add constraint billing_payments_status_check
    check (status in ('pending','processing','done','failed'));
alter table public.billing_payments alter column plan drop default;
alter table public.billing_payments alter column period_end drop not null;
grant select(plan) on public.billing_payments to authenticated;

create or replace function public.has_pro() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.subscriptions s
    where s.user_id = (select auth.uid())
      and s.status <> 'canceled'
      and (s.plan = 'lifetime' or now() < s.current_period_end
        + case when s.status = 'past_due' then interval '3 days' else interval '0' end)
  );
$$;

-- The renewal job is gone; payment records are still purged daily, in SQL.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job
      where jobname in ('gradpilot-billing-renew', 'makhakgi-billing-purge');
    perform cron.schedule('makhakgi-billing-purge', '0 18 * * *',
      'select public.purge_billing_records()');
  end if;
  if exists (select 1 from pg_extension where extname = 'supabase_vault') then
    delete from vault.secrets where name = 'billing_cron_secret';
  end if;
end $$;

commit;
