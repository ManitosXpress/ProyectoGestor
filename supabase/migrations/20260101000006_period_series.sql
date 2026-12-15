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
