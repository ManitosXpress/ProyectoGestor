import { differenceInCalendarDays, parseISO } from "date-fns";
import { FREQUENCY_LABELS, FREQUENCY_UNITS } from "@/lib/constants";
import type { RecurringFrequency } from "@/types/db";

export function describeFrequency(freq: RecurringFrequency, interval: number): string {
  if (interval <= 1) return FREQUENCY_LABELS[freq];
  const [, plural] = FREQUENCY_UNITS[freq];
  return `Cada ${interval} ${plural}`;
}

/** Equivalente mensual de un pago (para sumar el costo de suscripciones). */
export function monthlyFactor(freq: RecurringFrequency, interval: number): number {
  const n = Math.max(1, interval);
  if (freq === "weekly") return 52 / 12 / n;
  if (freq === "monthly") return 1 / n;
  return 1 / (12 * n);
}

export function dueInfo(nextDue: string, today = new Date()): { days: number; label: string } {
  const days = differenceInCalendarDays(parseISO(nextDue), today);
  const label = days === 0 ? "Vence hoy" : days === 1 ? "Vence mañana" : days > 1 ? `Vence en ${days} días` : days === -1 ? "Venció ayer" : `Venció hace ${-days} días`;
  return { days, label };
}
