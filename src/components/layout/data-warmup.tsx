"use client";

import { useAccounts, useCategories, useProfile, useRates } from "@/hooks/queries";

/**
 * Descarga en paralelo, al abrir la app, los datos que casi todas las pantallas usan. Al cambiar de pestaña
 * ya están en caché y la pantalla se pinta sin esperar la red.
 */
export function DataWarmup() {
  useProfile();
  useAccounts();
  useCategories();
  useRates();
  return null;
}
