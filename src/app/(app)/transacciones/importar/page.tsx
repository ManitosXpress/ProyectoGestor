import type { Metadata } from "next";
import { ImportWizard } from "@/components/features/import/import-wizard";

export const metadata: Metadata = { title: "Importar transacciones" };

export default function ImportPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Importar transacciones</h1>
        <p className="text-muted-foreground">Sube un CSV o Excel, elige qué columna es cada dato y revisa antes de guardar.</p>
      </div>
      <ImportWizard />
    </div>
  );
}
