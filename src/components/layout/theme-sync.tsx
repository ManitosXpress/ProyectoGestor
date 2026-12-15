"use client";

import { useTheme } from "next-themes";
import { useEffect, useRef } from "react";
import { useProfile } from "@/hooks/queries";

/**
 * Si el dispositivo aún no tiene un tema elegido (localStorage vacío), aplica el guardado en el perfil.
 * Así el tema te sigue entre dispositivos sin pisar el toggle local en cada visita.
 */
export function ThemeSync() {
  const { data } = useProfile();
  const { setTheme } = useTheme();
  const done = useRef(false);

  useEffect(() => {
    if (done.current || !data) return;
    done.current = true;
    if (window.localStorage.getItem("theme") === null && (data.theme === "light" || data.theme === "dark")) setTheme(data.theme);
  }, [data, setTheme]);

  return null;
}
