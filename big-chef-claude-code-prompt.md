# Big Chef — Complete Claude Code Build Prompt

> Copy everything below into Claude Code (Pro). It is written so Claude Code can build the
> full project end-to-end with no logic gaps. All known mistakes from the original spec
> have already been fixed in this version.

---

## PASTE THIS INTO CLAUDE CODE

You are building a complete, production-ready restaurant management system called **Big Chef**
for a small Sri Lankan restaurant. Build the entire frontend, all pages, all logic, and provide
the complete Supabase database setup. Do not leave any TODOs or placeholder functions — every
feature must be fully working.

### Tech stack (use exactly this)
- React 18 + Vite
- Tailwind CSS (for styling)
- React Router v6 (routing)
- Supabase JS client (`@supabase/supabase-js`) — Auth, PostgreSQL, Realtime, Storage
- Recharts (reports/charts)
- `idb` (IndexedDB wrapper for offline order queue)
- React Context API + useReducer for state (no Redux)
- Supabase **free tier** must be enough — do not use any paid-only feature

### Roles (ONLY 3 — there is no separate admin)
1. **waiter** — mobile/tablet — creates and tracks orders, marks served
2. **chef** — kitchen tablet/desktop — manages kitchen queue, item-level ready, food availability
3. **cashier** — desktop — billing AND all management powers (menu, categories, tables, settings,
   reports, staff accounts). The cashier IS the admin. Do not build a 4th admin role.

### Core workflow
Login → Waiter creates order (Dine-In with table, or Takeaway with token) → Supabase Realtime
pushes to Chef instantly → Chef cooks, ticks each item done → when ALL items done, order auto
becomes "Ready" and waiter is notified → Waiter serves → Cashier bills (subtotal − discount +
tax + service charge) → cash paid → order Completed, table freed → reports + audit log.

### Order status flow
`pending → cooking → ready → served → paid → completed`
plus `cancelled` (allowed only before `paid`).

---

## CRITICAL REQUIREMENTS (these are the fixes — implement all of them)

1. **3 roles only.** Cashier has all admin/management powers. Everywhere the old spec said
   "admin", it now means "cashier". RLS policies, route guards, and UI menus must reflect this.

2. **Item-level ready.** Each row in `order_items` has an `is_ready` boolean. Chef ticks items
   one by one. A database trigger sets the parent order's status to `ready` automatically ONLY
   when every item in that order has `is_ready = true`. When that happens, insert a notification
   for the waiter. Never let the chef set the whole order ready manually while items are still
   pending.

3. **Tax & Service Charge are configurable by the cashier.** A `restaurant_settings` table holds
   `tax_percent`, `service_charge_percent`, `restaurant_name`, `address`. The cashier edits these
   on a Settings page. When a bill is generated, READ the current settings and SNAPSHOT the
   percentage values and computed amounts into the `receipts` row. Changing settings later must
   NOT change any past receipt.

4. **Takeaway orders.** Takeaway = `order_type = 'takeaway'`, `table_id IS NULL`,
   `token_number` set (e.g. "T-01", "T-02"), `customer_name` optional. The chef's kitchen card
   shows the token instead of a table number. Dine-In = `table_id` set, `token_number` NULL.
   Block any order that has BOTH a table and a takeaway type, or neither.

5. **Offline order queue (IndexedDB).** If the waiter submits an order while offline, save it to
   IndexedDB and show a banner "Offline — N orders queued". When the connection returns
   (`navigator.onLine` + a Supabase health ping), auto-submit queued orders in order, with
   exponential backoff retry (1s, 2s, 4s, max 5 tries). On success, remove from the queue and
   show a success toast. Detect duplicate submission (use a client-generated UUID per order so a
   retry never creates two orders).

6. **Receipt: view on screen + download as PDF.** No physical printer for now. Render the
   receipt as a clean component and let the cashier download it as a PDF (use the browser's
   print-to-PDF via `react-to-print`, or `html2canvas` + `jspdf` — pick the simpler one and make
   it actually work). The same receipt can be re-opened and re-downloaded later from order
   history. Leave a clear extension point so a thermal printer can be added later.

7. **Real-time everywhere it matters.** Subscribe to Supabase Realtime so:
   - New/edited orders appear on the chef screen instantly.
   - Order status changes update the waiter's screen instantly (toast when an order is Ready).
   - The cashier's "served orders" billing list updates live as waiters mark orders served.
   - Food availability changes update every waiter's menu instantly.
   - Table status changes refresh the table grid.

8. **Race condition on billing.** Before confirming payment, do an atomic update guarded by
   `WHERE id = :orderId AND status = 'served'`. If 0 rows update, the order was already billed —
   show "Already billed" and refresh. (Low risk with one cashier, but handle it cleanly.)

9. **Cart edge cases.**
   - If a chef marks an item Out of Stock while it is in a waiter's cart, remove it from the cart
     and show an advisory banner.
   - Block ordering from an Occupied table (show "Table occupied").
   - Block saving an order/edit that has zero items ("At least 1 item required").
   - Discount can never exceed subtotal; grand total can never go negative.
   - "Insufficient cash" warning if cash received < grand total.

10. **Audit log.** Log logins, order status changes, menu changes, settings changes, and
    cancellations into `audit_logs`. Cashier can view a searchable/filterable audit table.

---

## UI / UX REQUIREMENTS (this is a priority — must be easy and fast)

- **Modern, clean, minimal.** Plenty of whitespace, rounded cards, soft borders, a single accent
  color. No clutter. Looks like a real 2026 SaaS product, not a student template.
- **Mobile-first for waiter and chef.** Big tap targets (min 44px), bottom nav bar on mobile,
  thumb-reachable primary actions. Waiter must be able to build an order in under 20 seconds.
- **Fast.** Menu grid with category tabs and instant search. No full-page reloads. Optimistic UI
  where safe (show the change immediately, reconcile with the server).
- **Clear status colors:** Pending = grey, Cooking = amber, Ready = green, Served = blue,
  Paid = teal, Completed = dark, Cancelled = red. Use a single reusable `<OrderStatusBadge />`.
- **Loading & empty states everywhere** — skeletons or spinners, friendly empty messages
  ("No active orders yet").
- **Toasts** for all real-time events and actions (success/error/info).
- **Connection banner** — online/offline indicator pinned at the top, with the queued-order count
  when offline.
- **Confirmation dialogs** for destructive actions (cancel order, delete menu item).
- **Currency:** always format as `Rs. 1,250.00` (LKR). Build one `formatCurrency()` helper and
  use it everywhere — never hardcode currency formatting in components.
- Keyboard-friendly on desktop (cashier): Enter to confirm, Esc to close modals.
- Dark mode is a bonus, not required.

---

## DATABASE — RUN THIS EXACT SQL IN SUPABASE (in order)

Build the app to match this schema exactly. The schema, triggers, RLS, and seed data are below.
Tell me to paste each block into the Supabase SQL Editor in this order: (1) schema, (2) triggers
and helper function, (3) RLS policies, (4) seed data. Then build the React app against it.

### BLOCK 1 — Schema

```sql
-- ============================================================
-- BIG CHEF — SCHEMA (3 roles, all fixes applied)
-- ============================================================

-- 1. roles (3 roles only)
CREATE TABLE roles (
  id          SERIAL PRIMARY KEY,
  name        TEXT UNIQUE NOT NULL,        -- waiter | chef | cashier
  description TEXT
);

-- 2. users (linked to Supabase auth.users via id)
CREATE TABLE users (
  id         UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email      TEXT UNIQUE NOT NULL,
  full_name  TEXT,
  role_id    INTEGER NOT NULL REFERENCES roles(id),
  is_active  BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. restaurant_settings (single row; cashier-editable tax / service charge)
CREATE TABLE restaurant_settings (
  id                    INTEGER PRIMARY KEY DEFAULT 1,
  restaurant_name       TEXT NOT NULL DEFAULT 'Big Chef',
  address               TEXT DEFAULT '',
  phone                 TEXT DEFAULT '',
  tax_percent           NUMERIC(5,2) NOT NULL DEFAULT 0,    -- e.g. 8.00
  service_charge_percent NUMERIC(5,2) NOT NULL DEFAULT 0,   -- e.g. 10.00
  updated_by            UUID REFERENCES users(id),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT single_row CHECK (id = 1)   -- force exactly one settings row
);

-- 4. menu_categories
CREATE TABLE menu_categories (
  id            SERIAL PRIMARY KEY,
  name          TEXT UNIQUE NOT NULL,
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. menu_items
CREATE TABLE menu_items (
  id           SERIAL PRIMARY KEY,
  category_id  INTEGER NOT NULL REFERENCES menu_categories(id) ON DELETE RESTRICT,
  name         TEXT NOT NULL,
  price        NUMERIC(10,2) NOT NULL CHECK (price >= 0),
  image_url    TEXT,
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6. food_availability (detailed status + who changed it)
CREATE TABLE food_availability (
  id           SERIAL PRIMARY KEY,
  menu_item_id INTEGER UNIQUE NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
  status       TEXT NOT NULL DEFAULT 'available'
               CHECK (status IN ('available','out_of_stock','temp_unavailable')),
  changed_by   UUID REFERENCES users(id),
  changed_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 7. tables
CREATE TABLE tables (
  id           SERIAL PRIMARY KEY,
  table_number INTEGER UNIQUE NOT NULL,
  status       TEXT NOT NULL DEFAULT 'available'
               CHECK (status IN ('available','occupied')),
  capacity     INTEGER NOT NULL DEFAULT 4 CHECK (capacity > 0)
);

-- 8. orders (takeaway columns + dine-in/takeaway integrity check)
CREATE TABLE orders (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),  -- client can supply UUID (offline-safe)
  table_id      INTEGER REFERENCES tables(id),               -- NULL for takeaway
  waiter_id     UUID NOT NULL REFERENCES users(id),
  order_type    TEXT NOT NULL CHECK (order_type IN ('dine_in','takeaway')),
  token_number  TEXT,                                        -- e.g. 'T-01' for takeaway
  customer_name TEXT,                                        -- optional, takeaway
  status        TEXT NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending','cooking','ready','served','paid','completed','cancelled')),
  notes         TEXT,
  cancel_reason TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- dine-in MUST have a table and no token; takeaway MUST have a token and no table
  CONSTRAINT order_type_integrity CHECK (
    (order_type = 'dine_in'  AND table_id IS NOT NULL AND token_number IS NULL) OR
    (order_type = 'takeaway' AND table_id IS NULL     AND token_number IS NOT NULL)
  )
);

-- 9. order_items (per-item ready flag — the key fix)
CREATE TABLE order_items (
  id           SERIAL PRIMARY KEY,
  order_id     UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  menu_item_id INTEGER NOT NULL REFERENCES menu_items(id),
  quantity     INTEGER NOT NULL CHECK (quantity >= 1),
  unit_price   NUMERIC(10,2) NOT NULL CHECK (unit_price >= 0),  -- price snapshot at order time
  kitchen_note TEXT,
  is_ready     BOOLEAN NOT NULL DEFAULT FALSE
);

-- 10. notifications
CREATE TABLE notifications (
  id           SERIAL PRIMARY KEY,
  recipient_id UUID NOT NULL REFERENCES users(id),
  sender_id    UUID REFERENCES users(id),
  order_id     UUID REFERENCES orders(id) ON DELETE CASCADE,
  type         TEXT NOT NULL,             -- new_order | order_edited | order_ready | item_oos | etc.
  message      TEXT NOT NULL,
  is_read      BOOLEAN NOT NULL DEFAULT FALSE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 11. audit_logs
CREATE TABLE audit_logs (
  id          SERIAL PRIMARY KEY,
  user_id     UUID REFERENCES users(id),
  action      TEXT NOT NULL,             -- login | order_update | menu_change | settings_change | cancel
  entity_type TEXT,
  entity_id   TEXT,
  old_value   JSONB,
  new_value   JSONB,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 12. receipts (snapshots tax/SC so past bills never change)
CREATE TABLE receipts (
  id                     SERIAL PRIMARY KEY,
  order_id               UUID UNIQUE NOT NULL REFERENCES orders(id),
  cashier_id             UUID NOT NULL REFERENCES users(id),
  subtotal               NUMERIC(10,2) NOT NULL,
  discount_amount        NUMERIC(10,2) NOT NULL DEFAULT 0,
  tax_percent            NUMERIC(5,2)  NOT NULL DEFAULT 0,   -- snapshot
  tax_amount             NUMERIC(10,2) NOT NULL DEFAULT 0,
  service_charge_percent NUMERIC(5,2)  NOT NULL DEFAULT 0,   -- snapshot
  service_charge         NUMERIC(10,2) NOT NULL DEFAULT 0,
  grand_total            NUMERIC(10,2) NOT NULL CHECK (grand_total >= 0),
  cash_received          NUMERIC(10,2),
  change_given           NUMERIC(10,2),
  payment_method         TEXT NOT NULL DEFAULT 'cash',
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 13. order_history (audit trail of each order's status changes)
CREATE TABLE order_history (
  id         SERIAL PRIMARY KEY,
  order_id   UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  changed_by UUID REFERENCES users(id),
  action     TEXT,
  old_status TEXT,
  new_status TEXT,
  details    JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Helpful indexes for realtime / lists
CREATE INDEX idx_orders_status     ON orders(status);
CREATE INDEX idx_orders_waiter     ON orders(waiter_id);
CREATE INDEX idx_order_items_order ON order_items(order_id);
CREATE INDEX idx_notif_recipient   ON notifications(recipient_id, is_read);
```

### BLOCK 2 — Helper function + triggers

```sql
-- ============================================================
-- HELPER FUNCTION + TRIGGERS
-- ============================================================

-- Get the current user's role name (used by RLS)
CREATE OR REPLACE FUNCTION get_user_role()
RETURNS TEXT
LANGUAGE SQL
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT r.name
  FROM users u
  JOIN roles r ON r.id = u.role_id
  WHERE u.id = auth.uid();
$$;

-- Auto-set updated_at on row updates
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_users_updated   BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_menu_updated    BEFORE UPDATE ON menu_items
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_orders_updated  BEFORE UPDATE ON orders
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- KEY FIX: when ALL items of an order are ready, set order status to 'ready'
CREATE OR REPLACE FUNCTION check_order_ready()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
  remaining INTEGER;
  v_waiter  UUID;
BEGIN
  SELECT COUNT(*) INTO remaining
  FROM order_items
  WHERE order_id = NEW.order_id AND is_ready = FALSE;

  IF remaining = 0 THEN
    UPDATE orders
      SET status = 'ready'
      WHERE id = NEW.order_id
        AND status = 'cooking';   -- only promote from cooking → ready

    -- notify the waiter that the order is ready
    SELECT waiter_id INTO v_waiter FROM orders WHERE id = NEW.order_id;
    IF v_waiter IS NOT NULL THEN
      INSERT INTO notifications (recipient_id, order_id, type, message)
      VALUES (v_waiter, NEW.order_id, 'order_ready', 'Order is ready to serve');
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_item_ready
  AFTER UPDATE OF is_ready ON order_items
  FOR EACH ROW
  WHEN (NEW.is_ready = TRUE)
  EXECUTE FUNCTION check_order_ready();

-- Free the table when an order is completed or cancelled
CREATE OR REPLACE FUNCTION free_table_on_close()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status IN ('completed','cancelled') AND NEW.table_id IS NOT NULL THEN
    UPDATE tables SET status = 'available' WHERE id = NEW.table_id;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_free_table
  AFTER UPDATE OF status ON orders
  FOR EACH ROW EXECUTE FUNCTION free_table_on_close();

-- Occupy the table when a dine-in order is created
CREATE OR REPLACE FUNCTION occupy_table_on_order()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.table_id IS NOT NULL THEN
    UPDATE tables SET status = 'occupied' WHERE id = NEW.table_id;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_occupy_table
  AFTER INSERT ON orders
  FOR EACH ROW EXECUTE FUNCTION occupy_table_on_order();

-- When an order enters 'cooking', leave items as-is; this is just to ensure
-- a brand-new order with one item can't skip 'cooking'. The app sets 'cooking'
-- when the chef starts. (No trigger needed; documented for the app logic.)
```

### BLOCK 3 — Row Level Security

```sql
-- ============================================================
-- ENABLE RLS + POLICIES (3 roles: waiter, chef, cashier)
-- cashier = full management powers
-- ============================================================

ALTER TABLE roles               ENABLE ROW LEVEL SECURITY;
ALTER TABLE users               ENABLE ROW LEVEL SECURITY;
ALTER TABLE restaurant_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE menu_categories     ENABLE ROW LEVEL SECURITY;
ALTER TABLE menu_items          ENABLE ROW LEVEL SECURITY;
ALTER TABLE food_availability   ENABLE ROW LEVEL SECURITY;
ALTER TABLE tables              ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders              ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items         ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications       ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs          ENABLE ROW LEVEL SECURITY;
ALTER TABLE receipts            ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_history       ENABLE ROW LEVEL SECURITY;

-- roles: everyone authenticated can read
CREATE POLICY roles_read ON roles FOR SELECT TO authenticated USING (true);

-- users: read own profile; cashier reads all; cashier manages all
CREATE POLICY users_select ON users FOR SELECT TO authenticated
  USING (id = auth.uid() OR get_user_role() = 'cashier');
CREATE POLICY users_manage ON users FOR ALL TO authenticated
  USING (get_user_role() = 'cashier')
  WITH CHECK (get_user_role() = 'cashier');

-- settings: everyone reads (bills need tax/SC); only cashier writes
CREATE POLICY settings_read   ON restaurant_settings FOR SELECT TO authenticated USING (true);
CREATE POLICY settings_write  ON restaurant_settings FOR ALL TO authenticated
  USING (get_user_role() = 'cashier') WITH CHECK (get_user_role() = 'cashier');

-- menu_categories: all read; cashier writes
CREATE POLICY cat_read  ON menu_categories FOR SELECT TO authenticated USING (true);
CREATE POLICY cat_write ON menu_categories FOR ALL TO authenticated
  USING (get_user_role() = 'cashier') WITH CHECK (get_user_role() = 'cashier');

-- menu_items: all read; cashier writes
CREATE POLICY item_read  ON menu_items FOR SELECT TO authenticated USING (true);
CREATE POLICY item_write ON menu_items FOR ALL TO authenticated
  USING (get_user_role() = 'cashier') WITH CHECK (get_user_role() = 'cashier');

-- food_availability: all read; chef + cashier write
CREATE POLICY avail_read  ON food_availability FOR SELECT TO authenticated USING (true);
CREATE POLICY avail_write ON food_availability FOR ALL TO authenticated
  USING (get_user_role() IN ('chef','cashier'))
  WITH CHECK (get_user_role() IN ('chef','cashier'));

-- tables: all read; waiter/chef/cashier can update status; cashier full manage
CREATE POLICY tables_read   ON tables FOR SELECT TO authenticated USING (true);
CREATE POLICY tables_update ON tables FOR UPDATE TO authenticated
  USING (get_user_role() IN ('waiter','chef','cashier'));
CREATE POLICY tables_manage ON tables FOR ALL TO authenticated
  USING (get_user_role() = 'cashier') WITH CHECK (get_user_role() = 'cashier');

-- orders: all read; waiter/cashier insert; role-based update; cashier delete
CREATE POLICY orders_select ON orders FOR SELECT TO authenticated USING (true);
CREATE POLICY orders_insert ON orders FOR INSERT TO authenticated
  WITH CHECK (get_user_role() IN ('waiter','cashier'));
CREATE POLICY orders_update ON orders FOR UPDATE TO authenticated
  USING (
    (get_user_role() = 'waiter'  AND waiter_id = auth.uid() AND status <> 'paid' AND status <> 'completed')
    OR get_user_role() = 'chef'
    OR (get_user_role() = 'cashier')
  );
CREATE POLICY orders_delete ON orders FOR DELETE TO authenticated
  USING (get_user_role() = 'cashier');

-- order_items: all read; waiter/cashier insert+modify (their order); chef updates is_ready
CREATE POLICY oi_select ON order_items FOR SELECT TO authenticated USING (true);
CREATE POLICY oi_insert ON order_items FOR INSERT TO authenticated
  WITH CHECK (get_user_role() IN ('waiter','cashier'));
CREATE POLICY oi_update ON order_items FOR UPDATE TO authenticated
  USING (get_user_role() IN ('waiter','chef','cashier'));
CREATE POLICY oi_delete ON order_items FOR DELETE TO authenticated
  USING (get_user_role() IN ('waiter','cashier'));

-- notifications: read/update own; anyone authenticated can insert
CREATE POLICY notif_select ON notifications FOR SELECT TO authenticated
  USING (recipient_id = auth.uid());
CREATE POLICY notif_insert ON notifications FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY notif_update ON notifications FOR UPDATE TO authenticated
  USING (recipient_id = auth.uid());

-- audit_logs: anyone can insert; only cashier reads
CREATE POLICY audit_insert ON audit_logs FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY audit_select ON audit_logs FOR SELECT TO authenticated
  USING (get_user_role() = 'cashier');

-- receipts: cashier insert + read
CREATE POLICY rcpt_insert ON receipts FOR INSERT TO authenticated
  WITH CHECK (get_user_role() = 'cashier');
CREATE POLICY rcpt_select ON receipts FOR SELECT TO authenticated
  USING (get_user_role() = 'cashier');

-- order_history: all read; anyone authenticated insert
CREATE POLICY hist_select ON order_history FOR SELECT TO authenticated USING (true);
CREATE POLICY hist_insert ON order_history FOR INSERT TO authenticated WITH CHECK (true);
```

### BLOCK 4 — Seed data

```sql
-- ============================================================
-- SEED DATA
-- ============================================================

-- Roles (3 only)
INSERT INTO roles (name, description) VALUES
  ('waiter',  'Create and serve orders'),
  ('chef',    'Kitchen order management and food availability'),
  ('cashier', 'Billing, payments, and full system management');

-- Single settings row (cashier edits tax / service charge later)
INSERT INTO restaurant_settings (id, restaurant_name, address, phone, tax_percent, service_charge_percent)
VALUES (1, 'Big Chef', 'Colombo, Sri Lanka', '+94 11 000 0000', 8.00, 10.00);

-- Categories
INSERT INTO menu_categories (name, display_order) VALUES
  ('Kottu',1),('Rice & Curry',2),('Short Eats',3),('Pizza',4),
  ('Burgers',5),('Noodles',6),('Beverages',7),('Desserts',8);

-- Menu items
INSERT INTO menu_items (category_id, name, price) VALUES
  (1,'Chicken Kottu',850.00),(1,'Beef Kottu',950.00),(1,'Egg Kottu',700.00),
  (1,'Vegetable Kottu',650.00),(1,'Cheese Kottu',900.00),
  (2,'Chicken Rice & Curry',750.00),(2,'Fish Rice & Curry',800.00),
  (2,'Dhal Curry with Rice',550.00),(2,'Mixed Veg Rice',500.00),
  (3,'Chicken Patty',150.00),(3,'Fish Bun',120.00),(3,'Isso Wade',180.00),
  (3,'Kade Paan (Bread)',80.00),
  (4,'Margherita Pizza',1200.00),(4,'Chicken BBQ Pizza',1500.00),(4,'Pepperoni Pizza',1600.00),
  (5,'Chicken Burger',850.00),(5,'Beef Burger',950.00),(5,'Veggie Burger',700.00),
  (6,'Chicken Fried Noodles',800.00),(6,'Seafood Noodles',950.00),(6,'Vegetable Noodles',650.00),
  (7,'Mango Juice',350.00),(7,'Woodapple Juice',300.00),(7,'King Coconut',250.00),
  (7,'Lemonade',250.00),(7,'Iced Tea',300.00),(7,'Water (500ml)',100.00),
  (8,'Wattalapam',350.00),(8,'Curd & Treacle',300.00),(8,'Chocolate Mousse',450.00),
  (8,'Fruit Salad',350.00);

-- food_availability rows for every menu item (so the chef can toggle)
INSERT INTO food_availability (menu_item_id, status)
SELECT id, 'available' FROM menu_items;

-- 20 tables
INSERT INTO tables (table_number, capacity, status)
SELECT g, 4, 'available' FROM generate_series(1,20) AS g;
```

### After SQL — Supabase dashboard steps to tell me
1. Enable Realtime (Database → Replication) for: `orders`, `order_items`, `food_availability`,
   `notifications`, `tables`.
2. Create a Storage bucket named `menu-images` (public read) for food photos.
3. Create the first cashier: Auth → Add user, then insert a matching row in `users` with
   `role_id` = the cashier role id and `is_active = true`. (Important: every auth user MUST have a
   matching `users` row or RLS will block them — handle this in the app's signup/admin-create flow.)

---

## WHAT TO BUILD (full file list)

Folder structure:
```
big-chef/
  src/
    components/common/  -> Navbar, BottomNav, ConnectionBanner, NotificationBell,
                           OrderStatusBadge, MenuItemCard, ReceiptTemplate,
                           ProtectedRoute, LoadingSpinner, Modal, ToastNotification,
                           ConfirmDialog, EmptyState
    context/            -> AuthContext, NotificationContext, ToastContext
    hooks/              -> useOrders, useMenuItems, useRealtime, useNotifications,
                           useOfflineQueue, useSettings
    lib/                -> supabaseClient.js, offlineDb.js (idb setup)
    pages/auth/         -> LoginPage
    pages/waiter/       -> WaiterDashboard, CreateOrderPage, EditOrderPage,
                           ActiveOrdersPage, OrderDetailPage, WaiterNotificationsPage
    pages/chef/         -> ChefDashboard, KitchenOrdersPage, FoodAvailabilityPage,
                           ChefNotificationsPage
    pages/cashier/      -> BillingDashboard, GenerateBillPage, PaymentConfirmPage,
                           ReceiptViewPage, EndOfDayReportPage, SettingsPage,
                           MenuManagementPage, CategoryManagementPage, TableManagementPage,
                           DailyReportsPage, MonthlyReportsPage, AuditLogsPage,
                           StaffManagementPage
    utils/              -> formatCurrency.js, billingCalculator.js, dateHelpers.js
    App.jsx, main.jsx
  .env.example, .gitignore, index.html, package.json, tailwind.config.js, vite.config.js
```

Billing calculation (put in `billingCalculator.js`, use everywhere — single source of truth):
```
subtotal       = sum(item.unit_price * item.quantity)
discountAmount = (discountType === 'percent') ? subtotal * discountPct/100 : fixedDiscount
discountAmount = min(discountAmount, subtotal)          // never exceed subtotal
taxableBase    = subtotal - discountAmount
taxAmount      = taxableBase * taxPercent/100
serviceCharge  = taxableBase * serviceChargePercent/100
grandTotal     = max(0, taxableBase + taxAmount + serviceCharge)
change         = max(0, cashReceived - grandTotal)
```
Round all money to 2 decimals at the very end only. Use this exact formula in the bill page AND
when writing the `receipts` row, so the screen and the saved receipt always match.

### Build order (do these in sequence and show me each working before moving on)
1. Project scaffold + Tailwind + Supabase client + `.env.example`.
2. Auth: login, AuthContext, ProtectedRoute, role-based redirect.
3. Shared components + Toast/Notification context + ConnectionBanner.
4. Waiter: create order (menu grid, cart, Dine-In/Takeaway), active orders, edit, serve.
5. Offline queue (IndexedDB) wired into order create.
6. Chef: kitchen kanban, item-level ready, food availability toggle.
7. Realtime subscriptions (orders, items, availability, notifications, tables).
8. Cashier: billing, settings (tax/SC), payment, receipt view + PDF download.
9. Cashier management: menu, categories, tables, staff.
10. Reports: daily, monthly, EOD + audit logs.
11. Final polish: loading/empty states, edge-case handling, mobile bottom nav.

Provide a clear README with setup steps and the exact order to run the four SQL blocks.

### Don't make these mistakes (verify before finishing)
- Never read tax/SC from a hardcoded constant — always from `restaurant_settings`, and snapshot
  into `receipts`.
- Never let the chef mark a whole order "ready" — only item ticks, trigger promotes the order.
- Never create an order with both a table and a takeaway token (DB constraint enforces it; the UI
  must prevent it too with a clear message).
- Always generate the order UUID on the client so an offline retry never duplicates an order.
- Every Supabase auth user must have a matching `users` row, or RLS blocks everything — handle in
  staff-create and first-login.
- Use the single `billingCalculator` everywhere; never recompute totals inline in a component.
- Format all money through `formatCurrency()`; never hardcode `Rs.` in JSX.

When you finish each step, run it, fix any console errors, and confirm it works before continuing.
```
