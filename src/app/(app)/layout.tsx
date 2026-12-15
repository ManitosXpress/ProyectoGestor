import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { createClient } from "@/lib/supabase/server";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data } = await supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
  const profile = data as { full_name: string | null } | null;
  const email = user.email ?? "";

  return <AppShell user={{ name: profile?.full_name ?? email.split("@")[0] ?? "Usuario", email }}>{children}</AppShell>;
}
