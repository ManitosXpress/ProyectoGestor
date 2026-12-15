import { BarChart3 } from "lucide-react";
import type { Metadata } from "next";
import { ComingSoon } from "@/components/glass/coming-soon";

export const metadata: Metadata = { title: "Reportes" };

export default function Page() {
  return <ComingSoon title="Reportes" description="Comparativas por mes, trimestre, año o rango personalizado." phase="Fase 6" icon={BarChart3} />;
}
