-- Pro 7일 체험권 for reviewing every course of the two most recent regular
-- semesters (1학기/2학기) in the member's saved courses. Once per account.
-- A running semester or legacy pass is extended by 7 days instead; lifetime
-- members cannot claim it (and keep the chance).
begin;

alter table public.subscriptions drop constraint subscriptions_plan_check;
alter table public.subscriptions
  add constraint subscriptions_plan_check
    check (plan in ('pro','semester','lifetime','trial'));

create table public.review_rewards (
  user_id uuid primary key references auth.users(id) on delete cascade,
  courses int not null check (courses > 0),
  period_end timestamptz not null,
  granted_at timestamptz not null default now()
);
alter table public.review_rewards enable row level security;
revoke all on public.review_rewards from public, anon, authenticated;
grant select on public.review_rewards to authenticated;
create policy own_reward_read on public.review_rewards
  for select to authenticated using ((select auth.uid()) = user_id);

-- Codes of the two most recent regular semesters, normalized like the app's
-- normalCode(). Empty when the member has no saved courses.
create function public.review_trial_courses(me uuid) returns text[]
language sql stable security definer set search_path = '' as $$
  with c as (
    select
      regexp_replace(upper(btrim(x->>'code')),
        '^([A-Z]{2,5})\s*[- ]?\s*([0-9]{4})([-.][0-9]{1,3}){0,2}$', '\1\2') as code,
      (x->>'year')::int as y,
      x->>'term' as t
    from public.workspaces w, jsonb_array_elements(w.payload->'courses') x
    where w.user_id = me and x->>'term' in ('1학기','2학기')
      and x->>'year' ~ '^[0-9]{4}$'
  ), recent as (
    select distinct y, t from c order by y desc, t desc limit 2
  )
  select coalesce(array_agg(distinct c.code order by c.code), '{}')
  from c join recent using (y, t)
  where c.code ~ '^[A-Z]{2,5}[0-9]{4}$';
$$;

create function public.claim_review_trial() returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  needed text[];
  missing int;
  sub public.subscriptions%rowtype;
  running boolean;
  ends timestamptz;
begin
  if me is null then
    raise exception 'sign in required' using errcode = '28000';
  end if;
  -- One claim at a time per account.
  perform pg_advisory_xact_lock(hashtext('review_trial:' || me::text));
  if exists (select 1 from public.review_rewards where user_id = me) then
    raise exception 'already claimed' using errcode = 'P0001', hint = 'CLAIMED';
  end if;
  needed := public.review_trial_courses(me);
  if cardinality(needed) < 3 then
    raise exception 'too few courses' using errcode = 'P0001', hint = 'FEW';
  end if;
  select count(*) into missing from unnest(needed) n(code)
    where not exists (select 1 from public.course_reviews r
      where r.user_id = me and r.course_code = n.code);
  if missing > 0 then
    raise exception 'reviews missing' using errcode = 'P0001', hint = 'MISSING';
  end if;

  select * into sub from public.subscriptions where user_id = me for update;
  running := found and sub.status <> 'canceled'
    and (sub.plan = 'lifetime' or sub.current_period_end > now());
  if running and sub.plan = 'lifetime' then
    raise exception 'lifetime' using errcode = 'P0001', hint = 'LIFETIME';
  end if;
  if running then
    ends := sub.current_period_end + interval '7 days';
    update public.subscriptions
      set current_period_end = ends, updated_at = now()
      where user_id = me;
  else
    ends := now() + interval '7 days';
    insert into public.subscriptions as s
        (user_id, plan, status, current_period_end, cancel_at_period_end)
      values (me, 'trial', 'active', ends, false)
      on conflict (user_id) do update
        set plan = 'trial', status = 'active', current_period_end = ends,
            cancel_at_period_end = false, updated_at = now();
  end if;
  insert into public.review_rewards (user_id, courses, period_end)
    values (me, cardinality(needed), ends);
  return ends;
end;
$$;

revoke all on function public.review_trial_courses(uuid),
  public.claim_review_trial() from public, anon, authenticated;
grant execute on function public.claim_review_trial() to authenticated;

commit;
