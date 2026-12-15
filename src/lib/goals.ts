import { differenceInCalendarDays, parseISO } from "date-fns";

export interface GoalProjection {
  remaining: number;
  daysLeft: number | null;
  monthsLeft: number | null;
  /** Aporte mensual sugerido para llegar a la fecha límite. */
  monthlySuggestion: number | null;
  overdue: boolean;
}

export function projectGoal(target: number, current: number, deadline: string | null, today = new Date()): GoalProjection {
  const remaining = Math.max(0, target - current);
  if (!deadline) return { remaining, daysLeft: null, monthsLeft: null, monthlySuggestion: null, overdue: false };
  const daysLeft = differenceInCalendarDays(parseISO(deadline), today);
  const overdue = daysLeft < 0 && remaining > 0;
  const monthsLeft = Math.max(1, Math.ceil(daysLeft / 30.44));
  return {
    remaining,
    daysLeft,
    monthsLeft: daysLeft < 0 ? 0 : monthsLeft,
    monthlySuggestion: remaining > 0 && daysLeft >= 0 ? Math.ceil((remaining / monthsLeft) * 100) / 100 : null,
    overdue,
  };
}
