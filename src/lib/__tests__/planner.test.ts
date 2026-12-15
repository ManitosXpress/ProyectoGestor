import { describe, expect, it } from "vitest";
import { evaluatePurchase, occurrenceDate, projectCashFlow, scheduledEvents, type PlannerContext } from "@/lib/planner";
import { projectGoal } from "@/lib/goals";
import { describeFrequency, dueInfo, monthlyFactor } from "@/lib/recurring";

const today = new Date(2026, 11, 14); // 14 dic 2026

const ctx = {
  base: "BOB",
  rates: [],
  goals: [],
  debts: [],
  accounts: [{ id: "a1", currency: "BOB" }],
  recurring: [
    { id: "r1", name: "Alquiler", type: "expense", amount: 1500, account_id: "a1", frequency: "monthly", interval_count: 1, start_on: "2026-12-20", end_on: null, occurrences_generated: 0, is_active: true },
    { id: "r2", name: "Sueldo", type: "income", amount: 6500, account_id: "a1", frequency: "monthly", interval_count: 1, start_on: "2026-12-16", end_on: null, occurrences_generated: 0, is_active: true },
  ],
} as unknown as PlannerContext;

describe("occurrenceDate", () => {
  it("no acumula deriva en fin de mes (31 ene → 28 feb → 31 mar)", () => {
    expect(occurrenceDate("2026-01-31", "monthly", 1, 1).getDate()).toBe(28);
    expect(occurrenceDate("2026-01-31", "monthly", 1, 2).getDate()).toBe(31);
  });
  it("semanal y anual", () => {
    expect(occurrenceDate("2026-01-01", "weekly", 2, 1).getDate()).toBe(15);
    expect(occurrenceDate("2026-03-10", "yearly", 1, 1).getFullYear()).toBe(2027);
  });
});

describe("scheduledEvents", () => {
  it("lista los pagos pendientes del mes ordenados por fecha", () => {
    const ev = scheduledEvents(new Date(2026, 11, 1), new Date(2026, 11, 31), ctx);
    expect(ev.map((e) => `${e.date} ${e.flow}`)).toEqual(["2026-12-16 in", "2026-12-20 out"]);
  });
});

describe("projectCashFlow", () => {
  const rows = projectCashFlow(ctx, { startBalance: 5000, horizon: 3, today, variableIncome: 500, variableExpense: 3000, includeDebtInstallments: false });

  it("genera el mes en curso (parcial) más 3 meses", () => {
    expect(rows).toHaveLength(4);
    expect(rows[0]?.partial).toBe(true);
  });
  it("prorratea el gasto variable del mes en curso (18 de 31 días)", () => {
    expect(rows[0]?.variableNet).toBeCloseTo(-2500 * (18 / 31), 1);
  });
  it("encadena saldos: el inicial de un mes es el final del anterior", () => {
    expect(rows[1]?.start).toBe(rows[0]?.end);
    expect(rows[1]?.end).toBeCloseTo((rows[1]?.start ?? 0) + 6500 - 1500 - 2500, 1);
  });
});

describe("evaluatePurchase", () => {
  const base = { ctx, today, startBalance: 5000, variableIncome: 500, variableExpense: 3000, includeDebtInstallments: false, installments: 1, interestPct: 0, purchaseDate: today, monthlySaving: 3000, budget: null };

  it("una compra enorme es 'danger' por saldo negativo", () => {
    expect(evaluatePurchase({ ...base, price: 12000 }).verdict).toBe("danger");
  });
  it("una compra pequeña es 'ok'", () => {
    expect(evaluatePurchase({ ...base, price: 400 }).verdict).toBe("ok");
  });
  it("superar el presupuesto de la categoría genera advertencia", () => {
    const r = evaluatePurchase({ ...base, price: 400, budget: { amount: 500, spent: 300, name: "Compras" } });
    expect(r.verdict).toBe("warn");
  });
  it("financiar en cuotas con interés aumenta el costo total", () => {
    const r = evaluatePurchase({ ...base, price: 1000, installments: 10, interestPct: 20 });
    expect(r.totalCost).toBe(1200);
    expect(r.installmentAmount).toBe(120);
  });
});

describe("projectGoal", () => {
  it("sugiere un aporte mensual hasta la fecha límite", () => {
    const p = projectGoal(12000, 0, "2027-12-14", today);
    expect(p.monthsLeft).toBeGreaterThanOrEqual(12);
    expect(p.monthlySuggestion).toBeCloseTo(12000 / (p.monthsLeft ?? 1), 0);
  });
  it("marca meta vencida y sin fecha", () => {
    expect(projectGoal(1000, 100, "2026-01-01", today).overdue).toBe(true);
    expect(projectGoal(1000, 100, null, today).monthlySuggestion).toBeNull();
  });
});

describe("recurring helpers", () => {
  it("describe la frecuencia", () => {
    expect(describeFrequency("monthly", 1)).toBe("Mensual");
    expect(describeFrequency("weekly", 2)).toBe("Cada 2 semanas");
  });
  it("equivalente mensual", () => {
    expect(monthlyFactor("yearly", 1)).toBeCloseTo(1 / 12, 5);
    expect(monthlyFactor("monthly", 3)).toBeCloseTo(1 / 3, 5);
  });
  it("etiqueta de vencimiento", () => {
    expect(dueInfo("2026-12-14", today).label).toBe("Vence hoy");
    expect(dueInfo("2026-12-17", today).label).toBe("Vence en 3 días");
    expect(dueInfo("2026-12-12", today).label).toBe("Venció hace 2 días");
  });
});
