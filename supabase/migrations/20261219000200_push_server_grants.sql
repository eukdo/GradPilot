-- The daily push job uses the server key: it reads every owner device and
-- deletes the ones the push service reports as gone.
grant select, delete on public.push_subscriptions to service_role;
