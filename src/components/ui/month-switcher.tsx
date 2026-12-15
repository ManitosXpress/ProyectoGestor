"use client";

import { addMonths, format, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import { ChevronLeft, ChevronRight } from "lucide-react";

/** `month` en formato yyyy-MM-01. */
export function MonthSwitcher({ month, onChange }: { month: string; onChange: (month: string) => void }) {
  const date = parseISO(month);
  const shift = (n: number) => onChange(format(addMonths(date, n), "yyyy-MM-01"));
  const label = format(date, "MMMM yyyy", { locale: es });
  return (
    <div className="inline-flex items-center gap-1 rounded-2xl border border-border bg-white/40 p-1 dark:bg-white/5">
      <button type="button" onClick={() => shift(-1)} aria-label="Mes anterior" className="flex h-9 w-9 items-center justify-center rounded-xl hover:bg-foreground/10">
        <ChevronLeft className="h-5 w-5" aria-hidden />
      </button>
      <span className="min-w-[8.5rem] text-center text-sm font-semibold capitalize" aria-live="polite">
        {label}
      </span>
      <button type="button" onClick={() => shift(1)} aria-label="Mes siguiente" className="flex h-9 w-9 items-center justify-center rounded-xl hover:bg-foreground/10">
        <ChevronRight className="h-5 w-5" aria-hidden />
      </button>
    </div>
  );
}
