import { cn } from "@/lib/utils";

interface ProgressBarProps {
  value: number; // porcentaje 0..∞ (se limita visualmente a 100)
  label: string;
  tone?: "auto" | "income" | "neutral";
  className?: string;
}

/** Barra de progreso accesible. `auto`: verde < 80%, ámbar 80–99%, rojo ≥ 100% (para presupuestos). */
export function ProgressBar({ value, label, tone = "neutral", className }: ProgressBarProps) {
  const clamped = Math.max(0, Math.min(100, value));
  const color =
    tone === "auto"
      ? value >= 100
        ? "bg-expense"
        : value >= 80
          ? "bg-amber-500"
          : "bg-income"
      : tone === "income"
        ? "bg-income"
        : "bg-neutral";
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cn("h-3 w-full overflow-hidden rounded-full bg-foreground/10", className)}
    >
      <div className={cn("h-full rounded-full transition-all duration-500", color)} style={{ width: `${clamped}%` }} />
    </div>
  );
}
