import { Wallet } from "lucide-react";
import type { Metadata } from "next";
import { ComingSoon } from "@/components/glass/coming-soon";

export const metadata: Metadata = { title: "Cuentas" };

export default function Page() {
  return <ComingSoon title="Cuentas" description="Efectivo, bancos, tarjetas, ahorros e inversiones con saldo automático." phase="Fase 3" icon={Wallet} />;
}
