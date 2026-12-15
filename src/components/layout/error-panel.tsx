"use client";

import { TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { buttonVariants, Button } from "@/components/ui/button";

/** Panel de error reutilizable para los error boundaries de Next. */
export function ErrorPanel({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    // Sin servicio de monitoreo: al menos queda en la consola del navegador para diagnóstico.
    console.error(error);
  }, [error]);

  return (
    <section role="alert" className="glass mx-auto flex max-w-lg flex-col items-center gap-4 px-6 py-12 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-expense/15 text-expense">
        <TriangleAlert className="h-8 w-8" aria-hidden />
      </span>
      <h1 className="text-2xl font-bold">Algo salió mal</h1>
      <p className="text-muted-foreground">Ocurrió un error inesperado. Tus datos no se perdieron; puedes reintentar o volver al inicio.</p>
      {error.digest && <p className="text-xs text-muted-foreground">Código: {error.digest}</p>}
      <div className="flex flex-wrap justify-center gap-2">
        <Button onClick={reset}>Reintentar</Button>
        <Link href="/dashboard" className={buttonVariants({ variant: "outline" })}>
          Ir al resumen
        </Link>
      </div>
    </section>
  );
}
