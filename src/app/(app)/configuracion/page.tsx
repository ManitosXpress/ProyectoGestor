import { Settings } from "lucide-react";
import type { Metadata } from "next";
import { ComingSoon } from "@/components/glass/coming-soon";

export const metadata: Metadata = { title: "Configuración" };

export default function Page() {
  return <ComingSoon title="Configuración" description="Perfil, moneda base, tema y gestión de tus datos." phase="Fase 8" icon={Settings} />;
}
