"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { format } from "date-fns";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { addDebtPaymentAction, deleteDebtPaymentAction, saveDebtAction } from "@/app/(app)/deudas/actions";
import { FormError } from "@/components/auth/auth-feedback";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { Select, Textarea } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { planKeys, useAccounts, useDebtPayments } from "@/hooks/queries";
import { useRunAction } from "@/hooks/use-action";
import { CURRENCIES } from "@/lib/constants";
import { formatCurrency, formatDate } from "@/lib/format";
import { debtPaymentSchema, debtSchema, type DebtInput, type DebtPaymentInput } from "@/lib/validators/finance";
import type { Debt, DebtDirection } from "@/types/db";

const today = () => format(new Date(), "yyyy-MM-dd");
const toNullable = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);
const DEBT_KEYS = [planKeys.debts, planKeys.debtPayments, ["transactions"], ["accounts"]];

// ---------- Crear / editar deuda --------------------------------------
export function DebtFormDialog({ state, onClose, baseCurrency }: { state: { debt: Debt | null; direction: DebtDirection } | null; onClose: () => void; baseCurrency: string }) {
  return (
    <Dialog open={state !== null} onClose={onClose} title={state?.debt ? "Editar deuda" : state?.direction === "owed" ? "Nuevo préstamo (me deben)" : "Nueva deuda (yo debo)"}>
      {state && <DebtForm debt={state.debt} direction={state.direction} baseCurrency={baseCurrency} onDone={onClose} />}
    </Dialog>
  );
}

function DebtForm({ debt, direction, baseCurrency, onDone }: { debt: Debt | null; direction: DebtDirection; baseCurrency: string; onDone: () => void }) {
  const { run, pending } = useRunAction(DEBT_KEYS);
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<DebtInput>({
    resolver: zodResolver(debtSchema),
    defaultValues: {
      direction: debt?.direction ?? direction,
      counterparty: debt?.counterparty ?? "",
      description: debt?.description ?? "",
      principal: debt?.principal,
      currency: debt?.currency ?? baseCurrency,
      interestRate: debt?.interest_rate ?? 0,
      minPayment: debt?.min_payment ?? 0,
      startedOn: debt?.started_on ?? today(),
      dueOn: debt?.due_on ?? null,
      note: debt?.note ?? "",
    },
  });

  const onSubmit = handleSubmit((values) => {
    setError(null);
    run(() => saveDebtAction({ ...values, description: values.description?.trim() || null, note: values.note?.trim() || null }, debt?.id), { onSuccess: onDone, onError: setError });
  });

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <FormError message={error} />
      <Controller
        control={control}
        name="direction"
        render={({ field }) => (
          <Segmented<DebtDirection>
            label="Tipo"
            value={field.value}
            onChange={field.onChange}
            options={[
              { value: "owe", label: "Yo debo" },
              { value: "owed", label: "Me deben" },
            ]}
          />
        )}
      />
      <Field label="¿Con quién?" htmlFor="debt-who" error={errors.counterparty?.message}>
        <Input id="debt-who" placeholder="Ej. Banco, Carlos…" aria-invalid={!!errors.counterparty} {...register("counterparty")} />
      </Field>
      <Field label="Descripción (opcional)" htmlFor="debt-desc" error={errors.description?.message}>
        <Input id="debt-desc" maxLength={300} {...register("description")} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Monto original" htmlFor="debt-principal" error={errors.principal?.message}>
          <Input id="debt-principal" type="number" step="0.01" min="0" inputMode="decimal" aria-invalid={!!errors.principal} {...register("principal", { valueAsNumber: true })} />
        </Field>
        <Field label="Moneda" htmlFor="debt-currency" error={errors.currency?.message}>
          <Select id="debt-currency" disabled={!!debt} {...register("currency")}>
            {CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Interés anual (%)" htmlFor="debt-rate" error={errors.interestRate?.message}>
          <Input id="debt-rate" type="number" step="0.01" min="0" inputMode="decimal" {...register("interestRate", { valueAsNumber: true })} />
        </Field>
        <Field label="Pago mínimo mensual" htmlFor="debt-min" error={errors.minPayment?.message}>
          <Input id="debt-min" type="number" step="0.01" min="0" inputMode="decimal" {...register("minPayment", { valueAsNumber: true })} />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Fecha de inicio" htmlFor="debt-start" error={errors.startedOn?.message}>
          <Input id="debt-start" type="date" {...register("startedOn")} />
        </Field>
        <Field label="Vencimiento (opcional)" htmlFor="debt-due" error={errors.dueOn?.message}>
          <Input id="debt-due" type="date" {...register("dueOn", { setValueAs: toNullable })} />
        </Field>
      </div>
      <Field label="Nota (opcional)" htmlFor="debt-note" error={errors.note?.message}>
        <Textarea id="debt-note" maxLength={500} {...register("note")} />
      </Field>
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="outline" onClick={onDone} disabled={pending}>
          Cancelar
        </Button>
        <Button type="submit" loading={pending}>
          {debt ? "Guardar cambios" : "Registrar"}
        </Button>
      </div>
    </form>
  );
}

// ---------- Registrar pago / cobro ------------------------------------
export function PaymentDialog({ debt, onClose }: { debt: Debt | null; onClose: () => void }) {
  return (
    <Dialog
      open={debt !== null}
      onClose={onClose}
      title={debt ? (debt.direction === "owe" ? `Pagar a ${debt.counterparty}` : `Cobro de ${debt.counterparty}`) : ""}
      description={debt ? `Saldo pendiente: ${formatCurrency(debt.remaining, debt.currency)}` : undefined}
    >
      {debt && <PaymentForm debt={debt} onDone={onClose} />}
    </Dialog>
  );
}

function PaymentForm({ debt, onDone }: { debt: Debt; onDone: () => void }) {
  const accounts = (useAccounts().data ?? []).filter((a) => !a.is_archived && a.currency === debt.currency);
  const { run, pending } = useRunAction(DEBT_KEYS);
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<DebtPaymentInput>({
    resolver: zodResolver(debtPaymentSchema),
    defaultValues: { debtId: debt.id, amount: debt.min_payment > 0 ? Math.min(debt.min_payment, debt.remaining) : undefined, paidOn: today(), note: "", accountId: null },
  });

  const onSubmit = handleSubmit((values) => {
    setError(null);
    run(() => addDebtPaymentAction({ ...values, note: values.note?.trim() || null }), { onSuccess: onDone, onError: setError });
  });

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <FormError message={error} />
      <Field label={`Monto (${debt.currency})`} htmlFor="pay-amount" error={errors.amount?.message}>
        <Input id="pay-amount" type="number" step="0.01" min="0" inputMode="decimal" autoFocus aria-invalid={!!errors.amount} {...register("amount", { valueAsNumber: true })} />
        <button type="button" onClick={() => setValue("amount", debt.remaining, { shouldValidate: true })} className="text-xs font-medium text-primary hover:underline">
          Liquidar todo ({formatCurrency(debt.remaining, debt.currency)})
        </button>
      </Field>
      <Field label="Fecha" htmlFor="pay-date" error={errors.paidOn?.message}>
        <Input id="pay-date" type="date" {...register("paidOn")} />
      </Field>
      <Field label={debt.direction === "owe" ? "Pagar desde la cuenta (opcional)" : "Depositar en la cuenta (opcional)"} htmlFor="pay-account" error={errors.accountId?.message}>
        <Select id="pay-account" {...register("accountId", { setValueAs: toNullable })}>
          <option value="">No registrar en ninguna cuenta</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name} · {formatCurrency(a.balance, a.currency)}
            </option>
          ))}
        </Select>
        <p className="text-xs text-muted-foreground">Si eliges una cuenta, se crea la transacción y se actualiza su saldo. Solo cuentas en {debt.currency}.</p>
      </Field>
      <Field label="Nota (opcional)" htmlFor="pay-note" error={errors.note?.message}>
        <Input id="pay-note" maxLength={300} {...register("note")} />
      </Field>
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="outline" onClick={onDone} disabled={pending}>
          Cancelar
        </Button>
        <Button type="submit" loading={pending}>
          Registrar
        </Button>
      </div>
    </form>
  );
}

// ---------- Historial de pagos ----------------------------------------
export function PaymentsHistoryDialog({ debt, onClose }: { debt: Debt | null; onClose: () => void }) {
  return (
    <Dialog open={debt !== null} onClose={onClose} title={debt ? `Pagos · ${debt.counterparty}` : ""}>
      {debt && <PaymentsHistory debt={debt} />}
    </Dialog>
  );
}

function PaymentsHistory({ debt }: { debt: Debt }) {
  const { data, isLoading } = useDebtPayments(debt.id);
  const { run, pending } = useRunAction(DEBT_KEYS);
  const [toDelete, setToDelete] = useState<string | null>(null);

  if (isLoading) return <Skeleton className="h-32" />;
  if (!data || data.length === 0) return <p className="text-sm text-muted-foreground">Aún no hay pagos registrados.</p>;

  return (
    <>
      <ul className="divide-y divide-border/60">
        {data.map((p) => (
          <li key={p.id} className="flex items-center gap-3 py-2.5">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{formatDate(p.paid_on)}</p>
              <p className="truncate text-xs text-muted-foreground">
                {p.note ?? ""}
                {p.transaction_id ? `${p.note ? " · " : ""}Registrado en una cuenta` : ""}
              </p>
            </div>
            <span className="font-semibold tabular-nums">{formatCurrency(p.amount, debt.currency)}</span>
            <button type="button" onClick={() => setToDelete(p.id)} className="rounded-lg px-2 py-1 text-xs text-destructive hover:bg-destructive/10" aria-label="Eliminar pago">
              Eliminar
            </button>
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={toDelete !== null}
        onClose={() => setToDelete(null)}
        onConfirm={() => toDelete && run(() => deleteDebtPaymentAction(toDelete), { onSuccess: () => setToDelete(null) })}
        loading={pending}
        title="¿Eliminar pago?"
        description="El saldo pendiente se recalculará y, si el pago estaba registrado en una cuenta, también se elimina esa transacción."
      />
    </>
  );
}
