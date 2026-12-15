-- FinFlow: esquema completo (migraciones 1-7). Pegar tal cual en Supabase > SQL Editor y pulsar Run.

-- >>>>>>>>>> migrations/20260101000001_types_and_tables.sql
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

-- >>>>>>>>>> migrations/20260101000002_functions_and_triggers.sql
-- =====================================================================
-- FinFlow · Migración 2/4 · Funciones y triggers
-- Todas las funciones fijan search_path = '' (referencias calificadas)
-- para evitar secuestro de esquema en funciones SECURITY DEFINER.
-- =====================================================================

-- ---------- updated_at genérico ---------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['profiles','accounts','categories','transactions','budgets','goals','recurring_payments','debts']
  loop
    execute format('create trigger set_updated_at before update on public.%I
                    for each row execute function public.set_updated_at()', t);
  end loop;
end $$;

-- ---------- Tipo de cambio --------------------------------------------
-- 1 p_from = N p_to. Busca (1) tasa directa vigente a la fecha, (2) inversa,
-- (3) la tasa más cercana en el tiempo, (4) 1 si el usuario aún no definió ninguna.
-- SECURITY INVOKER: respeta RLS (solo ve las tasas del propio usuario).
create or replace function public.get_exchange_rate(p_user uuid, p_from text, p_to text, p_on date default current_date)
returns numeric language plpgsql stable set search_path = '' as $$
declare v numeric;
begin
  if p_from = p_to then return 1; end if;

  select rate into v from public.exchange_rates
   where user_id = p_user and from_currency = p_from and to_currency = p_to and effective_on <= p_on
   order by effective_on desc limit 1;
  if v is not null then return v; end if;

  select 1 / rate into v from public.exchange_rates
   where user_id = p_user and from_currency = p_to and to_currency = p_from and effective_on <= p_on
   order by effective_on desc limit 1;
  if v is not null then return v; end if;

  select rate into v from public.exchange_rates
   where user_id = p_user and from_currency = p_from and to_currency = p_to
   order by abs(effective_on - p_on) limit 1;
  if v is not null then return v; end if;

  select 1 / rate into v from public.exchange_rates
   where user_id = p_user and from_currency = p_to and to_currency = p_from
   order by abs(effective_on - p_on) limit 1;

  return coalesce(v, 1);
end $$;

-- ---------- Categorías: coherencia padre/hijo -------------------------
create or replace function public.categories_guard()
returns trigger language plpgsql set search_path = '' as $$
declare v_kind public.category_kind; v_grand uuid;
begin
  if new.parent_id is not null then
    select kind, parent_id into v_kind, v_grand
      from public.categories where id = new.parent_id and user_id = new.user_id;
    if v_kind is distinct from new.kind then
      raise exception 'La subcategoría debe ser del mismo tipo que su categoría';
    end if;
    if v_grand is not null then
      raise exception 'Solo se permite un nivel de subcategorías';
    end if;
  end if;
  return new;
end $$;

create trigger categories_guard before insert or update on public.categories
  for each row execute function public.categories_guard();

-- ---------- Cuentas: saldo --------------------------------------------
-- El cliente no puede escribir `balance` (ver privilegios por columna en la migración 3);
-- aquí se fuerza igualmente para el INSERT y se ajusta al editar el saldo inicial.
create or replace function public.accounts_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.balance := new.initial_balance;
  elsif new.initial_balance is distinct from old.initial_balance then
    new.balance := old.balance + (new.initial_balance - old.initial_balance);
  end if;
  return new;
end $$;

create trigger accounts_guard before insert or update on public.accounts
  for each row execute function public.accounts_guard();

-- ---------- Transacciones: normalización (BEFORE) ---------------------
create or replace function public.transactions_before_write()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_cur  text; v_to_cur text; v_base text;
  v_kind public.category_kind; v_parent uuid;
begin
  select currency into v_cur from public.accounts where id = new.account_id and user_id = new.user_id;
  if v_cur is null then raise exception 'Cuenta de origen inválida'; end if;
  new.currency := v_cur;

  select base_currency into v_base from public.profiles where id = new.user_id;
  new.exchange_rate := public.get_exchange_rate(new.user_id, v_cur, v_base, new.occurred_on);
  new.amount_base   := round(new.amount * new.exchange_rate, 2);

  if new.type = 'transfer' then
    select currency into v_to_cur from public.accounts where id = new.to_account_id and user_id = new.user_id;
    if v_to_cur is null then raise exception 'Cuenta de destino inválida'; end if;
    if v_to_cur = v_cur then
      new.to_amount := new.amount;
    elsif new.to_amount is null then
      new.to_amount := round(new.amount * public.get_exchange_rate(new.user_id, v_cur, v_to_cur, new.occurred_on), 2);
    end if;
  else
    if new.category_id is not null then
      select kind into v_kind from public.categories where id = new.category_id and user_id = new.user_id;
      if v_kind::text is distinct from new.type::text then
        raise exception 'La categoría no corresponde al tipo de transacción';
      end if;
    end if;
    if new.subcategory_id is not null then
      select parent_id into v_parent from public.categories where id = new.subcategory_id and user_id = new.user_id;
      if v_parent is distinct from new.category_id then
        raise exception 'La subcategoría no pertenece a la categoría elegida';
      end if;
    end if;
  end if;
  return new;
end $$;

create trigger transactions_before_write before insert or update on public.transactions
  for each row execute function public.transactions_before_write();

-- ---------- Transacciones: saldos (AFTER) -----------------------------
create or replace function public.apply_tx_effect(p_tx public.transactions, p_sign int)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_tx.type = 'income' then
    update public.accounts set balance = balance + p_sign * p_tx.amount where id = p_tx.account_id;
  elsif p_tx.type = 'expense' then
    update public.accounts set balance = balance - p_sign * p_tx.amount where id = p_tx.account_id;
  else
    update public.accounts set balance = balance - p_sign * p_tx.amount where id = p_tx.account_id;
    update public.accounts set balance = balance + p_sign * coalesce(p_tx.to_amount, p_tx.amount) where id = p_tx.to_account_id;
  end if;
end $$;

create or replace function public.transactions_after_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then perform public.apply_tx_effect(old, -1); end if;
  if tg_op in ('INSERT', 'UPDATE') then perform public.apply_tx_effect(new,  1); end if;
  return null;
end $$;

create trigger transactions_after_change after insert or update or delete on public.transactions
  for each row execute function public.transactions_after_change();

-- ---------- Metas -----------------------------------------------------
create or replace function public.goals_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status <> 'paused' then
    new.status := case when new.current_amount >= new.target_amount then 'completed' else 'active' end;
  end if;
  return new;
end $$;

create trigger goals_guard before insert or update on public.goals
  for each row execute function public.goals_guard();

create or replace function public.recalc_goal(p_goal uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.goals g
     set current_amount = coalesce((select sum(c.amount) from public.goal_contributions c where c.goal_id = g.id), 0)
   where g.id = p_goal;
end $$;

create or replace function public.goal_contributions_after_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then perform public.recalc_goal(old.goal_id); end if;
  if tg_op in ('INSERT', 'UPDATE') then perform public.recalc_goal(new.goal_id); end if;
  return null;
end $$;

create trigger goal_contributions_after_change after insert or update or delete on public.goal_contributions
  for each row execute function public.goal_contributions_after_change();

-- ---------- Deudas ----------------------------------------------------
-- `remaining` = principal - pagos (el interés se refleja en el monto de cada pago).
create or replace function public.debts_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.remaining := new.principal;
  else
    new.remaining := greatest(new.principal - coalesce(
      (select sum(p.amount) from public.debt_payments p where p.debt_id = new.id), 0), 0);
  end if;
  if new.status <> 'cancelled' then
    new.status := case when new.remaining = 0 then 'paid' else 'active' end;
  end if;
  return new;
end $$;

create trigger debts_guard before insert or update on public.debts
  for each row execute function public.debts_guard();

create or replace function public.debt_payments_after_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- Un UPDATE "vacío" dispara debts_guard, que recalcula remaining y status.
  if tg_op in ('UPDATE', 'DELETE') then update public.debts set updated_at = now() where id = old.debt_id; end if;
  if tg_op in ('INSERT', 'UPDATE') then update public.debts set updated_at = now() where id = new.debt_id; end if;
  return null;
end $$;

create trigger debt_payments_after_change after insert or update or delete on public.debt_payments
  for each row execute function public.debt_payments_after_change();

-- ---------- Pagos recurrentes -----------------------------------------
-- n-ésima ocurrencia calculada desde la fecha de inicio (evita deriva 31 → 28 → 28...).
create or replace function public.recurring_occurrence(p_start date, p_freq public.recurring_frequency, p_step int, p_n int)
returns date language sql immutable set search_path = '' as $$
  select case p_freq
    when 'weekly'  then p_start + (p_step * p_n * 7)
    when 'monthly' then (p_start + make_interval(months => p_step * p_n))::date
    when 'yearly'  then (p_start + make_interval(years  => p_step * p_n))::date
  end
$$;

create or replace function public.recurring_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.next_due_on := new.start_on;
    new.occurrences_generated := 0;
  elsif (new.frequency, new.interval_count) is distinct from (old.frequency, old.interval_count) then
    -- cambia la cadencia: se reinicia la serie desde el próximo vencimiento
    new.start_on := old.next_due_on;
    new.next_due_on := old.next_due_on;
    new.occurrences_generated := 0;
  end if;
  return new;
end $$;

create trigger recurring_guard before insert or update on public.recurring_payments
  for each row execute function public.recurring_guard();

-- Genera las transacciones vencidas hasta p_until.
--  · Usuario autenticado: solo procesa lo suyo (la app la llama al abrir).
--  · service_role / cron: p_user = null procesa a todos.
create or replace function public.generate_recurring_transactions(p_until date default current_date, p_user uuid default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  r public.recurring_payments%rowtype;
  v_uid uuid := auth.uid();
  v_count int := 0;
  v_guard int;
begin
  if v_uid is not null then p_user := v_uid; end if;

  for r in
    select * from public.recurring_payments
     where is_active and auto_create and next_due_on <= p_until
       and (end_on is null or next_due_on <= end_on)
       and (p_user is null or user_id = p_user)
     for update skip locked
  loop
    v_guard := 0;
    while r.next_due_on <= p_until and (r.end_on is null or r.next_due_on <= r.end_on) and v_guard < 500 loop
      insert into public.transactions
        (user_id, type, amount, account_id, category_id, subcategory_id, occurred_on, note, tags, recurring_payment_id)
      values
        (r.user_id, r.type, r.amount, r.account_id, r.category_id, r.subcategory_id, r.next_due_on, r.name,
         case when r.is_subscription then array['suscripción'] else '{}'::text[] end, r.id);

      r.occurrences_generated := r.occurrences_generated + 1;
      r.next_due_on := public.recurring_occurrence(r.start_on, r.frequency, r.interval_count, r.occurrences_generated);
      v_count := v_count + 1;
      v_guard := v_guard + 1;
    end loop;

    update public.recurring_payments
       set occurrences_generated = r.occurrences_generated,
           next_due_on = r.next_due_on,
           is_active = case when r.end_on is not null and r.next_due_on > r.end_on then false else is_active end
     where id = r.id;
  end loop;

  return v_count;
end $$;

-- ---------- Categorías por defecto ------------------------------------
create or replace function public.seed_default_categories(p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_data jsonb := $json$[
    {"name":"Alimentación","kind":"expense","icon":"utensils","color":"#f97316","subs":["Supermercado","Restaurantes","Delivery","Cafeterías"]},
    {"name":"Vivienda","kind":"expense","icon":"home","color":"#6366f1","subs":["Alquiler","Servicios básicos","Internet y telefonía","Mantenimiento del hogar"]},
    {"name":"Transporte","kind":"expense","icon":"car","color":"#0ea5e9","subs":["Combustible","Transporte público","Taxi y apps","Mantenimiento del vehículo"]},
    {"name":"Salud","kind":"expense","icon":"heart-pulse","color":"#ef4444","subs":["Farmacia","Consultas médicas","Seguro médico"]},
    {"name":"Educación","kind":"expense","icon":"graduation-cap","color":"#8b5cf6","subs":["Cursos","Libros y materiales"]},
    {"name":"Entretenimiento","kind":"expense","icon":"clapperboard","color":"#ec4899","subs":["Streaming","Salidas","Videojuegos","Viajes"]},
    {"name":"Compras","kind":"expense","icon":"shopping-bag","color":"#f59e0b","subs":["Ropa","Tecnología","Hogar"]},
    {"name":"Suscripciones","kind":"expense","icon":"repeat","color":"#14b8a6","subs":["Software","Membresías"]},
    {"name":"Familia","kind":"expense","icon":"users","color":"#d946ef","subs":["Hijos","Mascotas"]},
    {"name":"Cuidado personal","kind":"expense","icon":"sparkles","color":"#06b6d4","subs":["Gimnasio","Peluquería y belleza"]},
    {"name":"Deudas y créditos","kind":"expense","icon":"landmark","color":"#64748b","subs":["Cuotas de préstamo","Intereses"]},
    {"name":"Impuestos y comisiones","kind":"expense","icon":"receipt","color":"#78716c","subs":["Impuestos","Comisiones bancarias"]},
    {"name":"Regalos y donaciones","kind":"expense","icon":"gift","color":"#fb7185","subs":[]},
    {"name":"Otros gastos","kind":"expense","icon":"ellipsis","color":"#94a3b8","subs":[]},
    {"name":"Salario","kind":"income","icon":"briefcase","color":"#10b981","subs":[]},
    {"name":"Negocio","kind":"income","icon":"store","color":"#22c55e","subs":[]},
    {"name":"Freelance","kind":"income","icon":"laptop","color":"#14b8a6","subs":[]},
    {"name":"Inversiones","kind":"income","icon":"trending-up","color":"#0ea5e9","subs":["Intereses","Dividendos"]},
    {"name":"Regalos recibidos","kind":"income","icon":"gift","color":"#a3e635","subs":[]},
    {"name":"Reembolsos","kind":"income","icon":"undo-2","color":"#2dd4bf","subs":[]},
    {"name":"Otros ingresos","kind":"income","icon":"plus-circle","color":"#84cc16","subs":[]}
  ]$json$;
  v_item jsonb; v_parent uuid; v_sub text; v_i int := 0; v_s int;
begin
  for v_item in select * from jsonb_array_elements(v_data) loop
    v_i := v_i + 1;
    v_parent := null;

    insert into public.categories (user_id, name, kind, icon, color, sort_order, is_default)
    values (p_user, v_item->>'name', (v_item->>'kind')::public.category_kind, v_item->>'icon', v_item->>'color', v_i, true)
    on conflict do nothing
    returning id into v_parent;

    if v_parent is null then
      select id into v_parent from public.categories
       where user_id = p_user and parent_id is null
         and kind = (v_item->>'kind')::public.category_kind and lower(name) = lower(v_item->>'name');
    end if;

    v_s := 0;
    for v_sub in select jsonb_array_elements_text(v_item->'subs') loop
      v_s := v_s + 1;
      insert into public.categories (user_id, parent_id, name, kind, icon, color, sort_order, is_default)
      values (p_user, v_parent, v_sub, (v_item->>'kind')::public.category_kind, v_item->>'icon', v_item->>'color', v_s, true)
      on conflict do nothing;
    end loop;
  end loop;
end $$;

-- ---------- Alta de usuario -------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_cur text;
begin
  insert into public.profiles (id, full_name, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    new.raw_user_meta_data->>'avatar_url'
  );

  perform public.seed_default_categories(new.id);

  select base_currency into v_cur from public.profiles where id = new.id;
  insert into public.accounts (user_id, name, type, currency, icon, color)
  values (new.id, 'Efectivo', 'cash', v_cur, 'banknote', '#10b981');

  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- RPCs para el usuario autenticado --------------------------
-- Recalcula exchange_rate / amount_base de todas las transacciones
-- (usar tras cambiar la moneda base o editar tipos de cambio).
create or replace function public.recalculate_base_amounts()
returns void language sql set search_path = '' as $$
  update public.transactions set updated_at = now() where user_id = (select auth.uid());
$$;

create or replace function public.restore_default_categories()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'No autenticado'; end if;
  perform public.seed_default_categories(auth.uid());
end $$;

-- "Eliminar todos mis datos": vacía datos financieros y deja la cuenta lista de nuevo.
-- Los archivos de recibos se borran desde la app con la API de Storage.
create or replace function public.delete_my_data()
returns void language plpgsql security definer set search_path = '' as $$
declare v uuid := auth.uid(); v_cur text;
begin
  if v is null then raise exception 'No autenticado'; end if;

  delete from public.debt_payments       where user_id = v;
  delete from public.debts               where user_id = v;
  delete from public.goal_contributions  where user_id = v;
  delete from public.goals               where user_id = v;
  delete from public.transactions        where user_id = v;
  delete from public.recurring_payments  where user_id = v;
  delete from public.budgets             where user_id = v;
  delete from public.exchange_rates      where user_id = v;
  delete from public.accounts            where user_id = v;
  delete from public.categories          where user_id = v;

  perform public.seed_default_categories(v);
  select base_currency into v_cur from public.profiles where id = v;
  insert into public.accounts (user_id, name, type, currency, icon, color)
  values (v, 'Efectivo', 'cash', v_cur, 'banknote', '#10b981');
end $$;

-- ---------- Permisos de ejecución -------------------------------------
-- Funciones internas: nadie las llama por RPC.
revoke all on function public.apply_tx_effect(public.transactions, int)  from public, anon, authenticated;
revoke all on function public.recalc_goal(uuid)                          from public, anon, authenticated;
revoke all on function public.seed_default_categories(uuid)              from public, anon, authenticated;
revoke all on function public.handle_new_user()                          from public, anon, authenticated;
-- RPCs públicas solo para usuarios con sesión (anon queda fuera).
revoke all on function public.generate_recurring_transactions(date, uuid) from public, anon;
revoke all on function public.recalculate_base_amounts()                  from public, anon;
revoke all on function public.restore_default_categories()                from public, anon;
revoke all on function public.delete_my_data()                            from public, anon;
grant execute on function public.generate_recurring_transactions(date, uuid) to authenticated, service_role;
grant execute on function public.recalculate_base_amounts()                  to authenticated;
grant execute on function public.restore_default_categories()                to authenticated;
grant execute on function public.delete_my_data()                            to authenticated;

-- >>>>>>>>>> migrations/20260101000003_rls_and_privileges.sql
-- =====================================================================
-- FinFlow · Migración 3/4 · Row Level Security y privilegios
-- Regla: cada usuario solo ve y modifica filas con user_id = auth.uid().
-- (select auth.uid()) se evalúa una vez por consulta (mejor rendimiento).
-- =====================================================================

-- ---------- Activar RLS en TODAS las tablas ---------------------------
alter table public.profiles            enable row level security;
alter table public.accounts            enable row level security;
alter table public.categories          enable row level security;
alter table public.exchange_rates      enable row level security;
alter table public.recurring_payments  enable row level security;
alter table public.transactions        enable row level security;
alter table public.budgets             enable row level security;
alter table public.goals               enable row level security;
alter table public.goal_contributions  enable row level security;
alter table public.debts               enable row level security;
alter table public.debt_payments       enable row level security;

-- ---------- profiles (la fila la crea el trigger; se borra con auth.users) ----
create policy profiles_select_own on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- ---------- Resto de tablas: una política "dueño" por tabla -----------
do $$
declare t text;
begin
  foreach t in array array[
    'accounts','categories','exchange_rates','recurring_payments','transactions',
    'budgets','goals','goal_contributions','debts','debt_payments'
  ]
  loop
    execute format(
      'create policy %I on public.%I for all to authenticated
         using (user_id = (select auth.uid()))
         with check (user_id = (select auth.uid()))',
      t || '_owner_all', t);
  end loop;
end $$;

-- ---------- Privilegios de tabla --------------------------------------
-- El rol anónimo no necesita nada en el esquema público.
revoke all on all tables in schema public from anon;

-- Columnas mantenidas por triggers: el cliente no puede escribirlas
-- (se concede UPDATE solo sobre las columnas editables).
revoke update on public.accounts from authenticated;
grant update (name, type, initial_balance, color, icon, include_in_total, is_archived, sort_order)
  on public.accounts to authenticated;                 -- currency y balance: inmutables desde el cliente

revoke update on public.goals from authenticated;
grant update (name, target_amount, deadline, icon, color, account_id, status, note)
  on public.goals to authenticated;                    -- current_amount: solo vía aportes

revoke update on public.debts from authenticated;
grant update (direction, counterparty, description, principal, interest_rate, min_payment,
              started_on, due_on, status, note)
  on public.debts to authenticated;                    -- remaining: solo vía pagos

revoke update on public.recurring_payments from authenticated;
grant update (name, type, amount, account_id, category_id, subcategory_id, frequency, interval_count,
              end_on, auto_create, remind_days_before, is_subscription, is_active, note)
  on public.recurring_payments to authenticated;       -- next_due_on / occurrences: solo el servidor

revoke update on public.profiles from authenticated;
grant update (full_name, avatar_url, base_currency, secondary_currency, locale, theme, week_starts_on)
  on public.profiles to authenticated;
revoke insert, delete on public.profiles from authenticated;

-- >>>>>>>>>> migrations/20260101000004_storage_receipts.sql
-- =====================================================================
-- FinFlow · Migración 4/4 · Bucket privado de recibos
-- Convención de ruta:  receipts/{user_id}/{transaction_id}/{archivo}
-- La primera carpeta DEBE ser el uid del dueño; las políticas lo exigen.
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'receipts', 'receipts', false, 5242880,   -- 5 MB
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy receipts_select_own on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy receipts_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'receipts' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy receipts_update_own on storage.objects for update to authenticated
  using (bucket_id = 'receipts' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'receipts' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy receipts_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'receipts' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- >>>>>>>>>> migrations/20260101000005_dashboard_functions.sql
-- =====================================================================
-- FinFlow · Migración 5 · Agregaciones para dashboard y reportes
-- SECURITY INVOKER: RLS sigue aplicando; además se filtra por auth.uid().
-- Las transferencias se excluyen (son movimientos internos).
-- Los montos están en la moneda base del usuario (transactions.amount_base).
-- =====================================================================

-- Ingresos y egresos por mes dentro de [p_from, p_to]
create or replace function public.monthly_summary(p_from date, p_to date)
returns table (month date, income numeric, expense numeric)
language sql stable set search_path = '' as $$
  select date_trunc('month', t.occurred_on)::date,
         coalesce(sum(t.amount_base) filter (where t.type = 'income'), 0),
         coalesce(sum(t.amount_base) filter (where t.type = 'expense'), 0)
    from public.transactions t
   where t.user_id = (select auth.uid())
     and t.occurred_on between p_from and p_to
     and t.type in ('income', 'expense')
   group by 1
   order by 1
$$;

-- Total por categoría (categoría principal; NULL = sin categoría) dentro de [p_from, p_to]
create or replace function public.category_spending(p_from date, p_to date, p_kind public.transaction_type)
returns table (category_id uuid, total numeric)
language sql stable set search_path = '' as $$
  select t.category_id, sum(t.amount_base)
    from public.transactions t
   where t.user_id = (select auth.uid())
     and t.occurred_on between p_from and p_to
     and t.type = p_kind
     and p_kind <> 'transfer'
   group by t.category_id
   order by 2 desc
$$;

revoke all on function public.monthly_summary(date, date)                              from public, anon;
revoke all on function public.category_spending(date, date, public.transaction_type)   from public, anon;
grant execute on function public.monthly_summary(date, date)                            to authenticated;
grant execute on function public.category_spending(date, date, public.transaction_type) to authenticated;

-- >>>>>>>>>> migrations/20260101000006_period_series.sql
-- =====================================================================
-- FinFlow · Migración 6 · Serie de ingresos/egresos por día, semana o mes
-- Para reportes (por período) y proyecciones (promedio de gasto "variable",
-- es decir, excluyendo lo generado por pagos recurrentes).
-- SECURITY INVOKER: RLS aplica; transferencias excluidas; montos en moneda base.
-- =====================================================================
create or replace function public.period_series(
  p_from date,
  p_to date,
  p_bucket text default 'month',
  p_exclude_recurring boolean default false
)
returns table (bucket date, income numeric, expense numeric)
language sql stable set search_path = '' as $$
  select date_trunc(case when p_bucket in ('day', 'week', 'month') then p_bucket else 'month' end, t.occurred_on)::date,
         coalesce(sum(t.amount_base) filter (where t.type = 'income'), 0),
         coalesce(sum(t.amount_base) filter (where t.type = 'expense'), 0)
    from public.transactions t
   where t.user_id = (select auth.uid())
     and t.occurred_on between p_from and p_to
     and t.type in ('income', 'expense')
     and (not p_exclude_recurring or t.recurring_payment_id is null)
   group by 1
   order by 1
$$;

revoke all on function public.period_series(date, date, text, boolean) from public, anon;
grant execute on function public.period_series(date, date, text, boolean) to authenticated;

-- >>>>>>>>>> migrations/20260101000007_explicit_grants.sql
-- =====================================================================
-- FinFlow · Migración 7 · Privilegios explícitos (idempotente)
-- Los proyectos nuevos de Supabase ya no conceden automáticamente permisos a las tablas
-- creadas por SQL en el esquema public. Sin esto, la API responde
-- "permission denied for table ..." (42501) aunque las políticas RLS sean correctas.
-- La seguridad real sigue siendo RLS (cada usuario solo ve sus filas).
-- =====================================================================

grant usage on schema public to anon, authenticated, service_role;

-- Usuarios con sesión: CRUD (filtrado por RLS). service_role: todo (solo servidor).
grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
-- El rol anónimo no necesita nada del esquema público.
revoke all on all tables in schema public from anon;

-- Se reaplican las restricciones por columna (el GRANT anterior devuelve UPDATE completo).
revoke update on public.accounts from authenticated;
grant update (name, type, initial_balance, color, icon, include_in_total, is_archived, sort_order)
  on public.accounts to authenticated;

revoke update on public.goals from authenticated;
grant update (name, target_amount, deadline, icon, color, account_id, status, note)
  on public.goals to authenticated;

revoke update on public.debts from authenticated;
grant update (direction, counterparty, description, principal, interest_rate, min_payment,
              started_on, due_on, status, note)
  on public.debts to authenticated;

revoke update on public.recurring_payments from authenticated;
grant update (name, type, amount, account_id, category_id, subcategory_id, frequency, interval_count,
              end_on, auto_create, remind_days_before, is_subscription, is_active, note)
  on public.recurring_payments to authenticated;

revoke update on public.profiles from authenticated;
grant update (full_name, avatar_url, base_currency, secondary_currency, locale, theme, week_starts_on)
  on public.profiles to authenticated;
revoke insert, delete on public.profiles from authenticated;

-- Funciones auxiliares que los triggers (SECURITY INVOKER) llaman con el rol del usuario.
grant execute on function public.get_exchange_rate(uuid, text, text, date) to authenticated, service_role;
grant execute on function public.recurring_occurrence(date, public.recurring_frequency, int, int) to authenticated, service_role;

