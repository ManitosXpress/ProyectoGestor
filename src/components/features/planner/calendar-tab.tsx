"use client";

import { addDays, endOfMonth, format, getDay, getDaysInMonth, isSameDay, parseISO, startOfMonth } from "date-fns";
import { es } from "date-fns/locale";
import { ArrowDownLeft, ArrowUpRight, Flag } from "lucide-react";
import { useMemo, useState } from "react";
import type { PlannerData } from "@/components/features/planner/use-planner-data";
import { TransactionRow } from "@/components/features/transactions/transactions-view";
import { MonthSwitcher } from "@/components/ui/month-switcher";
import { Skeleton } from "@/components/ui/skeleton";
import { useAccounts, useTransactionsRange } from "@/hooks/queries";
import { formatCurrency, formatDate } from "@/lib/format";
import { scheduledEvents, type ScheduledEvent } from "@/lib/planner";
import { cn } from "@/lib/utils";

const iso = (d: Date) => format(d, "yyyy-MM-dd");
const DOT = { in: "bg-income", out: "bg-expense", info: "bg-neutral" } as const;
const WEEKDAYS = ["D", "L", "M", "X", "J", "V", "S"]; // índice = getDay()

export function CalendarTab({ data }: { data: PlannerData }) {
  const today = useMemo(() => new Date(), []);
  const [month, setMonth] = useState(() => format(startOfMonth(new Date()), "yyyy-MM-01"));
  const [selected, setSelected] = useState<string>(() => iso(new Date()));
  const accounts = useAccounts().data ?? [];

  const monthStart = parseISO(month);
  const monthEnd = endOfMonth(monthStart);
  const { ctx } = data;
  const base = ctx.base;

  const events = useMemo(() => scheduledEvents(monthStart, monthEnd, ctx), [monthStart, monthEnd, ctx]);
  const actual = useTransactionsRange(iso(monthStart), iso(monthEnd));

  const byDay = useMemo(() => {
    const map = new Map<string, ScheduledEvent[]>();
    for (const e of events) map.set(e.date, [...(map.get(e.date) ?? []), e]);
    return map;
  }, [events]);
  const actualByDay = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of actual.data ?? []) map.set(t.occurred_on, (map.get(t.occurred_on) ?? 0) + 1);
    return map;
  }, [actual.data]);

  const totals = useMemo(() => {
    const sum = (flow: ScheduledEvent["flow"]) => events.filter((e) => e.flow === flow).reduce((s, e) => s + e.amount, 0);
    return { in: sum("in"), out: sum("out") };
  }, [events]);

  // Cuadrícula: celdas vacías al inicio según el primer día de la semana configurado.
  const first = data.weekStartsOn;
  const lead = (getDay(monthStart) - first + 7) % 7;
  const cells: (Date | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: getDaysInMonth(monthStart) }, (_, i) => addDays(monthStart, i)),
  ];
  const weekdayLabels = Array.from({ length: 7 }, (_, i) => WEEKDAYS[(first + i) % 7]);

  const selectedDate = parseISO(selected);
  const selectedEvents = byDay.get(selected) ?? [];
  const selectedTx = (actual.data ?? []).filter((t) => t.occurred_on === selected);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <MonthSwitcher
          month={month}
          onChange={(m) => {
            setMonth(m);
            setSelected(m);
          }}
        />
        <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
          <div className="flex items-center gap-2">
            <dt className="text-muted-foreground">Cobros programados</dt>
            <dd className="font-bold tabular-nums text-income">{formatCurrency(totals.in, base)}</dd>
          </div>
          <div className="flex items-center gap-2">
            <dt className="text-muted-foreground">Pagos programados</dt>
            <dd className="font-bold tabular-nums text-expense">{formatCurrency(totals.out, base)}</dd>
          </div>
        </dl>
      </div>

      {data.loading ? (
        <Skeleton className="h-96 rounded-3xl" />
      ) : (
        <section className="glass p-3 sm:p-5" aria-label={`Calendario de ${format(monthStart, "MMMM yyyy", { locale: es })}`}>
          <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-muted-foreground" aria-hidden>
            {weekdayLabels.map((d, i) => (
              <div key={i} className="py-1">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {cells.map((date, i) => {
              if (!date) return <div key={`b${i}`} />;
              const key = iso(date);
              const dayEvents = byDay.get(key) ?? [];
              const txCount = actualByDay.get(key) ?? 0;
              const isToday = isSameDay(date, today);
              const isSelected = key === selected;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelected(key)}
                  aria-pressed={isSelected}
                  aria-label={`${format(date, "d 'de' MMMM", { locale: es })}: ${dayEvents.length} programados, ${txCount} transacciones`}
                  className={cn(
                    "flex aspect-square min-h-[3rem] flex-col items-center justify-between rounded-xl border p-1 text-sm transition-colors sm:min-h-[4.5rem] sm:p-1.5",
                    isSelected ? "border-primary bg-primary/15" : "border-transparent hover:bg-foreground/10",
                    isToday && !isSelected && "border-primary/50",
                  )}
                >
                  <span className={cn("font-semibold", isToday && "text-primary")}>{date.getDate()}</span>
                  <span className="flex min-h-[0.5rem] flex-wrap items-center justify-center gap-0.5">
                    {dayEvents.slice(0, 3).map((e) => (
                      <span key={e.id} className={cn("h-2 w-2 rounded-full", DOT[e.flow])} aria-hidden />
                    ))}
                    {dayEvents.length > 3 && <span className="text-[10px] text-muted-foreground">+{dayEvents.length - 3}</span>}
                    {txCount > 0 && <span className="h-2 w-2 rounded-sm bg-muted-foreground/60" aria-hidden />}
                  </span>
                </button>
              );
            })}
          </div>
          <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label="Leyenda">
            <li className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-income" /> Cobro</li>
            <li className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-expense" /> Pago</li>
            <li className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-neutral" /> Meta</li>
            <li className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-muted-foreground/60" /> Transacciones registradas</li>
          </ul>
        </section>
      )}

      <section className="glass space-y-4 p-5" aria-live="polite" aria-label="Detalle del día">
        <h2 className="text-lg font-semibold capitalize">{formatDate(selectedDate, "EEEE d 'de' MMMM")}</h2>
        {selectedEvents.length === 0 && selectedTx.length === 0 && <p className="text-sm text-muted-foreground">Sin movimientos ni eventos este día.</p>}

        {selectedEvents.length > 0 && (
          <div>
            <h3 className="mb-2 text-sm font-semibold text-muted-foreground">Programado</h3>
            <ul className="space-y-2">
              {selectedEvents.map((e) => {
                const Icon = e.flow === "in" ? ArrowDownLeft : e.flow === "out" ? ArrowUpRight : Flag;
                return (
                  <li key={e.id} className="flex items-center gap-3 rounded-2xl bg-foreground/5 p-3">
                    <span className={cn("flex h-9 w-9 items-center justify-center rounded-xl", e.flow === "in" ? "bg-income/15 text-income" : e.flow === "out" ? "bg-expense/15 text-expense" : "bg-neutral/15 text-neutral")}>
                      <Icon className="h-5 w-5" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1 truncate font-medium">{e.title}</span>
                    <span className={cn("font-bold tabular-nums", e.flow === "in" ? "text-income" : e.flow === "out" ? "text-expense" : "text-muted-foreground")}>
                      {e.flow === "in" ? "+" : e.flow === "out" ? "−" : ""}
                      {formatCurrency(e.amount, base)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {selectedTx.length > 0 && (
          <div>
            <h3 className="mb-2 text-sm font-semibold text-muted-foreground">Registrado</h3>
            <ul className="space-y-2">
              {selectedTx.map((t) => (
                <TransactionRow key={t.id} t={t} accounts={accounts} categories={data.categories} readOnly />
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
