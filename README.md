# Big Chef — Restaurant Management System

A production-ready, mobile-first POS and restaurant management system built for small Sri Lankan restaurants. Covers the full order lifecycle from table to receipt, with role-based dashboards for waiters, kitchen staff, and cashiers.

---

## Features

### Waiter
- Create orders for dine-in tables or takeaway tokens
- Browse menu by category or search
- Edit pending orders (add / remove items, kitchen notes)
- Real-time order status updates via Supabase Realtime
- Offline queue — orders created while offline are synced automatically when connection restores
- In-app notifications for order status changes

### Chef / Kitchen
- Live kitchen dashboard showing all active orders
- Mark individual items as ready
- Mark full orders as served
- Toggle item availability (86 an item instantly)
- In-app notifications for new orders

### Cashier / Manager
- Billing dashboard with all orders ready for billing
- Generate itemised bills with service charge, discount, and tax
- Print-ready receipt template
- Payment confirmation (cash / card) with change calculation
- **Reports**
  - Daily report — revenue KPIs, hourly chart, top 8 items
  - Monthly report — revenue KPIs, daily bar chart, best day
  - End-of-Day report — printable summary of all receipts
  - Audit log — paginated, filterable action history
- **Management**
  - Menu items (create / edit / toggle availability)
  - Categories
  - Tables
  - Staff accounts
  - App settings (restaurant name, tax rate, service charge, currency)

---

## Tech Stack

| Layer | Library |
|---|---|
| UI framework | React 18 |
| Build tool | Vite 5 |
| Styling | Tailwind CSS 3 (custom orange `accent-*` palette) |
| Routing | React Router v6 |
| Backend / Auth / Realtime | Supabase JS v2 |
| Charts | Recharts v2 |
| Print | react-to-print v3 |
| PDF / receipts | jsPDF + html2canvas |
| Offline storage | idb (IndexedDB wrapper) |
| Font | Inter (Google Fonts) |

---

## Project Structure

```
src/
├── components/
│   ├── cashier/        # ReceiptTemplate
│   └── common/         # Layouts, ErrorBoundary, Modal, Toasts, etc.
├── context/            # Auth, Toast, Notifications, OfflineQueue
├── hooks/              # useOrders, useMenuItems, …
├── lib/                # supabaseClient.js
├── pages/
│   ├── auth/           # LoginPage
│   ├── cashier/        # Billing, Reports, Management pages
│   ├── chef/           # Dashboard, Availability, Notifications
│   └── waiter/         # Dashboard, Create/Edit/Detail Order, Notifications
├── utils/              # formatCurrency, formatDate, …
├── App.jsx             # Route definitions
├── index.css           # Tailwind directives + custom utilities
└── main.jsx            # Root render + ErrorBoundary
```

---

## Getting Started

### Prerequisites

- Node.js 18+
- A [Supabase](https://supabase.com) project with the schema below applied

### 1. Clone and install

```bash
git clone <repo-url>
cd big-chef
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
```

Edit `.env`:

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
VITE_SUPABASE_SERVICE_ROLE_KEY=your service role key
```

### 3. Run

```bash
npm run dev
```

Open [http://localhost:5173](http://localhost:5173).


### 5. Build for production

```bash
npm run build
npm run preview   # local preview of the production build
```

---

<details>
<summary>Click to expand schema SQL</summary>

```sql
-- Profiles (extends auth.users)
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text not null,
  role text not null check (role in ('waiter','chef','cashier')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Settings
create table settings (
  id serial primary key,
  restaurant_name text not null default 'Big Chef',
  currency text not null default 'LKR',
  tax_rate numeric not null default 0,
  service_charge_rate numeric not null default 0,
  updated_at timestamptz not null default now()
);
insert into settings default values;

-- Tables
create table tables (
  id uuid primary key default gen_random_uuid(),
  table_number int not null unique,
  capacity int not null default 4,
  active boolean not null default true
);

-- Categories
create table categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  sort_order int not null default 0,
  active boolean not null default true
);

-- Menu items
create table menu_items (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references categories(id),
  name text not null,
  price numeric not null,
  available boolean not null default true,
  active boolean not null default true
);

-- Orders
create table orders (
  id uuid primary key default gen_random_uuid(),
  table_id uuid references tables(id),
  token_number int,
  order_type text not null check (order_type in ('dine_in','takeaway')),
  status text not null default 'pending'
    check (status in ('pending','confirmed','ready','served','billed')),
  notes text,
  waiter_id uuid references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Order items
create table order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  menu_item_id uuid not null references menu_items(id),
  quantity int not null default 1,
  unit_price numeric not null,
  kitchen_note text,
  status text not null default 'pending'
    check (status in ('pending','ready'))
);

-- Receipts
create table receipts (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id),
  subtotal numeric not null,
  discount numeric not null default 0,
  tax numeric not null default 0,
  service_charge numeric not null default 0,
  total numeric not null,
  payment_method text not null check (payment_method in ('cash','card')),
  amount_tendered numeric,
  change_given numeric,
  cashier_id uuid references profiles(id),
  created_at timestamptz not null default now()
);

-- Audit logs
create table audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id),
  action text not null,
  entity_type text,
  entity_id text,
  old_value jsonb,
  new_value jsonb,
  created_at timestamptz not null default now()
);

-- Notifications
create table notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_role text not null,
  type text not null,
  title text not null,
  body text,
  entity_type text,
  entity_id text,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
```

Enable **Realtime** on the `orders`, `order_items`, and `notifications` tables in Supabase → Table Editor → Realtime.

</details>

---

## Roles & Access

| Role | Default landing page |
|---|---|
| `waiter` | `/waiter` |
| `chef` | `/chef` |
| `cashier` | `/cashier` |

Create user accounts in **Supabase Auth** then insert a matching row in the `profiles` table with the desired role. Staff management (from the Cashier → Staff page) handles this after the first admin account is set up.

---

## PWA / Mobile

The app ships with full PWA meta tags and is optimised for **Add to Home Screen** on iOS and Android. For a full installable PWA, generate a `manifest.json` and service worker (e.g. with `vite-plugin-pwa`).

---

## License

Private — all rights reserved.
