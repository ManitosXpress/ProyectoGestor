"use server";

import type { ActionResult } from "@/lib/action-result";
import { NOT_AUTHENTICATED, dbErrorMessage, getAuthContext } from "@/lib/supabase/actions-helpers";
import { categorySchema, type CategoryInput } from "@/lib/validators/finance";

export async function createCategoryAction(input: CategoryInput): Promise<ActionResult> {
  const parsed = categorySchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
  const { supabase, user } = await getAuthContext();
  if (!user) return { error: NOT_AUTHENTICATED };

  const v = parsed.data;
  const { error } = await supabase.from("categories").insert({
    user_id: user.id,
    parent_id: v.parentId,
    name: v.name,
    kind: v.kind,
    icon: v.icon,
    color: v.color,
  });
  if (error) return { error: error.code === "23505" ? "Ya existe una categoría con ese nombre." : dbErrorMessage(error) };
  return { message: v.parentId ? "Subcategoría creada" : "Categoría creada" };
}

/** Tipo y categoría padre no se editan (las transacciones existentes dependen de ellos). */
export async function updateCategoryAction(id: string, input: CategoryInput): Promise<ActionResult> {
  const parsed = categorySchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
  const { supabase, user } = await getAuthContext();
  if (!user) return { error: NOT_AUTHENTICATED };

  const v = parsed.data;
  const { error } = await supabase.from("categories").update({ name: v.name, icon: v.icon, color: v.color }).eq("id", id);
  if (error) return { error: error.code === "23505" ? "Ya existe una categoría con ese nombre." : dbErrorMessage(error) };
  return { message: "Categoría actualizada" };
}

export async function setCategoryArchivedAction(id: string, archived: boolean): Promise<ActionResult> {
  const { supabase, user } = await getAuthContext();
  if (!user) return { error: NOT_AUTHENTICATED };
  const { error } = await supabase.from("categories").update({ is_archived: archived }).eq("id", id);
  if (error) return { error: dbErrorMessage(error) };
  return { message: archived ? "Categoría archivada" : "Categoría restaurada" };
}

/** Las transacciones asociadas quedan "sin categoría" (FK ON DELETE SET NULL). Borrar una categoría borra sus subcategorías. */
export async function deleteCategoryAction(id: string): Promise<ActionResult> {
  const { supabase, user } = await getAuthContext();
  if (!user) return { error: NOT_AUTHENTICATED };
  const { error } = await supabase.from("categories").delete().eq("id", id);
  if (error) return { error: dbErrorMessage(error) };
  return { message: "Categoría eliminada" };
}

export async function restoreDefaultCategoriesAction(): Promise<ActionResult> {
  const { supabase, user } = await getAuthContext();
  if (!user) return { error: NOT_AUTHENTICATED };
  const { error } = await supabase.rpc("restore_default_categories");
  if (error) return { error: dbErrorMessage(error) };
  return { message: "Categorías predeterminadas restauradas" };
}
