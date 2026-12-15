import { describe, expect, it } from "vitest";
import { duplicateKey, guessMapping, mapRows, parseAmount, parseDate, parseType } from "@/lib/import/mapping";

describe("parseAmount", () => {
  it.each([
    ["1234.56", 1234.56],
    ["1.234,56", 1234.56],
    ["1,234.56", 1234.56],
    ["-45,50", -45.5],
    ["(100.00)", -100],
    ["Bs 1.500,00", 1500],
    ["12-", -12],
    ["1.234.567,89", 1234567.89],
  ])("interpreta %s", (raw, expected) => expect(parseAmount(raw)).toBeCloseTo(expected, 2));

  it("rechaza texto y vacíos", () => {
    expect(parseAmount("abc")).toBeNull();
    expect(parseAmount("")).toBeNull();
  });

  it("respeta el formato forzado", () => {
    expect(parseAmount("1.234", "comma")).toBe(1234);
    expect(parseAmount("1,234", "dot")).toBe(1234);
  });
});

describe("parseDate", () => {
  it("acepta ISO, dd/MM/yyyy y años de 2 dígitos", () => {
    expect(parseDate("2026-12-14")).toBe("2026-12-14");
    expect(parseDate("14/12/2026")).toBe("2026-12-14");
    expect(parseDate("3/4/26")).toBe("2026-04-03");
    expect(parseDate("2026-12-14T10:00:00Z")).toBe("2026-12-14");
  });
  it("detecta mm/dd cuando el día no cabe como mes", () => {
    expect(parseDate("12/31/2026")).toBe("2026-12-31");
    expect(parseDate("03/04/2026", "mdy")).toBe("2026-03-04");
  });
  it("rechaza fechas imposibles", () => {
    expect(parseDate("31/02/2026")).toBeNull();
    expect(parseDate("hola")).toBeNull();
  });
});

describe("parseType", () => {
  it("reconoce palabras en español e inglés", () => {
    expect(parseType("Gasto")).toBe("expense");
    expect(parseType("INGRESO")).toBe("income");
    expect(parseType("Débito")).toBe("expense");
    expect(parseType("otra cosa")).toBeNull();
  });
});

describe("guessMapping + mapRows", () => {
  const headers = ["Fecha", "Descripción", "Débito", "Crédito", "Categoría"];
  const mapping = guessMapping(headers);

  it("detecta columnas separadas de ingreso/egreso", () => {
    expect(mapping.amountMode).toBe("split");
    expect(mapping.date).toBe(0);
  });

  it("convierte filas válidas e informa errores en las inválidas", () => {
    const rows = mapRows(
      [
        ["14/12/2026", "Café", "25,50", "", "Alimentación"],
        ["15/12/2026", "Sueldo", "", "6.500,00", ""],
        ["xx", "mal", "", "", ""],
      ],
      mapping,
    );
    expect(rows[0]).toMatchObject({ date: "2026-12-14", type: "expense", amount: 25.5, errors: [] });
    expect(rows[1]).toMatchObject({ type: "income", amount: 6500, errors: [] });
    expect(rows[2]?.errors.length).toBeGreaterThan(0);
  });

  it("modo con signo y signo invertido", () => {
    const m = { ...guessMapping(["Fecha", "Monto"]), amountMode: "signed" as const };
    expect(mapRows([["2026-01-01", "-10"]], m)[0]).toMatchObject({ type: "expense", amount: 10 });
    expect(mapRows([["2026-01-01", "-10"]], { ...m, invertSign: true })[0]).toMatchObject({ type: "income", amount: 10 });
  });
});

describe("duplicateKey", () => {
  it("ignora mayúsculas y espacios de la nota", () => {
    const a = duplicateKey({ date: "2026-01-01", type: "expense", amount: 10, note: " Café " });
    const b = duplicateKey({ date: "2026-01-01", type: "expense", amount: 10, note: "café" });
    expect(a).toBe(b);
  });
});
