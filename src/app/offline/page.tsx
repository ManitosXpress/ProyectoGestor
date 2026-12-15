import { WifiOff } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Sin conexión" };

/** Se precachea en el service worker y se muestra cuando no hay red. */
export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <section className="glass-strong max-w-md space-y-4 p-8 text-center">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/15 text-primary">
          <WifiOff className="h-8 w-8" aria-hidden />
        </span>
        <h1 className="text-2xl font-bold">Sin conexión</h1>
        <p className="text-muted-foreground">No pudimos conectarnos. Tus datos están a salvo: revisa tu internet y vuelve a intentarlo.</p>
        <a href="/dashboard" className="inline-flex h-11 items-center justify-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground">
          Reintentar
        </a>
      </section>
    </main>
  );
}
