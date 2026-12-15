import { Target } from "lucide-react";
import type { Metadata } from "next";
import { ComingSoon } from "@/components/glass/coming-soon";

export const metadata: Metadata = { title: "Metas de ahorro" };

export default function Page() {
  return <ComingSoon title="Metas de ahorro" description="Objetivos con progreso visual y aporte mensual sugerido." phase="Fase 5" icon={Target} />;
}
