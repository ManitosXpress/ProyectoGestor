"use client";

import { CheckCircle2, History, Pause, Pencil, Play, Plus, Target, Trash2 } from "lucide-react";
import { useState } from "react";
import { deleteGoalAction, setGoalPausedAction } from "@/app/(app)/metas/actions";
import { ContributionDialog, GoalFormDialog, HistoryDialog } from "@/components/features/goals/goal-dialogs";
import { Reveal } from "@/components/glass/reveal";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { IconBadge } from "@/components/ui/pickers";
import { Skeleton } from "@/components/ui/skeleton";
import { planKeys, useGoals, useProfile } from "@/hooks/queries";
import { useRunAction } from "@/hooks/use-action";
import { formatCurrency, formatDate } from "@/lib/format";
import { projectGoal } from "@/lib/goals";
import { cn } from "@/lib/utils";
import type { Goal } from "@/types/db";

export function GoalsView() {
  const profile = useProfile();
  const { data, isLoading } = useGoals();
  const { run, pending } = useRunAction([planKeys.goals, planKeys.goalContributions]);
  const [form, setForm] = useState<{ goal: Goal | null } | null>(null);
  const [contributing, setContributing] = useState<Goal | null>(null);
  const [history, setHistory] = useState<Goal | null>(null);
  const [toDelete, setToDelete] = useState<Goal | null>(null);

  const goals = data ?? [];
  const base = profile.data?.base_currency ?? "BOB";

  return (
    <div className="space-y-6">
      <Reveal className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Metas de ahorro</h1>
          <p className="text-muted-foreground">Ponle fecha y monto a tus objetivos y mira tu avance.</p>
        </div>
        <Button onClick={() => setForm({ goal: null })}>
          <Plus className="h-4 w-4" aria-hidden /> Nueva meta
        </Button>
      </Reveal>

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[0, 1].map((i) => (
            <Skeleton key={i} className="h-60 rounded-3xl" />
          ))}
        </div>
      ) : goals.length === 0 ? (
        <section className="glass flex flex-col items-center gap-3 px-6 py-14 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/15 text-primary">
            <Target className="h-8 w-8" aria-hidden />
          </span>
          <h2 className="text-xl font-semibold">Aún no tienes metas</h2>
          <p className="max-w-sm text-muted-foreground">Crea una meta, por ejemplo un fondo de emergencia o un viaje, y registra tus aportes.</p>
        </section>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {goals.map((g) => {
            const pct = (g.current_amount / g.target_amount) * 100;
            const proj = projectGoal(g.target_amount, g.current_amount, g.deadline);
            const completed = g.status === "completed";
            const paused = g.status === "paused";
            return (
              <li key={g.id} className={cn("glass space-y-4 p-5", paused && "opacity-70")}>
                <div className="flex items-center gap-3">
                  <IconBadge icon={g.icon} color={g.color} />
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-semibold">{g.name}</h2>
                    <p className="text-xs text-muted-foreground">
                      {completed ? "¡Meta cumplida!" : paused ? "En pausa" : g.deadline ? `Hasta el ${formatDate(g.deadline)}` : "Sin fecha límite"}
                      {" · "}
                      {g.currency}
                    </p>
                  </div>
                  {completed && <CheckCircle2 className="h-6 w-6 text-income" aria-label="Completada" />}
                </div>

                <div>
                  <div className="flex items-end justify-between gap-2">
                    <p className="text-2xl font-bold tabular-nums">{formatCurrency(g.current_amount, g.currency)}</p>
                    <p className="text-sm text-muted-foreground">de {formatCurrency(g.target_amount, g.currency)}</p>
                  </div>
                  <div
                    role="progressbar"
                    aria-label={`Progreso de ${g.name}`}
                    aria-valuenow={Math.round(Math.max(0, Math.min(100, pct)))}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className="mt-2 h-4 overflow-hidden rounded-full bg-foreground/10"
                  >
                    <div className="h-full rounded-full transition-all duration-700" style={{ width: `${Math.max(0, Math.min(100, pct))}%`, backgroundColor: g.color }} />
                  </div>
                  <p className="mt-1 text-right text-xs font-semibold text-muted-foreground">{Math.round(pct)}%</p>
                </div>

                {!completed && (
                  <div className="rounded-2xl bg-foreground/5 px-3 py-2 text-sm">
                    {proj.overdue ? (
                      <p className="text-expense">La fecha límite ya pasó. Te faltan {formatCurrency(proj.remaining, g.currency)}.</p>
                    ) : proj.monthlySuggestion !== null ? (
                      <p>
                        Aporta <strong>{formatCurrency(proj.monthlySuggestion, g.currency)}</strong> al mes durante {proj.monthsLeft}{" "}
                        {proj.monthsLeft === 1 ? "mes" : "meses"} para llegar a tiempo.
                      </p>
                    ) : (
                      <p className="text-muted-foreground">Te faltan {formatCurrency(proj.remaining, g.currency)}. Define una fecha límite para ver el aporte sugerido.</p>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap gap-1 border-t border-border/60 pt-3">
                  <Button size="sm" onClick={() => setContributing(g)} disabled={paused}>
                    <Plus className="h-4 w-4" aria-hidden /> Aportar
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setHistory(g)}>
                    <History className="h-4 w-4" aria-hidden /> Historial
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setForm({ goal: g })}>
                    <Pencil className="h-4 w-4" aria-hidden /> Editar
                  </Button>
                  {!completed && (
                    <Button variant="ghost" size="sm" disabled={pending} onClick={() => run(() => setGoalPausedAction(g.id, !paused))}>
                      {paused ? <Play className="h-4 w-4" aria-hidden /> : <Pause className="h-4 w-4" aria-hidden />}
                      {paused ? "Reanudar" : "Pausar"}
                    </Button>
                  )}
                  <Button variant="ghost" size="sm" className="ml-auto text-destructive" onClick={() => setToDelete(g)} aria-label={`Eliminar ${g.name}`}>
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <GoalFormDialog state={form} onClose={() => setForm(null)} baseCurrency={base} />
      <ContributionDialog goal={contributing} onClose={() => setContributing(null)} />
      <HistoryDialog goal={history} onClose={() => setHistory(null)} />
      <ConfirmDialog
        open={toDelete !== null}
        onClose={() => setToDelete(null)}
        onConfirm={() => toDelete && run(() => deleteGoalAction(toDelete.id), { onSuccess: () => setToDelete(null) })}
        loading={pending}
        title="¿Eliminar meta?"
        description={`Se eliminará "${toDelete?.name ?? ""}" con todos sus aportes. No se puede deshacer.`}
      />
    </div>
  );
}
