import { Plus } from "lucide-react";
import type { Metadata } from "next";
import { ComingSoon } from "@/components/glass/coming-soon";

export const metadata: Metadata = { title: "Nueva transacción" };

export default function Page() {
  return <ComingSoon title="Nueva transacción" description="Aquí podrás agregar una transacción rápida." phase="Fase 3" icon={Plus} />;
}
