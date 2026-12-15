import type { Metadata } from "next";
import { BudgetsView } from "@/components/features/budgets/budgets-view";

export const metadata: Metadata = { title: "Presupuestos" };

export default function BudgetsPage() {
  return <BudgetsView />;
}
