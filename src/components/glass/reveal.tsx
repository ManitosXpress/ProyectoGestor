import { cn } from "@/lib/utils";

/**
 * Entrada suave (fade + slide) con CSS puro: no añade JavaScript al cliente ni re-anima con JS en cada
 * cambio de pestaña. Respeta prefers-reduced-motion (regla global en globals.css).
 */
export function Reveal({ children, delay = 0, className }: { children: React.ReactNode; delay?: number; className?: string }) {
  return (
    <div className={cn("animate-fade-up", className)} style={delay ? { animationDelay: `${delay}s` } : undefined}>
      {children}
    </div>
  );
}
