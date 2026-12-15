import type { ExchangeRate } from "@/types/db";

/** `rates` debe venir ordenado por fecha efectiva descendente (como lo devuelve useRates). */
export function findRate(from: string, to: string, rates: ExchangeRate[]): number | null {
  if (from === to) return 1;
  const direct = rates.find((r) => r.from_currency === from && r.to_currency === to);
  if (direct) return direct.rate;
  const inverse = rates.find((r) => r.from_currency === to && r.to_currency === from);
  if (inverse) return 1 / inverse.rate;
  return null;
}

export function convert(amount: number, from: string, to: string, rates: ExchangeRate[]): number {
  return amount * (findRate(from, to, rates) ?? 1);
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}
