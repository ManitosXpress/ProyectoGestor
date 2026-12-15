import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { AnimatedBackground } from "@/components/glass/animated-background";
import { Providers } from "@/components/providers";
import { publicEnv } from "@/lib/env";
import "./globals.css";

const sans = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-sans", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(publicEnv.NEXT_PUBLIC_SITE_URL),
  title: { default: "FinFlow", template: "%s · FinFlow" },
  description: "Gestiona tus finanzas personales con claridad.",
  applicationName: "FinFlow",
  appleWebApp: { capable: true, title: "FinFlow", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
  // Vista previa al compartir el enlace (WhatsApp, Telegram, redes). La imagen sale de opengraph-image.png.
  openGraph: {
    type: "website",
    siteName: "FinFlow",
    title: "FinFlow · Finanzas personales",
    description: "Controla tus cuentas, presupuestos, metas y deudas en un solo lugar. Gratis, en español y desde cualquier dispositivo.",
    locale: "es_ES",
  },
  twitter: { card: "summary_large_image", title: "FinFlow · Finanzas personales", description: "Tus finanzas personales, claras y bajo control." },
  // App privada con datos personales: que ningún buscador la indexe.
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  viewportFit: "cover",
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f4f6fb" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0d1c" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" suppressHydrationWarning className={sans.variable}>
      <body>
        <Providers>
          <AnimatedBackground />
          {children}
        </Providers>
      </body>
    </html>
  );
}
