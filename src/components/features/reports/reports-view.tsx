"use client";

import { format, parseISO } from "date-fns";
import { ArrowDownRight, ArrowUpRight, ChevronLeft, ChevronRight, PiggyBank, TrendingDown, TrendingUp, type LucideIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { ChartCard } from "@/components/features/dashboard/chart-parts";
import type { DonutSlice } from "@/components/features/dashboard/spending-donut";
import { ExportExcelButton } from "@/components/features/export/export-excel-button";
import { TransactionRow } from "@/components/features/transactions/transactions-view";
import { Reveal } from "@/components/glass/reveal";
import { Field, Input } from "@/components/ui/input";
import { ProgressBar } from "@/components/ui/progress-bar";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { useAccounts, useCategories, useCategorySpending, usePeriodSeries, useProfile, useTopExpenses } from "@/hooks/queries";
import { formatCurrency } from "@/lib/format";
import {
  bucketFor,
  bucketLabel,
  bucketStarts,
  iso,
  periodTitle,
  previousRange,
  rangeFor,
  shiftAnchor,
  type DateRange,
  type PeriodKind,
} from "@/lib/periods";
import { cn } from "@/lib/utils";

const SpendingDonut = dynamic(() => import("@/components/features/dashboard/spending-donut").then((m) => m.SpendingDonut), { ssr: false, loading: () => <Skeleton className="h-80 rounded-3xl" /> });
const IncomeExpenseBars = dynamic(() => import("@/components/features/dashboard/trend-charts").then((m) => m.IncomeExpenseBars), { ssr: false, loading: () => <Skeleton className="h-80 rounded-3xl" /> });

const OTHER_COLOR = "#94a3b8";
const KIND_LABELS: Record<PeriodKind, string> = { month: "Mes", quarter: "Trimestre", year: "Año", custom: "Personalizado" };

function deltaPct(current: number, previous: number): number | null {
  return previous > 0 ? ((current - previous) / previous) * 100 : null;
}

export function ReportsView() {
  const today = useMemo(() => new Date(), []);
  const [kind, setKind] = useState<PeriodKind>("month");
  const [anchor, setAnchor] = useState(today);
  const [customFrom, setCustomFrom] = useState(() => iso(new Date(today.getFullYear(), today.getMonth(), 1)));
  const [customTo, setCustomTo] = useState(() => iso(today));
  const [catKind, setCatKind] = useState<"expense" | "income">("expense");

  const range: DateRange = useMemo(() => {
    if (kind === "custom") {
      const from = parseISO(customFrom);
      const to = parseISO(customTo);
      return from <= to ? { from, to } : { from: to, to: from };
    }
    return rangeFor(kind, anchor);
  }, [kind, anchor, customFrom, customTo]);
  const prev = useMemo(() => previousRange(kind, range), [kind, range]);
  const bucket = bucketFor(range);

  const profile = useProfile();
  const categories = useCategories();
  const accounts = useAccounts();
  const series = usePeriodSeries(iso(range.from), iso(range.to), bucket);
  const prevSeries = usePeriodSeries(iso(prev.from), iso(prev.to), "month");
  const spending = useCategorySpending(iso(range.from), iso(range.to), catKind);
  const prevSpending = useCategorySpending(iso(prev.from), iso(prev.to), catKind);
  const topExpenses = useTopExpenses(iso(range.from), iso(range.to), 5);

  const base = profile.data?.base_currency ?? "BOB";
  const categoryList = useMemo(() => categories.data ?? [], [categories.data]);
  const accountList = useMemo(() => accounts.data ?? [], [accounts.data]);
  const loading = profile.isLoading || series.isLoading || prevSeries.isLoading;

  const points = useMemo(() => {
    const byBucket = new Map((series.data ?? []).map((p) => [p.bucket, p]));
    return bucketStarts(range, bucket).map((d) => {
      const row = byBucket.get(format(d, "yyyy-MM-dd"));
      return { label: bucketLabel(d, bucket), income: row?.income ?? 0, expense: row?.expense ?? 0, balance: 0 };
    });
  }, [series.data, range, bucket]);

  const totals = useMemo(() => {
    const sum = (rows: { income: number; expense: number }[]) => rows.reduce((t, r) => ({ income: t.income + r.income, expense: t.expense + r.expense }), { income: 0, expense: 0 });
    return { current: sum(series.data ?? []), previous: sum(prevSeries.data ?? []) };
  }, [series.data, prevSeries.data]);

  const net = totals.current.income - totals.current.expense;
  const prevNet = totals.previous.income - totals.previous.expense;
  const savingsRate = totals.current.income > 0 ? (net / totals.current.income) * 100 : null;
  const hasData = totals.current.income > 0 || totals.current.expense > 0;

  const rows = useMemo(() => {
    const cur = new Map((spending.data ?? []).map((r) => [r.category_id, r.total]));
    const old = new Map((prevSpending.data ?? []).map((r) => [r.category_id, r.total]));
    const total = [...cur.values()].reduce((s, v) => s + v, 0);
    return [...new Set([...cur.keys(), ...old.keys()])]
      .map((id) => {
        const category = categoryList.find((c) => c.id === id);
        const now = cur.get(id) ?? 0;
        const before = old.get(id) ?? 0;
        return { id: id ?? "none", name: category?.name ?? "Sin categoría", color: category?.color ?? OTHER_COLOR, now, before, change: deltaPct(now, before), share: total > 0 ? (now / total) * 100 : 0 };
      })
      .sort((a, b) => b.now - a.now || b.before - a.before);
  }, [spending.data, prevSpending.data, categoryList]);

  const slices: DonutSlice[] = rows.filter((r) => r.now > 0).slice(0, 7).map((r) => ({ id: r.id, name: r.name, color: r.color, value: r.now }));

  const navigable = kind !== "custom";
  const title = periodTitle(kind, range);

  return (
    <div className="space-y-6">
      <Reveal className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Reportes</h1>
          <p className="text-muted-foreground">Analiza tus ingresos y egresos y compáralos con el período anterior.</p>
        </div>
        <ExportExcelButton params={{ from: iso(range.from), to: iso(range.to) }} label="Exportar período a Excel" />
      </Reveal>

      <section className="glass space-y-4 p-4" aria-label="Selección de período">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Segmented<PeriodKind>
            label="Tipo de período"
            value={kind}
            onChange={(k) => {
              setKind(k);
              setAnchor(today);
            }}
            className="w-full max-w-md"
            options={(Object.keys(KIND_LABELS) as PeriodKind[]).map((k) => ({ value: k, label: KIND_LABELS[k] }))}
          />
          {navigable && (
            <div className="inline-flex items-center gap-1 rounded-2xl border border-border bg-white/40 p-1 dark:bg-white/5">
              <button type="button" onClick={() => setAnchor((a) => shiftAnchor(kind, a, -1))} aria-label="Período anterior" className="flex h-9 w-9 items-center justify-center rounded-xl hover:bg-foreground/10">
                <ChevronLeft className="h-5 w-5" aria-hidden />
              </button>
              <span className="min-w-[8.5rem] text-center text-sm font-semibold capitalize" aria-live="polite">
                {title}
              </span>
              <button type="button" onClick={() => setAnchor((a) => shiftAnchor(kind, a, 1))} aria-label="Período siguiente" className="flex h-9 w-9 items-center justify-center rounded-xl hover:bg-foreground/10">
                <ChevronRight className="h-5 w-5" aria-hidden />
              </button>
            </div>
          )}
        </div>
        {kind === "custom" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Desde" htmlFor="rep-from">
              <Input id="rep-from" type="date" value={customFrom} max={customTo} onChange={(e) => e.target.value && setCustomFrom(e.target.value)} />
            </Field>
            <Field label="Hasta" htmlFor="rep-to">
              <Input id="rep-to" type="date" value={customTo} min={customFrom} onChange={(e) => e.target.value && setCustomTo(e.target.value)} />
            </Field>
          </div>
        )}
        <p className="text-xs text-muted-foreground">
          Comparado con <strong className="capitalize">{periodTitle(kind, prev)}</strong>. Importes en {base}; las transferencias entre cuentas no cuentan.
        </p>
      </section>

      {loading ? (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-28 rounded-3xl" />
            ))}
          </div>
          <Skeleton className="h-72 rounded-3xl" />
        </div>
      ) : (
        <>
          <Reveal>
            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Resumen del período">
              <Stat label="Ingresos" value={totals.current.income} previous={totals.previous.income} currency={base} icon={TrendingUp} tone="income" goodWhenUp />
              <Stat label="Egresos" value={totals.current.expense} previous={totals.previous.expense} currency={base} icon={TrendingDown} tone="expense" goodWhenUp={false} />
              <Stat label="Ahorro neto" value={net} previous={prevNet} currency={base} icon={PiggyBank} tone={net < 0 ? "expense" : "income"} goodWhenUp signed />
              <div className="glass flex flex-col justify-between gap-2 p-5">
                <span className="text-sm font-medium text-muted-foreground">Tasa de ahorro</span>
                <p className={cn("text-3xl font-extrabold tabular-nums", savingsRate !== null && savingsRate < 0 && "text-expense")}>{savingsRate !== null ? `${Math.round(savingsRate)}%` : "—"}</p>
                <ProgressBar value={Math.max(0, savingsRate ?? 0)} tone="income" label="Tasa de ahorro" />
              </div>
            </section>
          </Reveal>

          {!hasData ? (
            <section className="glass px-6 py-12 text-center text-muted-foreground">No hay movimientos en este período.</section>
          ) : (
            <>
              <IncomeExpenseBars points={points} currency={base} hasData subtitle={`${title} · por ${bucket === "day" ? "día" : bucket === "week" ? "semana" : "mes"}`} />

              <div className="grid gap-4 lg:grid-cols-2">
                <SpendingDonut slices={slices} currency={base} kind={catKind} onKindChange={setCatKind} periodLabel={title} />

                <ChartCard title="Mayores egresos" subtitle="Las 5 transacciones más grandes del período">
                  {(topExpenses.data ?? []).length === 0 ? (
                    <p className="py-10 text-center text-sm text-muted-foreground">Sin egresos en el período.</p>
                  ) : (
                    <ul className="space-y-2">
                      {(topExpenses.data ?? []).map((t) => (
                        <TransactionRow key={t.id} t={t} accounts={accountList} categories={categoryList} readOnly />
                      ))}
                    </ul>
                  )}
                </ChartCard>
              </div>

              <ChartCard title={`Comparativa por categoría (${catKind === "expense" ? "egresos" : "ingresos"})`} subtitle={`${title} frente a ${periodTitle(kind, prev)}`}>
                {rows.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">Sin datos para comparar.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[32rem] text-sm">
                      <thead>
                        <tr className="border-b border-border text-left text-xs text-muted-foreground">
                          <th scope="col" className="py-2 pr-3 font-medium">Categoría</th>
                          <th scope="col" className="px-2 text-right font-medium">Este período</th>
                          <th scope="col" className="px-2 text-right font-medium">Anterior</th>
                          <th scope="col" className="px-2 text-right font-medium">Variación</th>
                          <th scope="col" className="pl-2 text-right font-medium">% del total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((r) => {
                          const up = (r.change ?? 0) > 0;
                          const good = catKind === "expense" ? !up : up;
                          return (
                            <tr key={r.id} className="border-b border-border/50 last:border-0">
                              <th scope="row" className="py-2.5 pr-3 text-left font-medium">
                                <span className="flex items-center gap-2">
                                  <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: r.color }} aria-hidden />
                                  {r.name}
                                </span>
                              </th>
                              <td className="px-2 text-right font-semibold tabular-nums">{formatCurrency(r.now, base)}</td>
                              <td className="px-2 text-right tabular-nums text-muted-foreground">{formatCurrency(r.before, base)}</td>
                              <td className="px-2 text-right">
                                {r.change === null ? (
                                  <span className="text-xs text-muted-foreground">{r.now > 0 ? "Nuevo" : "—"}</span>
                                ) : Math.abs(r.change) < 1 ? (
                                  <span className="text-xs text-muted-foreground">Sin cambio</span>
                                ) : (
                                  <span className={cn("inline-flex items-center gap-0.5 text-xs font-semibold", good ? "text-income" : "text-expense")}>
                                    {up ? <ArrowUpRight className="h-3.5 w-3.5" aria-hidden /> : <ArrowDownRight className="h-3.5 w-3.5" aria-hidden />}
                                    {Math.abs(Math.round(r.change))}%
                                  </span>
                                )}
                              </td>
                              <td className="pl-2 text-right tabular-nums text-muted-foreground">{Math.round(r.share)}%</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </ChartCard>
            </>
          )}
        </>
      )}
    </div>
  );
}

function Stat({
  label,
  value,
  previous,
  currency,
  icon: Icon,
  tone,
  goodWhenUp,
  signed,
}: {
  label: string;
  value: number;
  previous: number;
  currency: string;
  icon: LucideIcon;
  tone: "income" | "expense";
  goodWhenUp: boolean;
  signed?: boolean;
}) {
  const change = signed ? (previous !== 0 ? ((value - previous) / Math.abs(previous)) * 100 : null) : deltaPct(value, previous);
  const show = change !== null && Math.abs(change) >= 1;
  const up = (change ?? 0) > 0;
  const good = up === goodWhenUp;
  return (
    <div className="glass flex flex-col gap-3 p-5">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-muted-foreground">{label}</span>
        <span className={cn("flex h-10 w-10 items-center justify-center rounded-xl", tone === "income" ? "bg-income/15 text-income" : "bg-expense/15 text-expense")}>
          <Icon className="h-5 w-5" aria-hidden />
        </span>
      </div>
      <p className={cn("truncate text-3xl font-extrabold tabular-nums", value < 0 && "text-expense")}>{formatCurrency(value, currency)}</p>
      {show ? (
        <p className={cn("flex items-center gap-1 text-xs font-semibold", good ? "text-income" : "text-expense")}>
          {up ? <ArrowUpRight className="h-4 w-4" aria-hidden /> : <ArrowDownRight className="h-4 w-4" aria-hidden />}
          {Math.abs(Math.round(change ?? 0))}% vs período anterior
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">{previous === 0 && value === 0 ? "Sin movimientos" : "Sin cambio vs período anterior"}</p>
      )}
    </div>
  );
}
