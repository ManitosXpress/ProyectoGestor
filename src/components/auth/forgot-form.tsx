"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { forgotPasswordAction } from "@/app/(auth)/actions";
import { FormError, FormSuccess } from "@/components/auth/auth-feedback";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { forgotSchema, type ForgotInput } from "@/lib/validators/auth";

export function ForgotForm() {
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotInput>({ resolver: zodResolver(forgotSchema), defaultValues: { email: "" } });

  const onSubmit = handleSubmit((values) => {
    setFormError(null);
    setSuccess(null);
    startTransition(async () => {
      const result = await forgotPasswordAction(values);
      if (result.error) setFormError(result.error);
      if (result.message) setSuccess(result.message);
    });
  });

  return (
    <>
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormError message={formError} />
        <FormSuccess message={success} />
        <Field label="Correo electrónico" htmlFor="email" error={errors.email?.message}>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            aria-invalid={!!errors.email}
            aria-describedby={errors.email ? "email-error" : undefined}
            {...register("email")}
          />
        </Field>
        <Button type="submit" size="lg" className="w-full" loading={pending}>
          Enviar enlace
        </Button>
      </form>
      <p className="mt-6 text-center text-sm">
        <Link href="/login" className="font-semibold text-primary underline-offset-4 hover:underline">
          Volver a iniciar sesión
        </Link>
      </p>
    </>
  );
}
