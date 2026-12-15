import { timingSafeEqual } from "node:crypto";
import { format } from "date-fns";
import { NextResponse, type NextRequest } from "next/server";
import { getServerEnv } from "@/lib/env.server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

function isAuthorized(request: NextRequest): boolean {
  const expected = Buffer.from(`Bearer ${getServerEnv().CRON_SECRET}`);
  const received = Buffer.from(request.headers.get("authorization") ?? "");
  return expected.length === received.length && timingSafeEqual(expected, received);
}

/**
 * Cron diario (vercel.json): genera los pagos recurrentes vencidos de TODOS los usuarios.
 * Vercel envía `Authorization: Bearer $CRON_SECRET` automáticamente cuando CRON_SECRET existe.
 */
export async function GET(request: NextRequest) {
  if (!isAuthorized(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data, error } = await createAdminClient().rpc("generate_recurring_transactions", {
    p_until: format(new Date(), "yyyy-MM-dd"),
    p_user: null,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ generated: Number(data ?? 0) });
}
