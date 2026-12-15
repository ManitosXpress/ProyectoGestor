"use client";

import { endOfMonth, format, startOfMonth, subMonths } from "date-fns";
import { useMemo } from "react";
import {
  useAccounts,
  useCategories,
  useDebts,
  useGoals,
  usePeriodSeries,
  useProfile,
  useRates,
  useRecurring,
} from "@/hooks/queries";
import { convert } from "@/lib/currency";
import type { PlannerContext } from "@/lib/planner";
import type { Category } from "@/types/db";

export interface PlannerData {
  ctx: PlannerContext;
  categories: Category[];
  totalBalance: number;
  /** Promedios mensuales de los últimos 3 meses completos. */
  avgVariableIncome: number;
  avgVariableExpense: number;
  avgSaving: number;
  historyMonths: number;
  weekStartsOn: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  loading: boolean;
}

const iso = (d: Date) => format(d, "yyyy-MM-dd");

export function usePlannerData(): PlannerData {
  const profile = useProfile();
  const accounts = useAccounts();
  const categories = useCategories();
  const rates = useRates();
  const recurring = useRecurring();
  const debts = useDebts();
  const goals = useGoals();

  const now = useMemo(() => new Date(), []);
  const from = iso(startOfMonth(subMonths(now, 3)));
  const to = iso(endOfMonth(subMonths(now, 1)));
  const variable = usePeriodSeries(from, to, "month", true);
  const all = usePeriodSeries(from, to, "month", false);

  const base = profile.data?.base_currency ?? "BOB";
  const ctx = useMemo<PlannerContext>(
    () => ({
      recurring: recurring.data ?? [],
      debts: debts.data ?? [],
      goals: goals.data ?? [],
      accounts: accounts.data ?? [],
      base,
      rates: rates.data ?? [],
    }),
    [recurring.data, debts.data, goals.data, accounts.data, base, rates.data],
  );

  const totalBalance = useMemo(
    () => ctx.accounts.filter((a) => a.include_in_total && !a.is_archived).reduce((s, a) => s + convert(a.balance, a.currency, base, ctx.rates), 0),
    [ctx.accounts, ctx.rates, base],
  );

  const stats = useMemo(() => {
    const v = variable.data ?? [];
    const a = all.data ?? [];
    const n = Math.max(1, v.length);
    const m = Math.max(1, a.length);
    return {
      income: v.reduce((s, r) => s + r.income, 0) / n,
      expense: v.reduce((s, r) => s + r.expense, 0) / n,
      saving: a.reduce((s, r) => s + r.income - r.expense, 0) / m,
      months: a.length,
    };
  }, [variable.data, all.data]);

  return {
    ctx,
    categories: categories.data ?? [],
    totalBalance,
    avgVariableIncome: Math.round(stats.income * 100) / 100,
    avgVariableExpense: Math.round(stats.expense * 100) / 100,
    avgSaving: stats.saving,
    historyMonths: stats.months,
    weekStartsOn: (profile.data?.week_starts_on ?? 1) as PlannerData["weekStartsOn"],
    loading: profile.isLoading || accounts.isLoading || recurring.isLoading || debts.isLoading || goals.isLoading || variable.isLoading || all.isLoading,
  };
}
