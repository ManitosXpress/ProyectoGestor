import { describe, expect, it } from "vitest";
import { formatDuration, simulatePayoff, type PlanDebt } from "@/lib/debt-plan";

const debts: PlanDebt[] = [
  { id: "a", name: "Tarjeta", balance: 5000, apr: 36, minPayment: 200 },
  { id: "b", name: "Préstamo", balance: 12000, apr: 11.5, minPayment: 650 },
  { id: "c", name: "Laptop", balance: 1500, apr: 0, minPayment: 150 },
];

describe("simulatePayoff", () => {
  it("el total pagado es capital + intereses", () => {
    const r = simulatePayoff(debts, 300, "avalanche");
    const principal = debts.reduce((s, d) => s + d.balance, 0);
    expect(r.feasible).toBe(true);
    expect(r.totalPaid).toBeCloseTo(principal + r.totalInterest, 1);
  });

  it("avalancha paga menos intereses que bola de nieve con mayor tasa en la deuda grande", () => {
    const snow = simulatePayoff(debts, 300, "snowball");
    const aval = simulatePayoff(debts, 300, "avalanche");
    expect(aval.totalInterest).toBeLessThanOrEqual(snow.totalInterest);
  });

  it("bola de nieve liquida primero la deuda más pequeña", () => {
    const r = simulatePayoff(debts, 300, "snowball");
    expect(r.payoffOrder[0]?.name).toBe("Laptop");
  });

  it("es inviable si los pagos no cubren los intereses", () => {
    const r = simulatePayoff([{ id: "x", name: "x", balance: 10000, apr: 60, minPayment: 10 }], 0, "avalanche");
    expect(r.feasible).toBe(false);
  });

  it("sin pagos disponibles es inviable y sin deudas termina en 0 meses", () => {
    expect(simulatePayoff([{ id: "x", name: "x", balance: 100, apr: 0, minPayment: 0 }], 0, "snowball").feasible).toBe(false);
    expect(simulatePayoff([], 100, "snowball")).toMatchObject({ feasible: true, months: 0 });
  });
});

describe("formatDuration", () => {
  it("formatea años y meses", () => {
    expect(formatDuration(17)).toBe("1 año y 5 meses");
    expect(formatDuration(24)).toBe("2 años");
    expect(formatDuration(1)).toBe("1 mes");
  });
});
