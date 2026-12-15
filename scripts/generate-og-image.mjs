// Genera la imagen de vista previa (WhatsApp, redes) -> src/app/opengraph-image.png (1200x630).
// Se ejecuta una vez en local y el PNG se versiona; el servidor no necesita fuentes.
// Uso:  node scripts/generate-og-image.mjs
import sharp from "sharp";
import { writeFile } from "node:fs/promises";

const FONT = "Segoe UI, Arial, Helvetica, sans-serif";
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1e1b4b"/><stop offset="0.55" stop-color="#0f2a5e"/><stop offset="1" stop-color="#064e4b"/></linearGradient>
  <linearGradient id="logo" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7c3aed"/><stop offset="0.55" stop-color="#3b82f6"/><stop offset="1" stop-color="#14b8a6"/></linearGradient>
  <filter id="blur" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="70"/></filter>
</defs>
<rect width="1200" height="630" fill="url(#bg)"/>
<circle cx="1020" cy="90" r="210" fill="#8b5cf6" opacity="0.45" filter="url(#blur)"/>
<circle cx="130" cy="560" r="220" fill="#14b8a6" opacity="0.35" filter="url(#blur)"/>
<circle cx="640" cy="330" r="190" fill="#3b82f6" opacity="0.25" filter="url(#blur)"/>
<rect x="80" y="110" width="1040" height="410" rx="48" fill="#ffffff" fill-opacity="0.08" stroke="#ffffff" stroke-opacity="0.25" stroke-width="2"/>
<g transform="translate(140 175)">
  <rect width="150" height="150" rx="36" fill="url(#logo)"/>
  <g transform="scale(0.293)" fill="none" stroke="#fff" stroke-width="40" stroke-linecap="round" stroke-linejoin="round">
    <polyline points="120,340 210,250 270,310 390,180"/><polyline points="320,180 390,180 390,250"/>
  </g>
</g>
<text x="325" y="272" font-family="${FONT}" font-size="104" font-weight="800" fill="#ffffff">FinFlow</text>
<text x="140" y="395" font-family="${FONT}" font-size="46" font-weight="600" fill="#e0e7ff">Tus finanzas personales, claras y bajo control</text>
<text x="140" y="458" font-family="${FONT}" font-size="30" fill="#a5b4fc">Cuentas · Presupuestos · Metas · Deudas · Reportes</text>
</svg>`;

await writeFile("src/app/opengraph-image.png", await sharp(Buffer.from(svg), { density: 144 }).resize(1200, 630).png({ compressionLevel: 9 }).toBuffer());
console.log("Imagen OG generada.");
