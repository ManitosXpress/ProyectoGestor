"use client";

import { format } from "date-fns";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";

/** Al abrir la app, registra los pagos recurrentes vencidos (el cron diario cubre cuando no se abre). */
export function RecurringSync() {
  const queryClient = useQueryClient();
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    void (async () => {
      const { data, error } = await createClient().rpc("generate_recurring_transactions", {
        p_until: format(new Date(), "yyyy-MM-dd"),
      });
      const count = Number(data ?? 0);
      if (error || count <= 0) return;
      toast.info(`Se registraron ${count} pago${count === 1 ? "" : "s"} recurrente${count === 1 ? "" : "s"} pendiente${count === 1 ? "" : "s"}.`);
      await Promise.all(["transactions", "accounts", "recurring"].map((k) => queryClient.invalidateQueries({ queryKey: [k] })));
    })();
  }, [queryClient]);

  return null;
}
