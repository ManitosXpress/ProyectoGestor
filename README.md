# FinFlow · Finanzas personales

Aplicación web para gestionar tus finanzas: cuentas, transacciones, presupuestos, metas, deudas, pagos recurrentes, planificador y reportes, con exportación/importación a Excel. Interfaz en español, glassmorphism claro/oscuro, mobile-first e instalable (PWA).

**Stack:** Next.js 15 (App Router) · TypeScript estricto · Tailwind CSS · Framer Motion · Recharts · TanStack Query · React Hook Form + Zod · Supabase (PostgreSQL, Auth, Storage, RLS) · ExcelJS · Vercel.

## Funcionalidades

| Módulo | Qué hace |
|---|---|
| **Autenticación** | Registro, login, recuperar contraseña, Google (opcional), rutas protegidas por middleware |
| **Resumen** | Saldo total, ingresos/egresos/ahorro del mes, dona por categoría, evolución del saldo, ingresos vs egresos, últimas transacciones e *insights* automáticos |
| **Transacciones** | Ingreso, egreso y transferencia (incluso entre monedas); búsqueda, filtros, paginación, etiquetas y recibos en Storage privado |
| **Cuentas** | Efectivo, banco, tarjeta, ahorros, inversiones; saldo calculado por la base de datos; multimoneda con tipo de cambio editable |
| **Categorías** | Personalizables (icono, color, subcategorías); predeterminadas al registrarse |
| **Presupuestos** | Por categoría y mes, alertas al 80% y 100%, plantillas 50/30/20 y por sobres |
| **Metas** | Objetivo, fecha límite, aportes/retiros, aporte mensual sugerido |
| **Recurrentes** | Semanal/mensual/anual, generación automática (al abrir la app + cron diario), recordatorios, costo de suscripciones |
| **Deudas** | Lo que debo / me deben, pagos parciales, plan bola de nieve vs avalancha |
| **Planificador** | Calendario financiero, flujo de caja a 3–6 meses, calculadora «¿Puedo comprarlo?» |
| **Reportes** | Mes, trimestre, año o rango; comparativa con el período anterior |
| **Excel** | Exportar `.xlsx` (6 hojas, estilos, fórmulas, gráficos) respetando filtros; importar CSV/Excel con mapeo y vista previa |
| **Configuración** | Perfil, moneda base, tema, contraseña, exportar/eliminar datos, eliminar cuenta |
| **PWA** | Instalable, pantalla sin conexión, iconos adaptativos |

## Empezar en local

Requisitos: **Node 20.9+** y un proyecto de [Supabase](https://supabase.com).

1. **Base de datos** — en Supabase → *SQL Editor* pega y ejecuta **todo** [`supabase/schema_all_in_one.sql`](supabase/schema_all_in_one.sql).
2. **Variables de entorno** — copia [`.env.example`](.env.example) a `.env.local` y complétalo:

   ```powershell
   Copy-Item .env.example .env.local
   ```

3. **Instalar y ejecutar**

   ```powershell
   npm install
   npm run dev
   ```

   Abre <http://localhost:3000>, regístrate y (opcional) carga datos de demo con [`supabase/seed.sql`](supabase/seed.sql).

> Despliegue completo (Supabase, Google, GitHub, Vercel): **[docs/DEPLOY.md](docs/DEPLOY.md)**.
> Arquitectura y decisiones: **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**.

## Variables de entorno

| Variable | Tipo | Descripción |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | pública | URL del proyecto (Settings → API) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | pública | Clave `anon` (protegida por RLS) |
| `NEXT_PUBLIC_SITE_URL` | pública | URL de la app (redirects de Auth) |
| `NEXT_PUBLIC_GOOGLE_AUTH_ENABLED` | pública | `true` para mostrar el botón de Google |
| `SUPABASE_SERVICE_ROLE_KEY` | **secreta** | Solo servidor: cron y «eliminar cuenta». Nunca en el cliente |
| `CRON_SECRET` | **secreta** | Protege `/api/cron/recurring` |

## Scripts

| Comando | Acción |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` · `npm start` | Build y servidor de producción |
| `npm run typecheck` | TypeScript estricto (sin `any`) |
| `npm run lint` | ESLint |
| `npm test` | Pruebas unitarias (Vitest) de la lógica de negocio |
| `npm run db:types` | Genera `src/types/database.ts` desde Supabase (requiere CLI y `SUPABASE_PROJECT_ID`) |
| `node scripts/generate-icons.mjs` | Regenera los iconos de la PWA |

## Estructura

```
supabase/            migraciones SQL (1–7), esquema todo-en-uno y seed de demo
src/app/             rutas: (auth) · (app) protegidas · api/ (cron, export, import)
src/components/      ui/ (primitivas) · features/ por módulo · layout/ · glass/ · pwa/
src/lib/             lógica pura (planner, insights, debt-plan, import, excel), validadores Zod, Supabase
src/hooks/           consultas TanStack Query y ejecución de server actions
public/              service worker (sw.js) e iconos
```

## Seguridad

- **RLS en todas las tablas**: cada usuario solo ve y modifica sus filas; claves foráneas compuestas impiden referenciar datos ajenos.
- Columnas calculadas (saldos, progreso de metas, restante de deudas) **no son escribibles** desde el cliente.
- La `service_role` solo existe en el servidor (`server-only`).
- Bucket de recibos **privado**, con políticas por carpeta de usuario y enlaces firmados de 2 minutos.
- El service worker **no cachea** datos de la API ni páginas autenticadas.
- Cabeceras de seguridad, validación Zod en cliente y servidor, redirects internos únicamente.

## Fuera de alcance (por ahora)

- **Cuentas compartidas (pareja/familia):** requiere sustituir `user_id` por `workspace_id` + membresías con roles en todas las políticas RLS. Está diseñado como evolución futura (ver `docs/ARCHITECTURE.md`).
