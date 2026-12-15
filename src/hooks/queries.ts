"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import type {
  Account,
  Budget,
  Category,
  Debt,
  DebtPayment,
  ExchangeRate,
  Goal,
  GoalContribution,
  Profile,
  RecurringPayment,
  Transaction,
  TransactionType,
} from "@/types/db";

export const PAGE_SIZE = 20;

interface SupabaseErrorLike {
  message?: string;
  code?: string;
  details?: string | null;
  hint?: string | null;
}

/** Los errores de PostgREST son objetos planos (no `Error`): se convierten para conservar el mensaje, código y pista. */
function toError(e: SupabaseErrorLike): Error {
  const extra = [e.code, e.details, e.hint].filter(Boolean).join(" · ");
  return new Error(`${e.message ?? "Error de base de datos"}${extra ? ` (${extra})` : ""}`);
}

export const queryKeys = {
  profile: ["profile"] as const,
  accounts: ["accounts"] as const,
  categories: ["categories"] as const,
  rates: ["exchange-rates"] as const,
  transactions: ["transactions"] as const,
};

export function useProfile() {
  return useQuery({
    queryKey: queryKeys.profile,
    queryFn: async (): Promise<Profile | null> => {
      const { data, error } = await createClient().from("profiles").select("*").maybeSingle();
      if (error) throw toError(error);
      return data as Profile | null;
    },
  });
}

export function useAccounts() {
  return useQuery({
    queryKey: queryKeys.accounts,
    queryFn: async (): Promise<Account[]> => {
      const { data, error } = await createClient()
        .from("accounts")
        .select("*")
        .order("sort_order")
        .order("created_at");
      if (error) throw toError(error);
      return ((data ?? []) as Account[]).map((a) => ({
        ...a,
        balance: Number(a.balance),
        initial_balance: Number(a.initial_balance),
      }));
    },
  });
}

export function useCategories() {
  return useQuery({
    queryKey: queryKeys.categories,
    queryFn: async (): Promise<Category[]> => {
      const { data, error } = await createClient().from("categories").select("*").order("sort_order").order("name");
      if (error) throw toError(error);
      return (data ?? []) as Category[];
    },
  });
}

/** Ordenadas por fecha efectiva descendente: la primera coincidencia es la vigente. */
export function useRates() {
  return useQuery({
    queryKey: queryKeys.rates,
    queryFn: async (): Promise<ExchangeRate[]> => {
      const { data, error } = await createClient()
        .from("exchange_rates")
        .select("*")
        .order("effective_on", { ascending: false });
      if (error) throw toError(error);
      return ((data ?? []) as ExchangeRate[]).map((r) => ({ ...r, rate: Number(r.rate) }));
    },
  });
}

export interface TransactionFilters {
  search: string;
  type: TransactionType | "";
  accountId: string;
  categoryId: string;
  from: string;
  to: string;
  minAmount: string;
  maxAmount: string;
}

export const EMPTY_FILTERS: TransactionFilters = {
  search: "",
  type: "",
  accountId: "",
  categoryId: "",
  from: "",
  to: "",
  minAmount: "",
  maxAmount: "",
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function useTransactions(filters: TransactionFilters, page: number) {
  return useQuery({
    queryKey: [...queryKeys.transactions, filters, page],
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<{ rows: Transaction[]; count: number }> => {
      const from = page * PAGE_SIZE;
      let query = createClient()
        .from("transactions")
        .select("*", { count: "exact" })
        .order("occurred_on", { ascending: false })
        .order("created_at", { ascending: false })
        .range(from, from + PAGE_SIZE - 1);

      if (filters.type) query = query.eq("type", filters.type);
      if (filters.accountId && UUID_RE.test(filters.accountId))
        query = query.or(`account_id.eq.${filters.accountId},to_account_id.eq.${filters.accountId}`);
      if (filters.categoryId && UUID_RE.test(filters.categoryId))
        query = query.or(`category_id.eq.${filters.categoryId},subcategory_id.eq.${filters.categoryId}`);
      if (filters.from) query = query.gte("occurred_on", filters.from);
      if (filters.to) query = query.lte("occurred_on", filters.to);
      if (filters.minAmount !== "" && !Number.isNaN(Number(filters.minAmount))) query = query.gte("amount", Number(filters.minAmount));
      if (filters.maxAmount !== "" && !Number.isNaN(Number(filters.maxAmount))) query = query.lte("amount", Number(filters.maxAmount));
      const term = filters.search.trim();
      if (term) query = query.ilike("note", `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`);

      const { data, count, error } = await query;
      if (error) throw toError(error);
      const rows = ((data ?? []) as Transaction[]).map((t) => ({
        ...t,
        amount: Number(t.amount),
        to_amount: t.to_amount === null ? null : Number(t.to_amount),
        amount_base: Number(t.amount_base),
      }));
      return { rows, count: count ?? 0 };
    },
  });
}

// ---------- Dashboard (agregaciones en SQL; en moneda base) ------------
// Las claves empiezan por "transactions" para que cualquier mutación las invalide.
export interface MonthlyTotals {
  month: string; // yyyy-MM-01
  income: number;
  expense: number;
}

export function useMonthlySummary(from: string, to: string) {
  return useQuery({
    queryKey: [...queryKeys.transactions, "summary", from, to],
    queryFn: async (): Promise<MonthlyTotals[]> => {
      const { data, error } = await createClient().rpc("monthly_summary", { p_from: from, p_to: to });
      if (error) throw toError(error);
      return ((data ?? []) as MonthlyTotals[]).map((r) => ({
        month: r.month,
        income: Number(r.income),
        expense: Number(r.expense),
      }));
    },
  });
}

export interface CategoryTotal {
  category_id: string | null;
  total: number;
}

export function useCategorySpending(from: string, to: string, kind: "income" | "expense") {
  return useQuery({
    queryKey: [...queryKeys.transactions, "category-spending", from, to, kind],
    queryFn: async (): Promise<CategoryTotal[]> => {
      const { data, error } = await createClient().rpc("category_spending", { p_from: from, p_to: to, p_kind: kind });
      if (error) throw toError(error);
      return ((data ?? []) as CategoryTotal[]).map((r) => ({ category_id: r.category_id, total: Number(r.total) }));
    },
  });
}

export function useRecentTransactions(limit = 6) {
  return useQuery({
    queryKey: [...queryKeys.transactions, "recent", limit],
    queryFn: async (): Promise<Transaction[]> => {
      const { data, error } = await createClient()
        .from("transactions")
        .select("*")
        .order("occurred_on", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(limit);
      if (error) throw toError(error);
      return ((data ?? []) as Transaction[]).map((t) => ({
        ...t,
        amount: Number(t.amount),
        to_amount: t.to_amount === null ? null : Number(t.to_amount),
        amount_base: Number(t.amount_base),
      }));
    },
  });
}

// ---------- Presupuestos, metas, recurrentes, deudas -------------------
const num = (v: unknown) => Number(v);

export const planKeys = {
  budgets: ["budgets"] as const,
  goals: ["goals"] as const,
  goalContributions: ["goal-contributions"] as const,
  recurring: ["recurring"] as const,
  debts: ["debts"] as const,
  debtPayments: ["debt-payments"] as const,
};

export function useBudgets(month: string) {
  return useQuery({
    queryKey: [...planKeys.budgets, month],
    queryFn: async (): Promise<Budget[]> => {
      const { data, error } = await createClient().from("budgets").select("*").eq("month", month);
      if (error) throw toError(error);
      return ((data ?? []) as Budget[]).map((b) => ({ ...b, amount: num(b.amount) }));
    },
  });
}

export function useGoals() {
  return useQuery({
    queryKey: planKeys.goals,
    queryFn: async (): Promise<Goal[]> => {
      const { data, error } = await createClient().from("goals").select("*").order("created_at");
      if (error) throw toError(error);
      return ((data ?? []) as Goal[]).map((g) => ({ ...g, target_amount: num(g.target_amount), current_amount: num(g.current_amount) }));
    },
  });
}

export function useGoalContributions(goalId: string | null) {
  return useQuery({
    queryKey: [...planKeys.goalContributions, goalId],
    enabled: goalId !== null,
    queryFn: async (): Promise<GoalContribution[]> => {
      const { data, error } = await createClient()
        .from("goal_contributions")
        .select("*")
        .eq("goal_id", goalId ?? "")
        .order("contributed_on", { ascending: false })
        .order("created_at", { ascending: false });
      if (error) throw toError(error);
      return ((data ?? []) as GoalContribution[]).map((c) => ({ ...c, amount: num(c.amount) }));
    },
  });
}

export function useRecurring() {
  return useQuery({
    queryKey: planKeys.recurring,
    queryFn: async (): Promise<RecurringPayment[]> => {
      const { data, error } = await createClient().from("recurring_payments").select("*").order("next_due_on");
      if (error) throw toError(error);
      return ((data ?? []) as RecurringPayment[]).map((r) => ({ ...r, amount: num(r.amount) }));
    },
  });
}

export function useDebts() {
  return useQuery({
    queryKey: planKeys.debts,
    queryFn: async (): Promise<Debt[]> => {
      const { data, error } = await createClient().from("debts").select("*").order("created_at");
      if (error) throw toError(error);
      return ((data ?? []) as Debt[]).map((d) => ({
        ...d,
        principal: num(d.principal),
        remaining: num(d.remaining),
        interest_rate: num(d.interest_rate),
        min_payment: num(d.min_payment),
      }));
    },
  });
}

export function useDebtPayments(debtId: string | null) {
  return useQuery({
    queryKey: [...planKeys.debtPayments, debtId],
    enabled: debtId !== null,
    queryFn: async (): Promise<DebtPayment[]> => {
      const { data, error } = await createClient()
        .from("debt_payments")
        .select("*")
        .eq("debt_id", debtId ?? "")
        .order("paid_on", { ascending: false })
        .order("created_at", { ascending: false });
      if (error) throw toError(error);
      return ((data ?? []) as DebtPayment[]).map((p) => ({ ...p, amount: num(p.amount) }));
    },
  });
}

// ---------- Planificador y reportes ------------------------------------
export interface SeriesPoint {
  bucket: string; // yyyy-MM-dd (inicio del día/semana/mes)
  income: number;
  expense: number;
}

export function usePeriodSeries(from: string, to: string, bucket: "day" | "week" | "month", excludeRecurring = false) {
  return useQuery({
    queryKey: [...queryKeys.transactions, "series", from, to, bucket, excludeRecurring],
    queryFn: async (): Promise<SeriesPoint[]> => {
      const { data, error } = await createClient().rpc("period_series", {
        p_from: from,
        p_to: to,
        p_bucket: bucket,
        p_exclude_recurring: excludeRecurring,
      });
      if (error) throw toError(error);
      return ((data ?? []) as SeriesPoint[]).map((r) => ({ bucket: r.bucket, income: Number(r.income), expense: Number(r.expense) }));
    },
  });
}

function normalizeTx(t: Transaction): Transaction {
  return {
    ...t,
    amount: Number(t.amount),
    to_amount: t.to_amount === null ? null : Number(t.to_amount),
    amount_base: Number(t.amount_base),
  };
}

/** Transacciones reales de un rango (p. ej. un mes del calendario). Máx. 1000 filas (límite de PostgREST). */
export function useTransactionsRange(from: string, to: string) {
  return useQuery({
    queryKey: [...queryKeys.transactions, "range", from, to],
    queryFn: async (): Promise<Transaction[]> => {
      const { data, error } = await createClient()
        .from("transactions")
        .select("*")
        .gte("occurred_on", from)
        .lte("occurred_on", to)
        .order("occurred_on")
        .order("created_at")
        .limit(1000);
      if (error) throw toError(error);
      return ((data ?? []) as Transaction[]).map(normalizeTx);
    },
  });
}

export function useTopExpenses(from: string, to: string, limit = 5) {
  return useQuery({
    queryKey: [...queryKeys.transactions, "top-expenses", from, to, limit],
    queryFn: async (): Promise<Transaction[]> => {
      const { data, error } = await createClient()
        .from("transactions")
        .select("*")
        .eq("type", "expense")
        .gte("occurred_on", from)
        .lte("occurred_on", to)
        .order("amount_base", { ascending: false })
        .limit(limit);
      if (error) throw toError(error);
      return ((data ?? []) as Transaction[]).map(normalizeTx);
    },
  });
}
