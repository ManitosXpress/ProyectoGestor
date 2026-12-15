"use client";

import { TriangleAlert } from "lucide-react";
import { useMemo, useState } from "react";
import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AXIS_TICK, ChartTooltip, compactNumber } from "@/components/features/dashboard/chart-parts";
import type { PlannerData } from "@/components/features/planner/use-planner-data";
import { Field, Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency } from "@/lib/format";
import { projectCashFlow } from "@/lib/planner";
import { cn } from "@/lib/utils";

export function CashFlowTab({ data }: { data: PlannerData }) {
  const [horizon, setHorizon] = useState<3 | 6>(6);
  const [incomeInput, setIncomeInput] = useState<string | null>(null);
  const [expenseInput, setExpenseInput] = useState<string | null>(null);
  const [includeDebts, setIncludeDebts] = useState(false);
  const base = data.ctx.base;

  const variableIncome = incomeInput !== null ? Number(incomeInput) || 0 : data.avgVariableIncome;
  const variableExpense = expenseInput !== null ? Number(expenseInput) || 0 : data.avgVariableExpense;

  const rows = useMemo(
    () =>
      projectCashFlow(data.ctx, {
        startBalance: data.totalBalance,
        horizon,
        today: new Date(),
        variableIncome,
        variableExpense,
        includeDebtInstallments: includeDebts,
      }),
    [data.ctx, data.totalBalance, horizon, variableIncome, variableExpense, includeDebts],
  );

  if (data.loading) return <Skeleton className="h-96 rounded-3xl" />;

  const last = rows[rows.length - 1];
  const lowest = rows.reduce((low, r) => (r.end < low.end ? r : low), rows[0] ?? { end: 0, label: "" });
  const negative = rows.find((r) => r.end < 0);
  const chart = rows.map((r) => ({ label: r.label, saldo: r.end }));

  return (
    <div className="space-y-5">
      <section className="glass space-y-4 p-5" aria-label="Supuestos de la proyección">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <Segmented<"3" | "6"> label="Horizonte" value={String(horizon) as "3" | "6"} onChange={(v) => setHorizon(Number(v) as 3 | 6)} className="w-56" options={[{ value: "3", label: "3 meses" }, { value: "6", label: "6 meses" }]} />
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[hsl(var(--primary))]" checked={includeDebts} onChange={(e) => setIncludeDebts(e.target.checked)} />
            <span>
              Incluir cuotas mínimas de deudas
              <span className="block text-xs text-muted-foreground">Actívalo si no están ya en tus recurrentes ni en tu gasto habitual.</span>
            </span>
          </label>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={`Ingresos variables al mes (${base})`} htmlFor="cf-income">
            <Input id="cf-income" type="number" min="0" step="0.01" inputMode="decimal" value={incomeInput ?? String(data.avgVariableIncome)} onChange={(e) => setIncomeInput(e.target.value)} />
          </Field>
          <Field label={`Egresos variables al mes (${base})`} htmlFor="cf-expense">
            <Input id="cf-expense" type="number" min="0" step="0.01" inputMode="decimal" value={expenseInput ?? String(data.avgVariableExpense)} onChange={(e) => setExpenseInput(e.target.value)} />
          </Field>
        </div>
        <p className="text-xs text-muted-foreground">
          Se parte de tu saldo actual y se suman tus pagos recurrentes programados más un promedio de lo que ingresas y gastas fuera de ellos
          {data.historyMonths > 0 ? ` (últimos ${data.historyMonths} ${data.historyMonths === 1 ? "mes" : "meses"})` : " (aún sin historial: ajústalo a mano)"}.
        </p>
      </section>

      {negative && (
        <p role="alert" className="glass flex items-start gap-2 border-expense/40 p-4 text-sm text-expense">
          <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
          Con estos supuestos tu saldo podría quedar en negativo en <strong>{negative.label}</strong>. Revisa tus gastos o programa más ingresos.
        </p>
      )}

      <section className="grid gap-4 sm:grid-cols-3" aria-label="Resumen de la proyección">
        <div className="glass p-5">
          <p className="text-sm text-muted-foreground">Saldo actual</p>
          <p className="text-2xl font-extrabold tabular-nums">{formatCurrency(data.totalBalance, base)}</p>
        </div>
        <div className="glass p-5">
          <p className="text-sm text-muted-foreground">Saldo al final ({last?.label})</p>
          <p className={cn("text-2xl font-extrabold tabular-nums", (last?.end ?? 0) < 0 && "text-expense")}>{formatCurrency(last?.end ?? 0, base)}</p>
        </div>
        <div className="glass p-5">
          <p className="text-sm text-muted-foreground">Punto más bajo</p>
          <p className={cn("text-2xl font-extrabold tabular-nums", lowest.end < 0 && "text-expense")}>{formatCurrency(lowest.end, base)}</p>
          <p className="text-xs capitalize text-muted-foreground">{lowest.label}</p>
        </div>
      </section>

      <section className="glass p-5" aria-label="Gráfico de saldo proyectado">
        <h2 className="mb-3 text-lg font-semibold">Saldo proyectado</h2>
        <div className="h-72" role="img" aria-label={`Saldo proyectado a ${horizon} meses; termina en ${formatCurrency(last?.end ?? 0, base)}`}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chart} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="cf-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="hsl(var(--neutral))" stopOpacity={0.4} />
                  <stop offset="100%" stopColor="hsl(var(--neutral))" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
              <XAxis dataKey="label" tick={AXIS_TICK} tickLine={false} axisLine={false} />
              <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} tickFormatter={compactNumber} width={52} />
              <Tooltip content={<ChartTooltip currency={base} />} />
              <ReferenceLine y={0} stroke="hsl(var(--expense))" strokeDasharray="4 4" />
              <Area type="monotone" dataKey="saldo" name="Saldo" stroke="hsl(var(--neutral))" strokeWidth={3} fill="url(#cf-fill)" dot={{ r: 4, fill: "hsl(var(--neutral))", strokeWidth: 0 }} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="glass overflow-x-auto p-5" aria-label="Detalle por mes">
        <h2 className="mb-3 text-lg font-semibold">Detalle por mes</h2>
        <table className="w-full min-w-[34rem] text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted-foreground">
              <th scope="col" className="py-2 pr-3 font-medium">Mes</th>
              <th scope="col" className="px-2 text-right font-medium">Saldo inicial</th>
              <th scope="col" className="px-2 text-right font-medium">Cobros</th>
              <th scope="col" className="px-2 text-right font-medium">Pagos</th>
              <th scope="col" className="px-2 text-right font-medium">Variable</th>
              {includeDebts && <th scope="col" className="px-2 text-right font-medium">Deudas</th>}
              <th scope="col" className="pl-2 text-right font-medium">Saldo final</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className="border-b border-border/50 last:border-0">
                <th scope="row" className="py-2 pr-3 text-left font-medium capitalize">{r.label}</th>
                <td className="px-2 text-right tabular-nums">{formatCurrency(r.start, base)}</td>
                <td className="px-2 text-right tabular-nums text-income">{formatCurrency(r.scheduledIn, base)}</td>
                <td className="px-2 text-right tabular-nums text-expense">{formatCurrency(r.scheduledOut, base)}</td>
                <td className={cn("px-2 text-right tabular-nums", r.variableNet < 0 ? "text-expense" : "text-income")}>{formatCurrency(r.variableNet, base)}</td>
                {includeDebts && <td className="px-2 text-right tabular-nums text-expense">{formatCurrency(r.debtOut, base)}</td>}
                <td className={cn("pl-2 text-right font-semibold tabular-nums", r.end < 0 && "text-expense")}>{formatCurrency(r.end, base)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
