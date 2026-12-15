import type { Metadata } from "next";
import { AuthHeading } from "@/components/auth/auth-feedback";
import { ResetForm } from "@/components/auth/reset-form";

export const metadata: Metadata = { title: "Nueva contraseña" };

export default function ResetPasswordPage() {
  return (
    <>
      <AuthHeading title="Crea una nueva contraseña" subtitle="Elige una contraseña segura que no uses en otros sitios." />
      <ResetForm />
    </>
  );
}
