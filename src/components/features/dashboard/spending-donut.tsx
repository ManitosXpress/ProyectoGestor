"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { ChartCard, ChartEmpty, ChartTooltip } from "@/components/features/dashboard/chart-parts";
import { Segmented } from "@/components/ui/segmented";
import { formatCurrency } from "@/lib/format";

export interface DonutSlice {
  id: string;
  name: string;
  color: string;
  value: number;
}

interface Props {
  slices: DonutSlice[];
  currency: string;
  kind: "expense" | "income";
  onKindChange: (kind: "expense" | "income") => void;
  periodLabel: string;
}

export function SpendingDonut({ slices, currency, kind, onKindChange, periodLabel }: Props) {
  const total = slices.reduce((s, x) => s + x.value, 0);
  const title = kind === "expense" ? "Egresos por categoría" : "Ingresos por categoría";

  return (
    <ChartCard
      title={title}
      subtitle={periodLabel}
      action={
        <Segmented<"expense" | "income">
          label="Tipo"
          value={kind}
          onChange={onKindChange}
          className="w-44"
          options={[
            { value: "expense", label: "Egresos" },
            { value: "income", label: "Ingresos" },
          ]}
        />
      }
    >
      {slices.length === 0 ? (
        <ChartEmpty message="Aún no hay movimientos este mes." />
      ) : (
        <div className="grid items-center gap-4 sm:grid-cols-2">
          <div
            className="relative h-56"
            role="img"
            aria-label={`${title}: ${slices.map((s) => `${s.name} ${formatCurrency(s.value, currency)}`).join(", ")}`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={slices}
                  dataKey="value"
                  nameKey="name"
                  innerRadius="62%"
                  outerRadius="95%"
                  paddingAngle={slices.length > 1 ? 3 : 0}
                  cornerRadius={6}
                  stroke="none"
                >
                  {slices.map((s) => (
                    <Cell key={s.id} fill={s.color} />
                  ))}
                </Pie>
                <Tooltip content={<ChartTooltip currency={currency} />} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-xs text-muted-foreground">Total</span>
              <span className="max-w-[8rem] truncate text-lg font-bold tabular-nums">{formatCurrency(total, currency)}</span>
            </div>
          </div>
          <ul className="space-y-2">
            {slices.map((s) => (
              <li key={s.id} className="flex items-center gap-2 text-sm">
                <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: s.color }} aria-hidden />
                <span className="min-w-0 flex-1 truncate">{s.name}</span>
                <span className="tabular-nums text-muted-foreground">{Math.round((s.value / total) * 100)}%</span>
                <span className="w-24 text-right font-semibold tabular-nums">{formatCurrency(s.value, currency)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </ChartCard>
  );
}
