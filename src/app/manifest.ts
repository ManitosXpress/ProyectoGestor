import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "FinFlow · Finanzas personales",
    short_name: "FinFlow",
    description: "Controla tus ingresos, egresos, presupuestos, metas y deudas.",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0a0d1c",
    theme_color: "#7c3aed",
    lang: "es",
    categories: ["finance", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Nueva transacción", short_name: "Nueva", url: "/transacciones/nueva", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Resumen", url: "/dashboard", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
