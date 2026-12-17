begin;
create table public.registration_limits (
  slot bigint not null,
  bucket text not null,
  attempts int not null,
  primary key (slot,bucket)
);
alter table public.registration_limits enable row level security;
revoke all on public.registration_limits from public, anon, authenticated;
grant select,insert,update,delete on public.registration_limits to service_role;
create function public.allow_registration(client text) returns boolean
language plpgsql set search_path = '' as $$
declare
  tick bigint := floor(extract(epoch from now()) / 900);
  n int;
begin
  delete from public.registration_limits where slot < tick-1;
  insert into public.registration_limits values(tick,client,1)
    on conflict(slot,bucket) do update set attempts=public.registration_limits.attempts+1
    returning attempts into n;
  if n>10 then return false; end if;
  insert into public.registration_limits values(tick,'global',1)
    on conflict(slot,bucket) do update set attempts=public.registration_limits.attempts+1
    returning attempts into n;
  return n<=150;
end;
$$;
revoke all on function public.allow_registration(text) from public, anon, authenticated;
grant execute on function public.allow_registration(text) to service_role;
commit;
