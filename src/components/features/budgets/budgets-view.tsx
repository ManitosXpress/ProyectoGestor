"use client";

import { endOfMonth, format, parseISO, startOfMonth, subMonths } from "date-fns";
import { BellRing, Copy, Pencil, PiggyBank, Plus, Trash2, Wand2 } from "lucide-react";
import { useMemo, useState } from "react";
import { copyBudgetsAction, deleteBudgetAction } from "@/app/(app)/presupuestos/actions";
import { BudgetEditDialog } from "@/components/features/budgets/budget-edit-dialog";
import { BudgetTemplatesDialog } from "@/components/features/budgets/budget-templates-dialog";
import { Reveal } from "@/components/glass/reveal";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { MonthSwitcher } from "@/components/ui/month-switcher";
import { IconBadge } from "@/components/ui/pickers";
import { ProgressBar } from "@/components/ui/progress-bar";
import { Skeleton } from "@/components/ui/skeleton";
import { useBudgets, useCategories, useCategorySpending, useProfile, planKeys } from "@/hooks/queries";
import { useRunAction } from "@/hooks/use-action";
import { BUCKET_LABELS } from "@/lib/constants";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Budget } from "@/types/db";

const iso = (d: Date) => format(d, "yyyy-MM-dd");
const monthKey = (d: Date) => format(startOfMonth(d), "yyyy-MM-01");

export function BudgetsView() {
  const [month, setMonth] = useState(() => monthKey(new Date()));
  const [editing, setEditing] = useState<{ budget: Budget | null } | null>(null);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [toDelete, setToDelete] = useState<Budget | null>(null);

  const start = parseISO(month);
  const prevMonth = monthKey(subMonths(start, 1));
  const prevStart = parseISO(prevMonth);

  const profile = useProfile();
  const categories = useCategories();
  const budgets = useBudgets(month);
  const prevBudgets = useBudgets(prevMonth);
  const spending = useCategorySpending(iso(start), iso(endOfMonth(start)), "expense");
  const prevSpending = useCategorySpending(iso(prevStart), iso(endOfMonth(prevStart)), "expense");
  const { run, pending } = useRunAction([planKeys.budgets]);

  const base = profile.data?.base_currency ?? "BOB";
  const categoryList = useMemo(() => categories.data ?? [], [categories.data]);
  const loading = budgets.isLoading || categories.isLoading || spending.isLoading || profile.isLoading;

  const rows = useMemo(() => {
    const spent = new Map((spending.data ?? []).map((s) => [s.category_id, s.total]));
    const prevSpent = new Map((prevSpending.data ?? []).map((s) => [s.category_id, s.total]));
    const prevByCat = new Map((prevBudgets.data ?? []).map((b) => [b.category_id, b]));

    return (budgets.data ?? [])
      .map((b) => {
        const category = categoryList.find((c) => c.id === b.category_id);
        const prev = prevByCat.get(b.category_id);
        // Sobres: el sobrante del mes anterior se suma (un mes de arrastre).
        const carry = b.rollover && prev ? Math.max(0, prev.amount - (prevSpent.get(b.category_id) ?? 0)) : 0;
        const available = b.amount + carry;
        const used = spent.get(b.category_id) ?? 0;
        const pct = available > 0 ? (used / available) * 100 : used > 0 ? 100 : 0;
        return { budget: b, category, carry, available, used, pct };
      })
      .sort((a, b) => b.pct - a.pct);
  }, [budgets.data, prevBudgets.data, spending.data, prevSpending.data, categoryList]);

  const totals = rows.reduce(
    (t, r) => ({ available: t.available + r.available, used: t.used + r.used }),
    { available: 0, used: 0 },
  );
  const totalPct = totals.available > 0 ? (totals.used / totals.available) * 100 : 0;
  const alerts = rows.filter((r) => r.pct >= 80);
  const hasPrevBudgets = (prevBudgets.data ?? []).length > 0;

  return (
    <div className="space-y-6">
      <Reveal className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Presupuestos</h1>
          <p className="text-muted-foreground">Define límites por categoría y recibe alertas al 80% y 100%.</p>
        </div>
        <MonthSwitcher month={month} onChange={setMonth} />
      </Reveal>

      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setEditing({ budget: null })}>
          <Plus className="h-4 w-4" aria-hidden /> Nuevo presupuesto
        </Button>
        <Button variant="outline" onClick={() => setTemplatesOpen(true)}>
          <Wand2 className="h-4 w-4" aria-hidden /> Plantillas
        </Button>
        {hasPrevBudgets && (
          <Button variant="outline" loading={pending} onClick={() => run(() => copyBudgetsAction(prevMonth, month))}>
            <Copy className="h-4 w-4" aria-hidden /> Copiar mes anterior
          </Button>
        )}
      </div>

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-36 rounded-3xl" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <section className="glass flex flex-col items-center gap-3 px-6 py-14 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/15 text-primary">
            <PiggyBank className="h-8 w-8" aria-hidden />
          </span>
          <h2 className="text-xl font-semibold">Sin presupuestos este mes</h2>
          <p className="max-w-md text-muted-foreground">
            Crea uno por categoría, aplica la regla 50/30/20 o usa sobres desde “Plantillas”.
          </p>
        </section>
      ) : (
        <>
          {alerts.length > 0 && (
            <section role="status" className="glass flex items-start gap-3 border-amber-500/40 p-4">
              <BellRing className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" aria-hidden />
              <div className="text-sm">
                <p className="font-semibold">Atención con tus presupuestos</p>
                <ul className="mt-1 space-y-0.5 text-muted-foreground">
                  {alerts.map((a) => (
                    <li key={a.budget.id}>
                      {a.pct >= 100 ? "Superaste" : "Llegaste al 80% de"} <strong className="text-foreground">{a.category?.name ?? "una categoría"}</strong>{" "}
                      ({Math.round(a.pct)}%).
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          )}

          <Reveal>
            <section className="glass-strong p-6" aria-label="Resumen de presupuestos">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <p className="text-sm text-muted-foreground">Gastado de lo presupuestado</p>
                  <p className="text-3xl font-extrabold tabular-nums">
                    {formatCurrency(totals.used, base)} <span className="text-lg font-semibold text-muted-foreground">/ {formatCurrency(totals.available, base)}</span>
                  </p>
                </div>
                <p className={cn("text-sm font-semibold", totals.available - totals.used < 0 ? "text-expense" : "text-income")}>
                  {totals.available - totals.used >= 0
                    ? `Te quedan ${formatCurrency(totals.available - totals.used, base)}`
                    : `Excedido por ${formatCurrency(totals.used - totals.available, base)}`}
                </p>
              </div>
              <ProgressBar value={totalPct} tone="auto" label="Progreso total de presupuestos" className="mt-4 h-4" />
            </section>
          </Reveal>

          <ul className="grid gap-4 md:grid-cols-2">
            {rows.map(({ budget, category, carry, available, used, pct }) => (
              <li key={budget.id} className="glass space-y-3 p-5">
                <div className="flex items-center gap-3">
                  <IconBadge icon={category?.icon ?? "tag"} color={category?.color ?? "#64748b"} />
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-semibold">{category?.name ?? "Categoría eliminada"}</h2>
                    <p className="text-xs text-muted-foreground">
                      {[budget.bucket ? BUCKET_LABELS[budget.bucket] : null, budget.rollover ? "Sobre con arrastre" : null].filter(Boolean).join(" · ") || "Presupuesto mensual"}
                    </p>
                  </div>
                  <button type="button" onClick={() => setEditing({ budget })} aria-label={`Editar presupuesto de ${category?.name ?? ""}`} className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-foreground/10">
                    <Pencil className="h-4 w-4" aria-hidden />
                  </button>
                  <button type="button" onClick={() => setToDelete(budget)} aria-label={`Eliminar presupuesto de ${category?.name ?? ""}`} className="flex h-9 w-9 items-center justify-center rounded-lg text-destructive hover:bg-destructive/10">
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </button>
                </div>
                <ProgressBar value={pct} tone="auto" label={`Uso del presupuesto de ${category?.name ?? "categoría"}`} />
                <div className="flex flex-wrap items-center justify-between gap-1 text-sm">
                  <span className="tabular-nums">
                    <strong>{formatCurrency(used, base)}</strong> de {formatCurrency(available, base)}
                  </span>
                  <span className={cn("font-semibold", pct >= 100 ? "text-expense" : pct >= 80 ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground")}>
                    {Math.round(pct)}%{pct >= 100 ? " · Superado" : pct >= 80 ? " · Cerca del límite" : ""}
                  </span>
                </div>
                {carry > 0 && <p className="text-xs text-muted-foreground">Incluye {formatCurrency(carry, base)} de sobrante del mes anterior.</p>}
              </li>
            ))}
          </ul>
        </>
      )}

      <BudgetEditDialog
        state={editing}
        onClose={() => setEditing(null)}
        month={month}
        categories={categoryList}
        existing={budgets.data ?? []}
        baseCurrency={base}
      />
      <BudgetTemplatesDialog open={templatesOpen} onClose={() => setTemplatesOpen(false)} month={month} categories={categoryList} baseCurrency={base} prevMonth={prevMonth} />
      <ConfirmDialog
        open={toDelete !== null}
        onClose={() => setToDelete(null)}
        onConfirm={() => toDelete && run(() => deleteBudgetAction(toDelete.id), { onSuccess: () => setToDelete(null) })}
        loading={pending}
        title="¿Eliminar presupuesto?"
        description="Solo se elimina el límite de este mes. Tus transacciones no cambian."
      />
    </div>
  );
}
