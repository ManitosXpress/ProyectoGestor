"use client";

import { addMonths, format } from "date-fns";
import { es } from "date-fns/locale";
import { Flame, Snowflake, TriangleAlert } from "lucide-react";
import { useMemo, useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/input";
import { convert } from "@/lib/currency";
import { formatDuration, simulatePayoff, type PlanDebt, type PlanResult } from "@/lib/debt-plan";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Debt, ExchangeRate } from "@/types/db";

interface Props {
  open: boolean;
  onClose: () => void;
  debts: Debt[]; // solo "yo debo" activas
  baseCurrency: string;
  rates: ExchangeRate[];
}

export function DebtPlanDialog({ open, onClose, ...rest }: Props) {
  return (
    <Dialog open={open} onClose={onClose} title="Plan de pago" description="Compara bola de nieve y avalancha. Todo se calcula en tu moneda base.">
      {open && <Plan {...rest} />}
    </Dialog>
  );
}

function Plan({ debts, baseCurrency, rates }: Omit<Props, "open" | "onClose">) {
  const [extra, setExtra] = useState("0");

  const planDebts: PlanDebt[] = useMemo(
    () =>
      debts.map((d) => ({
        id: d.id,
        name: d.counterparty,
        balance: convert(d.remaining, d.currency, baseCurrency, rates),
        apr: d.interest_rate,
        minPayment: convert(d.min_payment, d.currency, baseCurrency, rates),
      })),
    [debts, baseCurrency, rates],
  );

  const extraNum = Math.max(0, Number(extra) || 0);
  const snowball = useMemo(() => simulatePayoff(planDebts, extraNum, "snowball"), [planDebts, extraNum]);
  const avalanche = useMemo(() => simulatePayoff(planDebts, extraNum, "avalanche"), [planDebts, extraNum]);

  if (planDebts.length === 0) return <p className="text-sm text-muted-foreground">No tienes deudas activas para planificar.</p>;

  const bothFeasible = snowball.feasible && avalanche.feasible;
  const cheaper: PlanResult["strategy"] | null = bothFeasible && Math.abs(snowball.totalInterest - avalanche.totalInterest) > 0.01 ? (avalanche.totalInterest < snowball.totalInterest ? "avalanche" : "snowball") : null;

  return (
    <div className="space-y-4">
      <Field label={`Pago extra mensual (${baseCurrency}), además de los mínimos`} htmlFor="plan-extra">
        <Input id="plan-extra" type="number" min="0" step="0.01" inputMode="decimal" value={extra} onChange={(e) => setExtra(e.target.value)} />
      </Field>

      <div className="grid gap-3 sm:grid-cols-2">
        <StrategyCard result={snowball} title="Bola de nieve" hint="Primero la deuda más pequeña: victorias rápidas." icon={Snowflake} best={cheaper === "snowball"} currency={baseCurrency} />
        <StrategyCard result={avalanche} title="Avalancha" hint="Primero la de mayor interés: ahorras más dinero." icon={Flame} best={cheaper === "avalanche"} currency={baseCurrency} />
      </div>
      {cheaper && (
        <p className="text-sm text-muted-foreground">
          Con {cheaper === "avalanche" ? "avalancha" : "bola de nieve"} pagas{" "}
          <strong className="text-foreground">{formatCurrency(Math.abs(snowball.totalInterest - avalanche.totalInterest), baseCurrency)}</strong> menos en intereses.
        </p>
      )}
    </div>
  );
}

function StrategyCard({ result, title, hint, icon: Icon, best, currency }: { result: PlanResult; title: string; hint: string; icon: typeof Flame; best: boolean; currency: string }) {
  return (
    <section className={cn("rounded-2xl border p-4", best ? "border-income/60 bg-income/10" : "border-border")} aria-label={title}>
      <div className="flex items-center gap-2">
        <Icon className="h-5 w-5 text-primary" aria-hidden />
        <h3 className="font-semibold">{title}</h3>
        {best && <span className="ml-auto rounded-full bg-income/20 px-2 py-0.5 text-[11px] font-semibold text-income">Menor interés</span>}
      </div>
      <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
      {result.feasible ? (
        <dl className="mt-3 space-y-1 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Libre de deudas en</dt>
            <dd className="font-semibold">{formatDuration(result.months)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Fecha estimada</dt>
            <dd className="font-semibold capitalize">{format(addMonths(new Date(), result.months), "MMM yyyy", { locale: es })}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Intereses totales</dt>
            <dd className="font-semibold tabular-nums">{formatCurrency(result.totalInterest, currency)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Total a pagar</dt>
            <dd className="font-semibold tabular-nums">{formatCurrency(result.totalPaid, currency)}</dd>
          </div>
        </dl>
      ) : (
        <p role="alert" className="mt-3 flex items-start gap-2 text-sm text-expense">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          Con estos pagos las deudas no se terminan de pagar (los intereses superan lo que abonas). Sube el pago extra.
        </p>
      )}
      {result.feasible && result.payoffOrder.length > 0 && (
        <ol className="mt-3 space-y-0.5 border-t border-border/60 pt-3 text-xs">
          {result.payoffOrder.map((o, i) => (
            <li key={o.id} className="flex justify-between gap-2">
              <span className="truncate">
                {i + 1}. {o.name}
              </span>
              <span className="text-muted-foreground">mes {o.month}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
