"use server";

import type { ActionResult } from "@/lib/action-result";
import { NOT_AUTHENTICATED, dbErrorMessage, getAuthContext } from "@/lib/supabase/actions-helpers";
import { budgetsSchema, type BudgetItemInput } from "@/lib/validators/finance";

/** Crea o actualiza presupuestos del mes (uno por categoría). Sirve para edición individual y plantillas. */
export async function saveBudgetsAction(input: { month: string; items: BudgetItemInput[] }): Promise<ActionResult> {
  const parsed = budgetsSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
  const { supabase, user } = await getAuthContext();
  if (!user) return { error: NOT_AUTHENTICATED };

  const rows = parsed.data.items.map((i) => ({
    user_id: user.id,
    category_id: i.categoryId,
    month: parsed.data.month,
    amount: i.amount,
    bucket: i.bucket,
    rollover: i.rollover,
  }));
  const { error } = await supabase.from("budgets").upsert(rows, { onConflict: "user_id,category_id,month" });
  if (error) return { error: dbErrorMessage(error) };
  return { message: rows.length === 1 ? "Presupuesto guardado" : `${rows.length} presupuestos guardados` };
}

export async function deleteBudgetAction(id: string): Promise<ActionResult> {
  const { supabase, user } = await getAuthContext();
  if (!user) return { error: NOT_AUTHENTICATED };
  const { error } = await supabase.from("budgets").delete().eq("id", id);
  if (error) return { error: dbErrorMessage(error) };
  return { message: "Presupuesto eliminado" };
}

/** Copia los presupuestos de un mes a otro sin pisar los que ya existan. */
export async function copyBudgetsAction(fromMonth: string, toMonth: string): Promise<ActionResult> {
  const re = /^\d{4}-\d{2}-01$/;
  if (!re.test(fromMonth) || !re.test(toMonth)) return { error: "Mes inválido" };
  const { supabase, user } = await getAuthContext();
  if (!user) return { error: NOT_AUTHENTICATED };

  const { data, error } = await supabase.from("budgets").select("category_id, amount, bucket, rollover").eq("month", fromMonth);
  if (error) return { error: dbErrorMessage(error) };
  const source = (data ?? []) as { category_id: string; amount: number; bucket: string | null; rollover: boolean }[];
  if (source.length === 0) return { error: "El mes anterior no tiene presupuestos." };

  const rows = source.map((b) => ({ user_id: user.id, category_id: b.category_id, month: toMonth, amount: b.amount, bucket: b.bucket, rollover: b.rollover }));
  const { error: insertError } = await supabase.from("budgets").upsert(rows, { onConflict: "user_id,category_id,month", ignoreDuplicates: true });
  if (insertError) return { error: dbErrorMessage(insertError) };
  return { message: "Presupuestos copiados" };
}
