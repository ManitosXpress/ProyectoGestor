"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Archive, ArchiveRestore, ArrowRightLeft, Pencil, Plus, Trash2, Wallet } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { deleteAccountAction, setAccountArchivedAction } from "@/app/(app)/cuentas/actions";
import { AccountFormDialog } from "@/components/features/accounts/account-form-dialog";
import { ExchangeRatesDialog } from "@/components/features/accounts/exchange-rates-dialog";
import { Reveal } from "@/components/glass/reveal";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { IconBadge } from "@/components/ui/pickers";
import { Skeleton } from "@/components/ui/skeleton";
import { ACCOUNT_TYPE_LABELS } from "@/lib/constants";
import { convert, findRate } from "@/lib/currency";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import { queryKeys, useAccounts, useProfile, useRates } from "@/hooks/queries";
import type { Account } from "@/types/db";

export function AccountsView() {
  const queryClient = useQueryClient();
  const profile = useProfile();
  const accounts = useAccounts();
  const rates = useRates();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Account | null>(null);
  const [ratesOpen, setRatesOpen] = useState(false);
  const [toDelete, setToDelete] = useState<Account | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [pending, startTransition] = useTransition();

  const base = profile.data?.base_currency ?? "BOB";
  const rateList = useMemo(() => rates.data ?? [], [rates.data]);
  const all = accounts.data ?? [];
  const visible = all.filter((a) => showArchived || !a.is_archived);
  const archivedCount = all.filter((a) => a.is_archived).length;

  const total = all
    .filter((a) => a.include_in_total && !a.is_archived)
    .reduce((sum, a) => sum + convert(a.balance, a.currency, base, rateList), 0);
  const foreignCurrencies = [...new Set(all.map((a) => a.currency))].filter((c) => c !== base);
  const missingRates = foreignCurrencies.filter((c) => findRate(c, base, rateList) === null);

  const refresh = () => queryClient.invalidateQueries({ queryKey: queryKeys.accounts });

  const toggleArchive = (a: Account) =>
    startTransition(async () => {
      const result = await setAccountArchivedAction(a.id, !a.is_archived);
      if (result.error) return void toast.error(result.error);
      toast.success(result.message ?? "Listo");
      await refresh();
    });

  const confirmDelete = () => {
    if (!toDelete) return;
    startTransition(async () => {
      const result = await deleteAccountAction(toDelete.id);
      if (result.error) toast.error(result.error);
      else {
        toast.success(result.message ?? "Eliminada");
        await refresh();
      }
      setToDelete(null);
    });
  };

  const loading = accounts.isLoading || profile.isLoading;

  return (
    <div className="space-y-6">
      <Reveal className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Cuentas</h1>
          <p className="text-muted-foreground">Tu dinero en efectivo, bancos, tarjetas, ahorros e inversiones.</p>
        </div>
        <div className="flex gap-2">
          {foreignCurrencies.length > 0 && (
            <Button variant="outline" onClick={() => setRatesOpen(true)}>
              <ArrowRightLeft className="h-4 w-4" aria-hidden /> Tipos de cambio
            </Button>
          )}
          <Button
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          >
            <Plus className="h-4 w-4" aria-hidden /> Nueva cuenta
          </Button>
        </div>
      </Reveal>

      <Reveal delay={0.05}>
        <section className="glass-strong p-6" aria-label="Saldo total">
          <p className="text-sm text-muted-foreground">Saldo total ({base})</p>
          {loading ? (
            <Skeleton className="mt-2 h-12 w-64" />
          ) : (
            <p className={cn("mt-1 text-4xl font-extrabold tracking-tight sm:text-5xl", total < 0 ? "text-expense" : "text-foreground")}>
              {formatCurrency(total, base)}
            </p>
          )}
          {missingRates.length > 0 && (
            <p role="status" className="mt-3 text-sm text-expense">
              Falta el tipo de cambio de {missingRates.join(", ")}; se está usando 1:1.{" "}
              <button className="font-semibold underline" onClick={() => setRatesOpen(true)}>
                Configurarlo
              </button>
            </p>
          )}
        </section>
      </Reveal>

      {accounts.isError && (
        <section role="alert" className="glass border-expense/40 p-4 text-sm text-expense">
          No se pudieron cargar tus cuentas: {accounts.error instanceof Error ? accounts.error.message : "error desconocido"}. Si el mensaje habla de permisos,
          revisa que ejecutaste el SQL completo en Supabase.
        </section>
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-36 rounded-3xl" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <section className="glass flex flex-col items-center gap-3 px-6 py-14 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/15 text-primary">
            <Wallet className="h-8 w-8" aria-hidden />
          </span>
          <h2 className="text-xl font-semibold">Aún no tienes cuentas</h2>
          <p className="max-w-sm text-muted-foreground">Crea tu primera cuenta para empezar a registrar movimientos.</p>
        </section>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((a) => {
            const inBase = a.currency !== base ? convert(a.balance, a.currency, base, rateList) : null;
            return (
              <li key={a.id} className={cn("glass flex flex-col gap-4 p-5", a.is_archived && "opacity-60")}>
                <div className="flex items-center gap-3">
                  <IconBadge icon={a.icon} color={a.color} />
                  <div className="min-w-0">
                    <h2 className="truncate font-semibold">{a.name}</h2>
                    <p className="text-xs text-muted-foreground">
                      {ACCOUNT_TYPE_LABELS[a.type]} · {a.currency}
                      {a.is_archived && " · Archivada"}
                      {!a.include_in_total && " · Fuera del total"}
                    </p>
                  </div>
                </div>
                <div>
                  <p className={cn("text-2xl font-bold", a.balance < 0 && "text-expense")}>{formatCurrency(a.balance, a.currency)}</p>
                  {inBase !== null && <p className="text-xs text-muted-foreground">≈ {formatCurrency(inBase, base)}</p>}
                </div>
                <div className="flex gap-1 border-t border-border/60 pt-3">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setEditing(a);
                      setFormOpen(true);
                    }}
                  >
                    <Pencil className="h-4 w-4" aria-hidden /> Editar
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => toggleArchive(a)} disabled={pending}>
                    {a.is_archived ? <ArchiveRestore className="h-4 w-4" aria-hidden /> : <Archive className="h-4 w-4" aria-hidden />}
                    {a.is_archived ? "Restaurar" : "Archivar"}
                  </Button>
                  <Button variant="ghost" size="sm" className="ml-auto text-destructive" onClick={() => setToDelete(a)} aria-label={`Eliminar ${a.name}`}>
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {archivedCount > 0 && (
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          <input
            type="checkbox"
            className="h-4 w-4 accent-[hsl(var(--primary))]"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
          />
          Mostrar cuentas archivadas ({archivedCount})
        </label>
      )}

      <AccountFormDialog open={formOpen} onClose={() => setFormOpen(false)} account={editing} baseCurrency={base} />
      <ExchangeRatesDialog open={ratesOpen} onClose={() => setRatesOpen(false)} baseCurrency={base} currencies={foreignCurrencies} rates={rateList} />
      <ConfirmDialog
        open={toDelete !== null}
        onClose={() => setToDelete(null)}
        onConfirm={confirmDelete}
        loading={pending}
        title="¿Eliminar cuenta?"
        description={`Se eliminará "${toDelete?.name ?? ""}". Si tiene transacciones, deberás archivarla en su lugar.`}
      />
    </div>
  );
}
