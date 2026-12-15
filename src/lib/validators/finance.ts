import { z } from "zod";
import { ACCOUNT_TYPES, DEBT_DIRECTIONS, RECURRING_FREQUENCIES, TRANSACTION_TYPES } from "@/lib/constants";

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Color inválido");
const currency = z.string().regex(/^[A-Z]{3}$/, "Moneda inválida");
const uuid = z.string().uuid();
const requiredUuid = z.string().uuid("Elige una cuenta");

const money = (positive: boolean) =>
  z
    .number({ invalid_type_error: "Ingresa un monto válido", required_error: "Ingresa un monto" })
    .finite("Ingresa un monto válido")
    .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, "Máximo 2 decimales")
    .refine((v) => !positive || v > 0, "Debe ser mayor a 0")
    .refine((v) => Math.abs(v) <= 1e12, "Monto demasiado grande");

// ---------- Cuentas ---------------------------------------------------
export const accountSchema = z.object({
  name: z.string().trim().min(1, "Ingresa un nombre").max(60, "Máximo 60 caracteres"),
  type: z.enum(ACCOUNT_TYPES),
  currency,
  initialBalance: money(false),
  color: hexColor,
  icon: z.string().min(1).max(40),
  includeInTotal: z.boolean(),
});
export type AccountInput = z.infer<typeof accountSchema>;

export const exchangeRateSchema = z.object({
  from: currency,
  to: currency,
  rate: z.number({ invalid_type_error: "Ingresa un número" }).positive("Debe ser mayor a 0").max(1e9),
});
export type ExchangeRateInput = z.infer<typeof exchangeRateSchema>;

// ---------- Categorías ------------------------------------------------
export const categorySchema = z.object({
  name: z.string().trim().min(1, "Ingresa un nombre").max(60, "Máximo 60 caracteres"),
  kind: z.enum(["income", "expense"]),
  parentId: uuid.nullable(),
  icon: z.string().min(1).max(40),
  color: hexColor,
});
export type CategoryInput = z.infer<typeof categorySchema>;

// ---------- Transacciones ---------------------------------------------
export const transactionSchema = z
  .object({
    id: uuid.optional(),
    type: z.enum(TRANSACTION_TYPES),
    amount: money(true),
    accountId: requiredUuid,
    toAccountId: uuid.nullable(),
    toAmount: money(true).nullable(),
    categoryId: uuid.nullable(),
    subcategoryId: uuid.nullable(),
    occurredOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida"),
    note: z.string().trim().max(500, "Máximo 500 caracteres").nullable(),
    tags: z.array(z.string().trim().min(1).max(30)).max(10, "Máximo 10 etiquetas"),
    receiptPath: z.string().max(300).nullable(),
  })
  .superRefine((v, ctx) => {
    if (v.type === "transfer") {
      if (!v.toAccountId) ctx.addIssue({ code: "custom", path: ["toAccountId"], message: "Elige la cuenta de destino" });
      else if (v.toAccountId === v.accountId)
        ctx.addIssue({ code: "custom", path: ["toAccountId"], message: "Debe ser distinta a la cuenta de origen" });
    }
    if (v.subcategoryId && !v.categoryId)
      ctx.addIssue({ code: "custom", path: ["categoryId"], message: "Elige primero la categoría" });
  });
export type TransactionInput = z.infer<typeof transactionSchema>;

// ---------- Presupuestos ----------------------------------------------
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida");
const nullableNote = (max: number) => z.string().trim().max(max, `Máximo ${max} caracteres`).nullable();

export const budgetItemSchema = z.object({
  categoryId: uuid,
  amount: money(false).refine((v) => v >= 0, "No puede ser negativo"),
  bucket: z.enum(["needs", "wants", "savings"]).nullable(),
  rollover: z.boolean(),
});
export const budgetsSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}-01$/, "Mes inválido"),
  items: z.array(budgetItemSchema).min(1, "No hay presupuestos para guardar").max(100),
});
export type BudgetItemInput = z.infer<typeof budgetItemSchema>;

// ---------- Metas -----------------------------------------------------
export const goalSchema = z.object({
  name: z.string().trim().min(1, "Ingresa un nombre").max(80, "Máximo 80 caracteres"),
  targetAmount: money(true),
  currency,
  deadline: dateStr.nullable(),
  icon: z.string().min(1).max(40),
  color: hexColor,
  note: nullableNote(500),
});
export type GoalInput = z.infer<typeof goalSchema>;

export const contributionSchema = z.object({
  goalId: uuid,
  amount: money(false).refine((v) => v !== 0, "El monto no puede ser 0"),
  contributedOn: dateStr,
  note: nullableNote(300),
});
export type ContributionInput = z.infer<typeof contributionSchema>;

// ---------- Pagos recurrentes -----------------------------------------
export const recurringSchema = z
  .object({
    name: z.string().trim().min(1, "Ingresa un nombre").max(80, "Máximo 80 caracteres"),
    type: z.enum(["income", "expense"]),
    amount: money(true),
    accountId: requiredUuid,
    categoryId: uuid.nullable(),
    subcategoryId: uuid.nullable(),
    frequency: z.enum(RECURRING_FREQUENCIES),
    intervalCount: z.number({ invalid_type_error: "Ingresa un número" }).int("Debe ser entero").min(1, "Mínimo 1").max(52, "Máximo 52"),
    startOn: dateStr,
    endOn: dateStr.nullable(),
    autoCreate: z.boolean(),
    remindDaysBefore: z.number({ invalid_type_error: "Ingresa un número" }).int("Debe ser entero").min(0).max(60, "Máximo 60"),
    isSubscription: z.boolean(),
    note: nullableNote(500),
  })
  .superRefine((v, ctx) => {
    if (v.endOn && v.endOn < v.startOn) ctx.addIssue({ code: "custom", path: ["endOn"], message: "Debe ser posterior al inicio" });
    if (v.subcategoryId && !v.categoryId) ctx.addIssue({ code: "custom", path: ["categoryId"], message: "Elige primero la categoría" });
  });
export type RecurringInput = z.infer<typeof recurringSchema>;

// ---------- Deudas ----------------------------------------------------
export const debtSchema = z.object({
  direction: z.enum(DEBT_DIRECTIONS),
  counterparty: z.string().trim().min(1, "Ingresa con quién").max(80, "Máximo 80 caracteres"),
  description: nullableNote(300),
  principal: money(true),
  currency,
  interestRate: z.number({ invalid_type_error: "Ingresa un número" }).min(0, "No puede ser negativo").max(1000),
  minPayment: money(false).refine((v) => v >= 0, "No puede ser negativo"),
  startedOn: dateStr,
  dueOn: dateStr.nullable(),
  note: nullableNote(500),
});
export type DebtInput = z.infer<typeof debtSchema>;

export const debtPaymentSchema = z.object({
  debtId: uuid,
  amount: money(true),
  paidOn: dateStr,
  note: nullableNote(300),
  accountId: uuid.nullable(),
});
export type DebtPaymentInput = z.infer<typeof debtPaymentSchema>;

// ---------- Configuración ---------------------------------------------
export const profileSchema = z.object({
  fullName: z.string().trim().min(1, "Ingresa tu nombre").max(80, "Máximo 80 caracteres"),
  baseCurrency: currency,
  theme: z.enum(["light", "dark", "system"]),
  weekStartsOn: z.union([z.literal(0), z.literal(1)]),
});
export type ProfileInput = z.infer<typeof profileSchema>;
