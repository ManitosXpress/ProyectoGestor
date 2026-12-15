"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { FileSpreadsheet, FolderTree, Palette, ShieldCheck, Trash2, Upload, User } from "lucide-react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { changePasswordAction, deleteAccountAction, deleteAllMyDataAction, updateProfileAction } from "@/app/(app)/configuracion/actions";
import { FormError } from "@/components/auth/auth-feedback";
import { ExportExcelButton } from "@/components/features/export/export-excel-button";
import { Reveal } from "@/components/glass/reveal";
import { InstallCard } from "@/components/pwa/install-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, PasswordInput } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useProfile } from "@/hooks/queries";
import { useRunAction } from "@/hooks/use-action";
import { CURRENCIES } from "@/lib/constants";
import { resetSchema, type ResetInput } from "@/lib/validators/auth";
import { profileSchema, type ProfileInput } from "@/lib/validators/finance";
import type { Profile } from "@/types/db";

const ALL_KEYS = [["profile"], ["accounts"], ["categories"], ["transactions"], ["exchange-rates"], ["budgets"], ["goals"], ["goal-contributions"], ["recurring"], ["debts"], ["debt-payments"]];

function Section({ icon: Icon, title, description, children }: { icon: typeof User; title: string; description?: string; children: React.ReactNode }) {
  return (
    <Reveal>
      <section className="glass space-y-5 p-6" aria-label={title}>
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/15 text-primary">
            <Icon className="h-5 w-5" aria-hidden />
          </span>
          <div>
            <h2 className="text-lg font-semibold">{title}</h2>
            {description && <p className="text-sm text-muted-foreground">{description}</p>}
          </div>
        </div>
        {children}
      </section>
    </Reveal>
  );
}

export function SettingsView({ email }: { email: string }) {
  const { data: profile, isLoading } = useProfile();
  return (
    <div className="max-w-3xl space-y-6">
      <Reveal>
        <h1 className="text-3xl font-bold tracking-tight">Configuración</h1>
        <p className="text-muted-foreground">Tu perfil, preferencias y gestión de datos.</p>
      </Reveal>

      {isLoading || !profile ? <Skeleton className="h-72 rounded-3xl" /> : <ProfileSection profile={profile} email={email} />}
      <PasswordSection />

      <Section icon={Palette} title="Aplicación" description="Instálala para usarla como una app nativa.">
        <InstallCard />
      </Section>

      <Section icon={FolderTree} title="Categorías" description="Personaliza tus categorías, iconos, colores y subcategorías.">
        <Link href="/categorias" className={buttonVariants({ variant: "outline" })}>
          Administrar categorías
        </Link>
      </Section>

      <DataSection />
    </div>
  );
}

function ProfileSection({ profile, email }: { profile: Profile; email: string }) {
  const { setTheme } = useTheme();
  const { run, pending } = useRunAction(ALL_KEYS);
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    control,
    watch,
    formState: { errors, isDirty },
  } = useForm<ProfileInput>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      fullName: profile.full_name ?? "",
      baseCurrency: profile.base_currency,
      theme: (profile.theme as ProfileInput["theme"]) ?? "system",
      weekStartsOn: profile.week_starts_on === 0 ? 0 : 1,
    },
  });
  const baseCurrency = watch("baseCurrency");

  const onSubmit = handleSubmit((values) => {
    setError(null);
    run(() => updateProfileAction(values), {
      onSuccess: () => setTheme(values.theme),
      onError: setError,
    });
  });

  return (
    <Section icon={User} title="Perfil y preferencias">
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormError message={error} />
        <Field label="Correo electrónico" htmlFor="set-email">
          <Input id="set-email" value={email} readOnly disabled />
        </Field>
        <Field label="Nombre" htmlFor="set-name" error={errors.fullName?.message}>
          <Input id="set-name" autoComplete="name" aria-invalid={!!errors.fullName} {...register("fullName")} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Moneda base" htmlFor="set-currency" error={errors.baseCurrency?.message}>
            <Select id="set-currency" {...register("baseCurrency")}>
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} · {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="La semana empieza el" htmlFor="set-week">
            <Select id="set-week" {...register("weekStartsOn", { setValueAs: (v) => (Number(v) === 0 ? 0 : 1) })}>
              <option value="1">Lunes</option>
              <option value="0">Domingo</option>
            </Select>
          </Field>
        </div>
        {baseCurrency !== profile.base_currency && (
          <p role="status" className="rounded-xl bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-400">
            Al cambiar la moneda base se recalcularán los montos convertidos de todas tus transacciones con los tipos de cambio que tengas guardados
            (Cuentas → Tipos de cambio). Los presupuestos y metas conservan su monto numérico: revísalos después.
          </p>
        )}
        <div className="space-y-1.5">
          <span className="text-sm font-medium">Tema</span>
          <Controller
            control={control}
            name="theme"
            render={({ field }) => (
              <Segmented<ProfileInput["theme"]>
                label="Tema de la aplicación"
                value={field.value}
                onChange={(v) => {
                  field.onChange(v);
                  setTheme(v); // vista previa inmediata
                }}
                options={[
                  { value: "light", label: "Claro" },
                  { value: "dark", label: "Oscuro" },
                  { value: "system", label: "Sistema" },
                ]}
              />
            )}
          />
        </div>
        <div className="flex justify-end">
          <Button type="submit" loading={pending} disabled={!isDirty}>
            Guardar cambios
          </Button>
        </div>
      </form>
    </Section>
  );
}

function PasswordSection() {
  const [error, setError] = useState<string | null>(null);
  const { run, pending } = useRunAction([]);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ResetInput>({ resolver: zodResolver(resetSchema), defaultValues: { password: "", confirmPassword: "" } });

  const onSubmit = handleSubmit((values) => {
    setError(null);
    run(() => changePasswordAction(values), { onSuccess: () => reset(), onError: setError });
  });

  return (
    <Section icon={ShieldCheck} title="Seguridad" description="Cambia tu contraseña. Si entraste con Google, no la necesitas.">
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormError message={error} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nueva contraseña" htmlFor="set-pass" error={errors.password?.message}>
            <PasswordInput id="set-pass" autoComplete="new-password" aria-invalid={!!errors.password} {...register("password")} />
          </Field>
          <Field label="Confirmar contraseña" htmlFor="set-pass2" error={errors.confirmPassword?.message}>
            <PasswordInput id="set-pass2" autoComplete="new-password" aria-invalid={!!errors.confirmPassword} {...register("confirmPassword")} />
          </Field>
        </div>
        <div className="flex justify-end">
          <Button type="submit" variant="outline" loading={pending}>
            Cambiar contraseña
          </Button>
        </div>
      </form>
    </Section>
  );
}

function DataSection() {
  const queryClient = useQueryClient();
  const [confirmData, setConfirmData] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [accountError, setAccountError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function wipeData() {
    setBusy(true);
    const result = await deleteAllMyDataAction();
    setBusy(false);
    setConfirmData(false);
    if (result.error) return void toast.error(result.error);
    toast.success(result.message ?? "Datos eliminados");
    await queryClient.invalidateQueries();
  }

  async function removeAccount() {
    setBusy(true);
    setAccountError(null);
    const result = await deleteAccountAction(typed);
    setBusy(false);
    // En éxito la acción redirige a /login y no devuelve resultado.
    if (result?.error) setAccountError(result.error);
  }

  return (
    <Section icon={FileSpreadsheet} title="Tus datos" description="Descárgalos, impórtalos o bórralos cuando quieras.">
      <div className="flex flex-wrap gap-2">
        <ExportExcelButton params={{}} label="Exportar todo a Excel" />
        <Link href="/transacciones/importar" className={buttonVariants({ variant: "outline" })}>
          <Upload className="h-4 w-4" aria-hidden /> Importar CSV/Excel
        </Link>
      </div>

      <div className="space-y-3 rounded-2xl border border-destructive/40 p-4">
        <h3 className="flex items-center gap-2 font-semibold text-destructive">
          <Trash2 className="h-4 w-4" aria-hidden /> Zona de peligro
        </h3>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="min-w-0 flex-1 basis-60 text-sm text-muted-foreground">
            <strong className="text-foreground">Eliminar todos mis datos:</strong> borra cuentas, transacciones, presupuestos, metas, deudas, recurrentes y recibos. Conservas tu acceso.
          </p>
          <Button variant="destructive" onClick={() => setConfirmData(true)}>
            Eliminar datos
          </Button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-3">
          <p className="min-w-0 flex-1 basis-60 text-sm text-muted-foreground">
            <strong className="text-foreground">Eliminar mi cuenta:</strong> borra tu usuario y absolutamente todo lo asociado. No se puede deshacer.
          </p>
          <Button variant="destructive" onClick={() => setAccountOpen(true)}>
            Eliminar cuenta
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmData}
        onClose={() => setConfirmData(false)}
        onConfirm={wipeData}
        loading={busy}
        title="¿Eliminar todos tus datos?"
        description="Se borrarán todas tus cuentas, transacciones, presupuestos, metas, deudas, pagos recurrentes y recibos. Te recomendamos exportar a Excel antes. No se puede deshacer."
        confirmLabel="Sí, eliminar todo"
      />

      <Dialog open={accountOpen} onClose={() => setAccountOpen(false)} title="Eliminar mi cuenta" description="Esta acción es permanente: se elimina tu usuario y todos tus datos.">
        <div className="space-y-4">
          <FormError message={accountError} />
          <Field label='Escribe "ELIMINAR" para confirmar' htmlFor="del-confirm">
            <Input id="del-confirm" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setAccountOpen(false)} disabled={busy}>
              Cancelar
            </Button>
            <Button variant="destructive" onClick={removeAccount} loading={busy} disabled={typed.trim().toUpperCase() !== "ELIMINAR"}>
              Eliminar mi cuenta
            </Button>
          </div>
        </div>
      </Dialog>
    </Section>
  );
}
