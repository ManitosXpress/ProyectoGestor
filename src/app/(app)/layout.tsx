import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { createClient } from "@/lib/supabase/server";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  // En paralelo: el perfil no depende del usuario (RLS devuelve solo la fila propia).
  const [
    {
      data: { user },
    },
    { data },
  ] = await Promise.all([supabase.auth.getUser(), supabase.from("profiles").select("full_name").maybeSingle()]);
  if (!user) redirect("/login");

  const profile = data as { full_name: string | null } | null;
  const email = user.email ?? "";

  return <AppShell user={{ name: profile?.full_name ?? email.split("@")[0] ?? "Usuario", email }}>{children}</AppShell>;
}
