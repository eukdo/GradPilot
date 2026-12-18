-- Our own course reviews: a 1–5 rating plus two tags, 꿀강 (easy to do well)
-- and 명강 (well taught). One review per account and course, only for a
-- course in the account's completed courses. Nobody reads another person's
-- review; everyone reads the per-course totals.
begin;

create table public.course_reviews (
  user_id uuid not null references auth.users(id) on delete cascade,
  course_code text not null check (course_code ~ '^[A-Z]{2,5}[0-9]{4}$'),
  rating smallint not null check (rating between 1 and 5),
  easy boolean not null default false,
  great boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, course_code)
);
create index course_reviews_code on public.course_reviews (course_code);

alter table public.course_reviews enable row level security;
revoke all on public.course_reviews from public, anon, authenticated;
grant select on public.course_reviews to authenticated;
create policy own_review_read on public.course_reviews
  for select to authenticated using ((select auth.uid()) = user_id);

-- Writes go through these functions so the completed-course check cannot be
-- skipped.
create function public.save_course_review(
  code text, rating smallint, easy boolean, great boolean
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then
    raise exception 'sign in required' using errcode = '28000';
  end if;
  if code is null or code !~ '^[A-Z]{2,5}[0-9]{4}$' then
    raise exception 'invalid course code' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.workspaces w,
      jsonb_array_elements(w.payload->'courses') c
    where w.user_id = me
      and regexp_replace(upper(btrim(c->>'code')),
        '^([A-Z]{2,5})\s*[- ]?\s*([0-9]{4})([-.][0-9]{1,3}){0,2}$', '\1\2') = code
  ) then
    raise exception 'course not completed' using errcode = '42501';
  end if;
  insert into public.course_reviews as r (user_id, course_code, rating, easy, great)
    values (me, code, rating, coalesce(easy, false), coalesce(great, false))
    on conflict (user_id, course_code) do update
      set rating = excluded.rating, easy = excluded.easy,
          great = excluded.great, updated_at = now();
end;
$$;

create function public.delete_course_review(code text) returns void
language sql security definer set search_path = '' as $$
  delete from public.course_reviews
    where user_id = (select auth.uid()) and course_code = code;
$$;

-- Totals for up to 500 courses at a time; open to guests too.
create function public.course_review_summaries(codes text[])
returns table (course_code text, reviews int, rating numeric, easy int, great int)
language sql stable security definer set search_path = '' as $$
  select r.course_code, count(*)::int, round(avg(r.rating), 2),
    (count(*) filter (where r.easy))::int,
    (count(*) filter (where r.great))::int
  from public.course_reviews r
  where r.course_code = any (codes[1:500])
  group by r.course_code;
$$;

revoke all on function public.save_course_review(text, smallint, boolean, boolean),
  public.delete_course_review(text),
  public.course_review_summaries(text[]) from public, anon, authenticated;
grant execute on function public.save_course_review(text, smallint, boolean, boolean),
  public.delete_course_review(text) to authenticated;
grant execute on function public.course_review_summaries(text[]) to anon, authenticated;

commit;
