"use client";

import { endOfMonth, format, parseISO } from "date-fns";
import { useMemo, useState } from "react";
import { saveBudgetsAction } from "@/app/(app)/presupuestos/actions";
import { FormError } from "@/components/auth/auth-feedback";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { planKeys, useMonthlySummary } from "@/hooks/queries";
import { useRunAction } from "@/hooks/use-action";
import { build503020 } from "@/lib/budget-templates";
import { formatCurrency } from "@/lib/format";
import type { Category } from "@/types/db";

type Mode = "rule" | "envelopes";

interface Props {
  open: boolean;
  onClose: () => void;
  month: string;
  prevMonth: string;
  categories: Category[];
  baseCurrency: string;
}

export function BudgetTemplatesDialog({ open, onClose, ...rest }: Props) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Plantillas de presupuesto"
      description="Crea varios presupuestos de una vez. Si ya existe uno para la categoría, se reemplaza."
    >
      {open && <Templates onDone={onClose} {...rest} />}
    </Dialog>
  );
}

function Templates({ onDone, month, prevMonth, categories, baseCurrency }: Omit<Props, "open" | "onClose"> & { onDone: () => void }) {
  const [mode, setMode] = useState<Mode>("rule");
  const [error, setError] = useState<string | null>(null);
  const { run, pending } = useRunAction([planKeys.budgets]);
  const parents = useMemo(() => categories.filter((c) => c.kind === "expense" && c.parent_id === null && !c.is_archived), [categories]);

  // Sugerencia de ingreso: lo que ganaste el mes anterior.
  const prev = parseISO(prevMonth);
  const lastMonth = useMonthlySummary(prevMonth, format(endOfMonth(prev), "yyyy-MM-dd"));
  const suggestedIncome = Math.round(lastMonth.data?.[0]?.income ?? 0);
  const [incomeInput, setIncomeInput] = useState<string | null>(null);
  const income = incomeInput ?? (suggestedIncome > 0 ? String(suggestedIncome) : "");
  const plan = useMemo(() => build503020(Number(income) || 0, parents), [income, parents]);

  const [envelopes, setEnvelopes] = useState<Record<string, string>>({});

  const apply = () => {
    setError(null);
    if (mode === "rule") {
      if (plan.items.length === 0) return setError("Indica un ingreso mensual mayor a 0.");
      run(
        () => saveBudgetsAction({ month, items: plan.items.map((i) => ({ categoryId: i.categoryId, amount: i.amount, bucket: i.bucket, rollover: false })) }),
        { onSuccess: onDone, onError: setError },
      );
    } else {
      const items = Object.entries(envelopes)
        .filter(([, v]) => v !== "" && Number(v) > 0)
        .map(([categoryId, v]) => ({ categoryId, amount: Number(v), bucket: null, rollover: true }));
      if (items.length === 0) return setError("Asigna un monto a al menos un sobre.");
      run(() => saveBudgetsAction({ month, items }), { onSuccess: onDone, onError: setError });
    }
  };

  const envelopeTotal = Object.values(envelopes).reduce((s, v) => s + (Number(v) || 0), 0);

  return (
    <div className="space-y-4">
      <Segmented<Mode>
        label="Tipo de plantilla"
        value={mode}
        onChange={setMode}
        options={[
          { value: "rule", label: "Regla 50/30/20" },
          { value: "envelopes", label: "Por sobres" },
        ]}
      />
      <FormError message={error} />

      {mode === "rule" ? (
        <>
          <Field label={`Ingreso mensual (${baseCurrency})`} htmlFor="tpl-income">
            <Input id="tpl-income" type="number" min="0" step="0.01" inputMode="decimal" value={income} onChange={(e) => setIncomeInput(e.target.value)} />
            {suggestedIncome > 0 && incomeInput === null && <p className="text-xs text-muted-foreground">Sugerido según tus ingresos del mes anterior.</p>}
          </Field>
          {plan.items.length > 0 && (
            <div className="space-y-3 text-sm">
              <ul className="divide-y divide-border/60 rounded-2xl border border-border">
                {plan.items.map((i) => (
                  <li key={i.categoryId} className="flex justify-between px-3 py-2">
                    <span>
                      {i.name} <span className="text-xs text-muted-foreground">({i.bucket === "needs" ? "necesidad" : "deseo"})</span>
                    </span>
                    <span className="font-semibold tabular-nums">{formatCurrency(i.amount, baseCurrency)}</span>
                  </li>
                ))}
              </ul>
              <p className="rounded-xl bg-income/10 px-3 py-2 text-income">
                20% para ahorro: <strong>{formatCurrency(plan.savings, baseCurrency)}</strong>. Destínalo a tus Metas de ahorro.
              </p>
            </div>
          )}
        </>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Reparte tu dinero en sobres por categoría. Lo que no gastes en un mes se suma al sobre del siguiente.
          </p>
          <ul className="max-h-72 space-y-2 overflow-y-auto pr-1">
            {parents.map((c) => (
              <li key={c.id} className="flex items-center gap-3">
                <label htmlFor={`env-${c.id}`} className="min-w-0 flex-1 truncate text-sm font-medium">
                  {c.name}
                </label>
                <Input
                  id={`env-${c.id}`}
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  placeholder="0"
                  className="w-32"
                  value={envelopes[c.id] ?? ""}
                  onChange={(e) => setEnvelopes((s) => ({ ...s, [c.id]: e.target.value }))}
                />
              </li>
            ))}
          </ul>
          <p className="text-sm font-semibold">Total en sobres: {formatCurrency(envelopeTotal, baseCurrency)}</p>
        </div>
      )}

      <div className="flex justify-end gap-2 pt-2">
        <Button variant="outline" onClick={onDone} disabled={pending}>
          Cancelar
        </Button>
        <Button onClick={apply} loading={pending}>
          Aplicar plantilla
        </Button>
      </div>
    </div>
  );
}
