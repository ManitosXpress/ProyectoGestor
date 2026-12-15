"use client";

import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Download, FileSpreadsheet, TriangleAlert, Upload } from "lucide-react";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { findDuplicatesAction, importTransactionsAction, type ImportRow } from "@/app/(app)/transacciones/importar/actions";
import { FormError } from "@/components/auth/auth-feedback";
import { Button, buttonVariants } from "@/components/ui/button";
import { Field } from "@/components/ui/input";
import { ProgressBar } from "@/components/ui/progress-bar";
import { Segmented } from "@/components/ui/segmented";
import { Select } from "@/components/ui/select";
import { queryKeys, useAccounts, useCategories } from "@/hooks/queries";
import { formatCurrency } from "@/lib/format";
import {
  guessMapping,
  mapRows,
  type AmountMode,
  type DateFormat,
  type DecimalFormat,
  type Mapping,
  type ParsedRow,
} from "@/lib/import/mapping";
import { cn } from "@/lib/utils";

interface Parsed {
  headers: string[];
  rows: string[][];
  total: number;
  truncated: boolean;
  fileName: string;
}

type Step = "upload" | "map" | "review" | "done";

const BATCH = 500;
const TEMPLATE = "Fecha,Descripción,Monto,Categoría,Etiquetas\n2026-01-05,Sueldo,6500.00,Salario,\n2026-01-06,Supermercado,-250.50,Alimentación > Supermercado,casa;semanal\n";

const STEPS: { id: Step; label: string }[] = [
  { id: "upload", label: "Archivo" },
  { id: "map", label: "Columnas" },
  { id: "review", label: "Revisión" },
  { id: "done", label: "Listo" },
];

export function ImportWizard() {
  const queryClient = useQueryClient();
  const accounts = (useAccounts().data ?? []).filter((a) => !a.is_archived);
  const categoriesData = useCategories().data;
  const categories = useMemo(() => categoriesData ?? [], [categoriesData]);
  const fileInput = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<Step>("upload");
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [mapping, setMapping] = useState<Mapping | null>(null);
  const [accountId, setAccountId] = useState("");
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const [duplicates, setDuplicates] = useState<boolean[] | null>(null);
  const [checking, setChecking] = useState(false);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [createCategories, setCreateCategories] = useState(true);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState<{ inserted: number; created: string[]; failed: string | null } | null>(null);

  const account = accounts.find((a) => a.id === (accountId || accounts[0]?.id));
  const effectiveAccountId = account?.id ?? "";

  const rows: ParsedRow[] = useMemo(() => (parsed && mapping ? mapRows(parsed.rows, mapping) : []), [parsed, mapping]);
  const valid = useMemo(() => rows.filter((r) => r.errors.length === 0), [rows]);
  const invalidCount = rows.length - valid.length;

  // ---- 1) Subir y leer el archivo ----
  async function handleFile(file: File) {
    setError(null);
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/import/parse", { method: "POST", body: form });
      const body = (await res.json().catch(() => null)) as (Omit<Parsed, "fileName"> & { error?: string }) | null;
      if (!res.ok || !body || body.error) throw new Error(body?.error ?? "No se pudo leer el archivo.");
      setParsed({ headers: body.headers, rows: body.rows, total: body.total, truncated: body.truncated, fileName: file.name });
      setMapping(guessMapping(body.headers));
      setDuplicates(null);
      setStep("map");
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo leer el archivo.");
    } finally {
      setUploading(false);
    }
  }

  function downloadTemplate() {
    const url = URL.createObjectURL(new Blob(["﻿" + TEMPLATE], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "plantilla_finflow.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  // ---- 2) Revisión: detectar duplicados ----
  async function goReview() {
    setError(null);
    if (!effectiveAccountId) return setError("Elige la cuenta donde se importarán las transacciones.");
    if (valid.length === 0) return setError("No hay filas válidas para importar. Revisa el mapeo de columnas.");
    setChecking(true);
    const res = await findDuplicatesAction({
      accountId: effectiveAccountId,
      rows: valid.map((r) => ({ date: r.date!, type: r.type!, amount: r.amount!, note: r.note })),
    });
    setChecking(false);
    if (res.error) return setError(res.error);
    setDuplicates(res.duplicates ?? []);
    setStep("review");
  }

  const toImport = useMemo(() => valid.filter((_, i) => !(skipDuplicates && duplicates?.[i])), [valid, duplicates, skipDuplicates]);
  const duplicateCount = duplicates?.filter(Boolean).length ?? 0;

  const newCategoryNames = useMemo(() => {
    const names = new Map<string, string>();
    const known = (kind: string, name: string) => categories.some((c) => c.kind === kind && c.name.toLowerCase() === name.toLowerCase());
    for (const r of toImport) {
      const top = r.category?.split(/\s*[>/›]\s*/).filter(Boolean)[0];
      if (top && !known(r.type!, top)) names.set(`${r.type}|${top.toLowerCase()}`, top);
    }
    return [...names.values()];
  }, [toImport, categories]);

  // ---- 3) Importar por lotes ----
  async function runImport() {
    setError(null);
    const payload: ImportRow[] = toImport.map((r) => ({ date: r.date!, type: r.type!, amount: r.amount!, note: r.note, category: r.category, tags: r.tags }));
    setProgress({ done: 0, total: payload.length });
    let inserted = 0;
    const created = new Set<string>();
    let failed: string | null = null;

    for (let i = 0; i < payload.length; i += BATCH) {
      const res = await importTransactionsAction({ accountId: effectiveAccountId, createCategories, rows: payload.slice(i, i + BATCH) });
      if (res.error) {
        failed = res.error;
        break;
      }
      inserted += res.inserted ?? 0;
      res.createdCategories?.forEach((c) => created.add(c));
      setProgress({ done: inserted, total: payload.length });
    }

    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.transactions }),
      queryClient.invalidateQueries({ queryKey: queryKeys.accounts }),
      queryClient.invalidateQueries({ queryKey: queryKeys.categories }),
    ]);
    setResult({ inserted, created: [...created], failed });
    setProgress(null);
    setStep("done");
    if (!failed) toast.success(`${inserted} transacciones importadas`);
  }

  function reset() {
    setStep("upload");
    setParsed(null);
    setMapping(null);
    setDuplicates(null);
    setResult(null);
    setError(null);
    if (fileInput.current) fileInput.current.value = "";
  }

  const setMap = <K extends keyof Mapping>(key: K, value: Mapping[K]) => {
    setMapping((m) => (m ? { ...m, [key]: value } : m));
    setDuplicates(null);
  };
  const headers = parsed?.headers ?? [];

  return (
    <div className="space-y-6">
      <ol className="flex flex-wrap items-center gap-2 text-sm" aria-label="Pasos de la importación">
        {STEPS.map((s, i) => {
          const index = STEPS.findIndex((x) => x.id === step);
          return (
            <li key={s.id} aria-current={s.id === step ? "step" : undefined} className={cn("flex items-center gap-2 rounded-full px-3 py-1.5 font-medium", s.id === step ? "bg-primary text-primary-foreground" : i < index ? "bg-income/15 text-income" : "bg-foreground/10 text-muted-foreground")}>
              <span className="font-bold">{i + 1}</span> {s.label}
            </li>
          );
        })}
      </ol>

      <FormError message={error} />

      {step === "upload" && (
        <section className="glass space-y-4 p-6">
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const f = e.dataTransfer.files[0];
              if (f) void handleFile(f);
            }}
            className={cn("flex cursor-pointer flex-col items-center gap-3 rounded-3xl border-2 border-dashed p-10 text-center transition-colors focus-within:ring-2 focus-within:ring-ring", dragging ? "border-primary bg-primary/10" : "border-border hover:bg-foreground/5")}
          >
            <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/15 text-primary">
              <Upload className="h-8 w-8" aria-hidden />
            </span>
            <span className="text-lg font-semibold">{uploading ? "Leyendo archivo…" : "Arrastra tu archivo o haz clic para elegirlo"}</span>
            <span className="text-sm text-muted-foreground">CSV o Excel (.xlsx) · hasta 5 MB y 3.000 filas · la primera fila debe tener los encabezados</span>
            <input
              ref={fileInput}
              type="file"
              accept=".csv,.xlsx,text/csv"
              className="sr-only"
              disabled={uploading}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleFile(f);
              }}
            />
          </label>
          <Button variant="ghost" onClick={downloadTemplate}>
            <Download className="h-4 w-4" aria-hidden /> Descargar plantilla CSV de ejemplo
          </Button>
        </section>
      )}

      {step === "map" && parsed && mapping && (
        <>
          <section className="glass space-y-5 p-6">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <FileSpreadsheet className="h-5 w-5" aria-hidden />
              <span className="font-medium text-foreground">{parsed.fileName}</span> · {parsed.total} filas
            </div>
            {parsed.truncated && (
              <p role="alert" className="flex items-start gap-2 text-sm text-amber-600 dark:text-amber-400">
                <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> El archivo tiene más de 3.000 filas: se importarán solo las primeras 3.000. Divide el archivo para el resto.
              </p>
            )}

            <Field label="Cuenta de destino *" htmlFor="imp-account">
              <Select id="imp-account" value={effectiveAccountId} onChange={(e) => setAccountId(e.target.value)}>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.currency})
                  </option>
                ))}
              </Select>
              <p className="text-xs text-muted-foreground">Los montos se asumen en la moneda de esta cuenta.</p>
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <ColSelect headers={headers} id="imp-date" label="Fecha" required value={mapping.date} onChange={(v) => setMap("date", v)} />
              <ColSelect headers={headers} id="imp-desc" label="Descripción / nota" value={mapping.description} onChange={(v) => setMap("description", v)} />
              <ColSelect headers={headers} id="imp-cat" label="Categoría" value={mapping.category} onChange={(v) => setMap("category", v)} />
              <ColSelect headers={headers} id="imp-tags" label="Etiquetas (separadas por ; o ,)" value={mapping.tags} onChange={(v) => setMap("tags", v)} />
            </div>

            <div className="space-y-3 rounded-2xl border border-border p-4">
              <Segmented<AmountMode>
                label="Cómo vienen los montos"
                value={mapping.amountMode}
                onChange={(v) => setMap("amountMode", v)}
                options={[
                  { value: "signed", label: "Con signo (−/+)" },
                  { value: "typed", label: "Monto + tipo" },
                  { value: "split", label: "Ingreso / Egreso" },
                ]}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                {mapping.amountMode !== "split" && <ColSelect headers={headers} id="imp-amount" label="Monto" required value={mapping.amount} onChange={(v) => setMap("amount", v)} />}
                {mapping.amountMode === "typed" && <ColSelect headers={headers} id="imp-type" label="Tipo (ingreso/egreso)" required value={mapping.type} onChange={(v) => setMap("type", v)} />}
                {mapping.amountMode === "split" && (
                  <>
                    <ColSelect headers={headers} id="imp-income" label="Columna de ingresos" required value={mapping.income} onChange={(v) => setMap("income", v)} />
                    <ColSelect headers={headers} id="imp-expense" label="Columna de egresos" required value={mapping.expense} onChange={(v) => setMap("expense", v)} />
                  </>
                )}
              </div>
              {mapping.amountMode === "signed" && (
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" className="h-4 w-4 accent-[hsl(var(--primary))]" checked={mapping.invertSign} onChange={(e) => setMap("invertSign", e.target.checked)} />
                  Invertir signos (mi archivo usa positivo para los gastos)
                </label>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Formato de fecha" htmlFor="imp-datefmt">
                <Select id="imp-datefmt" value={mapping.dateFormat} onChange={(e) => setMap("dateFormat", e.target.value as DateFormat)}>
                  <option value="auto">Automático</option>
                  <option value="dmy">día/mes/año (31/12/2026)</option>
                  <option value="mdy">mes/día/año (12/31/2026)</option>
                </Select>
              </Field>
              <Field label="Formato de números" htmlFor="imp-decimal">
                <Select id="imp-decimal" value={mapping.decimal} onChange={(e) => setMap("decimal", e.target.value as DecimalFormat)}>
                  <option value="auto">Automático</option>
                  <option value="comma">1.234,56 (coma decimal)</option>
                  <option value="dot">1,234.56 (punto decimal)</option>
                </Select>
              </Field>
            </div>
          </section>

          <section className="glass space-y-3 p-6" aria-label="Vista previa">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">Vista previa</h2>
              <p className="text-sm">
                <span className="font-semibold text-income">{valid.length} válidas</span>
                {invalidCount > 0 && <span className="font-semibold text-expense"> · {invalidCount} con errores (se omitirán)</span>}
              </p>
            </div>
            <PreviewTable rows={rows.slice(0, 8)} currency={account?.currency ?? "BOB"} />
          </section>

          <div className="flex flex-wrap justify-between gap-2">
            <Button variant="outline" onClick={reset}>
              Cambiar archivo
            </Button>
            <Button onClick={goReview} loading={checking} disabled={valid.length === 0}>
              Revisar y continuar
            </Button>
          </div>
        </>
      )}

      {step === "review" && parsed && (
        <>
          <section className="glass space-y-4 p-6">
            <h2 className="text-lg font-semibold">Resumen de la importación</h2>
            <dl className="grid gap-3 sm:grid-cols-3">
              <Stat label="Se importarán" value={toImport.length} tone="income" />
              <Stat label="Duplicados detectados" value={duplicateCount} tone="neutral" />
              <Stat label="Filas con errores" value={invalidCount} tone={invalidCount > 0 ? "expense" : "neutral"} />
            </dl>
            <div className="space-y-2">
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[hsl(var(--primary))]" checked={skipDuplicates} onChange={(e) => setSkipDuplicates(e.target.checked)} />
                <span>
                  Omitir duplicados
                  <span className="block text-xs text-muted-foreground">Misma fecha, tipo, monto y nota que una transacción que ya tienes en esta cuenta.</span>
                </span>
              </label>
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[hsl(var(--primary))]" checked={createCategories} onChange={(e) => setCreateCategories(e.target.checked)} />
                <span>
                  Crear las categorías que no existan
                  <span className="block text-xs text-muted-foreground">
                    {newCategoryNames.length > 0
                      ? createCategories
                        ? `Se crearán: ${newCategoryNames.slice(0, 8).join(", ")}${newCategoryNames.length > 8 ? "…" : ""}`
                        : `${newCategoryNames.length} nombres sin coincidencia quedarán sin categoría.`
                      : "Todas las categorías del archivo ya existen (o no se usó esa columna)."}
                  </span>
                </span>
              </label>
            </div>
            <p className="text-sm text-muted-foreground">
              Destino: <strong className="text-foreground">{account?.name}</strong>. Los saldos de la cuenta se actualizarán automáticamente.
            </p>
            {progress && (
              <div className="space-y-1" aria-live="polite">
                <ProgressBar value={(progress.done / Math.max(1, progress.total)) * 100} tone="neutral" label="Progreso de la importación" />
                <p className="text-xs text-muted-foreground">
                  {progress.done} de {progress.total}
                </p>
              </div>
            )}
          </section>
          <div className="flex flex-wrap justify-between gap-2">
            <Button variant="outline" onClick={() => setStep("map")} disabled={progress !== null}>
              Volver
            </Button>
            <Button onClick={runImport} loading={progress !== null} disabled={toImport.length === 0}>
              Importar {toImport.length} transacciones
            </Button>
          </div>
        </>
      )}

      {step === "done" && result && (
        <section className="glass flex flex-col items-center gap-3 px-6 py-12 text-center" role="status">
          {result.failed ? <TriangleAlert className="h-12 w-12 text-amber-500" aria-hidden /> : <CheckCircle2 className="h-12 w-12 text-income" aria-hidden />}
          <h2 className="text-2xl font-bold">{result.failed ? "Importación incompleta" : "¡Importación completada!"}</h2>
          <p className="text-muted-foreground">
            Se importaron <strong className="text-foreground">{result.inserted}</strong> transacciones
            {result.created.length > 0 && ` y se crearon ${result.created.length} categorías`}.
          </p>
          {result.failed && <p className="max-w-md text-sm text-expense">{result.failed} Los lotes anteriores sí se guardaron; no vuelvas a importar esas filas (se omitirían como duplicadas).</p>}
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            <Link href="/transacciones" className={buttonVariants()}>
              Ver transacciones
            </Link>
            <Button variant="outline" onClick={reset}>
              Importar otro archivo
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}

function ColSelect({
  headers,
  id,
  label,
  value,
  onChange,
  required,
}: {
  headers: string[];
  id: string;
  label: string;
  value: number | null;
  onChange: (v: number | null) => void;
  required?: boolean;
}) {
  return (
    <Field label={`${label}${required ? " *" : ""}`} htmlFor={id}>
      <Select id={id} value={value === null ? "" : String(value)} onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}>
        <option value="">— No usar —</option>
        {headers.map((h, i) => (
          <option key={i} value={i}>
            {h}
          </option>
        ))}
      </Select>
    </Field>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone: "income" | "expense" | "neutral" }) {
  return (
    <div className="rounded-2xl border border-border p-4">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn("text-3xl font-extrabold tabular-nums", tone === "income" && "text-income", tone === "expense" && "text-expense")}>{value}</dd>
    </div>
  );
}

function PreviewTable({ rows, currency }: { rows: ParsedRow[]; currency: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[34rem] text-sm">
        <thead>
          <tr className="border-b border-border text-left text-xs text-muted-foreground">
            <th scope="col" className="py-2 pr-2 font-medium">Fila</th>
            <th scope="col" className="px-2 font-medium">Fecha</th>
            <th scope="col" className="px-2 font-medium">Tipo</th>
            <th scope="col" className="px-2 text-right font-medium">Monto</th>
            <th scope="col" className="px-2 font-medium">Nota</th>
            <th scope="col" className="px-2 font-medium">Categoría</th>
            <th scope="col" className="pl-2 font-medium">Estado</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.line} className={cn("border-b border-border/50 last:border-0", r.errors.length > 0 && "bg-expense/5")}>
              <td className="py-2 pr-2 text-muted-foreground">{r.line}</td>
              <td className="px-2">{r.date ?? "—"}</td>
              <td className={cn("px-2 font-medium", r.type === "income" ? "text-income" : r.type === "expense" ? "text-expense" : "")}>{r.type === "income" ? "Ingreso" : r.type === "expense" ? "Egreso" : "—"}</td>
              <td className="px-2 text-right tabular-nums">{r.amount !== null ? formatCurrency(r.amount, currency) : "—"}</td>
              <td className="max-w-[12rem] truncate px-2">{r.note ?? ""}</td>
              <td className="px-2">{r.category ?? ""}</td>
              <td className="pl-2 text-xs">{r.errors.length > 0 ? <span className="text-expense">{r.errors.join(" · ")}</span> : <span className="text-income">OK</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
