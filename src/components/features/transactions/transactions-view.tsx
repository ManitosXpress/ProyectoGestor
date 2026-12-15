"use client";

import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeftRight, ChevronLeft, ChevronRight, Pencil, Plus, Search, SlidersHorizontal, Trash2, Upload, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { deleteTransactionAction } from "@/app/(app)/transacciones/actions";
import { ExportExcelButton } from "@/components/features/export/export-excel-button";
import { ReceiptLink } from "@/components/features/transactions/receipt-link";
import { Reveal } from "@/components/glass/reveal";
import { Button, buttonVariants } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field, Input } from "@/components/ui/input";
import { IconBadge } from "@/components/ui/pickers";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  EMPTY_FILTERS,
  PAGE_SIZE,
  queryKeys,
  useAccounts,
  useCategories,
  useTransactions,
  type TransactionFilters,
} from "@/hooks/queries";
import { TRANSACTION_TYPE_LABELS } from "@/lib/constants";
import { formatCurrency, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Account, Category, Transaction, TransactionType } from "@/types/db";

export function TransactionsView() {
  const queryClient = useQueryClient();
  const accountsQuery = useAccounts();
  const categoriesQuery = useCategories();
  const [filters, setFilters] = useState<TransactionFilters>(EMPTY_FILTERS);
  const [searchInput, setSearchInput] = useState("");
  const [page, setPage] = useState(0);
  const [showFilters, setShowFilters] = useState(false);
  const [toDelete, setToDelete] = useState<Transaction | null>(null);
  const [pending, startTransition] = useTransition();

  const { data, isLoading, isError, isFetching } = useTransactions(filters, page);
  const accounts = useMemo(() => accountsQuery.data ?? [], [accountsQuery.data]);
  const categories = useMemo(() => categoriesQuery.data ?? [], [categoriesQuery.data]);

  // Búsqueda con debounce
  useEffect(() => {
    const t = setTimeout(() => {
      setFilters((f) => (f.search === searchInput ? f : { ...f, search: searchInput }));
      setPage(0);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const update = <K extends keyof TransactionFilters>(key: K, value: TransactionFilters[K]) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(0);
  };

  const activeCount = Object.entries(filters).filter(([k, v]) => k !== "search" && v !== "").length;
  const rows = useMemo(() => data?.rows ?? [], [data?.rows]);
  const total = data?.count ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const grouped = useMemo(() => {
    const groups: { date: string; items: Transaction[] }[] = [];
    for (const t of rows) {
      const last = groups[groups.length - 1];
      if (last && last.date === t.occurred_on) last.items.push(t);
      else groups.push({ date: t.occurred_on, items: [t] });
    }
    return groups;
  }, [rows]);

  const confirmDelete = () => {
    if (!toDelete) return;
    startTransition(async () => {
      const result = await deleteTransactionAction(toDelete.id);
      if (result.error) toast.error(result.error);
      else {
        toast.success(result.message ?? "Eliminada");
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: queryKeys.transactions }),
          queryClient.invalidateQueries({ queryKey: queryKeys.accounts }),
        ]);
      }
      setToDelete(null);
    });
  };

  const categoryOptions = categories.filter((c) => !c.is_archived || c.id === filters.categoryId);
  const hasFilters = activeCount > 0 || filters.search !== "";

  return (
    <div className="space-y-6">
      <Reveal className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Transacciones</h1>
          <p className="text-muted-foreground">Ingresos, egresos y transferencias entre tus cuentas.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ExportExcelButton
            label="Exportar"
            params={{
              from: filters.from,
              to: filters.to,
              type: filters.type,
              accountId: filters.accountId,
              categoryId: filters.categoryId,
              q: filters.search,
              min: filters.minAmount,
              max: filters.maxAmount,
            }}
          />
          <Link href="/transacciones/importar" className={buttonVariants({ variant: "outline" })}>
            <Upload className="h-4 w-4" aria-hidden /> Importar
          </Link>
          <Link href="/transacciones/nueva" className={buttonVariants()}>
            <Plus className="h-4 w-4" aria-hidden /> Nueva
          </Link>
        </div>
      </Reveal>

      <section className="glass space-y-4 p-4" aria-label="Búsqueda y filtros">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              type="search"
              aria-label="Buscar por nota"
              placeholder="Buscar por nota…"
              className="pl-10"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </div>
          <Button variant={showFilters || activeCount > 0 ? "default" : "outline"} onClick={() => setShowFilters((s) => !s)} aria-expanded={showFilters}>
            <SlidersHorizontal className="h-4 w-4" aria-hidden />
            Filtros{activeCount > 0 && ` (${activeCount})`}
          </Button>
        </div>

        {showFilters && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Tipo" htmlFor="f-type">
              <Select id="f-type" value={filters.type} onChange={(e) => update("type", e.target.value as TransactionType | "")}>
                <option value="">Todos</option>
                {(["income", "expense", "transfer"] as const).map((t) => (
                  <option key={t} value={t}>
                    {TRANSACTION_TYPE_LABELS[t]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Cuenta" htmlFor="f-account">
              <Select id="f-account" value={filters.accountId} onChange={(e) => update("accountId", e.target.value)}>
                <option value="">Todas</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Categoría" htmlFor="f-category">
              <Select id="f-category" value={filters.categoryId} onChange={(e) => update("categoryId", e.target.value)}>
                <option value="">Todas</option>
                {categoryOptions
                  .filter((c) => c.parent_id === null)
                  .map((p) => (
                    <optgroup key={p.id} label={p.name}>
                      <option value={p.id}>{p.name} (todas)</option>
                      {categoryOptions
                        .filter((c) => c.parent_id === p.id)
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                    </optgroup>
                  ))}
              </Select>
            </Field>
            <div className="hidden lg:block" />
            <Field label="Desde" htmlFor="f-from">
              <Input id="f-from" type="date" value={filters.from} max={filters.to || undefined} onChange={(e) => update("from", e.target.value)} />
            </Field>
            <Field label="Hasta" htmlFor="f-to">
              <Input id="f-to" type="date" value={filters.to} min={filters.from || undefined} onChange={(e) => update("to", e.target.value)} />
            </Field>
            <Field label="Monto mínimo" htmlFor="f-min">
              <Input id="f-min" type="number" min="0" step="0.01" inputMode="decimal" value={filters.minAmount} onChange={(e) => update("minAmount", e.target.value)} />
            </Field>
            <Field label="Monto máximo" htmlFor="f-max">
              <Input id="f-max" type="number" min="0" step="0.01" inputMode="decimal" value={filters.maxAmount} onChange={(e) => update("maxAmount", e.target.value)} />
            </Field>
          </div>
        )}

        {hasFilters && (
          <button
            type="button"
            onClick={() => {
              setFilters(EMPTY_FILTERS);
              setSearchInput("");
              setPage(0);
            }}
            className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
          >
            <X className="h-4 w-4" aria-hidden /> Limpiar filtros
          </button>
        )}
      </section>

      {isLoading ? (
        <div className="space-y-3">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-20 rounded-3xl" />
          ))}
        </div>
      ) : isError ? (
        <section role="alert" className="glass p-8 text-center text-destructive">
          No se pudieron cargar las transacciones. Recarga la página.
        </section>
      ) : rows.length === 0 ? (
        <section className="glass flex flex-col items-center gap-3 px-6 py-14 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/15 text-primary">
            <ArrowLeftRight className="h-8 w-8" aria-hidden />
          </span>
          <h2 className="text-xl font-semibold">{hasFilters ? "Sin resultados" : "Aún no hay transacciones"}</h2>
          <p className="max-w-sm text-muted-foreground">
            {hasFilters ? "Prueba con otros filtros o limpia la búsqueda." : "Registra tu primer ingreso o egreso con el botón +."}
          </p>
        </section>
      ) : (
        <div className={cn("space-y-5 transition-opacity", isFetching && "opacity-70")}>
          {grouped.map((g) => (
            <section key={g.date} aria-label={formatDate(g.date, "d 'de' MMMM yyyy")}>
              <h2 className="mb-2 px-1 text-sm font-semibold capitalize text-muted-foreground">{formatDate(g.date, "EEEE d 'de' MMMM")}</h2>
              <ul className="space-y-2">
                {g.items.map((t) => (
                  <TransactionRow key={t.id} t={t} accounts={accounts} categories={categories} onDelete={() => setToDelete(t)} />
                ))}
              </ul>
            </section>
          ))}

          <nav className="flex items-center justify-between pt-2" aria-label="Paginación">
            <Button variant="outline" size="sm" onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page === 0}>
              <ChevronLeft className="h-4 w-4" aria-hidden /> Anterior
            </Button>
            <p className="text-sm text-muted-foreground" aria-live="polite">
              Página {page + 1} de {pageCount} · {total} resultado{total === 1 ? "" : "s"}
            </p>
            <Button variant="outline" size="sm" onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))} disabled={page >= pageCount - 1}>
              Siguiente <ChevronRight className="h-4 w-4" aria-hidden />
            </Button>
          </nav>
        </div>
      )}

      <ConfirmDialog
        open={toDelete !== null}
        onClose={() => setToDelete(null)}
        onConfirm={confirmDelete}
        loading={pending}
        title="¿Eliminar transacción?"
        description="Se revertirá su efecto en el saldo de las cuentas y se borrará el recibo adjunto. No se puede deshacer."
      />
    </div>
  );
}

export function TransactionRow({
  t,
  accounts,
  categories,
  onDelete,
  readOnly = false,
}: {
  t: Transaction;
  accounts: Account[];
  categories: Category[];
  onDelete?: () => void;
  readOnly?: boolean;
}) {
  const account = accounts.find((a) => a.id === t.account_id);
  const toAccount = accounts.find((a) => a.id === t.to_account_id);
  const category = categories.find((c) => c.id === t.category_id);
  const sub = categories.find((c) => c.id === t.subcategory_id);
  const visual = sub ?? category;

  const isTransfer = t.type === "transfer";
  const title = t.note || (isTransfer ? "Transferencia" : (sub?.name ?? category?.name ?? "Sin categoría"));
  const subtitle = isTransfer
    ? `${account?.name ?? "—"} → ${toAccount?.name ?? "—"}`
    : [account?.name, category && (sub ? `${category.name} › ${sub.name}` : category.name)].filter(Boolean).join(" · ");

  const sign = t.type === "income" ? "+" : t.type === "expense" ? "−" : "";
  const amountClass = t.type === "income" ? "text-income" : t.type === "expense" ? "text-expense" : "text-neutral";

  return (
    <li className="glass flex items-center gap-3 p-3 sm:p-4">
      <IconBadge icon={isTransfer ? "repeat" : (visual?.icon ?? "tag")} color={isTransfer ? "#6366f1" : (visual?.color ?? "#64748b")} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{title}</p>
        <p className="truncate text-xs text-muted-foreground">{subtitle}</p>
        {(t.tags.length > 0 || t.receipt_path) && (
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {t.tags.map((tag) => (
              <span key={tag} className="rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-medium text-primary">
                {tag}
              </span>
            ))}
            {t.receipt_path && <ReceiptLink path={t.receipt_path} className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline" />}
          </div>
        )}
      </div>
      <div className="text-right">
        <p className={cn("font-bold tabular-nums", amountClass)}>
          {sign}
          {formatCurrency(t.amount, t.currency)}
        </p>
        {isTransfer && t.to_amount !== null && toAccount && toAccount.currency !== t.currency && (
          <p className="text-xs text-muted-foreground">→ {formatCurrency(t.to_amount, toAccount.currency)}</p>
        )}
      </div>
      {!readOnly && (
      <div className="flex shrink-0">
        <Link
          href={`/transacciones/${t.id}`}
          aria-label={`Editar ${title}`}
          className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-foreground/10"
        >
          <Pencil className="h-4 w-4" aria-hidden />
        </Link>
        <button
          type="button"
          onClick={onDelete}
          aria-label={`Eliminar ${title}`}
          className="flex h-9 w-9 items-center justify-center rounded-lg text-destructive hover:bg-destructive/10"
        >
          <Trash2 className="h-4 w-4" aria-hidden />
        </button>
      </div>
      )}
    </li>
  );
}
