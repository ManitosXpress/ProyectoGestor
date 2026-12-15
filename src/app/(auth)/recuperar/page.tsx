import type { Metadata } from "next";
import { AuthHeading } from "@/components/auth/auth-feedback";
import { ForgotForm } from "@/components/auth/forgot-form";

export const metadata: Metadata = { title: "Recuperar contraseña" };

export default function ForgotPasswordPage() {
  return (
    <>
      <AuthHeading title="Recupera tu contraseña" subtitle="Te enviaremos un enlace para crear una nueva." />
      <ForgotForm />
    </>
  );
}
