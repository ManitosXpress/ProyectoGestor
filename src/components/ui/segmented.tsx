"use client";

import { cn } from "@/lib/utils";

interface SegmentedProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
  label: string;
  className?: string;
}

export function Segmented<T extends string>({ value, onChange, options, label, className }: SegmentedProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn("grid auto-cols-fr grid-flow-col gap-1 rounded-2xl border border-border bg-white/40 p-1 dark:bg-white/5", className)}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={cn(
              "h-10 rounded-xl px-3 text-sm font-semibold transition-colors",
              active ? "bg-primary text-primary-foreground shadow" : "text-foreground/75 hover:bg-foreground/10",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
