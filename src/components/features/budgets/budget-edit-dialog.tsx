"use client";

import { useState } from "react";
import { saveBudgetsAction } from "@/app/(app)/presupuestos/actions";
import { FormError } from "@/components/auth/auth-feedback";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { planKeys } from "@/hooks/queries";
import { useRunAction } from "@/hooks/use-action";
import { BUCKET_LABELS } from "@/lib/constants";
import type { Budget, BudgetBucket, Category } from "@/types/db";

interface Props {
  state: { budget: Budget | null } | null;
  onClose: () => void;
  month: string;
  categories: Category[];
  existing: Budget[];
  baseCurrency: string;
}

export function BudgetEditDialog({ state, onClose, ...rest }: Props) {
  return (
    <Dialog open={state !== null} onClose={onClose} title={state?.budget ? "Editar presupuesto" : "Nuevo presupuesto"}>
      {state && <BudgetForm budget={state.budget} onDone={onClose} {...rest} />}
    </Dialog>
  );
}

function BudgetForm({ budget, onDone, month, categories, existing, baseCurrency }: Omit<Props, "state" | "onClose"> & { budget: Budget | null; onDone: () => void }) {
  const { run, pending } = useRunAction([planKeys.budgets]);
  const [error, setError] = useState<string | null>(null);
  const used = new Set(existing.map((b) => b.category_id));
  const options = categories.filter((c) => c.kind === "expense" && c.parent_id === null && !c.is_archived && (budget ? c.id === budget.category_id : !used.has(c.id)));

  const [categoryId, setCategoryId] = useState(budget?.category_id ?? options[0]?.id ?? "");
  const [amount, setAmount] = useState(budget ? String(budget.amount) : "");
  const [bucket, setBucket] = useState<BudgetBucket | "">(budget?.bucket === "savings" ? "" : (budget?.bucket ?? ""));
  const [rollover, setRollover] = useState(budget?.rollover ?? false);

  if (options.length === 0) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">Ya tienes presupuesto en todas tus categorías de egresos este mes.</p>
        <div className="flex justify-end">
          <Button variant="outline" onClick={onDone}>
            Cerrar
          </Button>
        </div>
      </div>
    );
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    run(
      () =>
        saveBudgetsAction({
          month,
          items: [{ categoryId, amount: amount === "" ? Number.NaN : Number(amount), bucket: bucket === "" ? null : bucket, rollover }],
        }),
      { onSuccess: onDone, onError: setError },
    );
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <FormError message={error} />
      <Field label="Categoría" htmlFor="bud-cat">
        <Select id="bud-cat" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} disabled={!!budget}>
          {options.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={`Límite mensual (${baseCurrency})`} htmlFor="bud-amount">
        <Input id="bud-amount" type="number" step="0.01" min="0" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
      </Field>
      <Field label="Grupo (opcional)" htmlFor="bud-bucket">
        <Select id="bud-bucket" value={bucket} onChange={(e) => setBucket(e.target.value as BudgetBucket | "")}>
          <option value="">Sin grupo</option>
          <option value="needs">{BUCKET_LABELS.needs}</option>
          <option value="wants">{BUCKET_LABELS.wants}</option>
        </Select>
      </Field>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[hsl(var(--primary))]" checked={rollover} onChange={(e) => setRollover(e.target.checked)} />
        <span>
          Modo sobre: el dinero que sobre del mes anterior se suma a este presupuesto.
        </span>
      </label>
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="outline" onClick={onDone} disabled={pending}>
          Cancelar
        </Button>
        <Button type="submit" loading={pending}>
          Guardar
        </Button>
      </div>
    </form>
  );
}
