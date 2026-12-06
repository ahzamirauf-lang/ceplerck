-- GEPRRREK: rename the visible brand word in stored data and messages.
-- Code names (ceplerck_* functions, ceplerck-assets bucket) stay the same.

update public.products set
  name = replace(name, 'CEPLERK', 'GEPRRREK'),
  description = replace(description, 'CEPLERK', 'GEPRRREK');

update public.order_sessions set pickup_notes = replace(pickup_notes, 'CEPLERK', 'GEPRRREK');
update public.payment_config set payment_instructions = replace(payment_instructions, 'CEPLERK', 'GEPRRREK');
update public.app_settings set setting_value = replace(setting_value, 'CEPLERK', 'GEPRRREK');
update public.admin_users set name = replace(name, 'CEPLERK', 'GEPRRREK');

alter table public.order_sessions alter column pickup_notes set default '';

do $$
declare
  r record;
  def text;
begin
  for r in
    select p.oid
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'ceplerck%'
  loop
    def := pg_get_functiondef(r.oid);
    if position('CEPLERK' in def) > 0 then
      execute replace(def, 'CEPLERK', 'GEPRRREK');
    end if;
  end loop;
end
$$;
