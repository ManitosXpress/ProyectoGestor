"use client";

import { Paperclip } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";

/** Abre el recibo con una URL firmada de corta duración (el bucket es privado). */
export function ReceiptLink({ path, className }: { path: string; className?: string }) {
  const [loading, setLoading] = useState(false);

  async function open() {
    setLoading(true);
    const { data, error } = await createClient().storage.from("receipts").createSignedUrl(path, 120);
    setLoading(false);
    if (error || !data) return void toast.error("No se pudo abrir el recibo.");
    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  }

  return (
    <button
      type="button"
      onClick={open}
      disabled={loading}
      className={className ?? "inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline disabled:opacity-60"}
    >
      <Paperclip className="h-4 w-4" aria-hidden />
      {loading ? "Abriendo…" : "Ver recibo"}
    </button>
  );
}
