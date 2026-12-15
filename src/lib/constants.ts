export const CURRENCIES = [
  { code: "BOB", name: "Boliviano", symbol: "Bs" },
  { code: "USD", name: "Dólar estadounidense", symbol: "$" },
  { code: "EUR", name: "Euro", symbol: "€" },
  { code: "ARS", name: "Peso argentino", symbol: "$" },
  { code: "BRL", name: "Real brasileño", symbol: "R$" },
  { code: "CLP", name: "Peso chileno", symbol: "$" },
  { code: "COP", name: "Peso colombiano", symbol: "$" },
  { code: "MXN", name: "Peso mexicano", symbol: "$" },
  { code: "PEN", name: "Sol peruano", symbol: "S/" },
  { code: "PYG", name: "Guaraní", symbol: "₲" },
  { code: "UYU", name: "Peso uruguayo", symbol: "$U" },
] as const;

export type CurrencyCode = (typeof CURRENCIES)[number]["code"];

export const ACCOUNT_TYPES = ["cash", "bank", "card", "savings", "investment"] as const;
export const TRANSACTION_TYPES = ["income", "expense", "transfer"] as const;
export const RECURRING_FREQUENCIES = ["weekly", "monthly", "yearly"] as const;
export const DEBT_DIRECTIONS = ["owe", "owed"] as const;

export const ACCOUNT_TYPE_LABELS: Record<(typeof ACCOUNT_TYPES)[number], string> = {
  cash: "Efectivo",
  bank: "Banco",
  card: "Tarjeta",
  savings: "Ahorros",
  investment: "Inversiones",
};

export const TRANSACTION_TYPE_LABELS: Record<(typeof TRANSACTION_TYPES)[number], string> = {
  expense: "Egreso",
  income: "Ingreso",
  transfer: "Transferencia",
};

export const BUCKET_LABELS = { needs: "Necesidades", wants: "Deseos", savings: "Ahorro" } as const;

export const FREQUENCY_LABELS = { weekly: "Semanal", monthly: "Mensual", yearly: "Anual" } as const;
export const FREQUENCY_UNITS = {
  weekly: ["semana", "semanas"],
  monthly: ["mes", "meses"],
  yearly: ["año", "años"],
} as const;
