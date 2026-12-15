import type { PostgrestError, SupabaseClient, User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

type AuthContext = { supabase: SupabaseClient; user: User } | { supabase: null; user: null };

/** Cliente con la sesión del usuario (RLS activa) + usuario validado contra Supabase. */
export async function getAuthContext(): Promise<AuthContext> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { supabase: null, user: null };
  return { supabase, user };
}

export const NOT_AUTHENTICATED = "Tu sesión expiró. Vuelve a iniciar sesión.";

/** Traduce errores de PostgREST/Postgres a mensajes entendibles. Los `raise exception` de los triggers pasan tal cual. */
export function dbErrorMessage(error: PostgrestError, fallback = "No se pudo guardar. Inténtalo de nuevo."): string {
  switch (error.code) {
    case "23505":
      return "Ya existe un registro con ese nombre.";
    case "23503":
      return "No se puede eliminar: tiene movimientos asociados. Archívalo en su lugar.";
    case "23514":
      return "Los datos no cumplen las reglas de validación.";
    case "42501":
      return "No tienes permiso para esta operación.";
    case "P0001":
      return error.message;
    default:
      // Se añade el detalle técnico para poder diagnosticar (código y mensaje de Postgres/PostgREST).
      return `${fallback} (${error.code ? `${error.code}: ` : ""}${error.message})`;
  }
}
