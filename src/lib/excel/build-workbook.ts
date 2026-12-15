import ExcelJS from "exceljs";
import { format, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import { ACCOUNT_TYPE_LABELS, FREQUENCY_LABELS, TRANSACTION_TYPE_LABELS } from "@/lib/constants";
import { convert, round2 } from "@/lib/currency";
import { projectGoal } from "@/lib/goals";
import { describeFrequency, monthlyFactor } from "@/lib/recurring";
import { barsPng, donutPng } from "@/lib/excel/charts";
import type { ExportData } from "@/lib/excel/types";
import type { Transaction } from "@/types/db";

// ---------- Estilo ------------------------------------------------------
const C = {
  header: "FF4C1D95",
  headerText: "FFFFFFFF",
  title: "FF1E1B4B",
  zebra: "FFF5F3FF",
  border: "FFE5E7EB",
  income: "FF047857",
  expense: "FFB91C1C",
  muted: "FF6B7280",
  totalFill: "FFEDE9FE",
  okFill: "FFD1FAE5",
  warnFill: "FFFEF3C7",
  badFill: "FFFECACA",
};
const FONT = "Calibri";
const FMT = {
  money: "#,##0.00;[Red]-#,##0.00",
  rate: "0.0000",
  pct: "0.0%",
  date: "dd/mm/yyyy",
  month: "mmm yyyy",
};

type Cell = string | number | boolean | Date | null | { formula: string; result?: number | string };

interface Column {
  header: string;
  width: number;
  fmt?: string;
  align?: "left" | "center" | "right";
}

const thin = { style: "thin" as const, color: { argb: C.border } };
const BORDER = { top: thin, left: thin, bottom: thin, right: thin };

/** Fecha "de calendario" sin desfase de zona horaria (medianoche UTC). */
function excelDate(iso: string): Date {
  const [y = 1970, m = 1, d = 1] = iso.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function titleBlock(ws: ExcelJS.Worksheet, title: string, lines: string[], lastCol: number) {
  ws.mergeCells(1, 1, 1, lastCol);
  const t = ws.getCell(1, 1);
  t.value = title;
  t.font = { name: FONT, size: 18, bold: true, color: { argb: C.title } };
  t.alignment = { vertical: "middle" };
  ws.getRow(1).height = 30;
  lines.forEach((text, i) => {
    ws.mergeCells(i + 2, 1, i + 2, lastCol);
    const c = ws.getCell(i + 2, 1);
    c.value = text;
    c.font = { name: FONT, size: 10, color: { argb: C.muted } };
  });
}

/** Escribe encabezado + filas. Devuelve [primeraFilaDatos, ultimaFilaDatos]. */
function writeTable(ws: ExcelJS.Worksheet, headerRow: number, startCol: number, cols: Column[], rows: Cell[][]): [number, number] {
  cols.forEach((col, i) => {
    const c = ws.getCell(headerRow, startCol + i);
    c.value = col.header;
    c.font = { name: FONT, bold: true, color: { argb: C.headerText }, size: 11 };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: C.header } };
    c.alignment = { vertical: "middle", horizontal: col.align ?? "left", wrapText: true };
    c.border = BORDER;
    if (ws.getColumn(startCol + i).width === undefined || (ws.getColumn(startCol + i).width ?? 0) < col.width) ws.getColumn(startCol + i).width = col.width;
  });
  ws.getRow(headerRow).height = 24;

  rows.forEach((row, r) => {
    const rowIndex = headerRow + 1 + r;
    row.forEach((value, i) => {
      const col = cols[i];
      if (!col) return;
      const c = ws.getCell(rowIndex, startCol + i);
      c.value = value as ExcelJS.CellValue;
      c.font = { name: FONT, size: 10 };
      c.border = BORDER;
      c.alignment = { vertical: "middle", horizontal: col.align ?? (typeof value === "number" ? "right" : "left") };
      if (col.fmt) c.numFmt = col.fmt;
      if (r % 2 === 1) c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: C.zebra } };
    });
  });
  return [headerRow + 1, headerRow + rows.length];
}

function totalRow(ws: ExcelJS.Worksheet, rowIndex: number, startCol: number, count: number, cells: Record<number, Cell>, fmt = FMT.money) {
  for (let i = 0; i < count; i++) {
    const c = ws.getCell(rowIndex, startCol + i);
    const value = cells[i];
    if (value !== undefined) c.value = value as ExcelJS.CellValue;
    c.font = { name: FONT, bold: true, size: 10 };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: C.totalFill } };
    c.border = BORDER;
    if (typeof value === "object" && value !== null && "formula" in value) c.numFmt = fmt;
  }
}

function lookup<T extends { id: string; name: string }>(list: T[], id: string | null): string {
  return id ? (list.find((x) => x.id === id)?.name ?? "—") : "—";
}

// ---------- Construcción ------------------------------------------------
export async function buildWorkbook(data: ExportData): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "FinFlow";
  wb.created = data.generatedAt;
  wb.title = "FinFlow · Exportación financiera";

  const txSheetName = "Transacciones";
  const summary = wb.addWorksheet("Resumen", { properties: { tabColor: { argb: "FF7C3AED" } }, views: [{ showGridLines: false }] });
  const tx = wb.addWorksheet(txSheetName, { properties: { tabColor: { argb: "FF3B82F6" } } });
  const budget = wb.addWorksheet("Presupuesto vs Real", { properties: { tabColor: { argb: "FF14B8A6" } } });
  const goals = wb.addWorksheet("Metas", { properties: { tabColor: { argb: "FF10B981" } } });
  const debts = wb.addWorksheet("Deudas", { properties: { tabColor: { argb: "FFEF4444" } } });
  const recurring = wb.addWorksheet("Pagos recurrentes", { properties: { tabColor: { argb: "FFF59E0B" } } });

  const base = data.base;
  const periodText =
    data.range.from || data.range.to
      ? `Período: ${data.range.from ? format(parseISO(data.range.from), "d MMM yyyy", { locale: es }) : "inicio"} – ${data.range.to ? format(parseISO(data.range.to), "d MMM yyyy", { locale: es }) : "hoy"}`
      : "Período: todo el historial";

  // ===== Transacciones ====================================================
  const txCols: Column[] = [
    { header: "Fecha", width: 12, fmt: FMT.date, align: "center" },
    { header: "Tipo", width: 14 },
    { header: "Cuenta", width: 20 },
    { header: "Cuenta destino", width: 20 },
    { header: "Categoría", width: 20 },
    { header: "Subcategoría", width: 20 },
    { header: "Nota", width: 34 },
    { header: "Etiquetas", width: 20 },
    { header: "Moneda", width: 9, align: "center" },
    { header: "Monto", width: 14, fmt: FMT.money },
    { header: "Tipo de cambio", width: 14, fmt: FMT.rate },
    { header: `Monto (${base})`, width: 16, fmt: FMT.money },
    { header: "Recibo", width: 9, align: "center" },
  ];
  titleBlock(tx, "Transacciones", [periodText, ...(data.filters.length ? [`Filtros: ${data.filters.join(" · ")}`] : ["Filtros: ninguno"])], txCols.length);
  const txHeaderRow = 5;
  const txRows: Cell[][] = data.transactions.map((t: Transaction) => [
    excelDate(t.occurred_on),
    TRANSACTION_TYPE_LABELS[t.type],
    lookup(data.accounts, t.account_id),
    t.type === "transfer" ? lookup(data.accounts, t.to_account_id) : "",
    lookup(data.categories, t.category_id) === "—" ? "" : lookup(data.categories, t.category_id),
    lookup(data.categories, t.subcategory_id) === "—" ? "" : lookup(data.categories, t.subcategory_id),
    t.note ?? "",
    t.tags.join(", "),
    t.currency,
    t.amount,
    t.exchange_rate,
    t.amount_base,
    t.receipt_path ? "Sí" : "No",
  ]);
  const [txFirst, txLast] = writeTable(tx, txHeaderRow, 1, txCols, txRows);
  // Color por tipo (ingreso verde, egreso rojo) en monto y monto base
  data.transactions.forEach((t, i) => {
    const color = t.type === "income" ? C.income : t.type === "expense" ? C.expense : C.muted;
    for (const col of [10, 12]) {
      const c = tx.getCell(txFirst + i, col);
      c.font = { name: FONT, size: 10, bold: true, color: { argb: color } };
    }
  });
  if (txRows.length > 0) {
    const sumBase = (type: string) => round2(data.transactions.filter((t) => TRANSACTION_TYPE_LABELS[t.type] === type).reduce((s, t) => s + t.amount_base, 0));
    totalRow(tx, txLast + 1, 1, txCols.length, {
      0: "Total ingresos",
      11: { formula: `SUMIFS(L${txFirst}:L${txLast},B${txFirst}:B${txLast},"Ingreso")`, result: sumBase("Ingreso") },
    });
    totalRow(tx, txLast + 2, 1, txCols.length, {
      0: "Total egresos",
      11: { formula: `SUMIFS(L${txFirst}:L${txLast},B${txFirst}:B${txLast},"Egreso")`, result: sumBase("Egreso") },
    });
    tx.autoFilter = { from: { row: txHeaderRow, column: 1 }, to: { row: txLast, column: txCols.length } };
  } else {
    tx.getCell(txHeaderRow + 1, 1).value = "No hay transacciones con los filtros elegidos.";
    tx.getCell(txHeaderRow + 1, 1).font = { name: FONT, italic: true, color: { argb: C.muted } };
  }
  tx.views = [{ state: "frozen", ySplit: txHeaderRow, xSplit: 0 }];
  if (data.truncated) {
    tx.getCell(txLast + 4, 1).value = "⚠ Se muestran solo las primeras 50.000 transacciones. Acota el rango de fechas para exportar todo.";
    tx.getCell(txLast + 4, 1).font = { name: FONT, bold: true, color: { argb: C.expense } };
  }

  // ===== Resumen ===========================================================
  const real = data.transactions.filter((t) => t.type !== "transfer");
  const incomeTotal = round2(real.filter((t) => t.type === "income").reduce((s, t) => s + t.amount_base, 0));
  const expenseTotal = round2(real.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount_base, 0));
  const net = round2(incomeTotal - expenseTotal);

  summary.columns = [{ width: 24 }, { width: 18 }, { width: 18 }, { width: 18 }, { width: 14 }, { width: 3 }];
  titleBlock(summary, "FinFlow · Resumen financiero", [periodText, `Moneda base: ${base} · Generado el ${format(data.generatedAt, "d MMM yyyy, HH:mm", { locale: es })}`, ...(data.filters.length ? [`Filtros: ${data.filters.join(" · ")}`] : [])], 14);

  const rngL = txLast >= txFirst ? `$L$${txFirst}:$L$${txLast}` : "$L$6:$L$6";
  const rngB = txLast >= txFirst ? `$B$${txFirst}:$B$${txLast}` : "$B$6:$B$6";
  const kpiStart = data.filters.length ? 7 : 6;
  const kpis: [string, Cell, string][] = [
    ["Ingresos", { formula: `SUMIFS('${txSheetName}'!${rngL},'${txSheetName}'!${rngB},"Ingreso")`, result: incomeTotal }, FMT.money],
    ["Egresos", { formula: `SUMIFS('${txSheetName}'!${rngL},'${txSheetName}'!${rngB},"Egreso")`, result: expenseTotal }, FMT.money],
    ["Ahorro neto", { formula: `B${kpiStart}-B${kpiStart + 1}`, result: net }, FMT.money],
    ["Tasa de ahorro", { formula: `IF(B${kpiStart}>0,B${kpiStart + 2}/B${kpiStart},0)`, result: incomeTotal > 0 ? net / incomeTotal : 0 }, FMT.pct],
    ["Transacciones", real.length, "0"],
  ];
  kpis.forEach(([label, value, fmt], i) => {
    const row = kpiStart + i;
    const l = summary.getCell(row, 1);
    l.value = label;
    l.font = { name: FONT, bold: true, size: 11 };
    l.fill = { type: "pattern", pattern: "solid", fgColor: { argb: C.zebra } };
    l.border = BORDER;
    const v = summary.getCell(row, 2);
    v.value = value as ExcelJS.CellValue;
    v.numFmt = fmt;
    v.border = BORDER;
    v.font = { name: FONT, bold: true, size: 12, color: { argb: label === "Ingresos" ? C.income : label === "Egresos" ? C.expense : net < 0 && label === "Ahorro neto" ? C.expense : C.title } };
  });

  // Tabla mensual
  const byMonth = new Map<string, { income: number; expense: number }>();
  for (const t of real) {
    const key = t.occurred_on.slice(0, 7);
    const cur = byMonth.get(key) ?? { income: 0, expense: 0 };
    if (t.type === "income") cur.income += t.amount_base;
    else cur.expense += t.amount_base;
    byMonth.set(key, cur);
  }
  const months = [...byMonth.keys()].sort();
  const monthHeader = kpiStart + kpis.length + 2;
  summary.getCell(monthHeader - 1, 1).value = "Evolución mensual";
  summary.getCell(monthHeader - 1, 1).font = { name: FONT, bold: true, size: 13, color: { argb: C.title } };
  const monthCols: Column[] = [
    { header: "Mes", width: 24, fmt: FMT.month },
    { header: "Ingresos", width: 18, fmt: FMT.money },
    { header: "Egresos", width: 18, fmt: FMT.money },
    { header: "Neto", width: 18, fmt: FMT.money },
    { header: "Ahorro %", width: 14, fmt: FMT.pct },
  ];
  const monthRows: Cell[][] = months.map((m, i) => {
    const v = byMonth.get(m) ?? { income: 0, expense: 0 };
    const r = monthHeader + 1 + i;
    return [
      excelDate(`${m}-01`),
      round2(v.income),
      round2(v.expense),
      { formula: `B${r}-C${r}`, result: round2(v.income - v.expense) },
      { formula: `IF(B${r}>0,D${r}/B${r},0)`, result: v.income > 0 ? (v.income - v.expense) / v.income : 0 },
    ];
  });
  const [mFirst, mLast] = writeTable(summary, monthHeader, 1, monthCols, monthRows);
  let afterMonth = monthHeader + 1;
  if (monthRows.length > 0) {
    totalRow(summary, mLast + 1, 1, 5, {
      0: "Total",
      1: { formula: `SUM(B${mFirst}:B${mLast})`, result: incomeTotal },
      2: { formula: `SUM(C${mFirst}:C${mLast})`, result: expenseTotal },
      3: { formula: `B${mLast + 1}-C${mLast + 1}`, result: net },
      4: { formula: `IF(B${mLast + 1}>0,D${mLast + 1}/B${mLast + 1},0)`, result: incomeTotal > 0 ? net / incomeTotal : 0 },
    });
    summary.getCell(mLast + 1, 5).numFmt = FMT.pct;
    afterMonth = mLast + 3;

    const png = await barsPng(months.map((m) => ({ income: byMonth.get(m)?.income ?? 0, expense: byMonth.get(m)?.expense ?? 0 })));
    const imgId = wb.addImage({ buffer: png as unknown as ExcelJS.Buffer, extension: "png" });
    summary.getCell(monthHeader - 1, 7).value = "Ingresos (verde) vs egresos (rojo) por mes";
    summary.getCell(monthHeader - 1, 7).font = { name: FONT, bold: true, size: 11, color: { argb: C.title } };
    summary.addImage(imgId, { tl: { col: 6, row: monthHeader }, ext: { width: 520, height: 244 } });
  } else {
    summary.getCell(monthHeader + 1, 1).value = "Sin movimientos en el período.";
    summary.getCell(monthHeader + 1, 1).font = { name: FONT, italic: true, color: { argb: C.muted } };
    afterMonth = monthHeader + 3;
  }

  // Egresos por categoría (+ dona)
  const byCategory = new Map<string, number>();
  for (const t of real.filter((x) => x.type === "expense")) {
    const name = lookup(data.categories, t.category_id);
    byCategory.set(name === "—" ? "Sin categoría" : name, (byCategory.get(name === "—" ? "Sin categoría" : name) ?? 0) + t.amount_base);
  }
  const catSorted = [...byCategory.entries()].sort((a, b) => b[1] - a[1]);
  const TOP = 8;
  const top = catSorted.slice(0, TOP);
  const rest = catSorted.slice(TOP).reduce((s, [, v]) => s + v, 0);
  const catList: [string, number][] = rest > 0 ? [...top, ["Otras", rest]] : top;
  const PALETTE = ["7C3AED", "3B82F6", "14B8A6", "F59E0B", "EF4444", "EC4899", "84CC16", "06B6D4", "94A3B8"];
  const colorFor = (name: string, i: number) => data.categories.find((c) => c.name === name && c.parent_id === null)?.color.replace("#", "").toUpperCase() ?? PALETTE[i % PALETTE.length] ?? "94A3B8";

  const catHeader = afterMonth + 1;
  summary.getCell(catHeader - 1, 1).value = "Egresos por categoría";
  summary.getCell(catHeader - 1, 1).font = { name: FONT, bold: true, size: 13, color: { argb: C.title } };
  const catCols: Column[] = [
    { header: "Categoría", width: 24 },
    { header: `Monto (${base})`, width: 18, fmt: FMT.money },
    { header: "% del total", width: 18, fmt: FMT.pct },
    { header: "Color", width: 18, align: "center" },
  ];
  const catRows: Cell[][] = catList.map(([name, value], i) => {
    const r = catHeader + 1 + i;
    return [name, round2(value), { formula: `IF(SUM($B$${catHeader + 1}:$B$${catHeader + catList.length})>0,B${r}/SUM($B$${catHeader + 1}:$B$${catHeader + catList.length}),0)`, result: expenseTotal > 0 ? value / expenseTotal : 0 }, ""];
  });
  const [cFirst, cLast] = writeTable(summary, catHeader, 1, catCols, catRows);
  catList.forEach(([name], i) => {
    summary.getCell(cFirst + i, 4).fill = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${colorFor(name, i)}` } };
  });
  if (catRows.length > 0) {
    totalRow(summary, cLast + 1, 1, 4, { 0: "Total", 1: { formula: `SUM(B${cFirst}:B${cLast})`, result: round2(catList.reduce((s, [, v]) => s + v, 0)) } });
    const png = await donutPng(catList.map(([name, value], i) => ({ value, color: `#${colorFor(name, i)}` })));
    const imgId = wb.addImage({ buffer: png as unknown as ExcelJS.Buffer, extension: "png" });
    summary.getCell(catHeader - 1, 7).value = "Distribución de egresos (los colores coinciden con la tabla)";
    summary.getCell(catHeader - 1, 7).font = { name: FONT, bold: true, size: 11, color: { argb: C.title } };
    summary.addImage(imgId, { tl: { col: 6, row: catHeader }, ext: { width: 244, height: 244 } });
  } else {
    summary.getCell(catHeader + 1, 1).value = "Sin egresos en el período.";
    summary.getCell(catHeader + 1, 1).font = { name: FONT, italic: true, color: { argb: C.muted } };
  }

  // ===== Presupuesto vs Real ===============================================
  const budgetCols: Column[] = [
    { header: "Mes", width: 14, fmt: FMT.month },
    { header: "Categoría", width: 26 },
    { header: `Presupuesto (${base})`, width: 20, fmt: FMT.money },
    { header: `Real (${base})`, width: 18, fmt: FMT.money },
    { header: "Diferencia", width: 16, fmt: FMT.money },
    { header: "% usado", width: 12, fmt: FMT.pct },
    { header: "Estado", width: 18 },
  ];
  titleBlock(budget, "Presupuesto vs Real", [periodText, "El gasto real considera solo el rango de fechas (no los demás filtros), para ser comparable con el presupuesto."], budgetCols.length);
  const budgetHeader = 4;
  const sortedBudgets = [...data.budgets].sort((a, b) => a.month.localeCompare(b.month) || lookup(data.categories, a.category_id).localeCompare(lookup(data.categories, b.category_id)));
  const spentOf = (month: string, categoryId: string) => round2(data.budgetActuals.filter((x) => x.month === month && x.category_id === categoryId).reduce((s, x) => s + x.spent, 0));
  const budgetRows: Cell[][] = sortedBudgets.map((b, i) => {
    const r = budgetHeader + 1 + i;
    const spent = spentOf(b.month, b.category_id);
    const pct = b.amount > 0 ? spent / b.amount : 0;
    return [
      excelDate(b.month),
      lookup(data.categories, b.category_id),
      b.amount,
      spent,
      { formula: `C${r}-D${r}`, result: round2(b.amount - spent) },
      { formula: `IF(C${r}>0,D${r}/C${r},0)`, result: pct },
      { formula: `IF(F${r}>=1,"Superado",IF(F${r}>=0.8,"Cerca del límite","En orden"))`, result: pct >= 1 ? "Superado" : pct >= 0.8 ? "Cerca del límite" : "En orden" },
    ];
  });
  if (budgetRows.length === 0) {
    budget.getCell(budgetHeader, 1).value = "No hay presupuestos en el período elegido.";
    budget.getCell(budgetHeader, 1).font = { name: FONT, italic: true, color: { argb: C.muted } };
  } else {
    const [bFirst, bLast] = writeTable(budget, budgetHeader, 1, budgetCols, budgetRows);
    const bSumP = round2(sortedBudgets.reduce((s, b) => s + b.amount, 0));
    const bSumR = round2(sortedBudgets.reduce((s, b) => s + spentOf(b.month, b.category_id), 0));
    totalRow(budget, bLast + 1, 1, 7, {
      0: "Total",
      2: { formula: `SUM(C${bFirst}:C${bLast})`, result: bSumP },
      3: { formula: `SUM(D${bFirst}:D${bLast})`, result: bSumR },
      4: { formula: `C${bLast + 1}-D${bLast + 1}`, result: round2(bSumP - bSumR) },
      5: { formula: `IF(C${bLast + 1}>0,D${bLast + 1}/C${bLast + 1},0)`, result: bSumP > 0 ? bSumR / bSumP : 0 },
    });
    budget.getCell(bLast + 1, 6).numFmt = FMT.pct;
    const rule = (formula: string, argb: string, priority: number): ExcelJS.ConditionalFormattingRule => ({
      type: "expression",
      formulae: [formula],
      priority,
      style: { fill: { type: "pattern", pattern: "solid", bgColor: { argb } } },
    });
    // Semáforo sobre "% usado": rojo ≥100%, ámbar ≥80%, verde en el resto (expresiones relativas a la primera celda).
    budget.addConditionalFormatting({
      ref: `F${bFirst}:F${bLast}`,
      rules: [rule(`F${bFirst}>=1`, C.badFill, 1), rule(`F${bFirst}>=0.8`, C.warnFill, 2), rule(`F${bFirst}<0.8`, C.okFill, 3)],
    });
    budget.views = [{ state: "frozen", ySplit: budgetHeader }];
  }

  // ===== Metas ===============================================================
  const goalCols: Column[] = [
    { header: "Meta", width: 28 },
    { header: "Moneda", width: 9, align: "center" },
    { header: "Objetivo", width: 16, fmt: FMT.money },
    { header: "Ahorrado", width: 16, fmt: FMT.money },
    { header: "Falta", width: 16, fmt: FMT.money },
    { header: "% avance", width: 12, fmt: FMT.pct },
    { header: "Fecha límite", width: 14, fmt: FMT.date, align: "center" },
    { header: "Estado", width: 14 },
    { header: "Aporte mensual sugerido", width: 24, fmt: FMT.money },
  ];
  titleBlock(goals, "Metas de ahorro", [`Estado al ${format(data.generatedAt, "d MMM yyyy", { locale: es })}`], goalCols.length);
  const goalStatus = { active: "Activa", completed: "Cumplida", paused: "En pausa" } as const;
  const goalRows: Cell[][] = data.goals.map((g, i) => {
    const r = 5 + i;
    const proj = projectGoal(g.target_amount, g.current_amount, g.deadline, data.generatedAt);
    return [
      g.name,
      g.currency,
      g.target_amount,
      g.current_amount,
      { formula: `MAX(0,C${r}-D${r})`, result: proj.remaining },
      { formula: `IF(C${r}>0,D${r}/C${r},0)`, result: g.target_amount > 0 ? g.current_amount / g.target_amount : 0 },
      g.deadline ? excelDate(g.deadline) : "",
      goalStatus[g.status],
      proj.monthlySuggestion ?? "",
    ];
  });
  if (goalRows.length === 0) {
    goals.getCell(4, 1).value = "No hay metas registradas.";
    goals.getCell(4, 1).font = { name: FONT, italic: true, color: { argb: C.muted } };
  } else {
    writeTable(goals, 4, 1, goalCols, goalRows);
    goals.views = [{ state: "frozen", ySplit: 4 }];
  }

  // ===== Deudas ==============================================================
  const debtCols: Column[] = [
    { header: "Tipo", width: 12 },
    { header: "Con quién", width: 26 },
    { header: "Descripción", width: 30 },
    { header: "Moneda", width: 9, align: "center" },
    { header: "Monto original", width: 16, fmt: FMT.money },
    { header: "Pagado", width: 16, fmt: FMT.money },
    { header: "Pendiente", width: 16, fmt: FMT.money },
    { header: "Interés anual %", width: 14, fmt: "0.00" },
    { header: "Pago mínimo", width: 14, fmt: FMT.money },
    { header: "Vencimiento", width: 14, fmt: FMT.date, align: "center" },
    { header: "Estado", width: 12 },
    { header: `Pendiente (${base})`, width: 18, fmt: FMT.money },
  ];
  titleBlock(debts, "Deudas y préstamos", [`Estado al ${format(data.generatedAt, "d MMM yyyy", { locale: es })}`], debtCols.length);
  const debtStatus = { active: "Activa", paid: "Saldada", cancelled: "Cancelada" } as const;
  const debtRows: Cell[][] = data.debts.map((d, i) => {
    const r = 5 + i;
    return [
      d.direction === "owe" ? "Yo debo" : "Me deben",
      d.counterparty,
      d.description ?? "",
      d.currency,
      d.principal,
      { formula: `E${r}-G${r}`, result: round2(d.principal - d.remaining) },
      d.remaining,
      d.interest_rate,
      d.min_payment,
      d.due_on ? excelDate(d.due_on) : "",
      debtStatus[d.status],
      round2(convert(d.remaining, d.currency, base, data.rates)),
    ];
  });
  if (debtRows.length === 0) {
    debts.getCell(4, 1).value = "No hay deudas ni préstamos registrados.";
    debts.getCell(4, 1).font = { name: FONT, italic: true, color: { argb: C.muted } };
  } else {
    const [dFirst, dLast] = writeTable(debts, 4, 1, debtCols, debtRows);
    data.debts.forEach((d, i) => {
      debts.getCell(dFirst + i, 1).font = { name: FONT, size: 10, bold: true, color: { argb: d.direction === "owe" ? C.expense : C.income } };
    });
    const sumOwe = round2(data.debts.filter((d) => d.direction === "owe" && d.status !== "cancelled").reduce((s, d) => s + convert(d.remaining, d.currency, base, data.rates), 0));
    const sumOwed = round2(data.debts.filter((d) => d.direction === "owed" && d.status !== "cancelled").reduce((s, d) => s + convert(d.remaining, d.currency, base, data.rates), 0));
    totalRow(debts, dLast + 1, 1, debtCols.length, { 0: "Yo debo", 11: { formula: `SUMIFS(L${dFirst}:L${dLast},A${dFirst}:A${dLast},"Yo debo",K${dFirst}:K${dLast},"<>Cancelada")`, result: sumOwe } });
    totalRow(debts, dLast + 2, 1, debtCols.length, { 0: "Me deben", 11: { formula: `SUMIFS(L${dFirst}:L${dLast},A${dFirst}:A${dLast},"Me deben",K${dFirst}:K${dLast},"<>Cancelada")`, result: sumOwed } });
    debts.views = [{ state: "frozen", ySplit: 4 }];
  }

  // ===== Pagos recurrentes ======================================================
  const recCols: Column[] = [
    { header: "Nombre", width: 28 },
    { header: "Tipo", width: 12 },
    { header: "Monto", width: 14, fmt: FMT.money },
    { header: "Moneda", width: 9, align: "center" },
    { header: "Cuenta", width: 20 },
    { header: "Categoría", width: 20 },
    { header: "Frecuencia", width: 18 },
    { header: "Próximo vencimiento", width: 20, fmt: FMT.date, align: "center" },
    { header: "Estado", width: 12 },
    { header: "Suscripción", width: 12, align: "center" },
    { header: `Equivalente mensual (${base})`, width: 26, fmt: FMT.money },
  ];
  titleBlock(recurring, "Pagos recurrentes y suscripciones", [`Estado al ${format(data.generatedAt, "d MMM yyyy", { locale: es })}`], recCols.length);
  const recRows: Cell[][] = data.recurring.map((p) => {
    const account = data.accounts.find((a) => a.id === p.account_id);
    const currency = account?.currency ?? base;
    return [
      p.name,
      p.type === "income" ? "Ingreso" : "Egreso",
      p.amount,
      currency,
      account?.name ?? "—",
      lookup(data.categories, p.category_id) === "—" ? "" : lookup(data.categories, p.category_id),
      describeFrequency(p.frequency, p.interval_count) || FREQUENCY_LABELS[p.frequency],
      excelDate(p.next_due_on),
      p.is_active ? "Activo" : "En pausa",
      p.is_subscription ? "Sí" : "No",
      round2(convert(p.amount, currency, base, data.rates) * monthlyFactor(p.frequency, p.interval_count)),
    ];
  });
  if (recRows.length === 0) {
    recurring.getCell(4, 1).value = "No hay pagos recurrentes registrados.";
    recurring.getCell(4, 1).font = { name: FONT, italic: true, color: { argb: C.muted } };
  } else {
    const [rFirst, rLast] = writeTable(recurring, 4, 1, recCols, recRows);
    data.recurring.forEach((p, i) => {
      recurring.getCell(rFirst + i, 2).font = { name: FONT, size: 10, bold: true, color: { argb: p.type === "income" ? C.income : C.expense } };
    });
    const subs = round2(data.recurring.filter((p) => p.is_active && p.is_subscription && p.type === "expense").reduce((s, p) => {
      const currency = data.accounts.find((a) => a.id === p.account_id)?.currency ?? base;
      return s + convert(p.amount, currency, base, data.rates) * monthlyFactor(p.frequency, p.interval_count);
    }, 0));
    totalRow(recurring, rLast + 1, 1, recCols.length, {
      0: "Suscripciones activas (equivalente mensual)",
      10: { formula: `SUMIFS(K${rFirst}:K${rLast},J${rFirst}:J${rLast},"Sí",I${rFirst}:I${rLast},"Activo",B${rFirst}:B${rLast},"Egreso")`, result: subs },
    });
    recurring.views = [{ state: "frozen", ySplit: 4 }];
  }

  // Cuentas usadas como referencia en el Resumen (saldos actuales)
  const accHeader = Math.max(summary.rowCount, cLast ?? 0) + 3;
  if (data.accounts.length > 0) {
    summary.getCell(accHeader - 1, 1).value = "Saldos actuales de tus cuentas";
    summary.getCell(accHeader - 1, 1).font = { name: FONT, bold: true, size: 13, color: { argb: C.title } };
    const accCols: Column[] = [
      { header: "Cuenta", width: 24 },
      { header: "Tipo", width: 18 },
      { header: "Moneda", width: 18, align: "center" },
      { header: "Saldo", width: 18, fmt: FMT.money },
      { header: `Saldo (${base})`, width: 14, fmt: FMT.money },
    ];
    const accRows: Cell[][] = data.accounts
      .filter((a) => !a.is_archived)
      .map((a) => [a.name, ACCOUNT_TYPE_LABELS[a.type], a.currency, a.balance, round2(convert(a.balance, a.currency, base, data.rates))]);
    const [aFirst, aLast] = writeTable(summary, accHeader, 1, accCols, accRows);
    if (accRows.length > 0) {
      totalRow(summary, aLast + 1, 1, 5, {
        0: "Total",
        4: { formula: `SUM(E${aFirst}:E${aLast})`, result: round2(data.accounts.filter((a) => !a.is_archived).reduce((s, a) => s + convert(a.balance, a.currency, base, data.rates), 0)) },
      });
    }
  }

  // Impresión: orientación horizontal y ajuste a una página de ancho
  for (const ws of wb.worksheets) {
    ws.pageSetup = { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 };
  }
  return wb;
}
