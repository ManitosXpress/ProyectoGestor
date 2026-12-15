"use client";

import { Download, Share, Smartphone } from "lucide-react";
import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import { getCanInstall, promptInstall, subscribePwa } from "@/components/pwa/pwa-store";
import { Button } from "@/components/ui/button";

const noop = () => () => {};

export function InstallCard() {
  const canInstall = useSyncExternalStore(subscribePwa, getCanInstall, () => false);
  const standalone = useSyncExternalStore(
    noop,
    () => window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true,
    () => false,
  );
  const ios = useSyncExternalStore(noop, () => /iphone|ipad|ipod/i.test(navigator.userAgent), () => false);

  async function install() {
    const outcome = await promptInstall();
    if (outcome === "accepted") toast.success("¡FinFlow se está instalando!");
  }

  return (
    <div className="flex flex-wrap items-center gap-4">
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary/15 text-primary">
        <Smartphone className="h-6 w-6" aria-hidden />
      </span>
      <div className="min-w-0 flex-1 basis-56 text-sm">
        {standalone ? (
          <p className="font-medium">Ya estás usando FinFlow como aplicación instalada.</p>
        ) : canInstall ? (
          <p>Instala FinFlow en tu dispositivo para abrirla como una app, a pantalla completa.</p>
        ) : ios ? (
          <p className="flex flex-wrap items-center gap-1">
            En iPhone/iPad: toca <Share className="inline h-4 w-4" aria-label="Compartir" /> y luego <strong>“Agregar a pantalla de inicio”</strong>.
          </p>
        ) : (
          <p className="text-muted-foreground">Si tu navegador lo permite, verás la opción “Instalar app” en su menú o en la barra de direcciones.</p>
        )}
      </div>
      {canInstall && !standalone && (
        <Button onClick={install}>
          <Download className="h-4 w-4" aria-hidden /> Instalar app
        </Button>
      )}
    </div>
  );
}
