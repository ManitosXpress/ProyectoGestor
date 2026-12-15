import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { fetchExportData } from "@/lib/excel/fetch-export-data";
import { buildWorkbook } from "@/lib/excel/build-workbook";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const querySchema = z.object({
  from: date.optional(),
  to: date.optional(),
  type: z.enum(["income", "expense", "transfer"]).optional(),
  accountId: z.string().uuid().optional(),
  categoryId: z.string().uuid().optional(),
  q: z.string().trim().max(100).optional(),
  min: z.coerce.number().finite().optional(),
  max: z.coerce.number().finite().optional(),
});

/** Exporta a .xlsx respetando filtros y rango. Los datos se leen con la sesión del usuario (RLS). */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

  // Los parámetros vacíos ("") se tratan como ausentes.
  const raw = Object.fromEntries([...request.nextUrl.searchParams.entries()].filter(([, v]) => v !== ""));
  const parsed = querySchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Parámetros inválidos" }, { status: 400 });
  const params = parsed.data;
  if (params.from && params.to && params.from > params.to) return NextResponse.json({ error: "La fecha inicial es posterior a la final" }, { status: 400 });

  try {
    const data = await fetchExportData(supabase, params);
    const workbook = await buildWorkbook(data);
    const buffer = await workbook.xlsx.writeBuffer();
    const label = params.from || params.to ? `${params.from ?? "inicio"}_a_${params.to ?? "hoy"}` : "completo";
    return new Response(buffer, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="finflow_${label}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return NextResponse.json({ error: "No se pudo generar el Excel" }, { status: 500 });
  }
}
