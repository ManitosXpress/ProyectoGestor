"use client";

import { useState } from "react";
import { AffordTab } from "@/components/features/planner/afford-tab";
import { CalendarTab } from "@/components/features/planner/calendar-tab";
import { CashFlowTab } from "@/components/features/planner/cashflow-tab";
import { usePlannerData } from "@/components/features/planner/use-planner-data";
import { Reveal } from "@/components/glass/reveal";
import { Segmented } from "@/components/ui/segmented";

type Tab = "calendar" | "cashflow" | "afford";

export function PlannerView() {
  const [tab, setTab] = useState<Tab>("calendar");
  const data = usePlannerData();

  return (
    <div className="space-y-6">
      <Reveal>
        <h1 className="text-3xl font-bold tracking-tight">Planificador</h1>
        <p className="text-muted-foreground">Anticipa tus pagos y cobros, proyecta tu saldo y simula compras antes de hacerlas.</p>
      </Reveal>

      <Segmented<Tab>
        label="Sección del planificador"
        value={tab}
        onChange={setTab}
        className="max-w-xl"
        options={[
          { value: "calendar", label: "Calendario" },
          { value: "cashflow", label: "Flujo de caja" },
          { value: "afford", label: "¿Puedo comprarlo?" },
        ]}
      />

      {tab === "calendar" && <CalendarTab data={data} />}
      {tab === "cashflow" && <CashFlowTab data={data} />}
      {tab === "afford" && <AffordTab data={data} />}
    </div>
  );
}
