import { z } from "zod";
import { ACCOUNT_TYPES, TRANSACTION_TYPES } from "@/lib/constants";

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
