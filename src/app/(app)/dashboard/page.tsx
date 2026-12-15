import type { Metadata } from "next";
import { DashboardView } from "@/components/features/dashboard/dashboard-view";

export const metadata: Metadata = { title: "Resumen" };

export default function DashboardPage() {
  return <DashboardView />;
}
