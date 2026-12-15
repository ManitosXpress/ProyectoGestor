"use server";

import { redirect } from "next/navigation";
import type { ActionResult } from "@/lib/action-result";
import { NOT_AUTHENTICATED, dbErrorMessage, getAuthContext } from "@/lib/supabase/actions-helpers";
import { createAdminClient } from "@/lib/supabase/admin";
import { profileSchema, type ProfileInput } from "@/lib/validators/finance";
import { resetSchema, type ResetInput } from "@/lib/validators/auth";
import type { SupabaseClient } from "@supabase/supabase-js";

export async function updateProfileAction(input: ProfileInput): Promise<ActionResult> {
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
  const { supabase, user } = await getAuthContext();
  if (!user) return { error: NOT_AUTHENTICATED };
  const v = parsed.data;

  const { data: current } = await supabase.from("profiles").select("base_currency").eq("id", user.id).maybeSingle();
  const baseChanged = (current as { base_currency: string } | null)?.base_currency !== v.baseCurrency;

  const { error } = await supabase
    .from("profiles")
    .update({ full_name: v.fullName, base_currency: v.baseCurrency, theme: v.theme, week_starts_on: v.weekStartsOn })
    .eq("id", user.id);
  if (error) return { error: dbErrorMessage(error) };

  // Al cambiar la moneda base se recalculan los montos convertidos de todas las transacciones.
  if (baseChanged) {
    const { error: rpcError } = await supabase.rpc("recalculate_base_amounts");
    if (rpcError) return { error: "Se guardó la moneda, pero no se pudieron recalcular los montos. Reintenta guardando de nuevo." };
    return { message: "Perfil guardado y montos recalculados en la nueva moneda base" };
  }
  return { message: "Perfil guardado" };
}

export async function changePasswordAction(input: ResetInput): Promise<ActionResult> {
  const parsed = resetSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
  const { supabase, user } = await getAuthContext();
  if (!user) return { error: NOT_AUTHENTICATED };
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    return { error: error.message.toLowerCase().includes("same") ? "La nueva contraseña debe ser distinta a la actual." : "No se pudo cambiar la contraseña." };
  }
  return { message: "Contraseña actualizada" };
}

/** Borra todos los archivos de recibos del usuario (rutas `{uid}/{transacción}/{archivo}`). */
async function deleteAllReceipts(supabase: SupabaseClient, userId: string): Promise<void> {
  const bucket = supabase.storage.from("receipts");
  const paths: string[] = [];

  const { data: folders } = await bucket.list(userId, { limit: 1000 });
  for (const entry of folders ?? []) {
    if (entry.id) paths.push(`${userId}/${entry.name}`); // archivo suelto
    else {
      const { data: files } = await bucket.list(`${userId}/${entry.name}`, { limit: 1000 });
      for (const f of files ?? []) if (f.id) paths.push(`${userId}/${entry.name}/${f.name}`);
    }
  }
  for (let i = 0; i < paths.length; i += 100) await bucket.remove(paths.slice(i, i + 100));
}

/** Vacía todos los datos financieros y recibos; la cuenta de acceso y el perfil se conservan. */
export async function deleteAllMyDataAction(): Promise<ActionResult> {
  const { supabase, user } = await getAuthContext();
  if (!user) return { error: NOT_AUTHENTICATED };
  await deleteAllReceipts(supabase, user.id);
  const { error } = await supabase.rpc("delete_my_data");
  if (error) return { error: dbErrorMessage(error, "No se pudieron eliminar los datos.") };
  return { message: "Se eliminaron todos tus datos. Tu cuenta quedó como nueva." };
}

/** Elimina la cuenta de acceso: Supabase Auth borra el usuario y la base de datos elimina todo en cascada. */
export async function deleteAccountAction(confirmation: string): Promise<ActionResult> {
  if (confirmation.trim().toUpperCase() !== "ELIMINAR") return { error: "Escribe ELIMINAR para confirmar." };
  const { supabase, user } = await getAuthContext();
  if (!user) return { error: NOT_AUTHENTICATED };

  await deleteAllReceipts(supabase, user.id);
  const { error } = await createAdminClient().auth.admin.deleteUser(user.id);
  if (error) return { error: "No se pudo eliminar la cuenta. Inténtalo de nuevo." };

  await supabase.auth.signOut();
  redirect("/login");
}
