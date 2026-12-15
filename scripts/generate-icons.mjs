// Genera los iconos de la PWA a partir de un SVG (sin texto, no depende de fuentes).
// Uso:  node scripts/generate-icons.mjs
import sharp from "sharp";
import { mkdir, writeFile } from "node:fs/promises";

const GRADIENT = `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0" stop-color="#7c3aed"/><stop offset="0.55" stop-color="#3b82f6"/><stop offset="1" stop-color="#14b8a6"/>
</linearGradient></defs>`;
const GLYPH = `<g fill="none" stroke="#ffffff" stroke-width="40" stroke-linecap="round" stroke-linejoin="round">
  <polyline points="120,340 210,250 270,310 390,180"/><polyline points="320,180 390,180 390,250"/></g>`;

const svg = ({ radius, scale }) => `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">${GRADIENT}
<rect width="512" height="512" rx="${radius}" fill="url(#g)"/>
<g transform="translate(${(512 * (1 - scale)) / 2} ${(512 * (1 - scale)) / 2}) scale(${scale})">${GLYPH}</g></svg>`;

const render = (opts, size) => sharp(Buffer.from(svg(opts)), { density: 288 }).resize(size, size).png({ compressionLevel: 9 }).toBuffer();

await mkdir("public/icons", { recursive: true });
await writeFile("public/icons/icon-192.png", await render({ radius: 112, scale: 1 }, 192));
await writeFile("public/icons/icon-512.png", await render({ radius: 112, scale: 1 }, 512));
// "Maskable": a sangre y con el glifo dentro de la zona segura (80%) para que Android lo recorte sin cortar nada.
await writeFile("public/icons/icon-maskable-512.png", await render({ radius: 0, scale: 0.72 }, 512));
// Convenciones de Next (se enlazan solas en <head>)
await writeFile("src/app/icon.png", await render({ radius: 112, scale: 1 }, 512));
await writeFile("src/app/apple-icon.png", await render({ radius: 0, scale: 0.86 }, 180));
console.log("Iconos generados.");
