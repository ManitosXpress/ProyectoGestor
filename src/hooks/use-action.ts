"use client";

import { useQueryClient, type QueryKey } from "@tanstack/react-query";
import { useTransition } from "react";
import { toast } from "sonner";
import type { ActionResult } from "@/lib/action-result";

interface RunOptions {
  onSuccess?: () => void;
  /** Si se define, el error se entrega aquí (p. ej. mostrarlo dentro del formulario) en vez de un toast. */
  onError?: (message: string) => void;
}

/** Ejecuta una server action con transición, toast e invalidación de cachés. */
export function useRunAction(invalidate: QueryKey[]) {
  const queryClient = useQueryClient();
  const [pending, startTransition] = useTransition();

  const run = (action: () => Promise<ActionResult>, options: RunOptions = {}) => {
    startTransition(async () => {
      let result: ActionResult;
      try {
        result = await action();
      } catch (e) {
        console.error(e);
        result = { error: "Ocurrió un error inesperado. Inténtalo de nuevo." };
      }
      if (result.error) {
        if (options.onError) options.onError(result.error);
        else toast.error(result.error);
        return;
      }
      toast.success(result.message ?? "Listo");
      await Promise.all(invalidate.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
      options.onSuccess?.();
    });
  };

  return { run, pending };
}
