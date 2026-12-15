"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AXIS_TICK, ChartCard, ChartEmpty, ChartTooltip, compactNumber } from "@/components/features/dashboard/chart-parts";
import { formatCurrency } from "@/lib/format";

export interface MonthPoint {
  label: string;
  income: number;
  expense: number;
  balance: number;
}

function srTable(points: MonthPoint[], currency: string, cols: ("income" | "expense" | "balance")[]) {
  const names = { income: "Ingresos", expense: "Egresos", balance: "Saldo" };
  return (
    <table className="sr-only">
      <thead>
        <tr>
          <th scope="col">Mes</th>
          {cols.map((c) => (
            <th key={c} scope="col">
              {names[c]}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {points.map((p) => (
          <tr key={p.label}>
            <th scope="row">{p.label}</th>
            {cols.map((c) => (
              <td key={c}>{formatCurrency(p[c], currency)}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function BalanceTrend({ points, currency, hasData }: { points: MonthPoint[]; currency: string; hasData: boolean }) {
  return (
    <ChartCard title="Evolución del saldo" subtitle="Saldo total al cierre de cada mes (aproximado)">
      {!hasData ? (
        <ChartEmpty message="Registra transacciones para ver la evolución de tu saldo." />
      ) : (
        <div className="h-64" role="img" aria-label="Gráfico de línea: evolución del saldo total en los últimos 6 meses">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="balance-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="hsl(var(--neutral))" stopOpacity={0.4} />
                  <stop offset="100%" stopColor="hsl(var(--neutral))" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
              <XAxis dataKey="label" tick={AXIS_TICK} tickLine={false} axisLine={false} />
              <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} tickFormatter={compactNumber} width={48} />
              <Tooltip content={<ChartTooltip currency={currency} />} />
              <Area
                type="monotone"
                dataKey="balance"
                name="Saldo"
                stroke="hsl(var(--neutral))"
                strokeWidth={3}
                fill="url(#balance-fill)"
                dot={{ r: 4, fill: "hsl(var(--neutral))", strokeWidth: 0 }}
                activeDot={{ r: 6 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
      {hasData && srTable(points, currency, ["balance"])}
    </ChartCard>
  );
}

export function IncomeExpenseBars({
  points,
  currency,
  hasData,
  subtitle = "Últimos 6 meses",
}: {
  points: MonthPoint[];
  currency: string;
  hasData: boolean;
  subtitle?: string;
}) {
  return (
    <ChartCard title="Ingresos vs egresos" subtitle={subtitle}>
      {!hasData ? (
        <ChartEmpty message="Aún no hay ingresos ni egresos para comparar." />
      ) : (
        <div className="h-64" role="img" aria-label="Gráfico de barras: ingresos contra egresos del período">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={4}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
              <XAxis dataKey="label" tick={AXIS_TICK} tickLine={false} axisLine={false} />
              <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} tickFormatter={compactNumber} width={48} />
              <Tooltip content={<ChartTooltip currency={currency} />} cursor={{ fill: "hsl(var(--foreground) / 0.06)" }} />
              <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="income" name="Ingresos" fill="hsl(var(--income))" radius={[8, 8, 0, 0]} maxBarSize={28} />
              <Bar dataKey="expense" name="Egresos" fill="hsl(var(--expense))" radius={[8, 8, 0, 0]} maxBarSize={28} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
      {hasData && srTable(points, currency, ["income", "expense"])}
    </ChartCard>
  );
}
