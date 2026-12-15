"use server";

import type { ActionResult } from "@/lib/action-result";
import { NOT_AUTHENTICATED, dbErrorMessage, getAuthContext } from "@/lib/supabase/actions-helpers";
import { contributionSchema, goalSchema, type ContributionInput, type GoalInput } from "@/lib/validators/finance";

/** La moneda de una meta no cambia tras crearla (sus aportes están en esa moneda). */
export async function saveGoalAction(input: GoalInput, editingId?: string): Promise<ActionResult> {
  const parsed = goalSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
  const { supabase, user } = await getAuthContext();
  if (!user) return { error: NOT_AUTHENTICATED };

  const v = parsed.data;
  const common = {
    name: v.name,
    target_amount: v.targetAmount,
    deadline: v.deadline,
    icon: v.icon,
    color: v.color,
    note: v.note && v.note.length > 0 ? v.note : null,
  };

  if (editingId) {
    const { error } = await supabase.from("goals").update(common).eq("id", editingId);
    if (error) return { error: dbErrorMessage(error) };
    return { message: "Meta actualizada" };
  }
  const { error } = await supabase.from("goals").insert({ ...common, user_id: user.id, currency: v.currency });
  if (error) return { error: dbErrorMessage(error) };
  return { message: "Meta creada" };
}

export async function setGoalPausedAction(id: string, paused: boolean): Promise<ActionResult> {
  const { supabase, user } = await getAuthContext();
  if (!user) return { error: NOT_AUTHENTICATED };
  // Al reactivar, el trigger recalcula si está activa o completada.
  const { error } = await supabase.from("goals").update({ status: paused ? "paused" : "active" }).eq("id", id);
  if (error) return { error: dbErrorMessage(error) };
  return { message: paused ? "Meta pausada" : "Meta reactivada" };
}

export async function deleteGoalAction(id: string): Promise<ActionResult> {
  const { supabase, user } = await getAuthContext();
  if (!user) return { error: NOT_AUTHENTICATED };
  const { error } = await supabase.from("goals").delete().eq("id", id);
  if (error) return { error: dbErrorMessage(error) };
  return { message: "Meta eliminada" };
}

/** Monto negativo = retiro. El progreso de la meta lo recalcula un trigger. */
export async function addContributionAction(input: ContributionInput): Promise<ActionResult> {
  const parsed = contributionSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
  const { supabase, user } = await getAuthContext();
  if (!user) return { error: NOT_AUTHENTICATED };

  const v = parsed.data;
  const { error } = await supabase.from("goal_contributions").insert({
    user_id: user.id,
    goal_id: v.goalId,
    amount: v.amount,
    contributed_on: v.contributedOn,
    note: v.note && v.note.length > 0 ? v.note : null,
  });
  if (error) return { error: dbErrorMessage(error) };
  return { message: v.amount > 0 ? "Aporte registrado" : "Retiro registrado" };
}

export async function deleteContributionAction(id: string): Promise<ActionResult> {
  const { supabase, user } = await getAuthContext();
  if (!user) return { error: NOT_AUTHENTICATED };
  const { error } = await supabase.from("goal_contributions").delete().eq("id", id);
  if (error) return { error: dbErrorMessage(error) };
  return { message: "Movimiento eliminado" };
}
