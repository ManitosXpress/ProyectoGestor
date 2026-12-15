import { NextResponse, type NextRequest } from "next/server";
import { MAX_IMPORT_ROWS } from "@/lib/import/mapping";
import { MAX_BYTES, parseCsv, parseXlsx } from "@/lib/import/read-file";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Lee un CSV/XLSX y devuelve encabezados + filas como texto. No guarda nada. */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Adjunta un archivo." }, { status: 400 });
  if (file.size === 0) return NextResponse.json({ error: "El archivo está vacío." }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "El archivo supera los 5 MB." }, { status: 413 });

  const name = file.name.toLowerCase();
  try {
    let table: string[][];
    if (name.endsWith(".csv") || name.endsWith(".txt") || file.type === "text/csv") table = parseCsv(await file.text());
    else if (name.endsWith(".xlsx")) table = await parseXlsx(await file.arrayBuffer());
    else if (name.endsWith(".xls")) return NextResponse.json({ error: "El formato .xls antiguo no es compatible. Guárdalo como .xlsx o .csv." }, { status: 415 });
    else return NextResponse.json({ error: "Formato no admitido. Usa .csv o .xlsx." }, { status: 415 });

    const [headerRow, ...body] = table;
    if (!headerRow || body.length === 0) return NextResponse.json({ error: "No se encontraron filas de datos." }, { status: 422 });

    const headers = headerRow.map((h, i) => h || `Columna ${i + 1}`);
    const truncated = body.length > MAX_IMPORT_ROWS;
    const rows = body.slice(0, MAX_IMPORT_ROWS).map((r) => headers.map((_, i) => r[i] ?? ""));
    return NextResponse.json({ headers, rows, total: body.length, truncated });
  } catch {
    return NextResponse.json({ error: "No se pudo leer el archivo. Verifica que no esté dañado." }, { status: 422 });
  }
}
