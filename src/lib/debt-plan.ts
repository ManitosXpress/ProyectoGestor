export type Strategy = "snowball" | "avalanche";

export interface PlanDebt {
  id: string;
  name: string;
  balance: number;
  /** Tasa anual en %. */
  apr: number;
  minPayment: number;
}

export interface PlanResult {
  strategy: Strategy;
  feasible: boolean;
  months: number;
  totalInterest: number;
  totalPaid: number;
  /** Orden en que se van liquidando las deudas y el mes (1 = primer mes) en que quedan en cero. */
  payoffOrder: { id: string; name: string; month: number }[];
}

const MAX_MONTHS = 600;
const EPS = 0.005;

/**
 * Simula el pago de deudas con un presupuesto mensual constante = suma de mínimos + extra.
 *  · Bola de nieve: el excedente va primero a la deuda de menor saldo.
 *  · Avalancha: el excedente va primero a la de mayor tasa de interés.
 * Al liquidar una deuda, su mínimo se "rueda" a la siguiente (el presupuesto no baja).
 */
export function simulatePayoff(debts: PlanDebt[], extra: number, strategy: Strategy): PlanResult {
  const active = debts.filter((d) => d.balance > EPS).map((d) => ({ ...d }));
  const budget = active.reduce((s, d) => s + d.minPayment, 0) + Math.max(0, extra);
  const result: PlanResult = { strategy, feasible: true, months: 0, totalInterest: 0, totalPaid: 0, payoffOrder: [] };
  if (active.length === 0) return result;
  if (budget <= 0) return { ...result, feasible: false };

  let month = 0;
  while (active.length > 0 && month < MAX_MONTHS) {
    month++;
    for (const d of active) {
      const interest = (d.balance * d.apr) / 100 / 12;
      d.balance += interest;
      result.totalInterest += interest;
    }

    let available = budget;
    for (const d of active) {
      const pay = Math.min(d.minPayment, d.balance, available);
      d.balance -= pay;
      available -= pay;
      result.totalPaid += pay;
    }

    const priority = [...active].sort((a, b) =>
      strategy === "snowball" ? a.balance - b.balance : b.apr - a.apr || a.balance - b.balance,
    );
    for (const d of priority) {
      if (available <= EPS) break;
      const pay = Math.min(available, d.balance);
      d.balance -= pay;
      available -= pay;
      result.totalPaid += pay;
    }

    for (let i = active.length - 1; i >= 0; i--) {
      const d = active[i];
      if (d && d.balance <= EPS) {
        result.payoffOrder.push({ id: d.id, name: d.name, month });
        active.splice(i, 1);
      }
    }
  }

  result.months = month;
  result.feasible = active.length === 0;
  result.payoffOrder.sort((a, b) => a.month - b.month);
  return result;
}

export function formatDuration(months: number): string {
  const years = Math.floor(months / 12);
  const rest = months % 12;
  const parts: string[] = [];
  if (years > 0) parts.push(`${years} ${years === 1 ? "año" : "años"}`);
  if (rest > 0 || parts.length === 0) parts.push(`${rest} ${rest === 1 ? "mes" : "meses"}`);
  return parts.join(" y ");
}
