-- =============================================================
-- Big Chef — Database Schema
-- Run this FIRST in Supabase SQL Editor, then run seed.sql.
-- =============================================================

-- ─── Profiles (extends auth.users) ───────────────────────────
create table if not exists profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text not null,
  email       text not null,
  role        text not null check (role in ('waiter', 'chef', 'cashier')),
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

-- ─── Settings ────────────────────────────────────────────────
create table if not exists settings (
  id                   serial primary key,
  restaurant_name      text    not null default 'Big Chef',
  currency             text    not null default 'LKR',
  tax_rate             numeric not null default 0,
  service_charge_rate  numeric not null default 0,
  updated_at           timestamptz not null default now()
);

insert into settings (restaurant_name, currency, tax_rate, service_charge_rate)
select 'Big Chef', 'LKR', 0, 0
where not exists (select 1 from settings);

-- ─── Tables ──────────────────────────────────────────────────
create table if not exists tables (
  id            uuid primary key default gen_random_uuid(),
  table_number  int  not null unique,
  capacity      int  not null default 4,
  active        boolean not null default true
);

-- ─── Menu Categories ─────────────────────────────────────────
create table if not exists menu_categories (
  id             uuid primary key default gen_random_uuid(),
  name           text not null,
  display_order  int  not null default 0,
  active         boolean not null default true
);

-- ─── Menu Items ──────────────────────────────────────────────
create table if not exists menu_items (
  id           uuid primary key default gen_random_uuid(),
  category_id  uuid    not null references menu_categories(id),
  name         text    not null,
  price        numeric not null,
  is_available boolean not null default true,
  active       boolean not null default true
);

-- ─── Food Availability (chef-controlled live status) ─────────
-- Separate from menu_items.is_available (which is cashier-managed on/off).
-- Chef uses this to mark items temp_unavailable or out_of_stock during service.
create table if not exists food_availability (
  menu_item_id  uuid primary key references menu_items(id) on delete cascade,
  status        text not null default 'available'
                check (status in ('available', 'temp_unavailable', 'out_of_stock')),
  changed_by    uuid references profiles(id),
  changed_at    timestamptz not null default now()
);

-- ─── Orders ──────────────────────────────────────────────────
create table if not exists orders (
  id           uuid primary key default gen_random_uuid(),
  table_id     uuid references tables(id),
  token_number int,
  order_type   text not null check (order_type in ('dine_in', 'takeaway')),
  status       text not null default 'pending'
               check (status in ('pending', 'confirmed', 'ready', 'served', 'billed')),
  notes        text,
  waiter_id    uuid references profiles(id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- ─── Order Items ─────────────────────────────────────────────
create table if not exists order_items (
  id             uuid primary key default gen_random_uuid(),
  order_id       uuid    not null references orders(id) on delete cascade,
  menu_item_id   uuid    not null references menu_items(id),
  quantity       int     not null default 1,
  unit_price     numeric not null,
  kitchen_note   text,
  status         text not null default 'pending'
                 check (status in ('pending', 'ready'))
);

-- ─── Receipts ────────────────────────────────────────────────
create table if not exists receipts (
  id               uuid primary key default gen_random_uuid(),
  order_id         uuid    not null references orders(id),
  subtotal         numeric not null,
  discount         numeric not null default 0,
  tax              numeric not null default 0,
  service_charge   numeric not null default 0,
  total            numeric not null,
  payment_method   text    not null check (payment_method in ('cash', 'card')),
  amount_tendered  numeric,
  change_given     numeric,
  cashier_id       uuid references profiles(id),
  created_at       timestamptz not null default now()
);

-- ─── Audit Logs ──────────────────────────────────────────────
create table if not exists audit_logs (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid references profiles(id),
  action       text not null,
  entity_type  text,
  entity_id    text,
  old_value    jsonb,
  new_value    jsonb,
  created_at   timestamptz not null default now()
);

-- ─── Notifications ───────────────────────────────────────────
create table if not exists notifications (
  id              uuid primary key default gen_random_uuid(),
  recipient_role  text not null,
  type            text not null,
  title           text not null,
  body            text,
  entity_type     text,
  entity_id       text,
  read            boolean not null default false,
  created_at      timestamptz not null default now()
);

-- =============================================================
-- Enable Realtime (REQUIRED for live order updates)
-- Run these after creating the tables.
-- Without this, pages won't auto-refresh — users must refresh manually.
-- =============================================================

alter publication supabase_realtime add table orders;
alter publication supabase_realtime add table order_items;
alter publication supabase_realtime add table food_availability;
alter publication supabase_realtime add table notifications;
