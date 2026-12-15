"use client";

import { differenceInCalendarDays, parseISO } from "date-fns";
import { HandCoins, History, Pencil, Plus, Route, Trash2, Wallet } from "lucide-react";
import { useMemo, useState } from "react";
import { deleteDebtAction } from "@/app/(app)/deudas/actions";
import { DebtFormDialog, PaymentDialog, PaymentsHistoryDialog } from "@/components/features/debts/debt-dialogs";
import { DebtPlanDialog } from "@/components/features/debts/debt-plan-dialog";
import { Reveal } from "@/components/glass/reveal";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ProgressBar } from "@/components/ui/progress-bar";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { planKeys, useDebts, useProfile, useRates } from "@/hooks/queries";
import { useRunAction } from "@/hooks/use-action";
import { convert } from "@/lib/currency";
import { formatCurrency, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Debt, DebtDirection } from "@/types/db";

export function DebtsView() {
  const profile = useProfile();
  const rates = useRates();
  const { data, isLoading } = useDebts();
  const { run, pending } = useRunAction([planKeys.debts, planKeys.debtPayments]);
  const [tab, setTab] = useState<DebtDirection>("owe");
  const [form, setForm] = useState<{ debt: Debt | null; direction: DebtDirection } | null>(null);
  const [paying, setPaying] = useState<Debt | null>(null);
  const [history, setHistory] = useState<Debt | null>(null);
  const [planOpen, setPlanOpen] = useState(false);
  const [toDelete, setToDelete] = useState<Debt | null>(null);

  const base = profile.data?.base_currency ?? "BOB";
  const rateList = useMemo(() => rates.data ?? [], [rates.data]);
  const all = useMemo(() => data ?? [], [data]);

  const totals = useMemo(() => {
    const sum = (dir: DebtDirection) =>
      all.filter((d) => d.direction === dir && d.status !== "cancelled").reduce((s, d) => s + convert(d.remaining, d.currency, base, rateList), 0);
    return { owe: sum("owe"), owed: sum("owed") };
  }, [all, base, rateList]);

  const list = all.filter((d) => d.direction === tab);
  const activeOwe = all.filter((d) => d.direction === "owe" && d.status === "active");

  return (
    <div className="space-y-6">
      <Reveal className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Deudas y préstamos</h1>
          <p className="text-muted-foreground">Lo que debes, lo que te deben y cómo liquidarlo.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {activeOwe.length > 0 && (
            <Button variant="outline" onClick={() => setPlanOpen(true)}>
              <Route className="h-4 w-4" aria-hidden /> Plan de pago
            </Button>
          )}
          <Button onClick={() => setForm({ debt: null, direction: tab })}>
            <Plus className="h-4 w-4" aria-hidden /> {tab === "owe" ? "Nueva deuda" : "Nuevo préstamo"}
          </Button>
        </div>
      </Reveal>

      <Reveal delay={0.05}>
        <section className="grid gap-4 sm:grid-cols-2" aria-label="Resumen de deudas">
          <div className="glass p-5">
            <p className="text-sm text-muted-foreground">Yo debo ({base})</p>
            <p className="mt-1 text-3xl font-extrabold tabular-nums text-expense">{formatCurrency(totals.owe, base)}</p>
          </div>
          <div className="glass p-5">
            <p className="text-sm text-muted-foreground">Me deben ({base})</p>
            <p className="mt-1 text-3xl font-extrabold tabular-nums text-income">{formatCurrency(totals.owed, base)}</p>
          </div>
        </section>
      </Reveal>

      <Segmented<DebtDirection>
        label="Ver"
        value={tab}
        onChange={setTab}
        className="max-w-xs"
        options={[
          { value: "owe", label: "Yo debo" },
          { value: "owed", label: "Me deben" },
        ]}
      />

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[0, 1].map((i) => (
            <Skeleton key={i} className="h-56 rounded-3xl" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <section className="glass flex flex-col items-center gap-3 px-6 py-14 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/15 text-primary">
            <HandCoins className="h-8 w-8" aria-hidden />
          </span>
          <h2 className="text-xl font-semibold">{tab === "owe" ? "No registraste deudas" : "Nadie te debe dinero"}</h2>
          <p className="max-w-sm text-muted-foreground">
            {tab === "owe" ? "Registra préstamos o créditos para seguir tus pagos y planificar su liquidación." : "Registra lo que prestaste para no olvidar cobrarlo."}
          </p>
        </section>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {list.map((d) => {
            const paid = d.principal - d.remaining;
            const pct = (paid / d.principal) * 100;
            const daysToDue = d.due_on ? differenceInCalendarDays(parseISO(d.due_on), new Date()) : null;
            const settled = d.status === "paid";
            return (
              <li key={d.id} className={cn("glass space-y-4 p-5", settled && "opacity-75")}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="truncate font-semibold">{d.counterparty}</h2>
                    {d.description && <p className="truncate text-xs text-muted-foreground">{d.description}</p>}
                  </div>
                  <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold", settled ? "bg-income/15 text-income" : "bg-foreground/10")}>
                    {settled ? "Saldada" : d.currency}
                  </span>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Pendiente</p>
                  <p className={cn("text-2xl font-bold tabular-nums", !settled && (d.direction === "owe" ? "text-expense" : "text-income"))}>{formatCurrency(d.remaining, d.currency)}</p>
                  <ProgressBar value={pct} tone="income" label={`Avance de pago de ${d.counterparty}`} className="mt-2" />
                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatCurrency(paid, d.currency)} de {formatCurrency(d.principal, d.currency)} ({Math.round(pct)}%)
                  </p>
                </div>
                <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  {d.interest_rate > 0 && (
                    <>
                      <dt>Interés anual</dt>
                      <dd className="text-right font-medium text-foreground">{d.interest_rate}%</dd>
                    </>
                  )}
                  {d.min_payment > 0 && (
                    <>
                      <dt>Pago mínimo</dt>
                      <dd className="text-right font-medium text-foreground">{formatCurrency(d.min_payment, d.currency)}</dd>
                    </>
                  )}
                  {d.due_on && (
                    <>
                      <dt>Vence</dt>
                      <dd className={cn("text-right font-medium", daysToDue !== null && daysToDue < 0 && !settled ? "text-expense" : "text-foreground")}>
                        {formatDate(d.due_on)}
                        {!settled && daysToDue !== null && daysToDue < 0 && " (vencida)"}
                      </dd>
                    </>
                  )}
                </dl>
                <div className="flex flex-wrap gap-1 border-t border-border/60 pt-3">
                  <Button size="sm" onClick={() => setPaying(d)} disabled={settled}>
                    <Wallet className="h-4 w-4" aria-hidden /> {d.direction === "owe" ? "Pagar" : "Cobrar"}
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setHistory(d)}>
                    <History className="h-4 w-4" aria-hidden /> Pagos
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setForm({ debt: d, direction: d.direction })}>
                    <Pencil className="h-4 w-4" aria-hidden /> Editar
                  </Button>
                  <Button variant="ghost" size="sm" className="ml-auto text-destructive" onClick={() => setToDelete(d)} aria-label={`Eliminar ${d.counterparty}`}>
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <DebtFormDialog state={form} onClose={() => setForm(null)} baseCurrency={base} />
      <PaymentDialog debt={paying} onClose={() => setPaying(null)} />
      <PaymentsHistoryDialog debt={history} onClose={() => setHistory(null)} />
      <DebtPlanDialog open={planOpen} onClose={() => setPlanOpen(false)} debts={activeOwe} baseCurrency={base} rates={rateList} />
      <ConfirmDialog
        open={toDelete !== null}
        onClose={() => setToDelete(null)}
        onConfirm={() => toDelete && run(() => deleteDebtAction(toDelete.id), { onSuccess: () => setToDelete(null) })}
        loading={pending}
        title="¿Eliminar deuda?"
        description={`Se eliminará "${toDelete?.counterparty ?? ""}" con su historial de pagos. Las transacciones ya registradas en tus cuentas se conservan.`}
      />
    </div>
  );
}
