# FinFlow

Gestor de finanzas personales (Next.js 15 · Supabase · Tailwind · glassmorphism). En desarrollo por fases; ver [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

**Estado:** Fase 1 (arquitectura, esquema SQL y configuración).

## Uso local

Requisitos: Node 20.9+ y un proyecto de Supabase.

1. **Base de datos.** En Supabase > SQL Editor > New query, pega **todo** el contenido de
   [`supabase/schema_all_in_one.sql`](supabase/schema_all_in_one.sql) y pulsa *Run*.
   (Alternativa con CLI: `supabase link` + `supabase db push`.)
2. **Variables.** Copia `.env.example` a `.env.local` y completa los valores (Supabase > Project Settings > API).
3. **Instalar y ejecutar:**

   ```powershell
   npm install
   npm run dev
   ```

   Abre http://localhost:3000.
4. **Datos de demo (opcional).** Regístrate (Fase 2+) y ejecuta [`supabase/seed.sql`](supabase/seed.sql) en el SQL Editor.

## Scripts

| Comando | Acción |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` / `start` | Build y servidor de producción |
| `npm run typecheck` | TypeScript estricto |
| `npm run lint` | ESLint (prohíbe `any`) |
| `npm run db:types` | Genera `src/types/database.ts` desde Supabase |

## Seguridad

- La `service_role` key solo vive en variables del servidor; nunca con prefijo `NEXT_PUBLIC_`.
- Todas las tablas tienen RLS: cada usuario solo accede a sus datos.

La guía de despliegue (Auth/Google, GitHub, Vercel) se completa en la Fase 8.
