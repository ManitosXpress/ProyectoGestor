import type { SupabaseClient } from "@supabase/supabase-js";
import { endOfMonth, format, parseISO, startOfMonth } from "date-fns";
import { TRANSACTION_TYPE_LABELS } from "@/lib/constants";
import type { BudgetActual, BudgetRow, ExportData } from "@/lib/excel/types";
import type { Account, Category, Debt, ExchangeRate, Goal, Profile, RecurringPayment, Transaction, TransactionType } from "@/types/db";

export interface ExportParams {
  from?: string | undefined;
  to?: string | undefined;
  type?: TransactionType | undefined;
  accountId?: string | undefined;
  categoryId?: string | undefined;
  q?: string | undefined;
  min?: number | undefined;
  max?: number | undefined;
}

const PAGE = 1000;
const MAX_ROWS = 50_000;
const num = (v: unknown) => Number(v);

type Page = PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>;

/** PostgREST devuelve máx. 1000 filas por consulta: se pagina hasta `limit`. */
async function fetchAll<T>(build: (from: number, to: number) => Page, limit = MAX_ROWS): Promise<{ rows: T[]; truncated: boolean }> {
  const rows: T[] = [];
  for (let from = 0; from < limit; from += PAGE) {
    const { data, error } = await build(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    const chunk = (data ?? []) as T[];
    rows.push(...chunk);
    if (chunk.length < PAGE) return { rows, truncated: false };
  }
  return { rows, truncated: true };
}

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

export async function fetchExportData(supabase: SupabaseClient, p: ExportParams): Promise<ExportData> {
  // ---- Transacciones (respetan TODOS los filtros) ----
  const txResult = await fetchAll<Transaction>((from, to) => {
    let q = supabase.from("transactions").select("*").order("occurred_on").order("created_at").range(from, to);
    if (p.from) q = q.gte("occurred_on", p.from);
    if (p.to) q = q.lte("occurred_on", p.to);
    if (p.type) q = q.eq("type", p.type);
    if (p.accountId) q = q.or(`account_id.eq.${p.accountId},to_account_id.eq.${p.accountId}`);
    if (p.categoryId) q = q.or(`category_id.eq.${p.categoryId},subcategory_id.eq.${p.categoryId}`);
    if (p.min !== undefined) q = q.gte("amount", p.min);
    if (p.max !== undefined) q = q.lte("amount", p.max);
    if (p.q) q = q.ilike("note", `%${escapeLike(p.q)}%`);
    return q;
  });

  const [accounts, categories, goals, debts, recurring, rates, profile] = await Promise.all([
    supabase.from("accounts").select("*").order("sort_order").order("created_at"),
    supabase.from("categories").select("*"),
    supabase.from("goals").select("*").order("created_at"),
    supabase.from("debts").select("*").order("created_at"),
    supabase.from("recurring_payments").select("*").order("next_due_on"),
    supabase.from("exchange_rates").select("*").order("effective_on", { ascending: false }),
    supabase.from("profiles").select("*").maybeSingle(),
  ]);
  for (const r of [accounts, categories, goals, debts, recurring, rates, profile]) if (r.error) throw new Error(r.error.message);

  const accountList = ((accounts.data ?? []) as Account[]).map((a) => ({ ...a, balance: num(a.balance), initial_balance: num(a.initial_balance) }));
  const categoryList = (categories.data ?? []) as Category[];

  // ---- Presupuestos del rango + gasto real (solo rango de fechas) ----
  let budgets: BudgetRow[] = [];
  let budgetActuals: BudgetActual[] = [];
  {
    let bq = supabase.from("budgets").select("month, category_id, amount");
    if (p.from) bq = bq.gte("month", format(startOfMonth(parseISO(p.from)), "yyyy-MM-dd"));
    if (p.to) bq = bq.lte("month", format(startOfMonth(parseISO(p.to)), "yyyy-MM-dd"));
    const { data, error } = await bq;
    if (error) throw new Error(error.message);
    budgets = ((data ?? []) as BudgetRow[]).map((b) => ({ ...b, amount: num(b.amount) }));

    if (budgets.length > 0) {
      const months = budgets.map((b) => b.month).sort();
      const first = months[0] ?? p.from;
      const last = months[months.length - 1];
      const spent = await fetchAll<{ category_id: string | null; occurred_on: string; amount_base: number }>((from, to) => {
        let q = supabase.from("transactions").select("category_id, occurred_on, amount_base").eq("type", "expense").order("occurred_on").range(from, to);
        if (first) q = q.gte("occurred_on", first);
        if (last) q = q.lte("occurred_on", format(endOfMonth(parseISO(last)), "yyyy-MM-dd"));
        return q;
      });
      const acc = new Map<string, BudgetActual>();
      for (const t of spent.rows) {
        const month = `${t.occurred_on.slice(0, 7)}-01`;
        const key = `${month}|${t.category_id ?? ""}`;
        const cur = acc.get(key) ?? { month, category_id: t.category_id, spent: 0 };
        cur.spent += num(t.amount_base);
        acc.set(key, cur);
      }
      budgetActuals = [...acc.values()];
    }
  }

  const filters: string[] = [];
  if (p.type) filters.push(`Tipo: ${TRANSACTION_TYPE_LABELS[p.type]}`);
  if (p.accountId) filters.push(`Cuenta: ${accountList.find((a) => a.id === p.accountId)?.name ?? "—"}`);
  if (p.categoryId) filters.push(`Categoría: ${categoryList.find((c) => c.id === p.categoryId)?.name ?? "—"}`);
  if (p.q) filters.push(`Nota contiene “${p.q}”`);
  if (p.min !== undefined) filters.push(`Monto ≥ ${p.min}`);
  if (p.max !== undefined) filters.push(`Monto ≤ ${p.max}`);

  return {
    base: (profile.data as Profile | null)?.base_currency ?? "BOB",
    generatedAt: new Date(),
    range: { from: p.from ?? null, to: p.to ?? null },
    filters,
    transactions: txResult.rows.map((t) => ({ ...t, amount: num(t.amount), amount_base: num(t.amount_base), exchange_rate: num(t.exchange_rate), to_amount: t.to_amount === null ? null : num(t.to_amount) })),
    truncated: txResult.truncated,
    accounts: accountList,
    categories: categoryList,
    budgets,
    budgetActuals,
    goals: ((goals.data ?? []) as Goal[]).map((g) => ({ ...g, target_amount: num(g.target_amount), current_amount: num(g.current_amount) })),
    debts: ((debts.data ?? []) as Debt[]).map((d) => ({ ...d, principal: num(d.principal), remaining: num(d.remaining), interest_rate: num(d.interest_rate), min_payment: num(d.min_payment) })),
    recurring: ((recurring.data ?? []) as RecurringPayment[]).map((r) => ({ ...r, amount: num(r.amount) })),
    rates: ((rates.data ?? []) as ExchangeRate[]).map((r) => ({ ...r, rate: num(r.rate) })),
  };
}
