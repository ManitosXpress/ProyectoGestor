import { TrendingUp } from "lucide-react";
import { cn } from "@/lib/utils";

export function Logo({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 via-blue-500 to-teal-400 text-white shadow-lg shadow-violet-500/30">
        <TrendingUp className="h-5 w-5" aria-hidden />
      </span>
      <span className="text-xl font-extrabold tracking-tight">FinFlow</span>
    </div>
  );
}
