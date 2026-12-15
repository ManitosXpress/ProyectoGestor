-- =====================================================================
-- FinFlow · Datos de ejemplo para demo
-- Ejecutar en el SQL Editor DESPUÉS de las migraciones y de registrar
-- (al menos) un usuario desde la app. Carga los datos en el usuario más
-- reciente de auth.users. Se niega a correr si ese usuario ya tiene
-- transacciones. Cuentas y categorías por defecto ya existen (trigger).
-- Moneda base asumida: BOB (default del perfil).
-- =====================================================================
do $$
declare
  v_user uuid;
  v_cash uuid; v_bank uuid; v_card uuid; v_sav uuid; v_inv uuid;
  v_goal1 uuid; v_goal2 uuid; v_debt1 uuid; v_debt2 uuid; v_debt3 uuid;
begin
  select id into v_user from auth.users order by created_at desc limit 1;
  if v_user is null then
    raise exception 'No hay usuarios. Regístrate primero en la app y vuelve a ejecutar el seed.';
  end if;
  if exists (select 1 from public.transactions where user_id = v_user) then
    raise exception 'El usuario ya tiene transacciones; seed cancelado para no duplicar datos.';
  end if;

  -- Tipo de cambio editable (1 USD = 6.96 BOB)
  insert into public.exchange_rates (user_id, from_currency, to_currency, rate, effective_on)
  values (v_user, 'USD', 'BOB', 6.96, current_date - 400)
  on conflict do nothing;

  -- Cuentas
  select id into v_cash from public.accounts where user_id = v_user and name = 'Efectivo';
  update public.accounts set initial_balance = 350 where id = v_cash;

  insert into public.accounts (user_id, name, type, currency, initial_balance, color, icon)
  values (v_user, 'Banco Nacional', 'bank', 'BOB', 4200, '#3b82f6', 'landmark')
  on conflict (user_id, name) do update set initial_balance = excluded.initial_balance returning id into v_bank;

  insert into public.accounts (user_id, name, type, currency, initial_balance, color, icon)
  values (v_user, 'Tarjeta Visa', 'card', 'BOB', 0, '#ec4899', 'credit-card')
  on conflict (user_id, name) do update set initial_balance = excluded.initial_balance returning id into v_card;

  insert into public.accounts (user_id, name, type, currency, initial_balance, color, icon)
  values (v_user, 'Ahorros USD', 'savings', 'USD', 500, '#14b8a6', 'piggy-bank')
  on conflict (user_id, name) do update set initial_balance = excluded.initial_balance returning id into v_sav;

  insert into public.accounts (user_id, name, type, currency, initial_balance, color, icon)
  values (v_user, 'Fondo de inversión', 'investment', 'BOB', 3000, '#8b5cf6', 'trending-up')
  on conflict (user_id, name) do update set initial_balance = excluded.initial_balance returning id into v_inv;

  -- Ingresos y egresos de los últimos 6 meses (determinista, sin random()).
  -- day <= 28 · every = cada cuántos meses se repite · var = variación pseudo-aleatoria del monto
  with spec (kind, cat, sub, acct, day, base, var, every, note, tags) as (values
    ('income',  'Salario',          null,                     'Banco Nacional', 5,  6500, 0,   1, 'Sueldo mensual',            array['fijo']),
    ('income',  'Freelance',        null,                     'Banco Nacional', 18, 800,  600, 2, 'Proyecto freelance',        array[]::text[]),
    ('expense', 'Vivienda',         'Alquiler',               'Banco Nacional', 3,  1500, 0,   1, 'Alquiler departamento',     array['fijo']),
    ('expense', 'Vivienda',         'Servicios básicos',      'Banco Nacional', 10, 260,  90,  1, 'Luz, agua y gas',           array['fijo']),
    ('expense', 'Vivienda',         'Internet y telefonía',   'Banco Nacional', 12, 180,  0,   1, 'Internet y celular',        array['fijo']),
    ('expense', 'Alimentación',     'Supermercado',           'Banco Nacional', 4,  260,  120, 1, 'Compra semanal',            array[]::text[]),
    ('expense', 'Alimentación',     'Supermercado',           'Banco Nacional', 11, 240,  120, 1, 'Compra semanal',            array[]::text[]),
    ('expense', 'Alimentación',     'Supermercado',           'Banco Nacional', 18, 255,  120, 1, 'Compra semanal',            array[]::text[]),
    ('expense', 'Alimentación',     'Supermercado',           'Banco Nacional', 25, 230,  120, 1, 'Compra semanal',            array[]::text[]),
    ('expense', 'Alimentación',     'Restaurantes',           'Tarjeta Visa',   8,  130,  100, 1, 'Cena con amigos',           array['salidas']),
    ('expense', 'Alimentación',     'Restaurantes',           'Tarjeta Visa',   21, 95,   90,  1, 'Almuerzo fin de semana',    array['salidas']),
    ('expense', 'Alimentación',     'Cafeterías',             'Efectivo',       15, 35,   40,  1, 'Café',                      array[]::text[]),
    ('expense', 'Transporte',       'Combustible',            'Efectivo',       7,  200,  60,  1, 'Gasolina',                  array[]::text[]),
    ('expense', 'Transporte',       'Combustible',            'Efectivo',       22, 190,  60,  1, 'Gasolina',                  array[]::text[]),
    ('expense', 'Transporte',       'Taxi y apps',            'Efectivo',       14, 45,   50,  1, 'Taxi',                      array[]::text[]),
    ('expense', 'Entretenimiento',  'Streaming',              'Tarjeta Visa',   9,  55,   0,   1, 'Netflix',                   array['suscripción']),
    ('expense', 'Entretenimiento',  'Salidas',                'Tarjeta Visa',   19, 120,  150, 1, 'Cine y salida',             array['salidas']),
    ('expense', 'Salud',            'Farmacia',               'Efectivo',       16, 70,   80,  2, 'Farmacia',                  array[]::text[]),
    ('expense', 'Compras',          'Ropa',                   'Tarjeta Visa',   24, 250,  300, 2, 'Compra de ropa',            array[]::text[]),
    ('expense', 'Cuidado personal', 'Gimnasio',               'Banco Nacional', 2,  220,  0,   1, 'Mensualidad gimnasio',      array['suscripción']),
    ('expense', 'Deudas y créditos','Cuotas de préstamo',     'Banco Nacional', 15, 650,  0,   1, 'Cuota préstamo consumo',    array['fijo'])
  ),
  expanded as (
    select s.*, mo.m,
           ((date_trunc('month', current_date) - make_interval(months => mo.m))::date + (s.day - 1)) as dt
      from spec s cross join generate_series(0, 5) as mo(m)
  )
  insert into public.transactions
    (user_id, type, amount, account_id, category_id, subcategory_id, occurred_on, note, tags)
  select v_user,
         e.kind::public.transaction_type,
         (e.base + case when e.var > 0 then abs(hashtext(e.cat || coalesce(e.sub, '') || e.day || '-' || e.m)) % e.var else 0 end)::numeric(16,2),
         a.id, c.id, sc.id, e.dt, e.note, e.tags
    from expanded e
    join public.accounts   a  on a.user_id = v_user and a.name = e.acct
    join public.categories c  on c.user_id = v_user and c.parent_id is null and c.name = e.cat
    left join public.categories sc on sc.user_id = v_user and sc.parent_id = c.id and sc.name = e.sub
   where e.dt <= current_date
     and e.m % e.every = 0;

  -- Transferencias: ahorro mensual a USD (tipo de cambio automático) y pago de la tarjeta
  insert into public.transactions (user_id, type, amount, account_id, to_account_id, occurred_on, note)
  select v_user, 'transfer'::public.transaction_type, 700, v_bank, v_sav,
         (date_trunc('month', current_date) - make_interval(months => m))::date + 5, 'Ahorro mensual en USD'
    from generate_series(0, 5) m
   where (date_trunc('month', current_date) - make_interval(months => m))::date + 5 <= current_date;

  insert into public.transactions (user_id, type, amount, account_id, to_account_id, occurred_on, note)
  select v_user, 'transfer'::public.transaction_type, 600, v_bank, v_card,
         (date_trunc('month', current_date) - make_interval(months => m))::date + 27, 'Pago de tarjeta Visa'
    from generate_series(0, 5) m
   where (date_trunc('month', current_date) - make_interval(months => m))::date + 27 <= current_date;

  -- Presupuestos (mes actual y 2 anteriores)
  insert into public.budgets (user_id, category_id, month, amount, bucket)
  select v_user, c.id, (date_trunc('month', current_date) - make_interval(months => m))::date, b.amount, b.bucket
    from (values ('Alimentación', 1400, 'needs'), ('Vivienda', 2000, 'needs'), ('Transporte', 500, 'needs'),
                 ('Salud', 300, 'needs'), ('Entretenimiento', 400, 'wants'), ('Compras', 500, 'wants')) as b (cat, amount, bucket)
    cross join generate_series(0, 2) m
    join public.categories c on c.user_id = v_user and c.parent_id is null and c.kind = 'expense' and c.name = b.cat;

  -- Metas y aportes
  insert into public.goals (user_id, name, target_amount, currency, deadline, icon, color)
  values (v_user, 'Fondo de emergencia', 20000, 'BOB', current_date + 300, 'shield', '#10b981') returning id into v_goal1;
  insert into public.goals (user_id, name, target_amount, currency, deadline, icon, color)
  values (v_user, 'Viaje a Europa', 3000, 'USD', current_date + 420, 'plane', '#3b82f6') returning id into v_goal2;

  insert into public.goal_contributions (user_id, goal_id, amount, contributed_on, note)
  select v_user, v_goal1, 1000 + g * 150, (date_trunc('month', current_date) - make_interval(months => g))::date + 9, 'Aporte mensual'
    from generate_series(0, 4) g
   where (date_trunc('month', current_date) - make_interval(months => g))::date + 9 <= current_date;
  insert into public.goal_contributions (user_id, goal_id, amount, contributed_on, note)
  select v_user, v_goal2, 150, (date_trunc('month', current_date) - make_interval(months => g))::date + 12, 'Aporte viaje'
    from generate_series(0, 2) g
   where (date_trunc('month', current_date) - make_interval(months => g))::date + 12 <= current_date;

  -- Deudas (2 que debo, 1 que me deben) y pagos parciales
  insert into public.debts (user_id, direction, counterparty, description, principal, currency, interest_rate, min_payment, started_on, due_on)
  values (v_user, 'owe', 'Banco Mercantil', 'Préstamo de consumo', 12000, 'BOB', 11.5, 650, current_date - 120, current_date + 600)
  returning id into v_debt1;
  insert into public.debts (user_id, direction, counterparty, description, principal, currency, interest_rate, min_payment, started_on, due_on)
  values (v_user, 'owe', 'Tienda Electro', 'Crédito de laptop', 3500, 'BOB', 0, 350, current_date - 60, current_date + 240)
  returning id into v_debt2;
  insert into public.debts (user_id, direction, counterparty, description, principal, currency, interest_rate, min_payment, started_on, due_on)
  values (v_user, 'owed', 'Carlos Rojas', 'Préstamo personal', 800, 'BOB', 0, 0, current_date - 45, current_date + 30)
  returning id into v_debt3;

  insert into public.debt_payments (user_id, debt_id, amount, paid_on, account_id, note)
  select v_user, v_debt1, 650, (date_trunc('month', current_date) - make_interval(months => m))::date + 14, v_bank, 'Cuota mensual'
    from generate_series(1, 3) m;
  insert into public.debt_payments (user_id, debt_id, amount, paid_on, account_id, note)
  values (v_user, v_debt2, 350, current_date - 30, v_bank, 'Primera cuota'),
         (v_user, v_debt3, 200, current_date - 10, v_cash, 'Abono de Carlos');

  -- Pagos recurrentes y suscripciones (próximos vencimientos en los siguientes días)
  insert into public.recurring_payments
    (user_id, name, type, amount, account_id, category_id, subcategory_id, frequency, start_on, is_subscription)
  select v_user, r.name, r.kind::public.transaction_type, r.amount, a.id, c.id, sc.id, r.freq::public.recurring_frequency,
         current_date + r.offset_days, r.is_sub
    from (values
      ('Netflix',          'expense',  55, 'Tarjeta Visa',   'Entretenimiento',  'Streaming', 'monthly', 5,  true),
      ('Spotify',          'expense',  35, 'Tarjeta Visa',   'Entretenimiento',  'Streaming', 'monthly', 9,  true),
      ('Gimnasio',         'expense', 220, 'Banco Nacional', 'Cuidado personal', 'Gimnasio',  'monthly', 14, true),
      ('Alquiler',         'expense',1500, 'Banco Nacional', 'Vivienda',         'Alquiler',  'monthly', 20, false),
      ('Sueldo',           'income', 6500, 'Banco Nacional', 'Salario',           null,       'monthly', 16, false),
      ('Seguro del auto',  'expense', 900, 'Banco Nacional', 'Transporte',        null,       'yearly',  75, false)
    ) as r (name, kind, amount, acct, cat, sub, freq, offset_days, is_sub)
    join public.accounts   a  on a.user_id = v_user and a.name = r.acct
    join public.categories c  on c.user_id = v_user and c.parent_id is null and c.name = r.cat
    left join public.categories sc on sc.user_id = v_user and sc.parent_id = c.id and sc.name = r.sub;

  raise notice 'Seed completado para el usuario %', v_user;
end $$;
