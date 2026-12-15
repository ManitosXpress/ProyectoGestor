"use server";

import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { duplicateKey } from "@/lib/import/mapping";
import { NOT_AUTHENTICATED, dbErrorMessage, getAuthContext } from "@/lib/supabase/actions-helpers";

const rowSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  type: z.enum(["income", "expense"]),
  amount: z.number().positive().max(1e12),
  note: z.string().max(500).nullable(),
  category: z.string().max(120).nullable(),
  tags: z.array(z.string().max(30)).max(10),
});
export type ImportRow = z.infer<typeof rowSchema>;

const dupSchema = z.object({
  accountId: z.string().uuid(),
  rows: z.array(rowSchema.pick({ date: true, type: true, amount: true, note: true })).max(3000),
});

/** Marca qué filas ya existen en la cuenta (fecha + tipo + monto + nota). Multiconjunto: 2 iguales en el archivo y 1 en la BD → se omite 1. */
export async function findDuplicatesAction(input: z.infer<typeof dupSchema>): Promise<{ error?: string; duplicates?: boolean[] }> {
  const parsed = dupSchema.safeParse(input);
  if (!parsed.success) return { error: "Datos inválidos" };
  const { supabase, user } = await getAuthContext();
  if (!user) return { error: NOT_AUTHENTICATED };
  const { accountId, rows } = parsed.data;
  if (rows.length === 0) return { duplicates: [] };

  const dates = rows.map((r) => r.date).sort();
  const min = dates[0]!;
  const max = dates[dates.length - 1]!;

  const existing = new Map<string, number>();
  for (let from = 0; from < 50_000; from += 1000) {
    const { data, error } = await supabase
      .from("transactions")
      .select("occurred_on, type, amount, note")
      .eq("account_id", accountId)
      .in("type", ["income", "expense"])
      .gte("occurred_on", min)
      .lte("occurred_on", max)
      .order("occurred_on")
      .range(from, from + 999);
    if (error) return { error: dbErrorMessage(error) };
    for (const t of (data ?? []) as { occurred_on: string; type: string; amount: number; note: string | null }[]) {
      const key = duplicateKey({ date: t.occurred_on, type: t.type, amount: Number(t.amount), note: t.note });
      existing.set(key, (existing.get(key) ?? 0) + 1);
    }
    if ((data ?? []).length < 1000) break;
  }

  return {
    duplicates: rows.map((r) => {
      const key = duplicateKey(r);
      const left = existing.get(key) ?? 0;
      if (left > 0) {
        existing.set(key, left - 1);
        return true;
      }
      return false;
    }),
  };
}

const importSchema = z.object({
  accountId: z.string().uuid(),
  createCategories: z.boolean(),
  rows: z.array(rowSchema).min(1).max(500),
});

interface CategoryRow {
  id: string;
  parent_id: string | null;
  name: string;
  kind: "income" | "expense";
}

const key = (kind: string, name: string) => `${kind}|${name.trim().toLowerCase()}`;

export interface ImportResult extends ActionResult {
  inserted?: number;
  createdCategories?: string[];
}

/** Importa un lote (máx. 500). Resuelve categorías por nombre ("Padre > Sub" admitido) y crea las que falten si se pide. */
export async function importTransactionsAction(input: z.infer<typeof importSchema>): Promise<ImportResult> {
  const parsed = importSchema.safeParse(input);
  if (!parsed.success) return { error: "Datos inválidos en el lote a importar." };
  const { supabase, user } = await getAuthContext();
  if (!user) return { error: NOT_AUTHENTICATED };
  const { accountId, createCategories, rows } = parsed.data;

  const { data: acc } = await supabase.from("accounts").select("id").eq("id", accountId).maybeSingle();
  if (!acc) return { error: "La cuenta elegida no existe." };

  const loadCategories = async () => {
    const { data, error } = await supabase.from("categories").select("id, parent_id, name, kind");
    if (error) throw new Error(error.message);
    return (data ?? []) as CategoryRow[];
  };

  try {
    let categories = await loadCategories();
    const split = (raw: string) => raw.split(/\s*[>/›]\s*/).filter(Boolean);
    const findParent = (kind: string, name: string) => categories.find((c) => c.parent_id === null && key(c.kind, c.name) === key(kind, name));

    // Crear los nombres de categoría (nivel superior) que no existan
    const createdNames: string[] = [];
    if (createCategories) {
      const missing = new Map<string, { kind: "income" | "expense"; name: string }>();
      for (const r of rows) {
        const [top] = r.category ? split(r.category) : [];
        if (top && !findParent(r.type, top)) missing.set(key(r.type, top), { kind: r.type, name: top.slice(0, 60) });
      }
      if (missing.size > 0) {
        // Se insertan una a una: el índice único de nombres es funcional y no admite ON CONFLICT por columnas.
        for (const m of missing.values()) {
          await supabase.from("categories").insert({ user_id: user.id, name: m.name, kind: m.kind, icon: "tag", color: "#8b5cf6" });
        }
        createdNames.push(...[...missing.values()].map((m) => m.name));
        categories = await loadCategories();
      }
    }

    const records = rows.map((r) => {
      let categoryId: string | null = null;
      let subcategoryId: string | null = null;
      if (r.category) {
        const [top, sub] = split(r.category);
        const parent = top ? findParent(r.type, top) : undefined;
        if (parent) {
          categoryId = parent.id;
          const child = sub ? categories.find((c) => c.parent_id === parent.id && key(c.kind, c.name) === key(r.type, sub)) : undefined;
          subcategoryId = child?.id ?? null;
        } else if (top) {
          // "Sub" suelto: busca una subcategoría con ese nombre
          const child = categories.find((c) => c.parent_id !== null && key(c.kind, c.name) === key(r.type, top));
          if (child) {
            categoryId = child.parent_id;
            subcategoryId = child.id;
          }
        }
      }
      return {
        user_id: user.id,
        type: r.type,
        amount: r.amount,
        account_id: accountId,
        category_id: categoryId,
        subcategory_id: subcategoryId,
        occurred_on: r.date,
        note: r.note,
        tags: [...new Set(r.tags.filter(Boolean))],
      };
    });

    const { error } = await supabase.from("transactions").insert(records);
    if (error) return { error: dbErrorMessage(error, "No se pudo importar este lote.") };
    return { message: "Lote importado", inserted: records.length, createdCategories: createdNames };
  } catch {
    return { error: "No se pudo importar este lote." };
  }
}
