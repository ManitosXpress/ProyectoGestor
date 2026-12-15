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
