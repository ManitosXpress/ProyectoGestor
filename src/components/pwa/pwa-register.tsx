"use client";

import { useEffect } from "react";
import { initPwaStore } from "@/components/pwa/pwa-store";

/** Registra el service worker (solo producción) y empieza a escuchar la instalación. */
export function PwaRegister() {
  useEffect(() => {
    initPwaStore();
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
        /* sin SW la app funciona igual; solo se pierde el modo offline básico */
      });
    }
  }, []);
  return null;
}
