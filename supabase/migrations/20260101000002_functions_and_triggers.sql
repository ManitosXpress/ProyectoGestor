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
