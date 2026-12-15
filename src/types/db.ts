/**
 * Filas tal como las devuelve PostgREST. Se mantienen a mano hasta generar
 * `database.ts` con `npm run db:types` (requiere el proyecto de Supabase).
 */
export type AccountType = "cash" | "bank" | "card" | "savings" | "investment";
export type TransactionType = "income" | "expense" | "transfer";
export type CategoryKind = "income" | "expense";

export interface Profile {
  id: string;
  full_name: string | null;
  base_currency: string;
  secondary_currency: string | null;
  locale: string;
  theme: string;
  week_starts_on?: number;
}

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  currency: string;
  initial_balance: number;
  balance: number;
  color: string;
  icon: string;
  include_in_total: boolean;
  is_archived: boolean;
  sort_order: number;
}

export interface Category {
  id: string;
  parent_id: string | null;
  name: string;
  kind: CategoryKind;
  icon: string;
  color: string;
  sort_order: number;
  is_default: boolean;
  is_archived: boolean;
}

export interface ExchangeRate {
  id: string;
  from_currency: string;
  to_currency: string;
  rate: number;
  effective_on: string;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number;
  currency: string;
  account_id: string;
  to_account_id: string | null;
  to_amount: number | null;
  category_id: string | null;
  subcategory_id: string | null;
  exchange_rate: number;
  amount_base: number;
  occurred_on: string;
  note: string | null;
  tags: string[];
  receipt_path: string | null;
  recurring_payment_id: string | null;
  created_at: string;
}

export type RecurringFrequency = "weekly" | "monthly" | "yearly";
export type DebtDirection = "owe" | "owed";
export type DebtStatus = "active" | "paid" | "cancelled";
export type GoalStatus = "active" | "completed" | "paused";
export type BudgetBucket = "needs" | "wants" | "savings";

export interface Budget {
  id: string;
  category_id: string;
  month: string;
  amount: number;
  bucket: BudgetBucket | null;
  rollover: boolean;
}

export interface Goal {
  id: string;
  name: string;
  target_amount: number;
  current_amount: number;
  currency: string;
  deadline: string | null;
  icon: string;
  color: string;
  status: GoalStatus;
  note: string | null;
}

export interface GoalContribution {
  id: string;
  goal_id: string;
  amount: number;
  contributed_on: string;
  note: string | null;
}

export interface RecurringPayment {
  id: string;
  name: string;
  type: "income" | "expense";
  amount: number;
  account_id: string;
  category_id: string | null;
  subcategory_id: string | null;
  frequency: RecurringFrequency;
  interval_count: number;
  start_on: string;
  end_on: string | null;
  next_due_on: string;
  occurrences_generated: number;
  auto_create: boolean;
  remind_days_before: number;
  is_subscription: boolean;
  is_active: boolean;
  note: string | null;
}

export interface Debt {
  id: string;
  direction: DebtDirection;
  counterparty: string;
  description: string | null;
  principal: number;
  remaining: number;
  currency: string;
  interest_rate: number;
  min_payment: number;
  started_on: string;
  due_on: string | null;
  status: DebtStatus;
  note: string | null;
}

export interface DebtPayment {
  id: string;
  debt_id: string;
  amount: number;
  paid_on: string;
  note: string | null;
  account_id: string | null;
  transaction_id: string | null;
}
