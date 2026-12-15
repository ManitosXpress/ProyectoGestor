import type { Metadata } from "next";
import { DebtsView } from "@/components/features/debts/debts-view";

export const metadata: Metadata = { title: "Deudas y préstamos" };

export default function DebtsPage() {
  return <DebtsView />;
}
