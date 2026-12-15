import { Lightbulb, TrendingDown, TrendingUp, TriangleAlert } from "lucide-react";
import { ChartCard } from "@/components/features/dashboard/chart-parts";
import type { Insight, InsightTone } from "@/lib/insights";
import { cn } from "@/lib/utils";

const TONE: Record<InsightTone, { icon: typeof Lightbulb; box: string }> = {
  good: { icon: TrendingUp, box: "bg-income/15 text-income" },
  warn: { icon: TriangleAlert, box: "bg-expense/15 text-expense" },
  info: { icon: Lightbulb, box: "bg-neutral/15 text-neutral" },
};

export function InsightsCard({ insights }: { insights: Insight[] }) {
  return (
    <ChartCard title="Insights" subtitle="Lo que dicen tus números este mes">
      {insights.length === 0 ? (
        <div className="flex h-56 flex-col items-center justify-center gap-2 text-center text-sm text-muted-foreground">
          <TrendingDown className="h-8 w-8" aria-hidden />
          Registra más movimientos y te mostraremos tendencias y alertas útiles.
        </div>
      ) : (
        <ul className="space-y-3">
          {insights.map((i) => {
            const { icon: Icon, box } = TONE[i.tone];
            return (
              <li key={i.id} className="flex items-start gap-3">
                <span className={cn("mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl", box)}>
                  <Icon className="h-5 w-5" aria-hidden />
                </span>
                <p className="text-sm leading-relaxed">{i.text}</p>
              </li>
            );
          })}
        </ul>
      )}
    </ChartCard>
  );
}
