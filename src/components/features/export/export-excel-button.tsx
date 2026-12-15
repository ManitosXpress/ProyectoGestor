"use client";

import { FileSpreadsheet } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

interface Props {
  /** Filtros/rango a respetar; los valores vacíos se omiten. */
  params: Record<string, string | undefined>;
  label?: string;
}

export function ExportExcelButton({ params, label = "Exportar Excel" }: Props) {
  const [loading, setLoading] = useState(false);

  async function download() {
    setLoading(true);
    try {
      const qs = new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => e[1] !== undefined && e[1] !== ""));
      const res = await fetch(`/api/export/excel?${qs.toString()}`);
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? "No se pudo generar el Excel");
      }
      const blob = await res.blob();
      const filename = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? "finflow.xlsx";
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success("Excel descargado");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo generar el Excel");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Button variant="outline" onClick={download} loading={loading}>
      {!loading && <FileSpreadsheet className="h-4 w-4" aria-hidden />}
      {label}
    </Button>
  );
}
