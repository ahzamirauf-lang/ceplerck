-- CEPLERK: make pgcrypto reachable from the SECURITY DEFINER functions.
--
-- On hosted Supabase, pgcrypto installs into the `extensions` schema, not
-- `public`. The ceplerck_* functions pin `search_path = public`, so a call to
-- gen_random_bytes() failed with "function gen_random_bytes(integer) does not
-- exist" when a customer placed an order. Adding `extensions` to each
-- function's search_path fixes it without weakening the pinned path.

do $$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure as f
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname like 'ceplerck%'
  loop
    execute format('alter function %s set search_path = public, extensions', r.f);
  end loop;
end
$$;
