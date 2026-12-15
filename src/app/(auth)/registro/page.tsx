import type { Metadata } from "next";
import { AuthHeading } from "@/components/auth/auth-feedback";
import { RegisterForm } from "@/components/auth/register-form";

export const metadata: Metadata = { title: "Crear cuenta" };

export default function RegisterPage() {
  return (
    <>
      <AuthHeading title="Crea tu cuenta" subtitle="Empieza a ordenar tu dinero en minutos." />
      <RegisterForm />
    </>
  );
}
