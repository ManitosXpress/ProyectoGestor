import sharp from "sharp";

/**
 * Gráficos como imagen PNG para incrustar en el Excel.
 * ExcelJS no genera gráficos nativos; se dibujan en SVG (sin texto, así no dependen de fuentes
 * del servidor) y se rasterizan con sharp. La leyenda y los valores van en las celdas contiguas.
 */
const DENSITY = 192; // 2x sobre los 96 dpi nominales: nítido al ampliar en Excel

async function toPng(svg: string): Promise<Buffer> {
  return sharp(Buffer.from(svg), { density: DENSITY }).png().toBuffer();
}

export interface BarPoint {
  income: number;
  expense: number;
}

export async function barsPng(points: BarPoint[], width = 640, height = 300): Promise<Buffer> {
  const pad = { top: 16, right: 16, bottom: 16, left: 16 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const max = Math.max(1, ...points.flatMap((p) => [p.income, p.expense]));
  const groupW = innerW / Math.max(1, points.length);
  const barW = Math.min(28, (groupW * 0.7) / 2);

  const grid = [0, 0.25, 0.5, 0.75, 1]
    .map((f) => `<line x1="${pad.left}" x2="${width - pad.right}" y1="${pad.top + innerH * (1 - f)}" y2="${pad.top + innerH * (1 - f)}" stroke="#e5e7eb" stroke-width="1"/>`)
    .join("");

  const bars = points
    .map((p, i) => {
      const cx = pad.left + groupW * (i + 0.5);
      const h = (v: number) => (v / max) * innerH;
      const rect = (x: number, v: number, color: string) =>
        v > 0 ? `<rect x="${x}" y="${pad.top + innerH - h(v)}" width="${barW}" height="${h(v)}" rx="4" fill="${color}"/>` : "";
      return rect(cx - barW - 2, p.income, "#10b981") + rect(cx + 2, p.expense, "#ef4444");
    })
    .join("");

  return toPng(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="#ffffff"/>${grid}${bars}</svg>`);
}

export interface DonutSlice {
  value: number;
  color: string;
}

export async function donutPng(slices: DonutSlice[], size = 300): Promise<Buffer> {
  const total = slices.reduce((s, x) => s + x.value, 0);
  const c = size / 2;
  const r = size * 0.36;
  const stroke = size * 0.18;
  const circumference = 2 * Math.PI * r;

  let offset = 0;
  const arcs =
    total <= 0
      ? `<circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="#e5e7eb" stroke-width="${stroke}"/>`
      : slices
          .filter((s) => s.value > 0)
          .map((s) => {
            const len = (s.value / total) * circumference;
            const gap = slices.length > 1 ? 2 : 0;
            const el = `<circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${s.color}" stroke-width="${stroke}" stroke-dasharray="${Math.max(0, len - gap)} ${circumference - Math.max(0, len - gap)}" stroke-dashoffset="${-offset}" transform="rotate(-90 ${c} ${c})"/>`;
            offset += len;
            return el;
          })
          .join("");

  return toPng(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><rect width="100%" height="100%" fill="#ffffff"/>${arcs}</svg>`);
}
