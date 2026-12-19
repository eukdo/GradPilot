-- 막학기 is free and nonprofit: passes, the review trial and Pro checks are
-- gone. Payment records (billing_payments) stay until retain_until (5 years
-- after payment) and the daily makhakgi-billing-purge job still deletes them.
begin;

drop function if exists public.claim_review_trial();
drop function if exists public.review_trial_courses(uuid);
drop function if exists public.has_pro();
drop table if exists public.review_rewards;
drop table if exists public.subscriptions;
drop table if exists public.billing_customers;

-- Members no longer read their payment rows from the app; server only.
revoke all on public.billing_payments from authenticated;
drop policy if exists own_payment_read on public.billing_payments;

commit;
