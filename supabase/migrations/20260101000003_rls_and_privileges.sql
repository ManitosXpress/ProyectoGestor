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
