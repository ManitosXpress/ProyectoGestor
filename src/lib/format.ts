import { format, parseISO } from "date-fns";
import { es } from "date-fns/locale";

export function formatCurrency(amount: number, currency: string, locale = "es-BO"): string {
  return new Intl.NumberFormat(locale, { style: "currency", currency, currencyDisplay: "narrowSymbol" }).format(amount);
}

export function formatNumber(value: number, locale = "es-BO", maximumFractionDigits = 2): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits }).format(value);
}

export function formatDate(value: string | Date, pattern = "d MMM yyyy"): string {
  const date = typeof value === "string" ? parseISO(value) : value;
  return format(date, pattern, { locale: es });
}
