"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { format } from "date-fns";
import { useEffect, useMemo, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { saveRecurringAction } from "@/app/(app)/recurrentes/actions";
import { FormError } from "@/components/auth/auth-feedback";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { Select, Textarea } from "@/components/ui/select";
import { planKeys, useAccounts, useCategories } from "@/hooks/queries";
import { useRunAction } from "@/hooks/use-action";
import { FREQUENCY_LABELS, RECURRING_FREQUENCIES } from "@/lib/constants";
import { recurringSchema, type RecurringInput } from "@/lib/validators/finance";
import type { RecurringPayment } from "@/types/db";

const toNullable = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);

export function RecurringFormDialog({ state, onClose }: { state: { payment: RecurringPayment | null; subscription: boolean } | null; onClose: () => void }) {
  return (
    <Dialog open={state !== null} onClose={onClose} title={state?.payment ? "Editar pago recurrente" : state?.subscription ? "Nueva suscripción" : "Nuevo pago recurrente"}>
      {state && <RecurringForm payment={state.payment} subscription={state.subscription} onDone={onClose} />}
    </Dialog>
  );
}

function RecurringForm({ payment, subscription, onDone }: { payment: RecurringPayment | null; subscription: boolean; onDone: () => void }) {
  const accountsData = useAccounts().data;
  const accounts = useMemo(() => accountsData ?? [], [accountsData]);
  const categories = useCategories().data ?? [];
  const { run, pending } = useRunAction([planKeys.recurring, ["transactions"], ["accounts"]]);
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    control,
    setValue,
    getValues,
    formState: { errors },
  } = useForm<RecurringInput>({
    resolver: zodResolver(recurringSchema),
    defaultValues: {
      name: payment?.name ?? "",
      type: payment?.type ?? "expense",
      amount: payment?.amount,
      accountId: payment?.account_id ?? "",
      categoryId: payment?.category_id ?? null,
      subcategoryId: payment?.subcategory_id ?? null,
      frequency: payment?.frequency ?? "monthly",
      intervalCount: payment?.interval_count ?? 1,
      startOn: payment?.start_on ?? format(new Date(), "yyyy-MM-dd"),
      endOn: payment?.end_on ?? null,
      autoCreate: payment?.auto_create ?? true,
      remindDaysBefore: payment?.remind_days_before ?? 3,
      isSubscription: payment?.is_subscription ?? subscription,
      note: payment?.note ?? "",
    },
  });

  const type = useWatch({ control, name: "type" });
  const categoryId = useWatch({ control, name: "categoryId" });
  const accountId = useWatch({ control, name: "accountId" });
  const accountCurrency = accounts.find((a) => a.id === accountId)?.currency;

  useEffect(() => {
    if (!getValues("accountId")) {
      const first = accounts.find((a) => !a.is_archived);
      if (first) setValue("accountId", first.id);
    }
  }, [accounts, getValues, setValue]);

  const kind = type;
  const parents = categories.filter((c) => c.kind === kind && c.parent_id === null && (!c.is_archived || c.id === payment?.category_id));
  const subs = categories.filter((c) => c.parent_id === categoryId && (!c.is_archived || c.id === payment?.subcategory_id));

  const onSubmit = handleSubmit((values) => {
    setError(null);
    run(() => saveRecurringAction({ ...values, note: values.note?.trim() ? values.note.trim() : null }, payment?.id), { onSuccess: onDone, onError: setError });
  });

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <FormError message={error} />
      <Controller
        control={control}
        name="type"
        render={({ field }) => (
          <Segmented<"income" | "expense">
            label="Tipo"
            value={field.value}
            onChange={(v) => {
              field.onChange(v);
              setValue("categoryId", null);
              setValue("subcategoryId", null);
            }}
            options={[
              { value: "expense", label: "Egreso" },
              { value: "income", label: "Ingreso" },
            ]}
          />
        )}
      />
      <Field label="Nombre" htmlFor="rec-name" error={errors.name?.message}>
        <Input id="rec-name" placeholder="Ej. Netflix, alquiler, sueldo" aria-invalid={!!errors.name} {...register("name")} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={`Monto${accountCurrency ? ` (${accountCurrency})` : ""}`} htmlFor="rec-amount" error={errors.amount?.message}>
          <Input id="rec-amount" type="number" step="0.01" min="0" inputMode="decimal" aria-invalid={!!errors.amount} {...register("amount", { valueAsNumber: true })} />
        </Field>
        <Field label="Cuenta" htmlFor="rec-account" error={errors.accountId?.message}>
          <Select id="rec-account" {...register("accountId")}>
            <option value="">Elige una cuenta</option>
            {accounts
              .filter((a) => !a.is_archived || a.id === payment?.account_id)
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.currency})
                </option>
              ))}
          </Select>
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Categoría" htmlFor="rec-cat" error={errors.categoryId?.message}>
          <Select id="rec-cat" {...register("categoryId", { setValueAs: toNullable, onChange: () => setValue("subcategoryId", null) })}>
            <option value="">Sin categoría</option>
            {parents.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Subcategoría" htmlFor="rec-sub">
          <Select id="rec-sub" disabled={subs.length === 0} {...register("subcategoryId", { setValueAs: toNullable })}>
            <option value="">{subs.length === 0 ? "—" : "Ninguna"}</option>
            {subs.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Frecuencia" htmlFor="rec-freq">
          <Select id="rec-freq" {...register("frequency")}>
            {RECURRING_FREQUENCIES.map((f) => (
              <option key={f} value={f}>
                {FREQUENCY_LABELS[f]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Repetir cada (n)" htmlFor="rec-interval" error={errors.intervalCount?.message}>
          <Input id="rec-interval" type="number" min="1" max="52" step="1" inputMode="numeric" {...register("intervalCount", { valueAsNumber: true })} />
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={payment ? "Inicio (no editable)" : "Primer vencimiento"} htmlFor="rec-start" error={errors.startOn?.message}>
          <Input id="rec-start" type="date" disabled={!!payment} {...register("startOn")} />
        </Field>
        <Field label="Fin (opcional)" htmlFor="rec-end" error={errors.endOn?.message}>
          <Input id="rec-end" type="date" {...register("endOn", { setValueAs: toNullable })} />
        </Field>
      </div>
      <Field label="Recordarme (días antes)" htmlFor="rec-remind" error={errors.remindDaysBefore?.message}>
        <Input id="rec-remind" type="number" min="0" max="60" step="1" inputMode="numeric" {...register("remindDaysBefore", { valueAsNumber: true })} />
      </Field>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[hsl(var(--primary))]" {...register("autoCreate")} />
        <span>Crear la transacción automáticamente al llegar la fecha</span>
      </label>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[hsl(var(--primary))]" {...register("isSubscription")} />
        <span>Es una suscripción (se etiqueta y suma al costo mensual de suscripciones)</span>
      </label>
      <Field label="Nota (opcional)" htmlFor="rec-note" error={errors.note?.message}>
        <Textarea id="rec-note" maxLength={500} {...register("note")} />
      </Field>
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="outline" onClick={onDone} disabled={pending}>
          Cancelar
        </Button>
        <Button type="submit" loading={pending}>
          {payment ? "Guardar cambios" : "Crear"}
        </Button>
      </div>
    </form>
  );
}
