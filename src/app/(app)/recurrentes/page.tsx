import { Repeat } from "lucide-react";
import type { Metadata } from "next";
import { ComingSoon } from "@/components/glass/coming-soon";

export const metadata: Metadata = { title: "Pagos recurrentes" };

export default function Page() {
  return <ComingSoon title="Pagos recurrentes" description="Suscripciones y pagos periódicos con recordatorios." phase="Fase 5" icon={Repeat} />;
}
