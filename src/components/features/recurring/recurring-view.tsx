"use client";

import { BellRing, Pause, Pencil, Play, Plus, RefreshCw, Repeat, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { deleteRecurringAction, generateRecurringNowAction, setRecurringActiveAction } from "@/app/(app)/recurrentes/actions";
import { RecurringFormDialog } from "@/components/features/recurring/recurring-form-dialog";
import { Reveal } from "@/components/glass/reveal";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { IconBadge } from "@/components/ui/pickers";
import { Skeleton } from "@/components/ui/skeleton";
import { planKeys, useAccounts, useCategories, useProfile, useRates, useRecurring } from "@/hooks/queries";
import { useRunAction } from "@/hooks/use-action";
import { convert } from "@/lib/currency";
import { formatCurrency, formatDate } from "@/lib/format";
import { describeFrequency, dueInfo, monthlyFactor } from "@/lib/recurring";
import { cn } from "@/lib/utils";
import type { RecurringPayment } from "@/types/db";

export function RecurringView() {
  const profile = useProfile();
  const accountsQuery = useAccounts();
  const categoriesQuery = useCategories();
  const rates = useRates();
  const { data, isLoading } = useRecurring();
  const { run, pending } = useRunAction([planKeys.recurring, ["transactions"], ["accounts"]]);
  const [form, setForm] = useState<{ payment: RecurringPayment | null; subscription: boolean } | null>(null);
  const [toDelete, setToDelete] = useState<RecurringPayment | null>(null);

  const base = profile.data?.base_currency ?? "BOB";
  const accounts = useMemo(() => accountsQuery.data ?? [], [accountsQuery.data]);
  const categories = useMemo(() => categoriesQuery.data ?? [], [categoriesQuery.data]);
  const list = useMemo(() => data ?? [], [data]);
  const rateList = useMemo(() => rates.data ?? [], [rates.data]);

  const { upcoming, subscriptionCost } = useMemo(() => {
    const active = list.filter((p) => p.is_active);
    const upcoming = active
      .map((p) => ({ p, info: dueInfo(p.next_due_on) }))
      .filter(({ p, info }) => info.days <= Math.max(p.remind_days_before, 0))
      .sort((a, b) => a.info.days - b.info.days);
    const subscriptionCost = active
      .filter((p) => p.is_subscription && p.type === "expense")
      .reduce((sum, p) => {
        const currency = accounts.find((a) => a.id === p.account_id)?.currency ?? base;
        return sum + convert(p.amount, currency, base, rateList) * monthlyFactor(p.frequency, p.interval_count);
      }, 0);
    return { upcoming, subscriptionCost };
  }, [list, accounts, base, rateList]);

  const loading = isLoading || accountsQuery.isLoading;

  return (
    <div className="space-y-6">
      <Reveal className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Pagos recurrentes</h1>
          <p className="text-muted-foreground">Suscripciones, alquiler, sueldo y cualquier movimiento que se repite.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" loading={pending} onClick={() => run(generateRecurringNowAction)}>
            <RefreshCw className="h-4 w-4" aria-hidden /> Generar pendientes
          </Button>
          <Button variant="outline" onClick={() => setForm({ payment: null, subscription: true })}>
            <Plus className="h-4 w-4" aria-hidden /> Suscripción
          </Button>
          <Button onClick={() => setForm({ payment: null, subscription: false })}>
            <Plus className="h-4 w-4" aria-hidden /> Pago recurrente
          </Button>
        </div>
      </Reveal>

      {upcoming.length > 0 && (
        <section role="status" className="glass flex items-start gap-3 border-amber-500/40 p-4">
          <BellRing className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" aria-hidden />
          <div className="text-sm">
            <p className="font-semibold">Próximos vencimientos</p>
            <ul className="mt-1 space-y-0.5 text-muted-foreground">
              {upcoming.map(({ p, info }) => (
                <li key={p.id}>
                  <strong className="text-foreground">{p.name}</strong> · {info.label.toLowerCase()} ({formatDate(p.next_due_on)})
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {subscriptionCost > 0 && (
        <section className="glass-strong flex flex-wrap items-center justify-between gap-2 p-5" aria-label="Costo de suscripciones">
          <div>
            <p className="text-sm text-muted-foreground">Costo mensual de tus suscripciones</p>
            <p className="text-3xl font-extrabold tabular-nums">{formatCurrency(subscriptionCost, base)}</p>
          </div>
          <p className="text-sm text-muted-foreground">≈ {formatCurrency(subscriptionCost * 12, base)} al año</p>
        </section>
      )}

      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-24 rounded-3xl" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <section className="glass flex flex-col items-center gap-3 px-6 py-14 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/15 text-primary">
            <Repeat className="h-8 w-8" aria-hidden />
          </span>
          <h2 className="text-xl font-semibold">Aún no tienes pagos recurrentes</h2>
          <p className="max-w-sm text-muted-foreground">Registra tus suscripciones y pagos fijos para que se creen solos y te avisemos antes de cada vencimiento.</p>
        </section>
      ) : (
        <ul className="space-y-3">
          {list.map((p) => {
            const category = categories.find((c) => c.id === (p.subcategory_id ?? p.category_id));
            const account = accounts.find((a) => a.id === p.account_id);
            const info = dueInfo(p.next_due_on);
            const sign = p.type === "income" ? "+" : "−";
            return (
              <li key={p.id} className={cn("glass flex flex-wrap items-center gap-3 p-4", !p.is_active && "opacity-60")}>
                <IconBadge icon={category?.icon ?? (p.is_subscription ? "repeat" : "tag")} color={category?.color ?? "#6366f1"} />
                <div className="min-w-0 flex-1 basis-48">
                  <h2 className="truncate font-semibold">
                    {p.name}
                    {p.is_subscription && <span className="ml-2 rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-medium text-primary">Suscripción</span>}
                  </h2>
                  <p className="truncate text-xs text-muted-foreground">
                    {describeFrequency(p.frequency, p.interval_count)} · {account?.name ?? "—"}
                    {!p.auto_create && " · Manual"}
                  </p>
                  <p className={cn("text-xs font-medium", !p.is_active ? "text-muted-foreground" : info.days < 0 ? "text-expense" : info.days <= p.remind_days_before ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground")}>
                    {p.is_active ? `${info.label} · ${formatDate(p.next_due_on)}` : "En pausa"}
                  </p>
                </div>
                <p className={cn("font-bold tabular-nums", p.type === "income" ? "text-income" : "text-expense")}>
                  {sign}
                  {formatCurrency(p.amount, account?.currency ?? base)}
                </p>
                <div className="flex shrink-0">
                  <button type="button" onClick={() => setForm({ payment: p, subscription: p.is_subscription })} aria-label={`Editar ${p.name}`} className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-foreground/10">
                    <Pencil className="h-4 w-4" aria-hidden />
                  </button>
                  <button type="button" disabled={pending} onClick={() => run(() => setRecurringActiveAction(p.id, !p.is_active))} aria-label={`${p.is_active ? "Pausar" : "Reanudar"} ${p.name}`} className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-foreground/10">
                    {p.is_active ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}
                  </button>
                  <button type="button" onClick={() => setToDelete(p)} aria-label={`Eliminar ${p.name}`} className="flex h-9 w-9 items-center justify-center rounded-lg text-destructive hover:bg-destructive/10">
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <RecurringFormDialog state={form} onClose={() => setForm(null)} />
      <ConfirmDialog
        open={toDelete !== null}
        onClose={() => setToDelete(null)}
        onConfirm={() => toDelete && run(() => deleteRecurringAction(toDelete.id), { onSuccess: () => setToDelete(null) })}
        loading={pending}
        title="¿Eliminar pago recurrente?"
        description={`Se dejará de generar "${toDelete?.name ?? ""}". Las transacciones ya creadas se conservan.`}
      />
    </div>
  );
}
