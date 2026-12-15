"use server";

import { format } from "date-fns";
import type { ActionResult } from "@/lib/action-result";
import { NOT_AUTHENTICATED, dbErrorMessage, getAuthContext } from "@/lib/supabase/actions-helpers";
import {
  accountSchema,
  exchangeRateSchema,
  type AccountInput,
  type ExchangeRateInput,
} from "@/lib/validators/finance";

export async function createAccountAction(input: AccountInput): Promise<ActionResult> {
  const parsed = accountSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
  const { supabase, user } = await getAuthContext();
  if (!user) return { error: NOT_AUTHENTICATED };

  const v = parsed.data;
  const { error } = await supabase.from("accounts").insert({
    user_id: user.id,
    name: v.name,
    type: v.type,
    currency: v.currency,
    initial_balance: v.initialBalance,
    color: v.color,
    icon: v.icon,
    include_in_total: v.includeInTotal,
  });
  if (error) return { error: error.code === "23505" ? "Ya tienes una cuenta con ese nombre." : dbErrorMessage(error) };
  return { message: "Cuenta creada" };
}

/** La moneda no se puede cambiar una vez creada la cuenta (los movimientos dependen de ella). */
export async function updateAccountAction(id: string, input: AccountInput): Promise<ActionResult> {
  const parsed = accountSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
  const { supabase, user } = await getAuthContext();
  if (!user) return { error: NOT_AUTHENTICATED };

  const v = parsed.data;
  const { error } = await supabase
    .from("accounts")
    .update({
      name: v.name,
      type: v.type,
      initial_balance: v.initialBalance,
      color: v.color,
      icon: v.icon,
      include_in_total: v.includeInTotal,
    })
    .eq("id", id);
  if (error) return { error: error.code === "23505" ? "Ya tienes una cuenta con ese nombre." : dbErrorMessage(error) };
  return { message: "Cuenta actualizada" };
}

export async function setAccountArchivedAction(id: string, archived: boolean): Promise<ActionResult> {
  const { supabase, user } = await getAuthContext();
  if (!user) return { error: NOT_AUTHENTICATED };
  const { error } = await supabase.from("accounts").update({ is_archived: archived }).eq("id", id);
  if (error) return { error: dbErrorMessage(error) };
  return { message: archived ? "Cuenta archivada" : "Cuenta restaurada" };
}

export async function deleteAccountAction(id: string): Promise<ActionResult> {
  const { supabase, user } = await getAuthContext();
  if (!user) return { error: NOT_AUTHENTICATED };
  const { error } = await supabase.from("accounts").delete().eq("id", id);
  if (error) {
    return {
      error:
        error.code === "23503"
          ? "Esta cuenta tiene transacciones. Archívala en lugar de eliminarla."
          : dbErrorMessage(error),
    };
  }
  return { message: "Cuenta eliminada" };
}

/** Guarda el tipo de cambio vigente hoy y recalcula los montos en moneda base. */
export async function saveExchangeRateAction(input: ExchangeRateInput): Promise<ActionResult> {
  const parsed = exchangeRateSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
  if (parsed.data.from === parsed.data.to) return { error: "Las monedas deben ser distintas." };
  const { supabase, user } = await getAuthContext();
  if (!user) return { error: NOT_AUTHENTICATED };

  const { error } = await supabase.from("exchange_rates").upsert(
    {
      user_id: user.id,
      from_currency: parsed.data.from,
      to_currency: parsed.data.to,
      rate: parsed.data.rate,
      effective_on: format(new Date(), "yyyy-MM-dd"),
    },
    { onConflict: "user_id,from_currency,to_currency,effective_on" },
  );
  if (error) return { error: dbErrorMessage(error) };

  const { error: rpcError } = await supabase.rpc("recalculate_base_amounts");
  if (rpcError) return { error: "Se guardó la tasa, pero no se pudieron recalcular los montos." };
  return { message: "Tipo de cambio actualizado" };
}
