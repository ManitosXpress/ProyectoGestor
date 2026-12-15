import { ChevronDown } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** <select> nativo con estilo glass: mejor UX móvil y accesibilidad gratis. */
export function Select({ className, children, ...props }: ComponentProps<"select">) {
  return (
    <div className="relative">
      <select
        className={cn(
          "h-11 w-full appearance-none rounded-xl border border-input bg-white/50 pl-4 pr-10 text-sm text-foreground shadow-sm transition-colors aria-[invalid=true]:border-destructive dark:bg-white/5 [&>option]:bg-[hsl(var(--background))] [&>option]:text-[hsl(var(--foreground))]",
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
    </div>
  );
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea
      className={cn(
        "min-h-[84px] w-full rounded-xl border border-input bg-white/50 px-4 py-3 text-sm text-foreground shadow-sm placeholder:text-muted-foreground aria-[invalid=true]:border-destructive dark:bg-white/5",
        className,
      )}
      {...props}
    />
  );
}
