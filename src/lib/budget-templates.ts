import { round2 } from "@/lib/currency";
import type { BudgetBucket, Category } from "@/types/db";

/** Peso relativo de cada categoría predeterminada dentro de su grupo (necesidades / deseos). */
const NEEDS_WEIGHTS: Record<string, number> = {
  Vivienda: 35,
  Alimentación: 25,
  Transporte: 15,
  Salud: 10,
  "Deudas y créditos": 10,
  Educación: 5,
};

const WANTS_WEIGHTS: Record<string, number> = {
  Entretenimiento: 35,
  Compras: 25,
  "Cuidado personal": 15,
  Suscripciones: 10,
  Familia: 10,
  "Regalos y donaciones": 5,
};

export interface TemplateItem {
  categoryId: string;
  name: string;
  amount: number;
  bucket: BudgetBucket;
}

export interface Template503020 {
  items: TemplateItem[];
  needsTotal: number;
  wantsTotal: number;
  savings: number;
}

function distribute(total: number, weights: Record<string, number>, categories: Category[], bucket: BudgetBucket): TemplateItem[] {
  const present = categories.filter((c) => weights[c.name] !== undefined);
  const sum = present.reduce((s, c) => s + (weights[c.name] ?? 0), 0);
  if (sum === 0) return [];
  return present.map((c) => ({
    categoryId: c.id,
    name: c.name,
    amount: round2((total * (weights[c.name] ?? 0)) / sum),
    bucket,
  }));
}

/** Regla 50/30/20: 50% necesidades, 30% deseos, 20% ahorro (el ahorro se destina a Metas, no a categorías). */
export function build503020(monthlyIncome: number, expenseParents: Category[]): Template503020 {
  const needsTotal = round2(monthlyIncome * 0.5);
  const wantsTotal = round2(monthlyIncome * 0.3);
  return {
    items: [
      ...distribute(needsTotal, NEEDS_WEIGHTS, expenseParents, "needs"),
      ...distribute(wantsTotal, WANTS_WEIGHTS, expenseParents, "wants"),
    ],
    needsTotal,
    wantsTotal,
    savings: round2(monthlyIncome * 0.2),
  };
}
