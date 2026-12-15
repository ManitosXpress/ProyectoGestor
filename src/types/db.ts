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
