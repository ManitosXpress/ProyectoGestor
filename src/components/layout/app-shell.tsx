"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Ellipsis, LogOut, Plus } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { signOutAction } from "@/app/(auth)/actions";
import { Logo } from "@/components/brand/logo";
import { NAV_ITEMS } from "@/components/layout/nav";
import { RecurringSync } from "@/components/layout/recurring-sync";
import { ThemeSync } from "@/components/layout/theme-sync";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { cn } from "@/lib/utils";

interface AppShellProps {
  user: { name: string; email: string };
  children: React.ReactNode;
}

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppShell({ user, children }: AppShellProps) {
  const pathname = usePathname();
  const [moreFor, setMoreFor] = useState<string | null>(null);
  const moreOpen = moreFor === pathname; // se cierra solo al navegar

  const primary = NAV_ITEMS.filter((i) => i.primary);
  const secondary = NAV_ITEMS.filter((i) => !i.primary);
  const secondaryActive = secondary.some((i) => isActive(pathname, i.href));
  const initial = (user.name.trim()[0] ?? "?").toUpperCase();

  return (
    <div className="min-h-dvh">
      <RecurringSync />
      <ThemeSync />
      <a
        href="#contenido"
        className="sr-only rounded-xl bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50"
      >
        Saltar al contenido
      </a>

      {/* Sidebar escritorio */}
      <aside className="glass fixed bottom-4 left-4 top-4 z-30 hidden w-64 flex-col p-4 md:flex">
        <Link href="/dashboard" className="mb-6 px-2 pt-2" aria-label="FinFlow, ir al resumen">
          <Logo />
        </Link>
        <nav aria-label="Principal" className="flex-1 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = isActive(pathname, href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-primary text-primary-foreground shadow-md shadow-primary/25"
                    : "text-foreground/80 hover:bg-foreground/10 hover:text-foreground",
                )}
              >
                <Icon className="h-5 w-5" aria-hidden />
                {label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-4 flex items-center gap-3 border-t border-border/60 pt-4">
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-teal-400 font-bold text-white"
            aria-hidden
          >
            {initial}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{user.name}</p>
            <p className="truncate text-xs text-muted-foreground">{user.email}</p>
          </div>
          <ThemeToggle />
          <form action={signOutAction}>
            <button
              type="submit"
              aria-label="Cerrar sesión"
              className="flex h-11 w-11 items-center justify-center rounded-xl hover:bg-foreground/10"
            >
              <LogOut className="h-5 w-5" aria-hidden />
            </button>
          </form>
        </div>
      </aside>

      {/* Cabecera móvil */}
      <header className="glass sticky top-[calc(0.75rem+env(safe-area-inset-top))] z-30 mx-3 mt-[calc(0.75rem+env(safe-area-inset-top))] flex items-center justify-between px-4 py-2 md:hidden">
        <Logo />
        <ThemeToggle />
      </header>

      <main id="contenido" className="px-4 pb-36 pt-6 md:pb-12 md:pl-[19rem] md:pr-8 md:pt-8">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>

      {/* Botón flotante: transacción rápida */}
      <motion.div
        className="fixed bottom-[calc(6rem+env(safe-area-inset-bottom))] right-4 z-40 md:bottom-8 md:right-8"
        initial={{ scale: 0, rotate: -90 }}
        animate={{ scale: 1, rotate: 0 }}
        whileHover={{ scale: 1.08 }}
        whileTap={{ scale: 0.94 }}
        transition={{ type: "spring", stiffness: 300, damping: 20 }}
      >
        <Link
          href="/transacciones/nueva"
          aria-label="Agregar transacción"
          className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-violet-600 via-blue-600 to-teal-500 text-white shadow-xl shadow-violet-600/40"
        >
          <Plus className="h-7 w-7" aria-hidden />
        </Link>
      </motion.div>

      {/* Menú "Más" móvil */}
      <AnimatePresence>
        {moreOpen && (
          <motion.div
            id="menu-mas"
            className="glass-strong fixed inset-x-3 bottom-[calc(6rem+env(safe-area-inset-bottom))] z-40 grid grid-cols-2 gap-1 p-3 md:hidden"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
          >
            {secondary.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                className="flex items-center gap-2 rounded-xl px-3 py-3 text-sm font-medium hover:bg-foreground/10"
              >
                <Icon className="h-5 w-5" aria-hidden />
                {label}
              </Link>
            ))}
            <form action={signOutAction} className="col-span-2">
              <button
                type="submit"
                className="flex w-full items-center gap-2 rounded-xl px-3 py-3 text-sm font-medium text-destructive hover:bg-destructive/10"
              >
                <LogOut className="h-5 w-5" aria-hidden />
                Cerrar sesión
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Barra inferior móvil */}
      <nav aria-label="Principal" className="glass-strong fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-30 flex justify-around p-1.5 md:hidden">
        {primary.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-w-[3.75rem] flex-col items-center gap-0.5 rounded-2xl px-2 py-1.5 text-[11px] font-medium",
                active ? "bg-primary text-primary-foreground" : "text-foreground/75",
              )}
            >
              <Icon className="h-5 w-5" aria-hidden />
              {label.length > 9 ? label.slice(0, 8) + "." : label}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMoreFor(moreOpen ? null : pathname)}
          aria-expanded={moreOpen}
          aria-controls="menu-mas"
          className={cn(
            "flex min-w-[3.75rem] flex-col items-center gap-0.5 rounded-2xl px-2 py-1.5 text-[11px] font-medium",
            secondaryActive || moreOpen ? "bg-primary text-primary-foreground" : "text-foreground/75",
          )}
        >
          <Ellipsis className="h-5 w-5" aria-hidden />
          Más
        </button>
      </nav>
    </div>
  );
}
