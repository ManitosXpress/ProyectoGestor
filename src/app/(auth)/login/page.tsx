import type { Metadata } from "next";
import { AuthHeading } from "@/components/auth/auth-feedback";
import { LoginForm } from "@/components/auth/login-form";
import { safeNext } from "@/lib/utils";

export const metadata: Metadata = { title: "Iniciar sesión" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  return (
    <>
      <AuthHeading title="Bienvenido de nuevo" subtitle="Inicia sesión para ver tus finanzas." />
      <LoginForm
        next={next ? safeNext(next) : undefined}
        initialError={error === "auth" ? "El enlace no es válido o expiró. Inténtalo de nuevo." : null}
      />
    </>
  );
}
