import type { Account, Category, Debt, ExchangeRate, Goal, RecurringPayment, Transaction } from "@/types/db";

export interface BudgetRow {
  month: string; // yyyy-MM-01
  category_id: string;
  amount: number;
}

export interface BudgetActual {
  month: string; // yyyy-MM-01
  category_id: string | null;
  spent: number;
}

export interface ExportData {
  base: string;
  generatedAt: Date;
  /** Rango de fechas aplicado (null = sin límite). */
  range: { from: string | null; to: string | null };
  /** Descripción legible de los filtros activos (se imprime en el Resumen). */
  filters: string[];
  transactions: Transaction[];
  truncated: boolean;
  accounts: Account[];
  categories: Category[];
  budgets: BudgetRow[];
  budgetActuals: BudgetActual[];
  goals: Goal[];
  debts: Debt[];
  recurring: RecurringPayment[];
  rates: ExchangeRate[];
}
