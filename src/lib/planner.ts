import { addDays, addMonths, addYears, endOfMonth, format, getDaysInMonth, parseISO, startOfDay, startOfMonth } from "date-fns";
import { es } from "date-fns/locale";
import { convert, round2 } from "@/lib/currency";
import type { Account, Debt, ExchangeRate, Goal, RecurringFrequency, RecurringPayment } from "@/types/db";

export interface PlannerContext {
  recurring: RecurringPayment[];
  debts: Debt[];
  goals: Goal[];
  accounts: Account[];
  base: string;
  rates: ExchangeRate[];
}

export interface ScheduledEvent {
  id: string;
  date: string; // yyyy-MM-dd
  title: string;
  /** Monto positivo en moneda base. */
  amount: number;
  flow: "in" | "out" | "info";
  kind: "recurring" | "debt" | "goal";
}

const iso = (d: Date) => format(d, "yyyy-MM-dd");

/** Misma regla que la función SQL recurring_occurrence: la n-ésima fecha se calcula desde el inicio. */
export function occurrenceDate(start: string, freq: RecurringFrequency, step: number, n: number): Date {
  const base = parseISO(start);
  if (freq === "weekly") return addDays(base, step * n * 7);
  if (freq === "monthly") return addMonths(base, step * n);
  return addYears(base, step * n);
}

function recurringEvents(from: Date, to: Date, ctx: PlannerContext): ScheduledEvent[] {
  const out: ScheduledEvent[] = [];
  const limit = 1000;
  for (const p of ctx.recurring) {
    if (!p.is_active) continue;
    const currency = ctx.accounts.find((a) => a.id === p.account_id)?.currency ?? ctx.base;
    const amount = round2(convert(p.amount, currency, ctx.base, ctx.rates));
    const end = p.end_on ? parseISO(p.end_on) : null;
    // La próxima ocurrencia pendiente es la número `occurrences_generated`.
    for (let k = p.occurrences_generated; k < p.occurrences_generated + limit; k++) {
      const d = occurrenceDate(p.start_on, p.frequency, p.interval_count, k);
      if (d > to || (end && d > end)) break;
      if (d >= from) out.push({ id: `${p.id}-${k}`, date: iso(d), title: p.name, amount, flow: p.type === "income" ? "in" : "out", kind: "recurring" });
    }
  }
  return out;
}

/** Eventos futuros en [from, to]: pagos recurrentes pendientes, vencimientos de deudas y fechas límite de metas. */
export function scheduledEvents(from: Date, to: Date, ctx: PlannerContext): ScheduledEvent[] {
  const events = recurringEvents(from, to, ctx);
  const f = iso(from);
  const t = iso(to);

  for (const d of ctx.debts) {
    if (d.status !== "active" || !d.due_on || d.due_on < f || d.due_on > t) continue;
    events.push({
      id: `debt-${d.id}`,
      date: d.due_on,
      title: d.direction === "owe" ? `Vence deuda: ${d.counterparty}` : `Cobro esperado: ${d.counterparty}`,
      amount: round2(convert(d.remaining, d.currency, ctx.base, ctx.rates)),
      flow: d.direction === "owe" ? "out" : "in",
      kind: "debt",
    });
  }
  for (const g of ctx.goals) {
    if (g.status !== "active" || !g.deadline || g.deadline < f || g.deadline > t) continue;
    events.push({
      id: `goal-${g.id}`,
      date: g.deadline,
      title: `Fecha límite: ${g.name}`,
      amount: round2(convert(Math.max(0, g.target_amount - g.current_amount), g.currency, ctx.base, ctx.rates)),
      flow: "info",
      kind: "goal",
    });
  }
  return events.sort((a, b) => a.date.localeCompare(b.date));
}

// ---------- Proyección de flujo de caja --------------------------------
export interface ProjectionOptions {
  startBalance: number;
  /** Meses completos a proyectar después del mes en curso (3 o 6). */
  horizon: number;
  today: Date;
  /** Promedio mensual de ingresos/egresos "variables" (sin pagos recurrentes), en moneda base. */
  variableIncome: number;
  variableExpense: number;
  includeDebtInstallments: boolean;
  /** Salidas adicionales (p. ej. una compra simulada o sus cuotas). */
  extraOutflows?: { date: Date; amount: number }[];
}

export interface ProjectionRow {
  key: string;
  label: string;
  partial: boolean;
  start: number;
  scheduledIn: number;
  scheduledOut: number;
  variableNet: number;
  debtOut: number;
  extraOut: number;
  end: number;
}

/** Cuotas mensuales de las deudas "yo debo" activas mientras quede saldo (sin intereses). */
function debtInstallment(ctx: PlannerContext, monthIndex: number): number {
  let total = 0;
  for (const d of ctx.debts) {
    if (d.direction !== "owe" || d.status !== "active" || d.min_payment <= 0) continue;
    const remaining = convert(d.remaining, d.currency, ctx.base, ctx.rates);
    const min = convert(d.min_payment, d.currency, ctx.base, ctx.rates);
    const monthsNeeded = Math.ceil(remaining / min);
    if (monthIndex < monthsNeeded) total += Math.min(min, remaining - min * monthIndex);
  }
  return total;
}

export function projectCashFlow(ctx: PlannerContext, o: ProjectionOptions): ProjectionRow[] {
  const rows: ProjectionRow[] = [];
  let balance = o.startBalance;
  const today = startOfDay(o.today);

  for (let i = 0; i <= o.horizon; i++) {
    const monthStart = i === 0 ? today : startOfMonth(addMonths(today, i));
    const monthEnd = endOfMonth(monthStart);
    const partial = i === 0;
    const daysInMonth = getDaysInMonth(monthStart);
    const factor = partial ? (daysInMonth - monthStart.getDate() + 1) / daysInMonth : 1;

    const events = recurringEvents(monthStart, monthEnd, ctx);
    const scheduledIn = events.filter((e) => e.flow === "in").reduce((s, e) => s + e.amount, 0);
    const scheduledOut = events.filter((e) => e.flow === "out").reduce((s, e) => s + e.amount, 0);
    const variableNet = (o.variableIncome - o.variableExpense) * factor;
    const debtOut = o.includeDebtInstallments ? debtInstallment(ctx, i) : 0;
    const extraOut = (o.extraOutflows ?? [])
      .filter((x) => x.date >= monthStart && x.date <= monthEnd)
      .reduce((s, x) => s + x.amount, 0);

    const start = balance;
    balance = start + scheduledIn - scheduledOut + variableNet - debtOut - extraOut;
    rows.push({
      key: format(monthStart, "yyyy-MM"),
      label: partial ? `Resto de ${format(monthStart, "MMMM", { locale: es })}` : format(monthStart, "MMM yyyy", { locale: es }),
      partial,
      start: round2(start),
      scheduledIn: round2(scheduledIn),
      scheduledOut: round2(scheduledOut),
      variableNet: round2(variableNet),
      debtOut: round2(debtOut),
      extraOut: round2(extraOut),
      end: round2(balance),
    });
  }
  return rows;
}

// ---------- ¿Puedo comprarlo? ------------------------------------------
export type Verdict = "ok" | "warn" | "danger";

export interface AffordResult {
  verdict: Verdict;
  headline: string;
  reasons: string[];
  withPurchase: ProjectionRow[];
  withoutPurchase: ProjectionRow[];
  lowestWith: ProjectionRow | null;
  totalCost: number;
  installmentAmount: number;
  monthsOfSaving: number | null;
}

interface AffordInput {
  ctx: PlannerContext;
  today: Date;
  startBalance: number;
  variableIncome: number;
  variableExpense: number;
  includeDebtInstallments: boolean;
  price: number;
  installments: number;
  interestPct: number;
  purchaseDate: Date;
  /** Ahorro mensual típico (ingresos − egresos) para expresar el costo en meses de ahorro. */
  monthlySaving: number;
  /** Presupuesto de la categoría en el mes actual (si aplica). */
  budget: { amount: number; spent: number; name: string } | null;
  /** Meses a evaluar. */
  horizon?: number;
}

export function evaluatePurchase(i: AffordInput): AffordResult {
  const horizon = i.horizon ?? 6;
  const totalCost = round2(i.price * (1 + Math.max(0, i.interestPct) / 100));
  const n = Math.max(1, Math.floor(i.installments));
  const installmentAmount = round2(totalCost / n);
  const extra = Array.from({ length: n }, (_, k) => ({ date: addMonths(i.purchaseDate, k), amount: installmentAmount }));

  const common = { startBalance: i.startBalance, horizon, today: i.today, variableIncome: i.variableIncome, variableExpense: i.variableExpense, includeDebtInstallments: i.includeDebtInstallments };
  const withoutPurchase = projectCashFlow(i.ctx, common);
  const withPurchase = projectCashFlow(i.ctx, { ...common, extraOutflows: extra });

  const lowestWith = withPurchase.reduce<ProjectionRow | null>((low, r) => (low === null || r.end < low.end ? r : low), null);
  const buffer = i.variableExpense; // colchón: un mes de gasto variable
  const reasons: string[] = [];
  let verdict: Verdict = "ok";

  const raise = (v: Verdict) => {
    if (v === "danger" || (v === "warn" && verdict === "ok")) verdict = v;
  };

  if (lowestWith && lowestWith.end < 0) {
    raise("danger");
    reasons.push(`Tu saldo proyectado quedaría en negativo (${lowestWith.end.toFixed(2)} ${i.ctx.base}) en ${lowestWith.label}.`);
  } else if (lowestWith && lowestWith.end < buffer) {
    raise("warn");
    reasons.push(`Tu saldo más bajo (${lowestWith.end.toFixed(2)} ${i.ctx.base}) quedaría por debajo de un mes de gastos habituales.`);
  }

  if (i.budget) {
    const after = i.budget.amount > 0 ? ((i.budget.spent + i.price / n) / i.budget.amount) * 100 : 100;
    if (after > 100) {
      raise("warn");
      reasons.push(`Superarías el presupuesto de ${i.budget.name} este mes (${Math.round(after)}%).`);
    } else if (after >= 80) {
      raise("warn");
      reasons.push(`Quedarías al ${Math.round(after)}% del presupuesto de ${i.budget.name}.`);
    }
  }

  const monthsOfSaving = i.monthlySaving > 0 ? round2(totalCost / i.monthlySaving) : null;
  if (monthsOfSaving !== null && monthsOfSaving > 3) {
    raise("warn");
    reasons.push(`Equivale a ${monthsOfSaving.toFixed(1)} meses de tu ahorro habitual: retrasaría tus metas.`);
  } else if (i.monthlySaving <= 0) {
    raise("warn");
    reasons.push("Tus egresos recientes igualan o superan tus ingresos: no hay margen de ahorro para absorber la compra.");
  }

  if (reasons.length === 0) reasons.push("Tu saldo proyectado se mantiene sano, el presupuesto aguanta y el impacto en tus metas es bajo.");

  const headline = verdict === "ok" ? "Sí, puedes comprarlo" : verdict === "warn" ? "Puedes, pero con cuidado" : "No es recomendable ahora";
  return { verdict, headline, reasons, withPurchase, withoutPurchase, lowestWith, totalCost, installmentAmount, monthsOfSaving };
}
