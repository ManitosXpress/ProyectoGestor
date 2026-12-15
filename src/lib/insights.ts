import { formatCurrency } from "@/lib/format";
import type { Category } from "@/types/db";
import type { CategoryTotal } from "@/hooks/queries";

export type InsightTone = "good" | "warn" | "info";

export interface Insight {
  id: string;
  tone: InsightTone;
  text: string;
}

interface Totals {
  income: number;
  expense: number;
}

interface InsightInput {
  base: string;
  current: Totals;
  previous: Totals;
  currentByCategory: CategoryTotal[];
  previousByCategory: CategoryTotal[];
  categories: Category[];
  /** Día del mes actual (1-31) y total de días: para proyectar el gasto del mes. */
  dayOfMonth: number;
  daysInMonth: number;
}

const MIN_CHANGE_PCT = 15;
const pct = (value: number) => Math.round(Math.abs(value));

/** Insights automáticos a partir de los agregados del mes actual vs el anterior. Máximo 5. */
export function buildInsights(input: InsightInput): Insight[] {
  const { base, current, previous, currentByCategory, previousByCategory, categories, dayOfMonth, daysInMonth } = input;
  const money = (n: number) => formatCurrency(n, base);
  const nameOf = (id: string | null) => (id ? (categories.find((c) => c.id === id)?.name ?? "Otra categoría") : "Sin categoría");
  const out: Insight[] = [];

  // 1) Tasa de ahorro / déficit
  if (current.income > 0) {
    const net = current.income - current.expense;
    const rate = (net / current.income) * 100;
    if (net < 0) {
      out.push({ id: "deficit", tone: "warn", text: `Este mes gastaste ${money(-net)} más de lo que ingresaste.` });
    } else if (rate >= 20) {
      out.push({ id: "savings", tone: "good", text: `¡Buen ritmo! Ahorraste el ${pct(rate)}% de tus ingresos este mes.` });
    } else {
      out.push({ id: "savings", tone: "info", text: `Ahorraste el ${pct(rate)}% de tus ingresos este mes. Una meta habitual es 20%.` });
    }
  }

  // 2) Gasto total vs mes anterior
  if (previous.expense > 0 && current.expense > 0) {
    const change = ((current.expense - previous.expense) / previous.expense) * 100;
    if (Math.abs(change) >= 5) {
      out.push({
        id: "expense-trend",
        tone: change > 0 ? "warn" : "good",
        text: `Tus gastos totales son ${pct(change)}% ${change > 0 ? "mayores" : "menores"} que el mes pasado.`,
      });
    }
  }

  // 3) Categoría con mayor aumento / mayor reducción
  const prevMap = new Map(previousByCategory.map((c) => [c.category_id, c.total]));
  const changes = currentByCategory
    .map((c) => {
      const before = prevMap.get(c.category_id) ?? 0;
      return { id: c.category_id, now: c.total, before, change: before > 0 ? ((c.total - before) / before) * 100 : 0 };
    })
    .filter((c) => c.before > 0 && c.id !== null);

  const biggestUp = [...changes].filter((c) => c.change >= MIN_CHANGE_PCT).sort((a, b) => b.now - b.before - (a.now - a.before))[0];
  if (biggestUp) {
    out.push({
      id: "cat-up",
      tone: "warn",
      text: `Gastaste ${pct(biggestUp.change)}% más en ${nameOf(biggestUp.id)} que el mes pasado (+${money(biggestUp.now - biggestUp.before)}).`,
    });
  }
  const biggestDown = [...changes].filter((c) => c.change <= -MIN_CHANGE_PCT).sort((a, b) => a.now - a.before - (b.now - b.before))[0];
  if (biggestDown) {
    out.push({
      id: "cat-down",
      tone: "good",
      text: `Redujiste ${pct(biggestDown.change)}% tu gasto en ${nameOf(biggestDown.id)} frente al mes pasado (−${money(biggestDown.before - biggestDown.now)}).`,
    });
  }

  // 4) Concentración del gasto
  const top = currentByCategory[0];
  if (top && current.expense > 0) {
    const share = (top.total / current.expense) * 100;
    if (share >= 30) out.push({ id: "top", tone: "info", text: `${nameOf(top.category_id)} concentra el ${pct(share)}% de tus gastos del mes.` });
  }

  // 5) Proyección a fin de mes
  if (dayOfMonth >= 5 && dayOfMonth < daysInMonth && current.expense > 0) {
    const projected = (current.expense / dayOfMonth) * daysInMonth;
    const overIncome = current.income > 0 && projected > current.income;
    out.push({
      id: "projection",
      tone: overIncome ? "warn" : "info",
      text: `A este ritmo gastarás cerca de ${money(projected)} este mes${overIncome ? ", más de lo que has ingresado" : ""}.`,
    });
  }

  return out.slice(0, 5);
}
