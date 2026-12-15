import { Compass } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <section className="glass-strong max-w-md space-y-4 p-8 text-center">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/15 text-primary">
          <Compass className="h-8 w-8" aria-hidden />
        </span>
        <h1 className="text-2xl font-bold">Página no encontrada</h1>
        <p className="text-muted-foreground">La página que buscas no existe o fue movida.</p>
        <Link href="/dashboard" className={buttonVariants()}>
          Ir al resumen
        </Link>
      </section>
    </main>
  );
}
