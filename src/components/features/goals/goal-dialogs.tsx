"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { format } from "date-fns";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import {
  addContributionAction,
  deleteContributionAction,
  saveGoalAction,
} from "@/app/(app)/metas/actions";
import { FormError } from "@/components/auth/auth-feedback";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/input";
import { ColorPicker, IconPicker } from "@/components/ui/pickers";
import { Segmented } from "@/components/ui/segmented";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { planKeys, useGoalContributions } from "@/hooks/queries";
import { useRunAction } from "@/hooks/use-action";
import { CURRENCIES } from "@/lib/constants";
import { formatCurrency, formatDate } from "@/lib/format";
import { contributionSchema, goalSchema, type ContributionInput, type GoalInput } from "@/lib/validators/finance";
import type { Goal } from "@/types/db";

const today = () => format(new Date(), "yyyy-MM-dd");
const GOAL_KEYS = [planKeys.goals, planKeys.goalContributions];

// ---------- Crear / editar meta ---------------------------------------
export function GoalFormDialog({ state, onClose, baseCurrency }: { state: { goal: Goal | null } | null; onClose: () => void; baseCurrency: string }) {
  return (
    <Dialog open={state !== null} onClose={onClose} title={state?.goal ? "Editar meta" : "Nueva meta de ahorro"}>
      {state && <GoalForm goal={state.goal} baseCurrency={baseCurrency} onDone={onClose} />}
    </Dialog>
  );
}

function GoalForm({ goal, baseCurrency, onDone }: { goal: Goal | null; baseCurrency: string; onDone: () => void }) {
  const { run, pending } = useRunAction(GOAL_KEYS);
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<GoalInput>({
    resolver: zodResolver(goalSchema),
    defaultValues: {
      name: goal?.name ?? "",
      targetAmount: goal?.target_amount,
      currency: goal?.currency ?? baseCurrency,
      deadline: goal?.deadline ?? null,
      icon: goal?.icon ?? "target",
      color: goal?.color ?? "#10b981",
      note: goal?.note ?? "",
    },
  });
  const color = useWatch({ control, name: "color" });

  const onSubmit = handleSubmit((values) => {
    setError(null);
    run(() => saveGoalAction(values, goal?.id), { onSuccess: onDone, onError: setError });
  });

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <FormError message={error} />
      <Field label="Nombre" htmlFor="goal-name" error={errors.name?.message}>
        <Input id="goal-name" placeholder="Ej. Fondo de emergencia" aria-invalid={!!errors.name} {...register("name")} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Monto objetivo" htmlFor="goal-target" error={errors.targetAmount?.message}>
          <Input id="goal-target" type="number" step="0.01" min="0" inputMode="decimal" aria-invalid={!!errors.targetAmount} {...register("targetAmount", { valueAsNumber: true })} />
        </Field>
        <Field label="Moneda" htmlFor="goal-currency" error={errors.currency?.message}>
          <Select id="goal-currency" disabled={!!goal} {...register("currency")}>
            {CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label="Fecha límite (opcional)" htmlFor="goal-deadline" error={errors.deadline?.message}>
        <Input id="goal-deadline" type="date" {...register("deadline", { setValueAs: (v) => (v === "" || v == null ? null : v) })} />
      </Field>
      <div className="space-y-1.5">
        <span className="text-sm font-medium">Color</span>
        <Controller control={control} name="color" render={({ field }) => <ColorPicker value={field.value} onChange={field.onChange} />} />
      </div>
      <div className="space-y-1.5">
        <span className="text-sm font-medium">Icono</span>
        <Controller control={control} name="icon" render={({ field }) => <IconPicker value={field.value} onChange={field.onChange} color={color} />} />
      </div>
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="outline" onClick={onDone} disabled={pending}>
          Cancelar
        </Button>
        <Button type="submit" loading={pending}>
          {goal ? "Guardar cambios" : "Crear meta"}
        </Button>
      </div>
    </form>
  );
}

// ---------- Aportar / retirar -----------------------------------------
export function ContributionDialog({ goal, onClose }: { goal: Goal | null; onClose: () => void }) {
  return (
    <Dialog open={goal !== null} onClose={onClose} title={goal ? `Aportar a ${goal.name}` : ""} description="Los aportes son asignaciones: no mueven el saldo de tus cuentas.">
      {goal && <ContributionForm goal={goal} onDone={onClose} />}
    </Dialog>
  );
}

function ContributionForm({ goal, onDone }: { goal: Goal; onDone: () => void }) {
  const { run, pending } = useRunAction(GOAL_KEYS);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<"add" | "withdraw">("add");
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ContributionInput>({
    resolver: zodResolver(contributionSchema),
    defaultValues: { goalId: goal.id, contributedOn: today(), note: "" },
  });

  const onSubmit = handleSubmit((values) => {
    setError(null);
    const signed = mode === "withdraw" ? -Math.abs(values.amount) : Math.abs(values.amount);
    run(() => addContributionAction({ ...values, amount: signed }), { onSuccess: onDone, onError: setError });
  });

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <FormError message={error} />
      <Segmented<"add" | "withdraw">
        label="Tipo de movimiento"
        value={mode}
        onChange={setMode}
        options={[
          { value: "add", label: "Aporte" },
          { value: "withdraw", label: "Retiro" },
        ]}
      />
      <Field label={`Monto (${goal.currency})`} htmlFor="con-amount" error={errors.amount?.message}>
        <Input id="con-amount" type="number" step="0.01" min="0" inputMode="decimal" autoFocus aria-invalid={!!errors.amount} {...register("amount", { valueAsNumber: true })} />
      </Field>
      <Field label="Fecha" htmlFor="con-date" error={errors.contributedOn?.message}>
        <Input id="con-date" type="date" {...register("contributedOn")} />
      </Field>
      <Field label="Nota (opcional)" htmlFor="con-note" error={errors.note?.message}>
        <Input id="con-note" maxLength={300} {...register("note")} />
      </Field>
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="outline" onClick={onDone} disabled={pending}>
          Cancelar
        </Button>
        <Button type="submit" loading={pending}>
          {mode === "add" ? "Registrar aporte" : "Registrar retiro"}
        </Button>
      </div>
    </form>
  );
}

// ---------- Historial -------------------------------------------------
export function HistoryDialog({ goal, onClose }: { goal: Goal | null; onClose: () => void }) {
  return (
    <Dialog open={goal !== null} onClose={onClose} title={goal ? `Historial · ${goal.name}` : ""}>
      {goal && <History goal={goal} />}
    </Dialog>
  );
}

function History({ goal }: { goal: Goal }) {
  const { data, isLoading } = useGoalContributions(goal.id);
  const { run, pending } = useRunAction(GOAL_KEYS);
  const [toDelete, setToDelete] = useState<string | null>(null);

  if (isLoading) return <Skeleton className="h-32" />;
  if (!data || data.length === 0) return <p className="text-sm text-muted-foreground">Aún no hay aportes en esta meta.</p>;

  return (
    <>
      <ul className="divide-y divide-border/60">
        {data.map((c) => (
          <li key={c.id} className="flex items-center gap-3 py-2.5">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{formatDate(c.contributed_on)}</p>
              {c.note && <p className="truncate text-xs text-muted-foreground">{c.note}</p>}
            </div>
            <span className={`font-semibold tabular-nums ${c.amount < 0 ? "text-expense" : "text-income"}`}>
              {c.amount > 0 ? "+" : "−"}
              {formatCurrency(Math.abs(c.amount), goal.currency)}
            </span>
            <button type="button" onClick={() => setToDelete(c.id)} className="rounded-lg px-2 py-1 text-xs text-destructive hover:bg-destructive/10" aria-label="Eliminar movimiento">
              Eliminar
            </button>
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={toDelete !== null}
        onClose={() => setToDelete(null)}
        onConfirm={() => toDelete && run(() => deleteContributionAction(toDelete), { onSuccess: () => setToDelete(null) })}
        loading={pending}
        title="¿Eliminar movimiento?"
        description="El progreso de la meta se recalculará."
      />
    </>
  );
}
