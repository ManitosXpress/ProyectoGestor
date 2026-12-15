import { ArrowLeftRight } from "lucide-react";
import type { Metadata } from "next";
import { ComingSoon } from "@/components/glass/coming-soon";

export const metadata: Metadata = { title: "Transacciones" };

export default function Page() {
  return <ComingSoon title="Transacciones" description="Registra ingresos, egresos y transferencias con filtros, etiquetas y recibos." phase="Fase 3" icon={ArrowLeftRight} />;
}
