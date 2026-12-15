"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useState, useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { createAccountAction, updateAccountAction } from "@/app/(app)/cuentas/actions";
import { FormError } from "@/components/auth/auth-feedback";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/input";
import { ColorPicker, IconPicker } from "@/components/ui/pickers";
import { Select } from "@/components/ui/select";
import { ACCOUNT_TYPES, ACCOUNT_TYPE_LABELS, CURRENCIES } from "@/lib/constants";
import { queryKeys } from "@/hooks/queries";
import { accountSchema, type AccountInput } from "@/lib/validators/finance";
import type { Account } from "@/types/db";

const DEFAULT_ICON: Record<(typeof ACCOUNT_TYPES)[number], string> = {
  cash: "banknote",
  bank: "landmark",
  card: "credit-card",
  savings: "piggy-bank",
  investment: "trending-up",
};

interface Props {
  open: boolean;
  onClose: () => void;
  account?: Account | null;
  baseCurrency: string;
}

export function AccountFormDialog({ open, onClose, account, baseCurrency }: Props) {
  return (
    <Dialog open={open} onClose={onClose} title={account ? "Editar cuenta" : "Nueva cuenta"}>
      <AccountForm account={account ?? null} baseCurrency={baseCurrency} onDone={onClose} />
    </Dialog>
  );
}

function AccountForm({ account, baseCurrency, onDone }: { account: Account | null; baseCurrency: string; onDone: () => void }) {
  const queryClient = useQueryClient();
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors },
  } = useForm<AccountInput>({
    resolver: zodResolver(accountSchema),
    defaultValues: account
      ? {
          name: account.name,
          type: account.type,
          currency: account.currency,
          initialBalance: account.initial_balance,
          color: account.color,
          icon: account.icon,
          includeInTotal: account.include_in_total,
        }
      : {
          name: "",
          type: "bank",
          currency: baseCurrency,
          initialBalance: 0,
          color: "#6366f1",
          icon: "landmark",
          includeInTotal: true,
        },
  });

  const color = useWatch({ control, name: "color" });

  const onSubmit = handleSubmit((values) => {
    setFormError(null);
    startTransition(async () => {
      try {
        const result = account ? await updateAccountAction(account.id, values) : await createAccountAction(values);
        if (result.error) return setFormError(result.error);
        toast.success(result.message ?? "Guardado");
        await queryClient.invalidateQueries({ queryKey: queryKeys.accounts });
        onDone();
      } catch (e) {
        console.error(e);
        setFormError("Ocurrió un error inesperado al guardar. Inténtalo de nuevo.");
      }
    });
  });

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <FormError message={formError} />
      <Field label="Nombre" htmlFor="acc-name" error={errors.name?.message}>
        <Input id="acc-name" placeholder="Ej. Banco Nacional" aria-invalid={!!errors.name} {...register("name")} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Tipo" htmlFor="acc-type" error={errors.type?.message}>
          <Select
            id="acc-type"
            {...register("type", {
              onChange: (e: React.ChangeEvent<HTMLSelectElement>) => {
                if (!account) setValue("icon", DEFAULT_ICON[e.target.value as keyof typeof DEFAULT_ICON] ?? "wallet");
              },
            })}
          >
            {ACCOUNT_TYPES.map((t) => (
              <option key={t} value={t}>
                {ACCOUNT_TYPE_LABELS[t]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Moneda" htmlFor="acc-currency" error={errors.currency?.message}>
          <Select id="acc-currency" disabled={!!account} {...register("currency")}>
            {CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} · {c.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      {account && <p className="-mt-2 text-xs text-muted-foreground">La moneda no se puede cambiar una vez creada la cuenta.</p>}
      <Field label="Saldo inicial" htmlFor="acc-balance" error={errors.initialBalance?.message}>
        <Input
          id="acc-balance"
          type="number"
          step="0.01"
          inputMode="decimal"
          aria-invalid={!!errors.initialBalance}
          {...register("initialBalance", { valueAsNumber: true })}
        />
      </Field>
      <div className="space-y-1.5">
        <span className="text-sm font-medium">Color</span>
        <Controller control={control} name="color" render={({ field }) => <ColorPicker value={field.value} onChange={field.onChange} />} />
      </div>
      <div className="space-y-1.5">
        <span className="text-sm font-medium">Icono</span>
        <Controller
          control={control}
          name="icon"
          render={({ field }) => <IconPicker value={field.value} onChange={field.onChange} color={color} />}
        />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" className="h-4 w-4 accent-[hsl(var(--primary))]" {...register("includeInTotal")} />
        Incluir en el saldo total
      </label>
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="outline" onClick={onDone} disabled={pending}>
          Cancelar
        </Button>
        <Button type="submit" loading={pending}>
          {account ? "Guardar cambios" : "Crear cuenta"}
        </Button>
      </div>
    </form>
  );
}
