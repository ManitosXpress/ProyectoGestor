import { CalendarDays } from "lucide-react";
import type { Metadata } from "next";
import { ComingSoon } from "@/components/glass/coming-soon";

export const metadata: Metadata = { title: "Planificador" };

export default function Page() {
  return <ComingSoon title="Planificador" description="Calendario financiero y proyección de flujo de caja." phase="Fase 6" icon={CalendarDays} />;
}
