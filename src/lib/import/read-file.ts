import ExcelJS from "exceljs";
import Papa from "papaparse";
import { MAX_IMPORT_ROWS } from "@/lib/import/mapping";

export const MAX_BYTES = 5 * 1024 * 1024;
const MAX_COLUMNS = 40;

/** Convierte cualquier valor de celda de ExcelJS a texto (las fechas salen como yyyy-MM-dd). */
function cellToString(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "object") {
    if ("result" in value && value.result !== undefined) return cellToString(value.result as ExcelJS.CellValue);
    if ("richText" in value) return value.richText.map((r) => r.text).join("");
    if ("text" in value) return String(value.text);
    if ("error" in value) return "";
  }
  return String(value);
}

export async function parseXlsx(buffer: ArrayBuffer): Promise<string[][]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const ws = wb.worksheets.find((s) => s.actualRowCount > 0);
  if (!ws) return [];
  const rows: string[][] = [];
  const width = Math.min(ws.actualColumnCount, MAX_COLUMNS);
  ws.eachRow({ includeEmpty: false }, (row) => {
    if (rows.length > MAX_IMPORT_ROWS + 1) return;
    const cells: string[] = [];
    for (let c = 1; c <= width; c++) cells.push(cellToString(row.getCell(c).value).trim());
    rows.push(cells);
  });
  return rows;
}

export function parseCsv(text: string): string[][] {
  const result = Papa.parse<string[]>(text.replace(/^﻿/, ""), { skipEmptyLines: "greedy" });
  return result.data.map((r) => r.slice(0, MAX_COLUMNS).map((c) => String(c ?? "").trim()));
}

