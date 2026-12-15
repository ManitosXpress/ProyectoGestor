import type { Metadata } from "next";
import { SettingsView } from "@/components/features/settings/settings-view";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Configuración" };

export default async function SettingsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return <SettingsView email={user?.email ?? ""} />;
}
