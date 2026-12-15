"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { format, subDays } from "date-fns";
import { Paperclip, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { saveTransactionAction } from "@/app/(app)/transacciones/actions";
import { FormError } from "@/components/auth/auth-feedback";
import { ReceiptLink } from "@/components/features/transactions/receipt-link";
import { Button, buttonVariants } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { Select, Textarea } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { TagsInput } from "@/components/ui/tags-input";
import { queryKeys, useAccounts, useCategories, useRates } from "@/hooks/queries";
import { TRANSACTION_TYPE_LABELS } from "@/lib/constants";
import { findRate, round2 } from "@/lib/currency";
import { formatCurrency } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { transactionSchema, type TransactionInput } from "@/lib/validators/finance";
import type { Transaction, TransactionType } from "@/types/db";

const ALLOWED_RECEIPT_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "application/pdf"];
const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;

const TYPE_OPTIONS = (["expense", "income", "transfer"] as const).map((value) => ({
  value,
  label: TRANSACTION_TYPE_LABELS[value],
}));

const toNullable = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);

export function TransactionForm({ initial }: { initial?: Transaction }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const accountsQuery = useAccounts();
  const categoriesQuery = useCategories();
  const ratesQuery = useRates();
  const [txId] = useState(() => initial?.id ?? crypto.randomUUID());
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [removeReceipt, setRemoveReceipt] = useState(false);

  const {
    register,
    handleSubmit,
    control,
    setValue,
    getValues,
    formState: { errors },
  } = useForm<TransactionInput>({
    resolver: zodResolver(transactionSchema),
    defaultValues: {
      type: initial?.type ?? "expense",
      amount: initial?.amount,
      accountId: initial?.account_id ?? "",
      toAccountId: initial?.to_account_id ?? null,
      toAmount: initial?.to_amount ?? null,
      categoryId: initial?.category_id ?? null,
      subcategoryId: initial?.subcategory_id ?? null,
      occurredOn: initial?.occurred_on ?? format(new Date(), "yyyy-MM-dd"),
      note: initial?.note ?? "",
      tags: initial?.tags ?? [],
      receiptPath: initial?.receipt_path ?? null,
    },
  });

  const type = useWatch({ control, name: "type" });
  const accountId = useWatch({ control, name: "accountId" });
  const toAccountId = useWatch({ control, name: "toAccountId" });
  const categoryId = useWatch({ control, name: "categoryId" });
  const amount = useWatch({ control, name: "amount" });
  const occurredOn = useWatch({ control, name: "occurredOn" });

  const accounts = useMemo(() => accountsQuery.data ?? [], [accountsQuery.data]);
  const categories = useMemo(() => categoriesQuery.data ?? [], [categoriesQuery.data]);
  const rates = useMemo(() => ratesQuery.data ?? [], [ratesQuery.data]);

  // Cuenta por defecto: la primera activa.
  useEffect(() => {
    if (!getValues("accountId")) {
      const first = accounts.find((a) => !a.is_archived);
      if (first) setValue("accountId", first.id);
    }
  }, [accounts, getValues, setValue]);

  const selectableAccounts = accounts.filter(
    (a) => !a.is_archived || a.id === initial?.account_id || a.id === initial?.to_account_id,
  );
  const fromAccount = accounts.find((a) => a.id === accountId);
  const toAccount = accounts.find((a) => a.id === toAccountId);
  const crossCurrency = type === "transfer" && fromAccount && toAccount && fromAccount.currency !== toAccount.currency;
  const suggestedTo =
    crossCurrency && fromAccount && toAccount && Number.isFinite(amount) && amount > 0
      ? (() => {
          const r = findRate(fromAccount.currency, toAccount.currency, rates);
          return r === null ? null : round2(amount * r);
        })()
      : null;

  const kind = type === "income" ? "income" : "expense";
  const parentCategories = categories.filter((c) => c.kind === kind && c.parent_id === null && (!c.is_archived || c.id === initial?.category_id));
  const subCategories = categories.filter((c) => c.parent_id === categoryId && (!c.is_archived || c.id === initial?.subcategory_id));

  const existingReceipt = !removeReceipt ? (initial?.receipt_path ?? null) : null;

  function pickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0];
    if (!picked) return;
    if (!ALLOWED_RECEIPT_TYPES.includes(picked.type)) {
      toast.error("Formato no permitido. Usa JPG, PNG, WEBP, HEIC o PDF.");
      e.target.value = "";
      return;
    }
    if (picked.size > MAX_RECEIPT_BYTES) {
      toast.error("El archivo supera los 5 MB.");
      e.target.value = "";
      return;
    }
    setFile(picked);
    setRemoveReceipt(false);
  }

  const onSubmit = handleSubmit((values) => {
    setFormError(null);
    startTransition(async () => {
      const supabase = createClient();
      let receiptPath: string | null = removeReceipt ? null : (initial?.receipt_path ?? null);
      let uploadedPath: string | null = null;

      if (file) {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) return setFormError("Tu sesión expiró. Vuelve a iniciar sesión.");
        const safeName = file.name.normalize("NFD").replace(/[^\w.-]+/g, "_").slice(-80);
        uploadedPath = `${user.id}/${txId}/${Date.now()}-${safeName}`;
        const { error } = await supabase.storage.from("receipts").upload(uploadedPath, file, { contentType: file.type });
        if (error) return setFormError("No se pudo subir el recibo. Inténtalo de nuevo.");
        receiptPath = uploadedPath;
      }

      const result = await saveTransactionAction(
        { ...values, id: initial ? undefined : txId, receiptPath, note: values.note?.trim() ? values.note.trim() : null },
        initial?.id,
      );
      if (result.error) {
        if (uploadedPath) await supabase.storage.from("receipts").remove([uploadedPath]);
        return setFormError(result.error);
      }
      if (initial?.receipt_path && initial.receipt_path !== receiptPath) {
        await supabase.storage.from("receipts").remove([initial.receipt_path]);
      }

      toast.success(result.message ?? "Guardado");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.transactions }),
        queryClient.invalidateQueries({ queryKey: queryKeys.accounts }),
      ]);
      router.push("/transacciones");
    });
  });

  if (accountsQuery.isLoading || categoriesQuery.isLoading) {
    return <Skeleton className="h-[34rem] max-w-2xl rounded-3xl" />;
  }

  if (accounts.filter((a) => !a.is_archived).length === 0) {
    return (
      <section className="glass max-w-2xl space-y-3 p-8 text-center">
        <h2 className="text-xl font-semibold">Primero crea una cuenta</h2>
        <p className="text-muted-foreground">Necesitas al menos una cuenta para registrar transacciones.</p>
        <Link href="/cuentas" className={buttonVariants()}>
          Ir a Cuentas
        </Link>
      </section>
    );
  }

  const currencyLabel = fromAccount?.currency ?? "";

  return (
    <form onSubmit={onSubmit} noValidate className="glass max-w-2xl space-y-5 p-6">
      <FormError message={formError} />

      <Controller
        control={control}
        name="type"
        render={({ field }) => (
          <Segmented<TransactionType>
            label="Tipo de transacción"
            value={field.value}
            options={TYPE_OPTIONS}
            onChange={(v) => {
              field.onChange(v);
              setValue("categoryId", null);
              setValue("subcategoryId", null);
              if (v !== "transfer") {
                setValue("toAccountId", null);
                setValue("toAmount", null);
              }
            }}
          />
        )}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={`Monto${currencyLabel ? ` (${currencyLabel})` : ""}`} htmlFor="tx-amount" error={errors.amount?.message}>
          <Input
            id="tx-amount"
            type="number"
            step="0.01"
            min="0"
            inputMode="decimal"
            placeholder="0.00"
            className="text-lg font-semibold"
            aria-invalid={!!errors.amount}
            {...register("amount", { valueAsNumber: true })}
          />
        </Field>
        <Field label={type === "transfer" ? "Cuenta de origen" : "Cuenta"} htmlFor="tx-account" error={errors.accountId?.message}>
          <Select id="tx-account" aria-invalid={!!errors.accountId} {...register("accountId")}>
            <option value="">Elige una cuenta</option>
            {selectableAccounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} · {formatCurrency(a.balance, a.currency)}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      {type === "transfer" ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Cuenta de destino" htmlFor="tx-to-account" error={errors.toAccountId?.message}>
            <Select id="tx-to-account" aria-invalid={!!errors.toAccountId} {...register("toAccountId", { setValueAs: toNullable })}>
              <option value="">Elige una cuenta</option>
              {selectableAccounts
                .filter((a) => a.id !== accountId)
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.currency})
                  </option>
                ))}
            </Select>
          </Field>
          {crossCurrency && toAccount && (
            <Field label={`Monto recibido (${toAccount.currency})`} htmlFor="tx-to-amount" error={errors.toAmount?.message}>
              <Input
                id="tx-to-amount"
                type="number"
                step="0.01"
                min="0"
                inputMode="decimal"
                placeholder={suggestedTo !== null ? String(suggestedTo) : "Opcional"}
                {...register("toAmount", { setValueAs: (v) => (v === "" || v == null ? null : Number(v)) })}
              />
              <p className="text-xs text-muted-foreground">
                {suggestedTo !== null
                  ? `Si lo dejas vacío se usa el tipo de cambio guardado (≈ ${formatCurrency(suggestedTo, toAccount.currency)}).`
                  : "Sin tipo de cambio guardado: indica el monto recibido."}
              </p>
            </Field>
          )}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Categoría" htmlFor="tx-category" error={errors.categoryId?.message}>
            <Select
              id="tx-category"
              {...register("categoryId", {
                setValueAs: toNullable,
                onChange: () => setValue("subcategoryId", null),
              })}
            >
              <option value="">Sin categoría</option>
              {parentCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Subcategoría" htmlFor="tx-subcategory" error={errors.subcategoryId?.message}>
            <Select id="tx-subcategory" disabled={subCategories.length === 0} {...register("subcategoryId", { setValueAs: toNullable })}>
              <option value="">{subCategories.length === 0 ? "—" : "Ninguna"}</option>
              {subCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      )}

      <Field label="Fecha" htmlFor="tx-date" error={errors.occurredOn?.message}>
        <div className="flex gap-2">
          <Input id="tx-date" type="date" aria-invalid={!!errors.occurredOn} {...register("occurredOn")} />
          {(
            [
              ["Hoy", 0],
              ["Ayer", 1],
            ] as const
          ).map(([label, days]) => {
            const value = format(subDays(new Date(), days), "yyyy-MM-dd");
            return (
              <Button
                key={label}
                variant={occurredOn === value ? "default" : "outline"}
                onClick={() => setValue("occurredOn", value, { shouldValidate: true })}
              >
                {label}
              </Button>
            );
          })}
        </div>
      </Field>

      <Field label="Nota" htmlFor="tx-note" error={errors.note?.message}>
        <Textarea id="tx-note" placeholder="Ej. Almuerzo con el equipo" maxLength={500} {...register("note")} />
      </Field>

      <Field label="Etiquetas" htmlFor="tx-tags" error={errors.tags?.message}>
        <Controller control={control} name="tags" render={({ field }) => <TagsInput id="tx-tags" value={field.value} onChange={field.onChange} />} />
      </Field>

      <div className="space-y-2">
        <span className="text-sm font-medium">Recibo (opcional)</span>
        <div className="flex flex-wrap items-center gap-3">
          <label
            className={cn(
              buttonVariants({ variant: "outline" }),
              "cursor-pointer focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2",
            )}
          >
            <Paperclip className="h-4 w-4" aria-hidden />
            {file || existingReceipt ? "Cambiar archivo" : "Adjuntar foto o PDF"}
            <input type="file" accept={ALLOWED_RECEIPT_TYPES.join(",")} className="sr-only" onChange={pickFile} />
          </label>
          {file && <span className="max-w-[14rem] truncate text-sm text-muted-foreground">{file.name}</span>}
          {!file && existingReceipt && <ReceiptLink path={existingReceipt} />}
          {(file || existingReceipt) && (
            <button
              type="button"
              onClick={() => {
                setFile(null);
                setRemoveReceipt(true);
              }}
              className="inline-flex items-center gap-1 text-sm text-destructive hover:underline"
            >
              <Trash2 className="h-4 w-4" aria-hidden /> Quitar
            </button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">JPG, PNG, WEBP, HEIC o PDF. Máximo 5 MB. Se guarda en un espacio privado.</p>
      </div>

      <div className="flex justify-end gap-2 pt-2">
        <Link href="/transacciones" className={buttonVariants({ variant: "outline" })}>
          Cancelar
        </Link>
        <Button type="submit" loading={pending}>
          {initial ? "Guardar cambios" : "Guardar transacción"}
        </Button>
      </div>
    </form>
  );
}
