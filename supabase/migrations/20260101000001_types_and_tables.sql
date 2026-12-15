-- =====================================================================
-- FinFlow · Migración 1/4 · Extensiones, tipos, tablas e índices
-- Requiere PostgreSQL 15+ (Supabase lo cumple): se usa
-- "ON DELETE SET NULL (columna)" en claves foráneas compuestas.
-- =====================================================================

create extension if not exists pg_trgm with schema extensions;

-- ---------- Dominios y tipos -----------------------------------------
create domain public.currency_code as text check (value ~ '^[A-Z]{3}$');
create domain public.hex_color     as text check (value ~ '^#[0-9a-fA-F]{6}$');

create type public.account_type        as enum ('cash', 'bank', 'card', 'savings', 'investment');
create type public.transaction_type    as enum ('income', 'expense', 'transfer');
create type public.category_kind       as enum ('income', 'expense');
create type public.recurring_frequency as enum ('weekly', 'monthly', 'yearly');
create type public.debt_direction      as enum ('owe', 'owed');           -- owe = yo debo · owed = me deben
create type public.debt_status         as enum ('active', 'paid', 'cancelled');
create type public.goal_status         as enum ('active', 'completed', 'paused');

-- ---------- profiles --------------------------------------------------
create table public.profiles (
  id                 uuid primary key references auth.users (id) on delete cascade,
  full_name          text,
  avatar_url         text,
  base_currency      public.currency_code not null default 'BOB',
  secondary_currency public.currency_code,
  locale             text not null default 'es-BO',
  theme              text not null default 'system' check (theme in ('light', 'dark', 'system')),
  week_starts_on     smallint not null default 1 check (week_starts_on between 0 and 6),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

-- ---------- accounts --------------------------------------------------
-- `balance` lo mantienen los triggers (saldo = initial_balance + movimientos).
create table public.accounts (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references public.profiles (id) on delete cascade,
  name             text not null check (char_length(name) between 1 and 60),
  type             public.account_type not null default 'bank',
  currency         public.currency_code not null,
  initial_balance  numeric(16,2) not null default 0,
  balance          numeric(16,2) not null default 0,
  color            public.hex_color not null default '#6366f1',
  icon             text not null default 'wallet',
  include_in_total boolean not null default true,
  is_archived      boolean not null default false,
  sort_order       int not null default 0,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (id, user_id),          -- habilita FKs compuestas (aislamiento entre usuarios)
  unique (user_id, name)
);
create index accounts_user_idx on public.accounts (user_id);

-- ---------- categories (con subcategorías: 1 nivel vía parent_id) -----
create table public.categories (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  parent_id   uuid,
  name        text not null check (char_length(name) between 1 and 60),
  kind        public.category_kind not null,
  icon        text not null default 'tag',
  color       public.hex_color not null default '#8b5cf6',
  sort_order  int not null default 0,
  is_default  boolean not null default false,
  is_archived boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (id, user_id),
  foreign key (parent_id, user_id) references public.categories (id, user_id) on delete cascade,
  check (parent_id is null or parent_id <> id)
);
create unique index categories_unique_name_idx
  on public.categories (user_id, kind, coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(name));
create index categories_user_parent_idx on public.categories (user_id, parent_id);

-- ---------- exchange_rates (1 from_currency = rate to_currency) --------
create table public.exchange_rates (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles (id) on delete cascade,
  from_currency public.currency_code not null,
  to_currency   public.currency_code not null,
  rate          numeric(18,8) not null check (rate > 0),
  effective_on  date not null default current_date,
  created_at    timestamptz not null default now(),
  check (from_currency <> to_currency),
  unique (user_id, from_currency, to_currency, effective_on)
);
create index exchange_rates_lookup_idx on public.exchange_rates (user_id, from_currency, to_currency, effective_on desc);

-- ---------- recurring_payments ----------------------------------------
create table public.recurring_payments (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null references public.profiles (id) on delete cascade,
  name                  text not null check (char_length(name) between 1 and 80),
  type                  public.transaction_type not null check (type <> 'transfer'),
  amount                numeric(16,2) not null check (amount > 0),
  account_id            uuid not null,
  category_id           uuid,
  subcategory_id        uuid,
  frequency             public.recurring_frequency not null default 'monthly',
  interval_count        int not null default 1 check (interval_count between 1 and 52),
  start_on              date not null,
  end_on                date,
  next_due_on           date not null,
  occurrences_generated int not null default 0,
  auto_create           boolean not null default true,
  remind_days_before    int not null default 3 check (remind_days_before between 0 and 60),
  is_subscription       boolean not null default false,
  is_active             boolean not null default true,
  note                  text check (char_length(note) <= 500),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  unique (id, user_id),
  foreign key (account_id, user_id)     references public.accounts (id, user_id),
  foreign key (category_id, user_id)    references public.categories (id, user_id) on delete set null (category_id),
  foreign key (subcategory_id, user_id) references public.categories (id, user_id) on delete set null (subcategory_id),
  check (end_on is null or end_on >= start_on)
);
create index recurring_user_due_idx on public.recurring_payments (user_id, next_due_on) where is_active;
create index recurring_account_idx  on public.recurring_payments (account_id);

-- ---------- transactions ----------------------------------------------
-- currency / exchange_rate / amount_base / to_amount los calcula un trigger.
create table public.transactions (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null references public.profiles (id) on delete cascade,
  type                 public.transaction_type not null,
  amount               numeric(16,2) not null check (amount > 0),
  currency             public.currency_code not null,
  account_id           uuid not null,
  to_account_id        uuid,
  to_amount            numeric(16,2) check (to_amount is null or to_amount > 0),
  category_id          uuid,
  subcategory_id       uuid,
  exchange_rate        numeric(18,8) not null default 1 check (exchange_rate > 0),
  amount_base          numeric(16,2) not null default 0,
  occurred_on          date not null default current_date,
  note                 text check (char_length(note) <= 500),
  tags                 text[] not null default '{}',
  receipt_path         text,
  recurring_payment_id uuid,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  foreign key (account_id, user_id)           references public.accounts (id, user_id),
  foreign key (to_account_id, user_id)        references public.accounts (id, user_id),
  foreign key (category_id, user_id)          references public.categories (id, user_id) on delete set null (category_id),
  foreign key (subcategory_id, user_id)       references public.categories (id, user_id) on delete set null (subcategory_id),
  foreign key (recurring_payment_id, user_id) references public.recurring_payments (id, user_id) on delete set null (recurring_payment_id),
  unique (id, user_id),
  check (
    (type = 'transfer' and to_account_id is not null and to_account_id <> account_id
       and category_id is null and subcategory_id is null)
    or
    (type <> 'transfer' and to_account_id is null and to_amount is null)
  ),
  -- el recibo debe vivir en la carpeta del propio usuario: {user_id}/...
  check (receipt_path is null or split_part(receipt_path, '/', 1) = user_id::text)
);
create index transactions_user_date_idx     on public.transactions (user_id, occurred_on desc, created_at desc);
create index transactions_user_type_date_idx on public.transactions (user_id, type, occurred_on desc);
create index transactions_user_category_idx  on public.transactions (user_id, category_id, occurred_on desc);
create index transactions_account_idx        on public.transactions (account_id);
create index transactions_to_account_idx     on public.transactions (to_account_id) where to_account_id is not null;
create index transactions_subcategory_idx    on public.transactions (subcategory_id) where subcategory_id is not null;
create index transactions_recurring_idx      on public.transactions (recurring_payment_id) where recurring_payment_id is not null;
create index transactions_tags_idx           on public.transactions using gin (tags);
create index transactions_note_trgm_idx      on public.transactions using gin (note extensions.gin_trgm_ops);

-- ---------- budgets (por categoría y mes) -----------------------------
-- Se compara contra transactions.amount_base (moneda base del usuario).
create table public.budgets (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  category_id uuid not null,
  month       date not null check (month = date_trunc('month', month)::date),
  amount      numeric(16,2) not null check (amount >= 0),
  bucket      text check (bucket in ('needs', 'wants', 'savings')),   -- plantilla 50/30/20
  rollover    boolean not null default false,                          -- sobres: arrastra sobrante
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete cascade,
  unique (user_id, category_id, month)
);
create index budgets_user_month_idx on public.budgets (user_id, month);

-- ---------- goals + goal_contributions --------------------------------
create table public.goals (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles (id) on delete cascade,
  name           text not null check (char_length(name) between 1 and 80),
  target_amount  numeric(16,2) not null check (target_amount > 0),
  current_amount numeric(16,2) not null default 0,       -- = suma de aportes (trigger)
  currency       public.currency_code not null,
  deadline       date,
  icon           text not null default 'target',
  color          public.hex_color not null default '#10b981',
  account_id     uuid,
  status         public.goal_status not null default 'active',
  note           text check (char_length(note) <= 500),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (id, user_id),
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete set null (account_id)
);
create index goals_user_idx on public.goals (user_id, status);

create table public.goal_contributions (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles (id) on delete cascade,
  goal_id        uuid not null,
  amount         numeric(16,2) not null check (amount <> 0),   -- negativo = retiro
  contributed_on date not null default current_date,
  note           text check (char_length(note) <= 300),
  created_at     timestamptz not null default now(),
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete cascade
);
create index goal_contributions_goal_idx on public.goal_contributions (goal_id, contributed_on desc);
create index goal_contributions_user_idx on public.goal_contributions (user_id);

-- ---------- debts + debt_payments -------------------------------------
create table public.debts (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles (id) on delete cascade,
  direction     public.debt_direction not null,
  counterparty  text not null check (char_length(counterparty) between 1 and 80),
  description   text check (char_length(description) <= 300),
  principal     numeric(16,2) not null check (principal > 0),
  remaining     numeric(16,2) not null default 0,         -- trigger: principal - pagos
  currency      public.currency_code not null,
  interest_rate numeric(6,3) not null default 0 check (interest_rate >= 0),  -- % anual (para bola de nieve/avalancha)
  min_payment   numeric(16,2) not null default 0 check (min_payment >= 0),
  started_on    date not null default current_date,
  due_on        date,
  status        public.debt_status not null default 'active',
  note          text check (char_length(note) <= 500),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (id, user_id)
);
create index debts_user_idx on public.debts (user_id, status);

create table public.debt_payments (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles (id) on delete cascade,
  debt_id        uuid not null,
  amount         numeric(16,2) not null check (amount > 0),
  paid_on        date not null default current_date,
  note           text check (char_length(note) <= 300),
  account_id     uuid,
  transaction_id uuid,
  created_at     timestamptz not null default now(),
  foreign key (debt_id, user_id)        references public.debts (id, user_id) on delete cascade,
  foreign key (account_id, user_id)     references public.accounts (id, user_id) on delete set null (account_id),
  foreign key (transaction_id, user_id) references public.transactions (id, user_id) on delete set null (transaction_id)
);
create index debt_payments_debt_idx on public.debt_payments (debt_id, paid_on desc);
create index debt_payments_user_idx on public.debt_payments (user_id);
