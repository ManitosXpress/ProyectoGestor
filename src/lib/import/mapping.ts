/**
 * Lógica pura (sin dependencias de servidor) para convertir las filas de un CSV/Excel
 * en transacciones, según el mapeo de columnas que elige el usuario.
 */
export type AmountMode = "signed" | "typed" | "split";
export type DateFormat = "auto" | "dmy" | "mdy" | "ymd";
export type DecimalFormat = "auto" | "comma" | "dot";

export interface Mapping {
  date: number | null;
  description: number | null;
  category: number | null;
  tags: number | null;
  amountMode: AmountMode;
  amount: number | null; // signed / typed
  type: number | null; // typed
  income: number | null; // split
  expense: number | null; // split
  invertSign: boolean;
  dateFormat: DateFormat;
  decimal: DecimalFormat;
}

export interface ParsedRow {
  /** Número de fila en el archivo original (el encabezado es la 1). */
  line: number;
  date: string | null;
  type: "income" | "expense" | null;
  amount: number | null;
  note: string | null;
  category: string | null;
  tags: string[];
  errors: string[];
}

export const MAX_IMPORT_ROWS = 3000;

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** Adivina el mapeo a partir de los nombres de columna (español/inglés). */
export function guessMapping(headers: string[]): Mapping {
  const find = (...needles: string[]) => {
    const i = headers.findIndex((h) => needles.some((n) => norm(h).includes(n)));
    return i >= 0 ? i : null;
  };
  const income = find("ingreso", "credito", "abono", "deposit", "income", "entrada");
  const expense = find("egreso", "gasto", "debito", "cargo", "expense", "salida", "retiro");
  const amount = find("monto", "importe", "amount", "valor", "total");
  const type = find("tipo", "type");
  const split = income !== null && expense !== null && income !== expense;

  return {
    date: find("fecha", "date", "dia"),
    description: find("descripcion", "concepto", "nota", "detalle", "description", "memo", "glosa", "referencia"),
    category: find("categoria", "category"),
    tags: find("etiqueta", "tag"),
    amountMode: split ? "split" : type !== null && amount !== null ? "typed" : "signed",
    amount,
    type,
    income: split ? income : null,
    expense: split ? expense : null,
    invertSign: false,
    dateFormat: "auto",
    decimal: "auto",
  };
}

// ---------- Números -----------------------------------------------------
export function parseAmount(raw: string, decimal: DecimalFormat = "auto"): number | null {
  let s = raw.trim();
  if (s === "") return null;
  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  if (s.endsWith("-")) {
    negative = true;
    s = s.slice(0, -1);
  }
  s = s.replace(/[^\d.,\-+]/g, ""); // quita símbolos de moneda y espacios
  if (s.startsWith("-")) {
    negative = true;
    s = s.slice(1);
  } else if (s.startsWith("+")) {
    s = s.slice(1);
  }
  if (s === "" || !/\d/.test(s)) return null;

  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  let decimalChar: "," | "." | null = null;
  if (decimal === "comma") decimalChar = ",";
  else if (decimal === "dot") decimalChar = ".";
  else if (lastComma >= 0 && lastDot >= 0) decimalChar = lastComma > lastDot ? "," : ".";
  else if (lastComma >= 0) decimalChar = /,\d{1,2}$/.test(s) && s.indexOf(",") === lastComma ? "," : null;
  else if (lastDot >= 0) decimalChar = s.indexOf(".") === lastDot ? "." : null;

  let normalized: string;
  if (decimalChar === ",") normalized = s.replace(/\./g, "").replace(",", ".");
  else if (decimalChar === ".") normalized = s.replace(/,/g, "");
  else normalized = s.replace(/[.,]/g, "");
  if (!/^\d+(\.\d+)?$/.test(normalized)) return null;
  const value = Number(normalized);
  if (!Number.isFinite(value)) return null;
  return negative ? -value : value;
}

// ---------- Fechas ------------------------------------------------------
function validDate(y: number, m: number, d: number): string | null {
  if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function parseDate(raw: string, format: DateFormat = "auto"): string | null {
  const s = raw.trim();
  if (s === "") return null;
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/.exec(s);
  if (iso) return validDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));

  const parts = /^(\d{1,4})[/\-.](\d{1,2})[/\-.](\d{1,4})(?:[T\s].*)?$/.exec(s);
  if (!parts) return null;
  const a = Number(parts[1]);
  const b = Number(parts[2]);
  let c = Number(parts[3]);
  const firstIsYear = parts[1]!.length === 4;

  if (firstIsYear) return validDate(a, b, c); // yyyy/MM/dd
  if (c < 100) c += 2000;
  const mode: DateFormat = format === "auto" ? (a > 12 ? "dmy" : b > 12 ? "mdy" : "dmy") : format;
  if (mode === "mdy") return validDate(c, a, b);
  return validDate(c, b, a); // dmy (por defecto) y "ymd" con año al final no aplica
}

// ---------- Tipo (modo "typed") ------------------------------------------
const INCOME_WORDS = ["ingreso", "income", "credito", "abono", "deposito", "entrada", "cobro", "haber"];
const EXPENSE_WORDS = ["egreso", "gasto", "expense", "debito", "cargo", "retiro", "salida", "pago", "debe"];

export function parseType(raw: string): "income" | "expense" | null {
  const s = norm(raw);
  if (INCOME_WORDS.some((w) => s.includes(w))) return "income";
  if (EXPENSE_WORDS.some((w) => s.includes(w))) return "expense";
  return null;
}

// ---------- Filas -------------------------------------------------------
const cell = (row: string[], i: number | null): string => (i === null ? "" : (row[i] ?? "").trim());

export function mapRows(rows: string[][], m: Mapping): ParsedRow[] {
  return rows.map((row, idx) => {
    const errors: string[] = [];
    const line = idx + 2;

    const date = m.date === null ? null : parseDate(cell(row, m.date), m.dateFormat);
    if (!date) errors.push(m.date === null ? "Falta la columna de fecha" : "Fecha inválida");

    let type: "income" | "expense" | null = null;
    let amount: number | null = null;

    if (m.amountMode === "split") {
      const inc = parseAmount(cell(row, m.income), m.decimal);
      const exp = parseAmount(cell(row, m.expense), m.decimal);
      if (inc !== null && inc !== 0 && (exp === null || exp === 0)) {
        type = "income";
        amount = Math.abs(inc);
      } else if (exp !== null && exp !== 0 && (inc === null || inc === 0)) {
        type = "expense";
        amount = Math.abs(exp);
      } else errors.push("Monto inválido (indica solo ingreso o solo egreso)");
    } else {
      const raw = parseAmount(cell(row, m.amount), m.decimal);
      if (raw === null || raw === 0) errors.push("Monto inválido");
      else if (m.amountMode === "typed") {
        type = parseType(cell(row, m.type));
        amount = Math.abs(raw);
        if (!type) errors.push("Tipo no reconocido");
      } else {
        const signed = m.invertSign ? -raw : raw;
        type = signed < 0 ? "expense" : "income";
        amount = Math.abs(signed);
      }
    }
    if (amount !== null && amount > 1e12) errors.push("Monto demasiado grande");

    const note = cell(row, m.description);
    const category = cell(row, m.category);
    const tags = cell(row, m.tags)
      .split(/[;,|]/)
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 10);

    return {
      line,
      date,
      type,
      amount,
      note: note ? note.slice(0, 500) : null,
      category: category || null,
      tags,
      errors,
    };
  });
}

/** Clave para detectar duplicados (fecha + tipo + monto + nota). */
export function duplicateKey(r: { date: string; type: string; amount: number; note: string | null }): string {
  return `${r.date}|${r.type}|${r.amount.toFixed(2)}|${(r.note ?? "").trim().toLowerCase()}`;
}
