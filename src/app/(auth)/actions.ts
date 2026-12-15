"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { ActionResult } from "@/lib/action-result";
import { publicEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/utils";
import {
  forgotSchema,
  loginSchema,
  registerSchema,
  resetSchema,
  type ForgotInput,
  type LoginInput,
  type RegisterInput,
  type ResetInput,
} from "@/lib/validators/auth";

async function getOrigin(): Promise<string> {
  const h = await headers();
  const origin = h.get("origin");
  if (origin) return origin;
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  return host ? `${proto}://${host}` : publicEnv.NEXT_PUBLIC_SITE_URL;
}

/** Traduce los errores de Supabase Auth a mensajes claros (sin revelar si un correo existe). */
function translateAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login credentials")) return "Correo o contraseña incorrectos.";
  if (m.includes("email not confirmed")) return "Confirma tu correo antes de iniciar sesión. Revisa tu bandeja de entrada.";
  if (m.includes("rate limit") || m.includes("too many")) return "Demasiados intentos. Espera unos minutos e inténtalo de nuevo.";
  if (m.includes("password") && m.includes("weak")) return "La contraseña es demasiado débil.";
  if (m.includes("same password")) return "La nueva contraseña debe ser distinta a la anterior.";
  return "No se pudo completar la operación. Inténtalo de nuevo.";
}

export async function loginAction(input: LoginInput, next?: string): Promise<ActionResult> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Datos inválidos" };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: translateAuthError(error.message) };

  redirect(safeNext(next));
}

export async function registerAction(input: RegisterInput): Promise<ActionResult> {
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Datos inválidos" };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.fullName },
      emailRedirectTo: `${await getOrigin()}/auth/callback`,
    },
  });
  if (error) return { error: translateAuthError(error.message) };

  // Con confirmación de correo activa, Supabase devuelve un usuario sin identidades si el correo ya existe.
  if (data.user && data.user.identities?.length === 0) {
    return { error: "No se pudo crear la cuenta con ese correo. Prueba a iniciar sesión o recuperar tu contraseña." };
  }
  if (data.session) redirect("/dashboard");

  return { message: "Cuenta creada. Revisa tu correo para confirmarla y luego inicia sesión." };
}

export async function forgotPasswordAction(input: ForgotInput): Promise<ActionResult> {
  const parsed = forgotSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Datos inválidos" };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${await getOrigin()}/auth/callback?next=/restablecer`,
  });
  if (error && error.message.toLowerCase().includes("rate")) return { error: translateAuthError(error.message) };

  // Respuesta idéntica exista o no el correo.
  return { message: "Si el correo está registrado, recibirás un enlace para restablecer tu contraseña." };
}

export async function resetPasswordAction(input: ResetInput): Promise<ActionResult> {
  const parsed = resetSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Datos inválidos" };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "El enlace expiró. Solicita uno nuevo." };

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { error: translateAuthError(error.message) };

  redirect("/dashboard");
}

export async function signOutAction(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
