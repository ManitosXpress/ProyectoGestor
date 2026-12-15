"use client";

import { formatCurrency } from "@/lib/format";

export const AXIS_TICK = { fill: "hsl(var(--muted-foreground))", fontSize: 12 } as const;

export function compactNumber(value: number): string {
  return new Intl.NumberFormat("es-BO", { notation: "compact", maximumFractionDigits: 1 }).format(value);
}

interface TooltipEntry {
  name?: string | number;
  value?: number | string;
  color?: string;
}

interface ChartTooltipProps {
  active?: boolean;
  payload?: TooltipEntry[];
  label?: string | number;
  currency: string;
}

/** Tooltip glass compartido por los gráficos (Recharts inyecta active/payload/label). */
export function ChartTooltip({ active, payload, label, currency }: ChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="glass-strong min-w-[9rem] px-3 py-2 text-sm !rounded-2xl">
      {label !== undefined && <p className="mb-1 font-semibold capitalize">{label}</p>}
      <ul className="space-y-0.5">
        {payload.map((p, i) => (
          <li key={`${p.name}-${i}`} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: p.color }} aria-hidden />
              {p.name}
            </span>
            <span className="font-semibold tabular-nums">{formatCurrency(Number(p.value ?? 0), currency)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ChartCard({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="glass p-5" aria-label={title}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">{title}</h2>
          {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function ChartEmpty({ message }: { message: string }) {
  return <div className="flex h-56 items-center justify-center text-center text-sm text-muted-foreground">{message}</div>;
}
