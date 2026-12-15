import { PiggyBank } from "lucide-react";
import type { Metadata } from "next";
import { ComingSoon } from "@/components/glass/coming-soon";

export const metadata: Metadata = { title: "Presupuestos" };

export default function Page() {
  return <ComingSoon title="Presupuestos" description="Límites por categoría con alertas al 80% y 100%, y plantillas 50/30/20." phase="Fase 5" icon={PiggyBank} />;
}
