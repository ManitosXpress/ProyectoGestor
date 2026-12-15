import { describe, expect, it } from "vitest";
import { build503020 } from "@/lib/budget-templates";
import { buildInsights } from "@/lib/insights";
import { bucketFor, previousRange, rangeFor } from "@/lib/periods";
import type { Category } from "@/types/db";

const cat = (id: string, name: string): Category => ({ id, parent_id: null, name, kind: "expense", icon: "tag", color: "#000000", sort_order: 0, is_default: true, is_archived: false });
const categories = [cat("c1", "Alimentación"), cat("c2", "Vivienda"), cat("c3", "Entretenimiento")];

describe("build503020", () => {
  it("reparte 50% necesidades, 30% deseos y deja 20% a ahorro", () => {
    const t = build503020(10000, categories);
    const needs = t.items.filter((i) => i.bucket === "needs").reduce((s, i) => s + i.amount, 0);
    const wants = t.items.filter((i) => i.bucket === "wants").reduce((s, i) => s + i.amount, 0);
    expect(needs).toBeCloseTo(5000, 0);
    expect(wants).toBeCloseTo(3000, 0);
    expect(t.savings).toBe(2000);
  });
  it("ignora categorías sin peso definido", () => {
    expect(build503020(1000, [cat("x", "Mi categoría rara")]).items).toHaveLength(0);
  });
});

describe("buildInsights", () => {
  const base = { base: "BOB", categories, dayOfMonth: 15, daysInMonth: 30 };

  it("avisa cuando una categoría sube más de 15% frente al mes anterior", () => {
    const out = buildInsights({
      ...base,
      current: { income: 6000, expense: 3000 },
      previous: { income: 6000, expense: 2500 },
      currentByCategory: [{ category_id: "c1", total: 1230 }],
      previousByCategory: [{ category_id: "c1", total: 1000 }],
    });
    expect(out.find((i) => i.id === "cat-up")?.text).toContain("23% más en Alimentación");
  });

  it("detecta déficit", () => {
    const out = buildInsights({ ...base, current: { income: 1000, expense: 1500 }, previous: { income: 0, expense: 0 }, currentByCategory: [], previousByCategory: [] });
    expect(out[0]).toMatchObject({ id: "deficit", tone: "warn" });
  });

  it("no genera más de 5 insights", () => {
    const out = buildInsights({
      ...base,
      current: { income: 6000, expense: 5000 },
      previous: { income: 6000, expense: 2000 },
      currentByCategory: [{ category_id: "c1", total: 3000 }, { category_id: "c2", total: 1000 }],
      previousByCategory: [{ category_id: "c1", total: 1000 }, { category_id: "c2", total: 2000 }],
    });
    expect(out.length).toBeLessThanOrEqual(5);
  });
});

describe("periods", () => {
  const anchor = new Date(2026, 4, 15);
  it("trimestre y año", () => {
    const q = rangeFor("quarter", anchor);
    expect([q.from.getMonth(), q.to.getMonth()]).toEqual([3, 5]);
    expect(rangeFor("year", anchor).to.getMonth()).toBe(11);
  });
  it("período anterior de igual duración", () => {
    const prev = previousRange("custom", { from: new Date(2026, 4, 11), to: new Date(2026, 4, 20) });
    expect(prev.to.getDate()).toBe(10);
    expect(prev.from.getDate()).toBe(1);
    expect(previousRange("month", rangeFor("month", anchor)).from.getMonth()).toBe(3);
  });
  it("granularidad según duración", () => {
    expect(bucketFor(rangeFor("month", anchor))).toBe("day");
    expect(bucketFor(rangeFor("quarter", anchor))).toBe("week");
    expect(bucketFor(rangeFor("year", anchor))).toBe("month");
  });
});
