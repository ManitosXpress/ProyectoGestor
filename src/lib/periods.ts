import {
  addDays,
  addMonths,
  addQuarters,
  addYears,
  differenceInCalendarDays,
  eachDayOfInterval,
  eachMonthOfInterval,
  eachWeekOfInterval,
  endOfMonth,
  endOfQuarter,
  endOfYear,
  format,
  startOfMonth,
  startOfQuarter,
  startOfYear,
} from "date-fns";
import { es } from "date-fns/locale";

export type PeriodKind = "month" | "quarter" | "year" | "custom";
export type Bucket = "day" | "week" | "month";

export interface DateRange {
  from: Date;
  to: Date;
}

export const iso = (d: Date) => format(d, "yyyy-MM-dd");

export function rangeFor(kind: Exclude<PeriodKind, "custom">, anchor: Date): DateRange {
  if (kind === "month") return { from: startOfMonth(anchor), to: endOfMonth(anchor) };
  if (kind === "quarter") return { from: startOfQuarter(anchor), to: endOfQuarter(anchor) };
  return { from: startOfYear(anchor), to: endOfYear(anchor) };
}

export function shiftAnchor(kind: Exclude<PeriodKind, "custom">, anchor: Date, direction: 1 | -1): Date {
  if (kind === "month") return addMonths(anchor, direction);
  if (kind === "quarter") return addQuarters(anchor, direction);
  return addYears(anchor, direction);
}

/** Período inmediatamente anterior y de igual duración (para comparativas). */
export function previousRange(kind: PeriodKind, range: DateRange): DateRange {
  if (kind === "month") return rangeFor("month", addMonths(range.from, -1));
  if (kind === "quarter") return rangeFor("quarter", addQuarters(range.from, -1));
  if (kind === "year") return rangeFor("year", addYears(range.from, -1));
  const days = differenceInCalendarDays(range.to, range.from) + 1;
  const to = addDays(range.from, -1);
  return { from: addDays(to, -(days - 1)), to };
}

export function bucketFor(range: DateRange): Bucket {
  const days = differenceInCalendarDays(range.to, range.from) + 1;
  if (days <= 62) return "day";
  if (days <= 150) return "week";
  return "month";
}

/** Inicios de cada bucket dentro del rango (para rellenar con ceros los vacíos). */
export function bucketStarts(range: DateRange, bucket: Bucket): Date[] {
  if (bucket === "day") return eachDayOfInterval({ start: range.from, end: range.to });
  if (bucket === "week") return eachWeekOfInterval({ start: range.from, end: range.to }, { weekStartsOn: 1 });
  return eachMonthOfInterval({ start: range.from, end: range.to });
}

export function bucketLabel(date: Date, bucket: Bucket): string {
  if (bucket === "day") return format(date, "d");
  if (bucket === "week") return format(date, "d MMM", { locale: es });
  return format(date, "MMM", { locale: es });
}

export function periodTitle(kind: PeriodKind, range: DateRange): string {
  if (kind === "month") return format(range.from, "MMMM yyyy", { locale: es });
  if (kind === "quarter") return `T${Math.floor(range.from.getMonth() / 3) + 1} ${format(range.from, "yyyy")}`;
  if (kind === "year") return format(range.from, "yyyy");
  return `${format(range.from, "d MMM yyyy", { locale: es })} – ${format(range.to, "d MMM yyyy", { locale: es })}`;
}
