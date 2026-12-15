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
