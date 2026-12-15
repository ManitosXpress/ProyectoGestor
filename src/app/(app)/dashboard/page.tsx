import { CheckCircle2, Coins, FolderTree, Landmark, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import { Reveal } from "@/components/glass/reveal";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Resumen" };

interface ProfileRow {
  full_name: string | null;
  base_currency: string;
}

export default async function DashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [profileRes, accountsRes, categoriesRes] = await Promise.all([
    supabase.from("profiles").select("full_name, base_currency").eq("id", user?.id ?? "").maybeSingle(),
    supabase.from("accounts").select("id", { count: "exact", head: true }),
    supabase.from("categories").select("id", { count: "exact", head: true }),
  ]);

  const profile = profileRes.data as ProfileRow | null;
  const firstName = profile?.full_name?.split(" ")[0] ?? "";
  const setupOk = profile !== null;

  const stats = [
    { label: "Moneda base", value: profile?.base_currency ?? "—", icon: Coins },
    { label: "Cuentas", value: String(accountsRes.count ?? 0), icon: Landmark },
    { label: "Categorías", value: String(categoriesRes.count ?? 0), icon: FolderTree },
  ];

  return (
    <div className="space-y-6">
      <Reveal>
        <h1 className="text-3xl font-bold tracking-tight">{firstName ? `¡Hola, ${firstName}!` : "¡Hola!"}</h1>
        <p className="mt-1 text-muted-foreground">Este es el inicio de tu panel financiero.</p>
      </Reveal>

      <Reveal delay={0.08}>
        <section aria-labelledby="estado" className="glass p-6">
          <div className="flex items-center gap-2">
            {setupOk ? (
              <CheckCircle2 className="h-5 w-5 text-income" aria-hidden />
            ) : (
              <TriangleAlert className="h-5 w-5 text-expense" aria-hidden />
            )}
            <h2 id="estado" className="text-lg font-semibold">
              {setupOk ? "Tu cuenta está lista" : "No encontramos tu perfil"}
            </h2>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {setupOk
              ? "Al registrarte se crearon automáticamente tu perfil, tus categorías y una cuenta de efectivo."
              : "El perfil se crea con un trigger al registrarse. Revisa que ejecutaste todo el SQL de Supabase."}
          </p>
          <dl className="mt-5 grid gap-3 sm:grid-cols-3">
            {stats.map(({ label, value, icon: Icon }) => (
              <div key={label} className="glass flex items-center gap-3 p-4">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/15 text-primary">
                  <Icon className="h-5 w-5" aria-hidden />
                </span>
                <div>
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="text-2xl font-bold">{value}</dd>
                </div>
              </div>
            ))}
          </dl>
        </section>
      </Reveal>

      <Reveal delay={0.16}>
        <section className="glass p-6 text-center text-muted-foreground">
          Los gráficos, saldos e insights llegan en la Fase 4.
        </section>
      </Reveal>
    </div>
  );
}
