import type { Metadata } from "next";
import { ReportsView } from "@/components/features/reports/reports-view";

export const metadata: Metadata = { title: "Reportes" };

export default function ReportsPage() {
  return <ReportsView />;
}
