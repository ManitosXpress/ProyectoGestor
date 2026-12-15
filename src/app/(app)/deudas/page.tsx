import { HandCoins } from "lucide-react";
import type { Metadata } from "next";
import { ComingSoon } from "@/components/glass/coming-soon";

export const metadata: Metadata = { title: "Deudas y préstamos" };

export default function Page() {
  return <ComingSoon title="Deudas y préstamos" description="Lo que debes y lo que te deben, con plan de pago." phase="Fase 5" icon={HandCoins} />;
}
