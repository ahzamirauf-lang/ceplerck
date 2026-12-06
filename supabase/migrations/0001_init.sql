-- CEPLERK initial schema for Supabase / PostgreSQL
-- Run with: supabase db push   (or paste into the SQL editor)

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table if not exists public.admin_users (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id) on delete set null,
  email text not null unique,
  name text not null,
  role text not null default 'admin' check (role in ('owner','admin','staff')),
  password_hash text,
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null default '',
  price integer not null check (price >= 0),
  image_url text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.order_sessions (
  id uuid primary key default gen_random_uuid(),
  session_date date not null,
  max_quantity integer not null check (max_quantity > 0),
  reserved_quantity integer not null default 0 check (reserved_quantity >= 0),
  is_open boolean not null default true,
  manual_closed boolean not null default false,
  closed_reason text,
  pickup_start time not null,
  pickup_end time not null,
  pickup_location text not null,
  pickup_floor text not null default '',
  pickup_notes text not null default '',
  min_quantity integer not null default 1 check (min_quantity >= 1),
  auto_close_on_full boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint pickup_time_range check (pickup_end > pickup_start),
  constraint min_quantity_lte_max check (min_quantity <= max_quantity)
);

create table if not exists public.order_counters (
  year integer primary key,
  last_value integer not null default 0
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  session_id uuid not null references public.order_sessions(id),
  customer_name text not null check (char_length(customer_name) >= 2),
  major text not null,
  whatsapp_number text not null,
  quantity integer not null check (quantity > 0),
  notes text not null default '',
  unit_price_snapshot integer not null check (unit_price_snapshot >= 0),
  total_price integer not null check (total_price >= 0),
  payment_status text not null default 'UNPAID'
    check (payment_status in ('UNPAID','PROOF_SUBMITTED','UNDER_REVIEW','PAID','REJECTED','EXPIRED','REFUNDED')),
  order_status text not null default 'AWAITING_PAYMENT'
    check (order_status in ('AWAITING_PAYMENT','PAYMENT_VERIFICATION','PAYMENT_CONFIRMED','PREPARING','READY_FOR_PICKUP','COMPLETED','CANCELLED')),
  reservation_expires_at timestamptz not null,
  tracking_token text not null,
  qris_image_url_snapshot text not null default '',
  payment_instructions_snapshot text not null default '',
  idempotency_key text unique,
  paid_at timestamptz,
  cancelled_at timestamptz,
  cancellation_reason text,
  last_followup_at timestamptz,
  followup_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint total_matches_quantity check (total_price = unit_price_snapshot * quantity)
);

create index if not exists idx_orders_session on public.orders(session_id);
create index if not exists idx_orders_phone on public.orders(whatsapp_number);
create index if not exists idx_orders_status on public.orders(order_status, payment_status);
create index if not exists idx_orders_created on public.orders(created_at desc);
create index if not exists idx_orders_reservation on public.orders(reservation_expires_at);

create table if not exists public.payment_proofs (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  file_url text not null,
  uploaded_at timestamptz not null default now(),
  verification_status text not null default 'PENDING'
    check (verification_status in ('PENDING','APPROVED','REJECTED')),
  rejection_reason text,
  verified_by uuid references public.admin_users(id),
  verified_at timestamptz
);
create index if not exists idx_proofs_order on public.payment_proofs(order_id);

create table if not exists public.payment_config (
  id text primary key default 'default',
  qris_image_url text not null default '',
  payment_instructions text not null default '',
  updated_at timestamptz not null default now(),
  updated_by uuid references public.admin_users(id)
);

create table if not exists public.app_settings (
  setting_key text primary key,
  setting_value text not null default '',
  updated_at timestamptz not null default now(),
  updated_by uuid references public.admin_users(id)
);

create table if not exists public.whatsapp_messages (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete set null,
  phone_number text not null,
  message_type text not null,
  direction text not null check (direction in ('INBOUND','OUTBOUND')),
  message_id text,
  delivery_status text not null default 'queued',
  body text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists idx_wa_messages_created on public.whatsapp_messages(created_at desc);
create index if not exists idx_wa_message_id on public.whatsapp_messages(message_id);

create table if not exists public.whatsapp_sessions (
  phone_number text primary key,
  state text not null default 'IDLE',
  context jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.webhook_events (
  id text primary key,
  created_at timestamptz not null default now()
);

create table if not exists public.admin_activity_logs (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid,
  actor_label text not null default 'system',
  action text not null,
  description text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists idx_activity_created on public.admin_activity_logs(created_at desc);

-- ---------------------------------------------------------------------------
-- Seed
-- ---------------------------------------------------------------------------
insert into public.products (name, description, price, image_url, is_active)
select 'Ayam Geprek + Nasi',
       'Ayam crispy yang digeprek dengan sambal bawang pedas nampol, disajikan bersama nasi hangat, lalapan, dan kerupuk. Dibuat fresh setiap pagi oleh dapur CEPLERK.',
       15000, '/brand/product-placeholder.svg', true
where not exists (select 1 from public.products);

insert into public.order_sessions
  (session_date, max_quantity, pickup_start, pickup_end, pickup_location, pickup_floor, pickup_notes, min_quantity, auto_close_on_full)
select (current_date + interval '1 day')::date, 50, '09:00', '09:30', 'BINUS University Bandung', 'Lantai 5',
       'Temui tim CEPLERK di area lobi lantai 5. Tunjukkan nomor pesanan dan bukti pembayaran.', 1, true
where not exists (select 1 from public.order_sessions);

insert into public.payment_config (id, qris_image_url, payment_instructions)
values ('default', '',
  E'1. Buka aplikasi e-wallet atau m-banking yang mendukung QRIS.\n2. Scan gambar QRIS di halaman pembayaran.\n3. Masukkan nominal pembayaran sesuai total pesanan (QRIS statis tidak mengisi nominal otomatis).\n4. Simpan bukti pembayaran lalu unggah melalui tombol Upload Bukti Pembayaran.\n5. Pembayaran diverifikasi manual oleh admin CEPLERK.')
on conflict (id) do nothing;

insert into public.app_settings (setting_key, setting_value) values
  ('owner_whatsapp_numbers', '6281234567890'),
  ('reservation_minutes', '60'),
  ('payment_followup_minutes', '30'),
  ('auto_close_on_full', 'true'),
  ('default_min_quantity', '1'),
  ('whatsapp_enabled', 'true'),
  ('max_proof_size_mb', '5'),
  ('order_prefix', 'CLP')
on conflict (setting_key) do nothing;

insert into public.app_settings (setting_key, setting_value)
select 'active_session_id', id::text from public.order_sessions order by session_date asc limit 1
on conflict (setting_key) do nothing;

-- Replace owner@ceplerck.id with the email of the Supabase Auth user you create.
insert into public.admin_users (email, name, role)
select 'owner@ceplerck.id', 'Owner CEPLERK', 'owner'
where not exists (select 1 from public.admin_users);

-- ---------------------------------------------------------------------------
-- Helper functions
-- ---------------------------------------------------------------------------
create or replace function public.ceplerck_is_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.admin_users where auth_user_id = auth.uid());
$$;

create or replace function public.ceplerck_is_owner()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.admin_users where auth_user_id = auth.uid() and role = 'owner');
$$;

create or replace function public.ceplerck_get_setting(p_key text, p_default text default '')
returns text
language sql stable security definer set search_path = public
as $$
  select coalesce((select setting_value from public.app_settings where setting_key = p_key), p_default);
$$;

create or replace function public.ceplerck_sync_session(p_session_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_reserved integer;
  v_session public.order_sessions;
begin
  select * into v_session from public.order_sessions where id = p_session_id for update;
  if not found then return; end if;

  select coalesce(sum(o.quantity), 0)::int into v_reserved
  from public.orders o
  where o.session_id = p_session_id
    and o.order_status <> 'CANCELLED'
    and o.payment_status <> 'EXPIRED';

  update public.order_sessions s
  set reserved_quantity = v_reserved,
      is_open = case
        when s.manual_closed then false
        when s.auto_close_on_full and v_reserved >= s.max_quantity then false
        when s.closed_reason = 'QUOTA_FULL' and v_reserved < s.max_quantity then true
        else s.is_open end,
      closed_reason = case
        when s.manual_closed then coalesce(s.closed_reason, 'MANUAL')
        when s.auto_close_on_full and v_reserved >= s.max_quantity then 'QUOTA_FULL'
        when s.closed_reason = 'QUOTA_FULL' and v_reserved < s.max_quantity then null
        else s.closed_reason end,
      updated_at = now()
  where s.id = p_session_id;
end;
$$;

create or replace function public.ceplerck_on_order_change()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  perform public.ceplerck_sync_session(coalesce(new.session_id, old.session_id));
  return null;
end;
$$;

drop trigger if exists trg_orders_sync_insert on public.orders;
create trigger trg_orders_sync_insert
after insert or delete on public.orders
for each row execute function public.ceplerck_on_order_change();

drop trigger if exists trg_orders_sync_update on public.orders;
create trigger trg_orders_sync_update
after update of quantity, order_status, payment_status, session_id on public.orders
for each row execute function public.ceplerck_on_order_change();

-- ---------------------------------------------------------------------------
-- Read models
-- ---------------------------------------------------------------------------
create or replace function public.ceplerck_public_stats(p_session_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  s public.order_sessions;
  v_reserved integer;
  v_orders integer;
  v_remaining integer;
  v_open boolean;
  v_reason text;
begin
  select * into s from public.order_sessions where id = p_session_id;
  if not found then
    return jsonb_build_object('orders_received', 0, 'packages_reserved', 0, 'remaining', 0,
      'max_quantity', 0, 'is_open', false, 'closed_reason', 'NO_SESSION');
  end if;

  select coalesce(sum(o.quantity), 0)::int into v_reserved
  from public.orders o
  where o.session_id = s.id and o.order_status <> 'CANCELLED' and o.payment_status <> 'EXPIRED';

  select count(*)::int into v_orders from public.orders o
  where o.session_id = s.id and o.order_status <> 'CANCELLED';

  v_remaining := greatest(0, s.max_quantity - v_reserved);
  v_open := s.is_open and not s.manual_closed and v_remaining >= s.min_quantity and s.session_date >= current_date;
  v_reason := case
    when s.manual_closed then 'MANUAL'
    when s.session_date < current_date then 'NO_SESSION'
    when v_remaining < s.min_quantity then 'QUOTA_FULL'
    when not s.is_open then coalesce(s.closed_reason, 'CLOSED')
    else null end;

  return jsonb_build_object(
    'orders_received', v_orders,
    'packages_reserved', v_reserved,
    'remaining', v_remaining,
    'max_quantity', s.max_quantity,
    'is_open', v_open,
    'closed_reason', v_reason
  );
end;
$$;

create or replace function public.ceplerck_dashboard_stats(p_session_id uuid default null)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  v_total_orders integer;
  v_total_packages integer;
  v_paid_revenue bigint;
  v_pending integer;
  v_confirmed integer;
  v_cancelled integer;
  v_awaiting integer;
  v_session public.order_sessions;
  v_remaining integer;
begin
  select
    count(*)::int,
    coalesce(sum(case when o.order_status <> 'CANCELLED' then o.quantity else 0 end), 0)::int,
    coalesce(sum(case when o.payment_status = 'PAID' then o.total_price else 0 end), 0)::bigint,
    coalesce(sum(case when o.payment_status in ('UNPAID','PROOF_SUBMITTED','UNDER_REVIEW','REJECTED') and o.order_status <> 'CANCELLED' then 1 else 0 end), 0)::int,
    coalesce(sum(case when o.payment_status = 'PAID' then 1 else 0 end), 0)::int,
    coalesce(sum(case when o.order_status = 'CANCELLED' then 1 else 0 end), 0)::int,
    coalesce(sum(case when o.payment_status in ('PROOF_SUBMITTED','UNDER_REVIEW') then 1 else 0 end), 0)::int
  into v_total_orders, v_total_packages, v_paid_revenue, v_pending, v_confirmed, v_cancelled, v_awaiting
  from public.orders o
  where p_session_id is null or o.session_id = p_session_id;

  if p_session_id is not null then
    select * into v_session from public.order_sessions where id = p_session_id;
  else
    select * into v_session from public.order_sessions
    where session_date >= current_date
    order by session_date asc limit 1;
  end if;

  if v_session.id is not null then
    v_remaining := greatest(0, v_session.max_quantity - v_session.reserved_quantity);
  else
    v_remaining := 0;
  end if;

  return jsonb_build_object(
    'total_orders', v_total_orders,
    'total_packages', v_total_packages,
    'paid_revenue', v_paid_revenue,
    'pending_payments', v_pending,
    'confirmed_payments', v_confirmed,
    'cancelled_orders', v_cancelled,
    'awaiting_verification', v_awaiting,
    'remaining_capacity', v_remaining
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Order lifecycle (atomic)
-- ---------------------------------------------------------------------------
create or replace function public.ceplerck_create_order(
  p_customer_name text,
  p_major text,
  p_whatsapp text,
  p_quantity integer,
  p_notes text,
  p_idempotency_key text
)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_existing public.orders;
  v_session public.order_sessions;
  v_product public.products;
  v_config public.payment_config;
  v_reserved integer;
  v_remaining integer;
  v_duplicate public.orders;
  v_order public.orders;
  v_prefix text;
  v_minutes integer;
  v_year integer := extract(year from now())::int;
  v_seq integer;
  v_ts timestamptz := now();
begin
  if char_length(trim(p_customer_name)) < 2 then
    raise exception 'Nama minimal 2 karakter.';
  end if;
  if char_length(trim(p_major)) < 2 then
    raise exception 'Jurusan minimal 2 karakter.';
  end if;
  if p_whatsapp !~ '^62[0-9]{8,14}$' then
    raise exception 'Nomor WhatsApp tidak valid.';
  end if;
  if p_quantity < 1 then
    raise exception 'Jumlah minimal 1 bungkus.';
  end if;

  select * into v_existing from public.orders where idempotency_key = p_idempotency_key;
  if found then
    select * into v_session from public.order_sessions where id = v_existing.session_id;
    return jsonb_build_object('order', to_jsonb(v_existing), 'session', to_jsonb(v_session), 'reused', true);
  end if;

  v_prefix := coalesce(nullif(public.ceplerck_get_setting('order_prefix', 'CLP'), ''), 'CLP');
  v_minutes := coalesce(nullif(public.ceplerck_get_setting('reservation_minutes', '60'), '')::int, 60);

  select * into v_session from public.order_sessions
  where id = coalesce(
    (select setting_value::uuid from public.app_settings where setting_key = 'active_session_id' and setting_value <> ''),
    (select id from public.order_sessions where session_date >= current_date order by session_date asc limit 1)
  )
  for update;

  if v_session.id is null then
    raise exception 'Belum ada sesi pemesanan yang aktif.';
  end if;
  if v_session.manual_closed then
    raise exception 'Pesanan sedang ditutup oleh admin.';
  end if;
  if not v_session.is_open then
    raise exception 'Pesanan sedang ditutup.';
  end if;
  if v_session.session_date < current_date then
    raise exception 'Sesi pemesanan ini sudah lewat.';
  end if;
  if p_quantity < v_session.min_quantity then
    raise exception 'Minimum pemesanan % bungkus.', v_session.min_quantity;
  end if;

  select coalesce(sum(o.quantity), 0)::int into v_reserved
  from public.orders o
  where o.session_id = v_session.id and o.order_status <> 'CANCELLED' and o.payment_status <> 'EXPIRED';

  v_remaining := v_session.max_quantity - v_reserved;
  if p_quantity > v_remaining then
    raise exception 'Sisa kuota hanya % bungkus.', greatest(v_remaining, 0);
  end if;

  select * into v_duplicate from public.orders
  where session_id = v_session.id and whatsapp_number = p_whatsapp and quantity = p_quantity
    and order_status <> 'CANCELLED' and created_at >= now() - interval '90 seconds'
  order by created_at desc limit 1;
  if found then
    return jsonb_build_object('order', to_jsonb(v_duplicate), 'session', to_jsonb(v_session), 'reused', true);
  end if;

  select * into v_product from public.products where is_active = true order by created_at asc limit 1;
  if not found then
    raise exception 'Produk sedang tidak tersedia.';
  end if;

  select * into v_config from public.payment_config where id = 'default';
  if v_config.id is null or coalesce(v_config.qris_image_url, '') = '' then
    raise exception 'Pembayaran QRIS belum tersedia. Hubungi admin CEPLERK.';
  end if;

  insert into public.order_counters (year, last_value) values (v_year, 1)
  on conflict (year) do update set last_value = public.order_counters.last_value + 1
  returning last_value into v_seq;

  insert into public.orders (
    order_number, session_id, customer_name, major, whatsapp_number, quantity, notes,
    unit_price_snapshot, total_price, payment_status, order_status, reservation_expires_at,
    tracking_token, qris_image_url_snapshot, payment_instructions_snapshot, idempotency_key,
    created_at, updated_at
  ) values (
    v_prefix || '-' || v_year || '-' || lpad(v_seq::text, 4, '0'),
    v_session.id, trim(p_customer_name), trim(p_major), p_whatsapp, p_quantity, coalesce(p_notes, ''),
    v_product.price, v_product.price * p_quantity, 'UNPAID', 'AWAITING_PAYMENT',
    v_ts + make_interval(mins => v_minutes),
    encode(gen_random_bytes(24), 'hex'),
    coalesce(v_config.qris_image_url, ''), coalesce(v_config.payment_instructions, ''),
    p_idempotency_key, v_ts, v_ts
  ) returning * into v_order;

  perform public.ceplerck_sync_session(v_session.id);
  select * into v_session from public.order_sessions where id = v_session.id;

  return jsonb_build_object('order', to_jsonb(v_order), 'session', to_jsonb(v_session), 'reused', false);
end;
$$;

create or replace function public.ceplerck_expire_reservations()
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  v_count integer := 0;
begin
  update public.orders
  set order_status = 'CANCELLED',
      payment_status = 'EXPIRED',
      cancelled_at = now(),
      cancellation_reason = 'Reservasi kedaluwarsa',
      updated_at = now()
  where reservation_expires_at <= now()
    and payment_status not in ('PAID','EXPIRED','REFUNDED')
    and order_status <> 'CANCELLED';
  get diagnostics v_count = row_count;
  if v_count > 0 then
    insert into public.admin_activity_logs (actor_label, action, description)
    values ('system', 'orders.expired', v_count || ' pesanan kedaluwarsa, kuota dikembalikan otomatis.');
  end if;
  return v_count;
end;
$$;

create or replace function public.ceplerck_mark_under_review(p_order_id uuid, p_actor_id uuid, p_actor_label text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare v_order public.orders;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Pesanan tidak ditemukan.'; end if;
  if v_order.payment_status not in ('PROOF_SUBMITTED','UNDER_REVIEW') then
    raise exception 'Pesanan ini tidak memiliki bukti yang menunggu verifikasi.';
  end if;
  update public.orders set payment_status = 'UNDER_REVIEW', updated_at = now() where id = p_order_id
  returning * into v_order;
  insert into public.admin_activity_logs (admin_id, actor_label, action, description)
  values (p_actor_id, p_actor_label, 'payment.under_review', 'Pembayaran ' || v_order.order_number || ' sedang ditinjau.');
  return to_jsonb(v_order);
end;
$$;

create or replace function public.ceplerck_approve_payment(p_order_id uuid, p_admin_id uuid, p_admin_name text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_order public.orders;
  v_proof public.payment_proofs;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Pesanan tidak ditemukan.'; end if;
  if v_order.order_status = 'CANCELLED' then raise exception 'Pesanan sudah dibatalkan.'; end if;
  if v_order.payment_status = 'PAID' then return to_jsonb(v_order); end if;
  if v_order.payment_status not in ('PROOF_SUBMITTED','UNDER_REVIEW','REJECTED') then
    raise exception 'Bukti pembayaran belum tersedia.';
  end if;

  update public.orders set payment_status = 'PAID', order_status = 'PAYMENT_CONFIRMED',
    paid_at = now(), updated_at = now() where id = p_order_id returning * into v_order;

  select * into v_proof from public.payment_proofs where order_id = p_order_id order by uploaded_at desc limit 1;
  if v_proof.id is not null then
    update public.payment_proofs set verification_status = 'APPROVED', verified_by = p_admin_id,
      verified_at = now(), rejection_reason = null where id = v_proof.id;
  end if;

  insert into public.admin_activity_logs (admin_id, actor_label, action, description)
  values (p_admin_id, p_admin_name, 'payment.approved', 'Pembayaran ' || v_order.order_number || ' dikonfirmasi.');

  perform public.ceplerck_sync_session(v_order.session_id);
  return to_jsonb(v_order);
end;
$$;

create or replace function public.ceplerck_reject_payment(p_order_id uuid, p_admin_id uuid, p_admin_name text, p_reason text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_order public.orders;
begin
  if char_length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'Alasan penolakan wajib diisi.'; end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Pesanan tidak ditemukan.'; end if;
  if v_order.payment_status = 'PAID' then raise exception 'Pesanan sudah lunas dan tidak dapat ditolak.'; end if;

  update public.orders set payment_status = 'REJECTED', order_status = 'AWAITING_PAYMENT', updated_at = now()
  where id = p_order_id returning * into v_order;

  update public.payment_proofs set verification_status = 'REJECTED', rejection_reason = p_reason,
    verified_by = p_admin_id, verified_at = now()
  where id = (select id from public.payment_proofs where order_id = p_order_id order by uploaded_at desc limit 1);

  insert into public.admin_activity_logs (admin_id, actor_label, action, description)
  values (p_admin_id, p_admin_name, 'payment.rejected', 'Pembayaran ' || v_order.order_number || ' ditolak: ' || p_reason);

  return to_jsonb(v_order);
end;
$$;

create or replace function public.ceplerck_cancel_order(p_order_id uuid, p_actor_id uuid, p_actor_label text, p_reason text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare v_order public.orders;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Pesanan tidak ditemukan.'; end if;
  if v_order.order_status = 'CANCELLED' then return to_jsonb(v_order); end if;
  if v_order.order_status = 'COMPLETED' then raise exception 'Pesanan selesai tidak dapat dibatalkan.'; end if;

  update public.orders set
    order_status = 'CANCELLED',
    payment_status = case when v_order.payment_status = 'PAID' then 'REFUNDED'
                          when v_order.payment_status in ('UNPAID','PROOF_SUBMITTED','UNDER_REVIEW','REJECTED') then 'EXPIRED'
                          else v_order.payment_status end,
    cancelled_at = now(),
    cancellation_reason = p_reason,
    updated_at = now()
  where id = p_order_id returning * into v_order;

  insert into public.admin_activity_logs (admin_id, actor_label, action, description)
  values (p_actor_id, p_actor_label, 'order.cancelled', 'Pesanan ' || v_order.order_number || ' dibatalkan: ' || p_reason);

  perform public.ceplerck_sync_session(v_order.session_id);
  return to_jsonb(v_order);
end;
$$;

create or replace function public.ceplerck_update_order_status(p_order_id uuid, p_status text, p_actor_id uuid, p_actor_label text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_order public.orders;
  v_allowed boolean := false;
begin
  if p_status not in ('PREPARING','READY_FOR_PICKUP','COMPLETED','PAYMENT_CONFIRMED') then
    raise exception 'Status tidak valid.';
  end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Pesanan tidak ditemukan.'; end if;
  if v_order.payment_status <> 'PAID' then raise exception 'Pesanan harus sudah lunas sebelum diproses.'; end if;
  if v_order.order_status = p_status then return to_jsonb(v_order); end if;

  v_allowed := (v_order.order_status = 'PAYMENT_CONFIRMED' and p_status = 'PREPARING')
    or (v_order.order_status = 'PREPARING' and p_status = 'READY_FOR_PICKUP')
    or (v_order.order_status = 'READY_FOR_PICKUP' and p_status = 'COMPLETED');
  if not v_allowed then
    raise exception 'Tidak dapat memindahkan status % ke %.', v_order.order_status, p_status;
  end if;

  update public.orders set order_status = p_status, updated_at = now() where id = p_order_id returning * into v_order;
  insert into public.admin_activity_logs (admin_id, actor_label, action, description)
  values (p_actor_id, p_actor_label, 'order.status_changed', v_order.order_number || ' → ' || p_status);
  return to_jsonb(v_order);
end;
$$;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.admin_users enable row level security;
alter table public.products enable row level security;
alter table public.order_sessions enable row level security;
alter table public.orders enable row level security;
alter table public.payment_proofs enable row level security;
alter table public.payment_config enable row level security;
alter table public.app_settings enable row level security;
alter table public.whatsapp_messages enable row level security;
alter table public.whatsapp_sessions enable row level security;
alter table public.webhook_events enable row level security;
alter table public.admin_activity_logs enable row level security;
alter table public.order_counters enable row level security;

drop policy if exists "admin self read" on public.admin_users;
create policy "admin self read" on public.admin_users for select using (auth.uid() = auth_user_id or public.ceplerck_is_owner());
drop policy if exists "owner manages admins" on public.admin_users;
create policy "owner manages admins" on public.admin_users for all using (public.ceplerck_is_owner()) with check (public.ceplerck_is_owner());

drop policy if exists "public reads active products" on public.products;
create policy "public reads active products" on public.products for select using (is_active or public.ceplerck_is_admin());
drop policy if exists "admins manage products" on public.products;
create policy "admins manage products" on public.products for all using (public.ceplerck_is_admin()) with check (public.ceplerck_is_admin());

drop policy if exists "public reads sessions" on public.order_sessions;
create policy "public reads sessions" on public.order_sessions for select using (true);
drop policy if exists "admins manage sessions" on public.order_sessions;
create policy "admins manage sessions" on public.order_sessions for all using (public.ceplerck_is_admin()) with check (public.ceplerck_is_admin());

drop policy if exists "public reads payment config" on public.payment_config;
create policy "public reads payment config" on public.payment_config for select using (true);
drop policy if exists "admins manage payment config" on public.payment_config;
create policy "admins manage payment config" on public.payment_config for all using (public.ceplerck_is_admin()) with check (public.ceplerck_is_admin());

drop policy if exists "admins read settings" on public.app_settings;
create policy "admins read settings" on public.app_settings for select using (public.ceplerck_is_admin());
drop policy if exists "admins manage settings" on public.app_settings;
create policy "admins manage settings" on public.app_settings for all using (public.ceplerck_is_admin()) with check (public.ceplerck_is_admin());

drop policy if exists "admins manage orders" on public.orders;
create policy "admins manage orders" on public.orders for all using (public.ceplerck_is_admin()) with check (public.ceplerck_is_admin());

drop policy if exists "admins manage proofs" on public.payment_proofs;
create policy "admins manage proofs" on public.payment_proofs for all using (public.ceplerck_is_admin()) with check (public.ceplerck_is_admin());

drop policy if exists "admins read messages" on public.whatsapp_messages;
create policy "admins read messages" on public.whatsapp_messages for all using (public.ceplerck_is_admin()) with check (public.ceplerck_is_admin());
drop policy if exists "admins read wa sessions" on public.whatsapp_sessions;
create policy "admins read wa sessions" on public.whatsapp_sessions for all using (public.ceplerck_is_admin()) with check (public.ceplerck_is_admin());
drop policy if exists "admins read webhook events" on public.webhook_events;
create policy "admins read webhook events" on public.webhook_events for all using (public.ceplerck_is_admin()) with check (public.ceplerck_is_admin());
drop policy if exists "admins read logs" on public.admin_activity_logs;
create policy "admins read logs" on public.admin_activity_logs for select using (public.ceplerck_is_admin());

revoke all on function public.ceplerck_create_order(text,text,text,integer,text,text) from anon, authenticated;
revoke all on function public.ceplerck_public_stats(uuid) from anon;
revoke all on function public.ceplerck_dashboard_stats(uuid) from anon;
grant execute on function public.ceplerck_public_stats(uuid) to authenticated;
grant execute on function public.ceplerck_dashboard_stats(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Storage
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ceplerck-assets', 'ceplerck-assets', true, 5242880,
  array['image/jpeg','image/png','image/webp','image/svg+xml'])
on conflict (id) do update set public = true, file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg','image/png','image/webp','image/svg+xml'];

drop policy if exists "public reads ceplerck assets" on storage.objects;
create policy "public reads ceplerck assets" on storage.objects for select
using (bucket_id = 'ceplerck-assets');

drop policy if exists "admins upload ceplerck assets" on storage.objects;
create policy "admins upload ceplerck assets" on storage.objects for insert
with check (bucket_id = 'ceplerck-assets' and public.ceplerck_is_admin());

drop policy if exists "admins update ceplerck assets" on storage.objects;
create policy "admins update ceplerck assets" on storage.objects for update
using (bucket_id = 'ceplerck-assets' and public.ceplerck_is_admin());

drop policy if exists "admins delete ceplerck assets" on storage.objects;
create policy "admins delete ceplerck assets" on storage.objects for delete
using (bucket_id = 'ceplerck-assets' and public.ceplerck_is_admin());

-- ---------------------------------------------------------------------------
-- Realtime
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'orders') then
    alter publication supabase_realtime add table public.orders;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'order_sessions') then
    alter publication supabase_realtime add table public.order_sessions;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'products') then
    alter publication supabase_realtime add table public.products;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'payment_config') then
    alter publication supabase_realtime add table public.payment_config;
  end if;
end $$;
