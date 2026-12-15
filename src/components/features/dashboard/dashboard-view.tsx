"use client";

import { endOfMonth, format, getDaysInMonth, startOfMonth, subMonths } from "date-fns";
import { es } from "date-fns/locale";
import { ArrowDownRight, ArrowUpRight, PiggyBank, Plus, TrendingDown, TrendingUp, Wallet, type LucideIcon } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useMemo, useState } from "react";
import { ChartCard } from "@/components/features/dashboard/chart-parts";
import { InsightsCard } from "@/components/features/dashboard/insights-card";
import type { DonutSlice } from "@/components/features/dashboard/spending-donut";
import type { MonthPoint } from "@/components/features/dashboard/trend-charts";
import { TransactionRow } from "@/components/features/transactions/transactions-view";
import { Reveal } from "@/components/glass/reveal";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useAccounts,
  useCategories,
  useCategorySpending,
  useMonthlySummary,
  useProfile,
  useRates,
  useRecentTransactions,
} from "@/hooks/queries";
import { convert } from "@/lib/currency";
import { formatCurrency } from "@/lib/format";
import { buildInsights } from "@/lib/insights";
import { cn } from "@/lib/utils";

// Recharts pesa ~100 kB: se carga bajo demanda y no bloquea el primer render.
const SpendingDonut = dynamic(() => import("@/components/features/dashboard/spending-donut").then((m) => m.SpendingDonut), { ssr: false, loading: () => <Skeleton className="h-80 rounded-3xl" /> });
const BalanceTrend = dynamic(() => import("@/components/features/dashboard/trend-charts").then((m) => m.BalanceTrend), { ssr: false, loading: () => <Skeleton className="h-80 rounded-3xl" /> });
const IncomeExpenseBars = dynamic(() => import("@/components/features/dashboard/trend-charts").then((m) => m.IncomeExpenseBars), { ssr: false, loading: () => <Skeleton className="h-80 rounded-3xl" /> });

const MAX_SLICES = 6;
const OTHER_COLOR = "#94a3b8";

const iso = (d: Date) => format(d, "yyyy-MM-dd");
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function deltaPct(current: number, previous: number): number | null {
  return previous > 0 ? ((current - previous) / previous) * 100 : null;
}

export function DashboardView() {
  const now = useMemo(() => new Date(), []);
  const [kind, setKind] = useState<"expense" | "income">("expense");

  const monthStart = startOfMonth(now);
  const monthEnd = endOfMonth(now);
  const prevStart = startOfMonth(subMonths(now, 1));
  const prevEnd = endOfMonth(subMonths(now, 1));
  const windowStart = startOfMonth(subMonths(now, 5));

  const profile = useProfile();
  const accounts = useAccounts();
  const categories = useCategories();
  const rates = useRates();
  const summary = useMonthlySummary(iso(windowStart), iso(monthEnd));
  const donutData = useCategorySpending(iso(monthStart), iso(monthEnd), kind);
  const expenseNow = useCategorySpending(iso(monthStart), iso(monthEnd), "expense");
  const expensePrev = useCategorySpending(iso(prevStart), iso(prevEnd), "expense");
  const recent = useRecentTransactions(6);

  const base = profile.data?.base_currency ?? "BOB";
  const firstName = profile.data?.full_name?.split(" ")[0] ?? "";
  const loading = profile.isLoading || accounts.isLoading || summary.isLoading;

  const accountList = useMemo(() => accounts.data ?? [], [accounts.data]);
  const categoryList = useMemo(() => categories.data ?? [], [categories.data]);
  const rateList = useMemo(() => rates.data ?? [], [rates.data]);

  const totalBalance = useMemo(
    () =>
      accountList
        .filter((a) => a.include_in_total && !a.is_archived)
        .reduce((sum, a) => sum + convert(a.balance, a.currency, base, rateList), 0),
    [accountList, base, rateList],
  );

  // Serie de 6 meses (rellena con ceros) y saldo al cierre de cada mes, reconstruido hacia atrás desde hoy.
  const points: MonthPoint[] = useMemo(() => {
    const byMonth = new Map((summary.data ?? []).map((m) => [m.month, m]));
    const series = Array.from({ length: 6 }, (_, i) => {
      const d = startOfMonth(subMonths(now, 5 - i));
      const row = byMonth.get(format(d, "yyyy-MM-01"));
      return {
        label: capitalize(format(d, "MMM", { locale: es })),
        income: row?.income ?? 0,
        expense: row?.expense ?? 0,
        balance: 0,
      };
    });
    let running = totalBalance;
    for (let i = series.length - 1; i >= 0; i--) {
      const point = series[i];
      if (!point) continue;
      point.balance = Math.round(running * 100) / 100;
      running -= point.income - point.expense;
    }
    return series;
  }, [summary.data, now, totalBalance]);

  const current = useMemo(() => ({ income: points[5]?.income ?? 0, expense: points[5]?.expense ?? 0 }), [points]);
  const previous = useMemo(() => ({ income: points[4]?.income ?? 0, expense: points[4]?.expense ?? 0 }), [points]);
  const savings = current.income - current.expense;
  const savingsRate = current.income > 0 ? (savings / current.income) * 100 : null;
  const hasHistory = points.some((p) => p.income > 0 || p.expense > 0);

  const slices: DonutSlice[] = useMemo(() => {
    const rows = donutData.data ?? [];
    const toSlice = (r: { category_id: string | null; total: number }): DonutSlice => {
      const cat = categoryList.find((c) => c.id === r.category_id);
      return { id: r.category_id ?? "none", name: cat?.name ?? "Sin categoría", color: cat?.color ?? OTHER_COLOR, value: r.total };
    };
    const top = rows.slice(0, MAX_SLICES).map(toSlice);
    const rest = rows.slice(MAX_SLICES).reduce((s, r) => s + r.total, 0);
    return rest > 0 ? [...top, { id: "others", name: "Otras", color: OTHER_COLOR, value: rest }] : top;
  }, [donutData.data, categoryList]);

  const insights = useMemo(
    () =>
      buildInsights({
        base,
        current,
        previous,
        currentByCategory: expenseNow.data ?? [],
        previousByCategory: expensePrev.data ?? [],
        categories: categoryList,
        dayOfMonth: now.getDate(),
        daysInMonth: getDaysInMonth(now),
      }),
    [base, current, previous, expenseNow.data, expensePrev.data, categoryList, now],
  );

  const monthName = capitalize(format(now, "MMMM yyyy", { locale: es }));

  return (
    <div className="space-y-6">
      <Reveal className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{firstName ? `¡Hola, ${firstName}!` : "¡Hola!"}</h1>
          <p className="text-muted-foreground">Así van tus finanzas en {monthName}.</p>
        </div>
        <Link href="/transacciones/nueva" className={buttonVariants()}>
          <Plus className="h-4 w-4" aria-hidden /> Nueva transacción
        </Link>
      </Reveal>

      <Reveal delay={0.05}>
        <section aria-label="Resumen del mes" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Kpi label="Saldo total" value={totalBalance} currency={base} icon={Wallet} tone="neutral" loading={loading} big />
          <Kpi
            label="Ingresos del mes"
            value={current.income}
            currency={base}
            icon={TrendingUp}
            tone="income"
            loading={loading}
            delta={deltaPct(current.income, previous.income)}
            goodWhenUp
          />
          <Kpi
            label="Egresos del mes"
            value={current.expense}
            currency={base}
            icon={TrendingDown}
            tone="expense"
            loading={loading}
            delta={deltaPct(current.expense, previous.expense)}
            goodWhenUp={false}
          />
          <Kpi
            label="Ahorro del mes"
            value={savings}
            currency={base}
            icon={PiggyBank}
            tone={savings < 0 ? "expense" : "income"}
            loading={loading}
            footnote={savingsRate !== null ? `${Math.round(savingsRate)}% de tus ingresos` : "Sin ingresos este mes"}
          />
        </section>
      </Reveal>

      {loading ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-80 rounded-3xl" />
          ))}
        </div>
      ) : (
        <>
          <Reveal delay={0.1} className="grid gap-4 lg:grid-cols-2">
            <SpendingDonut slices={slices} currency={base} kind={kind} onKindChange={setKind} periodLabel={monthName} />
            <InsightsCard insights={insights} />
          </Reveal>
          <Reveal delay={0.15} className="grid gap-4 lg:grid-cols-2">
            <BalanceTrend points={points} currency={base} hasData={hasHistory} />
            <IncomeExpenseBars points={points} currency={base} hasData={hasHistory} />
          </Reveal>
        </>
      )}

      <Reveal delay={0.2}>
        <ChartCard
          title="Últimas transacciones"
          action={
            <Link href="/transacciones" className="text-sm font-semibold text-primary hover:underline">
              Ver todas
            </Link>
          }
        >
          {recent.isLoading ? (
            <div className="space-y-2">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-16" />
              ))}
            </div>
          ) : (recent.data ?? []).length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-8 text-center">
              <p className="text-muted-foreground">Aún no tienes transacciones. ¡Registra la primera!</p>
              <Link href="/transacciones/nueva" className={buttonVariants()}>
                <Plus className="h-4 w-4" aria-hidden /> Agregar transacción
              </Link>
            </div>
          ) : (
            <ul className="space-y-2">
              {(recent.data ?? []).map((t) => (
                <TransactionRow key={t.id} t={t} accounts={accountList} categories={categoryList} readOnly />
              ))}
            </ul>
          )}
        </ChartCard>
      </Reveal>
    </div>
  );
}

const TONE_CLASS = {
  income: "bg-income/15 text-income",
  expense: "bg-expense/15 text-expense",
  neutral: "bg-neutral/15 text-neutral",
} as const;

function Kpi({
  label,
  value,
  currency,
  icon: Icon,
  tone,
  loading,
  delta,
  goodWhenUp,
  footnote,
  big,
}: {
  label: string;
  value: number;
  currency: string;
  icon: LucideIcon;
  tone: keyof typeof TONE_CLASS;
  loading: boolean;
  delta?: number | null;
  goodWhenUp?: boolean;
  footnote?: string;
  big?: boolean;
}) {
  const showDelta = delta !== undefined && delta !== null && Math.abs(delta) >= 1;
  const up = (delta ?? 0) > 0;
  const good = up === (goodWhenUp ?? true);

  return (
    <div className={cn("glass flex flex-col gap-3 p-5", big && "sm:col-span-2 xl:col-span-1")}>
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-muted-foreground">{label}</span>
        <span className={cn("flex h-10 w-10 items-center justify-center rounded-xl", TONE_CLASS[tone])}>
          <Icon className="h-5 w-5" aria-hidden />
        </span>
      </div>
      {loading ? (
        <Skeleton className="h-9 w-40" />
      ) : (
        <p className={cn("truncate text-3xl font-extrabold tracking-tight tabular-nums", value < 0 && "text-expense")}>
          {formatCurrency(value, currency)}
        </p>
      )}
      {showDelta ? (
        <p className={cn("flex items-center gap-1 text-xs font-semibold", good ? "text-income" : "text-expense")}>
          {up ? <ArrowUpRight className="h-4 w-4" aria-hidden /> : <ArrowDownRight className="h-4 w-4" aria-hidden />}
          {Math.abs(Math.round(delta ?? 0))}% vs mes anterior
        </p>
      ) : (
        footnote && <p className="text-xs text-muted-foreground">{footnote}</p>
      )}
    </div>
  );
}
