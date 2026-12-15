"use client";

import { addDays, format, parseISO } from "date-fns";
import { CircleCheck, CircleX, TriangleAlert, type LucideIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from "recharts";
import { AXIS_TICK, ChartTooltip, compactNumber } from "@/components/features/dashboard/chart-parts";
import type { PlannerData } from "@/components/features/planner/use-planner-data";
import { Field, Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useBudgets, useCategorySpending } from "@/hooks/queries";
import { formatCurrency } from "@/lib/format";
import { evaluatePurchase, type Verdict } from "@/lib/planner";
import { cn } from "@/lib/utils";
import { endOfMonth, startOfMonth } from "date-fns";

const VERDICT: Record<Verdict, { icon: LucideIcon; box: string }> = {
  ok: { icon: CircleCheck, box: "border-income/50 bg-income/10 text-income" },
  warn: { icon: TriangleAlert, box: "border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-400" },
  danger: { icon: CircleX, box: "border-expense/50 bg-expense/10 text-expense" },
};

const iso = (d: Date) => format(d, "yyyy-MM-dd");

export function AffordTab({ data }: { data: PlannerData }) {
  const today = useMemo(() => new Date(), []);
  const base = data.ctx.base;
  const [price, setPrice] = useState("");
  const [installments, setInstallments] = useState("1");
  const [interest, setInterest] = useState("0");
  const [date, setDate] = useState(iso(today));
  const [categoryId, setCategoryId] = useState("");

  const monthStart = startOfMonth(today);
  const budgets = useBudgets(format(monthStart, "yyyy-MM-01"));
  const spending = useCategorySpending(iso(monthStart), iso(endOfMonth(today)), "expense");

  const priceNum = Number(price);
  const valid = Number.isFinite(priceNum) && priceNum > 0;
  const purchaseDate = date ? parseISO(date) : today;
  const sameMonth = format(purchaseDate, "yyyy-MM") === format(today, "yyyy-MM");

  const parents = data.categories.filter((c) => c.kind === "expense" && c.parent_id === null && !c.is_archived);
  const budgetInfo = useMemo(() => {
    if (!categoryId || !sameMonth) return null;
    const b = (budgets.data ?? []).find((x) => x.category_id === categoryId);
    if (!b) return null;
    const spent = (spending.data ?? []).find((s) => s.category_id === categoryId)?.total ?? 0;
    return { amount: b.amount, spent, name: parents.find((c) => c.id === categoryId)?.name ?? "la categoría" };
  }, [categoryId, sameMonth, budgets.data, spending.data, parents]);

  const result = useMemo(() => {
    if (!valid) return null;
    return evaluatePurchase({
      ctx: data.ctx,
      today,
      startBalance: data.totalBalance,
      variableIncome: data.avgVariableIncome,
      variableExpense: data.avgVariableExpense,
      includeDebtInstallments: false,
      price: priceNum,
      installments: Number(installments) || 1,
      interestPct: Number(interest) || 0,
      purchaseDate: purchaseDate < today ? today : purchaseDate,
      monthlySaving: data.avgSaving,
      budget: budgetInfo,
    });
  }, [valid, data, today, priceNum, installments, interest, purchaseDate, budgetInfo]);

  const chart = result?.withPurchase.map((r, i) => ({ label: r.label, "Con la compra": r.end, "Sin la compra": result.withoutPurchase[i]?.end ?? 0 }));
  const minDate = iso(today);
  const maxDate = iso(addDays(today, 365));

  return (
    <div className="space-y-5">
      <section className="glass space-y-4 p-5" aria-label="Datos de la compra">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={`Precio (${base})`} htmlFor="af-price">
            <Input id="af-price" type="number" min="0" step="0.01" inputMode="decimal" placeholder="Ej. 3500" value={price} onChange={(e) => setPrice(e.target.value)} className="text-lg font-semibold" />
          </Field>
          <Field label="Fecha de compra" htmlFor="af-date">
            <Input id="af-date" type="date" min={minDate} max={maxDate} value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Cuotas (1 = al contado)" htmlFor="af-inst">
            <Input id="af-inst" type="number" min="1" max="60" step="1" inputMode="numeric" value={installments} onChange={(e) => setInstallments(e.target.value)} />
          </Field>
          <Field label="Interés total del financiamiento (%)" htmlFor="af-int">
            <Input id="af-int" type="number" min="0" step="0.1" inputMode="decimal" value={interest} onChange={(e) => setInterest(e.target.value)} />
          </Field>
        </div>
        <Field label="Categoría (opcional, para comparar con tu presupuesto)" htmlFor="af-cat">
          <Select id="af-cat" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">Sin categoría</option>
            {parents.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
      </section>

      {!result ? (
        <p className="glass p-8 text-center text-muted-foreground">Ingresa el precio para simular el impacto en tu saldo, presupuesto y metas.</p>
      ) : (
        <>
          {(() => {
            const { icon: Icon, box } = VERDICT[result.verdict];
            return (
              <section role="status" className={cn("rounded-3xl border p-5", box)} aria-label="Veredicto">
                <div className="flex items-center gap-3">
                  <Icon className="h-8 w-8 shrink-0" aria-hidden />
                  <h2 className="text-2xl font-extrabold">{result.headline}</h2>
                </div>
                <ul className="mt-3 list-disc space-y-1 pl-6 text-sm text-foreground">
                  {result.reasons.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              </section>
            );
          })()}

          <section className="grid gap-4 sm:grid-cols-3" aria-label="Cifras de la compra">
            <div className="glass p-5">
              <p className="text-sm text-muted-foreground">Costo total</p>
              <p className="text-2xl font-extrabold tabular-nums">{formatCurrency(result.totalCost, base)}</p>
              {Number(installments) > 1 && <p className="text-xs text-muted-foreground">{installments} cuotas de {formatCurrency(result.installmentAmount, base)}</p>}
            </div>
            <div className="glass p-5">
              <p className="text-sm text-muted-foreground">Saldo más bajo proyectado</p>
              <p className={cn("text-2xl font-extrabold tabular-nums", (result.lowestWith?.end ?? 0) < 0 && "text-expense")}>{formatCurrency(result.lowestWith?.end ?? 0, base)}</p>
              <p className="text-xs capitalize text-muted-foreground">{result.lowestWith?.label}</p>
            </div>
            <div className="glass p-5">
              <p className="text-sm text-muted-foreground">En meses de ahorro</p>
              <p className="text-2xl font-extrabold tabular-nums">{result.monthsOfSaving !== null ? result.monthsOfSaving.toFixed(1) : "—"}</p>
              <p className="text-xs text-muted-foreground">Ahorro habitual: {formatCurrency(data.avgSaving, base)}/mes</p>
            </div>
          </section>

          {budgetInfo && (
            <p className="glass p-4 text-sm">
              Presupuesto de <strong>{budgetInfo.name}</strong>: llevas {formatCurrency(budgetInfo.spent, base)} de {formatCurrency(budgetInfo.amount, base)} este mes.
            </p>
          )}

          <section className="glass p-5" aria-label="Saldo con y sin la compra">
            <h2 className="mb-3 text-lg font-semibold">Saldo con y sin la compra</h2>
            <div className="h-72" role="img" aria-label="Comparación del saldo proyectado con y sin la compra">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chart} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                  <XAxis dataKey="label" tick={AXIS_TICK} tickLine={false} axisLine={false} />
                  <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} tickFormatter={compactNumber} width={52} />
                  <Tooltip content={<ChartTooltip currency={base} />} />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                  <ReferenceLine y={0} stroke="hsl(var(--expense))" strokeDasharray="4 4" />
                  <Line type="monotone" dataKey="Sin la compra" stroke="hsl(var(--neutral))" strokeWidth={2} strokeDasharray="5 5" dot={false} />
                  <Line type="monotone" dataKey="Con la compra" stroke="hsl(var(--expense))" strokeWidth={3} dot={{ r: 4, strokeWidth: 0, fill: "hsl(var(--expense))" }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </section>
          <p className="text-xs text-muted-foreground">
            Es una estimación basada en tus pagos recurrentes y tu promedio de los últimos meses; no considera ingresos o gastos extraordinarios.
          </p>
        </>
      )}
    </div>
  );
}
