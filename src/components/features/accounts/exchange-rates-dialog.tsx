"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { saveExchangeRateAction } from "@/app/(app)/cuentas/actions";
import { FormError } from "@/components/auth/auth-feedback";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { queryKeys } from "@/hooks/queries";
import { findRate } from "@/lib/currency";
import { formatDate } from "@/lib/format";
import type { ExchangeRate } from "@/types/db";

interface Props {
  open: boolean;
  onClose: () => void;
  baseCurrency: string;
  currencies: string[];
  rates: ExchangeRate[];
}

export function ExchangeRatesDialog({ open, onClose, baseCurrency, currencies, rates }: Props) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Tipos de cambio"
      description={`Cuántas unidades de ${baseCurrency} vale 1 unidad de cada moneda. Se usa para convertir tus saldos y reportes.`}
    >
      <div className="space-y-4">
        {currencies.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aún no tienes cuentas en otra moneda.</p>
        ) : (
          currencies.map((c) => <RateRow key={c} currency={c} baseCurrency={baseCurrency} rates={rates} />)
        )}
        <div className="flex justify-end pt-2">
          <Button variant="outline" onClick={onClose}>
            Cerrar
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

function RateRow({ currency, baseCurrency, rates }: { currency: string; baseCurrency: string; rates: ExchangeRate[] }) {
  const queryClient = useQueryClient();
  const current = findRate(currency, baseCurrency, rates);
  const latest = rates.find(
    (r) => (r.from_currency === currency && r.to_currency === baseCurrency) || (r.from_currency === baseCurrency && r.to_currency === currency),
  );
  const [value, setValue] = useState(current ? String(Number(current.toFixed(6))) : "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const save = () => {
    setError(null);
    startTransition(async () => {
      const result = await saveExchangeRateAction({ from: currency, to: baseCurrency, rate: Number(value) });
      if (result.error) return setError(result.error);
      toast.success(result.message ?? "Guardado");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.rates }),
        queryClient.invalidateQueries({ queryKey: queryKeys.transactions }),
      ]);
    });
  };

  return (
    <div className="space-y-2 rounded-2xl border border-border p-3">
      <label htmlFor={`rate-${currency}`} className="text-sm font-semibold">
        1 {currency} = ? {baseCurrency}
      </label>
      <div className="flex gap-2">
        <Input
          id={`rate-${currency}`}
          type="number"
          step="any"
          min="0"
          inputMode="decimal"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Ej. 6.96"
        />
        <Button onClick={save} loading={pending} disabled={!value}>
          Guardar
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        {latest ? `Última actualización: ${formatDate(latest.effective_on)}` : "Sin tasa definida: se usa 1:1 hasta que la guardes."}
      </p>
      <FormError message={error} />
    </div>
  );
}
