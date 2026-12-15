# FinFlow · Arquitectura

## 1. Estructura de carpetas

```
proyectoGestor/
├─ supabase/
│  ├─ migrations/                       # SQL versionado (orden numérico)
│  │  ├─ ..0001_types_and_tables.sql        tipos, tablas, FKs compuestas, índices
│  │  ├─ ..0002_functions_and_triggers.sql  saldos, conversión de moneda, recurrentes, alta de usuario
│  │  ├─ ..0003_rls_and_privileges.sql      RLS + privilegios por columna
│  │  ├─ ..0004_storage_receipts.sql        bucket privado "receipts" + políticas
│  │  ├─ ..0005_dashboard_functions.sql     monthly_summary, category_spending
│  │  ├─ ..0006_period_series.sql           period_series (reportes y proyección)
│  │  └─ ..0007_explicit_grants.sql         GRANTs explícitos (proyectos nuevos de Supabase no los dan)
│  ├─ schema_all_in_one.sql             # las 7 migraciones concatenadas (SQL Editor)
│  └─ seed.sql                          # datos de demo
├─ src/
│  ├─ app/
│  │  ├─ (auth)/                        login, registro, recuperar, restablecer + server actions
│  │  ├─ (app)/                         área protegida: dashboard, transacciones (+importar), cuentas,
│  │  │                                 categorias, presupuestos, metas, recurrentes, deudas,
│  │  │                                 planificador, reportes, configuracion (cada una con actions.ts)
│  │  ├─ api/                           cron/recurring · export/excel · import/parse
│  │  ├─ auth/callback/                 intercambio de código (correo, recuperación, Google)
│  │  ├─ manifest.ts · offline/ · error.tsx · not-found.tsx
│  ├─ components/
│  │  ├─ ui/                            primitivas (button, input, dialog, select, progress…)
│  │  ├─ features/<módulo>/             vistas y diálogos por dominio
│  │  ├─ layout/ · glass/ · pwa/        shell, fondo animado, instalación PWA
│  ├─ lib/
│  │  ├─ supabase/                      client · server · admin (service_role, server-only) · middleware
│  │  ├─ excel/                         generador .xlsx, gráficos PNG, lectura de datos
│  │  ├─ import/                        mapeo de columnas y lectura CSV/XLSX
│  │  ├─ validators/                    esquemas Zod compartidos cliente+servidor
│  │  ├─ planner.ts · insights.ts · debt-plan.ts · goals.ts · recurring.ts · periods.ts …  (lógica pura, con tests)
│  ├─ hooks/                            consultas TanStack Query y `useRunAction`
│  └─ types/db.ts                       tipos de filas (sustituibles por `npm run db:types`)
├─ public/                              sw.js e iconos de la PWA
├─ docs/                                ARCHITECTURE.md · DEPLOY.md
└─ .env.example · vercel.json · next.config.ts · tailwind.config.ts · vitest.config.ts
```

## 2. Decisiones clave

| Tema | Decisión | Motivo |
|---|---|---|
| Aislamiento de datos | `user_id` en cada tabla + RLS `user_id = auth.uid()` + **FKs compuestas** `(x_id, user_id)` | Impiden que un usuario referencie cuentas/categorías de otro, aun conociendo el UUID. |
| Saldos | `accounts.balance` mantenido por triggers (alta/edición/borrado de transacciones, transferencias incluidas) | Lectura O(1) y consistencia garantizada en BD, sin depender del cliente. |
| Escritura protegida | `UPDATE` por columna: el cliente no puede tocar `balance`, `current_amount`, `remaining`, `next_due_on`, `currency` de cuentas | Defensa en profundidad: aunque falle la UI, no se puede falsificar un saldo. |
| Multimoneda | Cada transacción hereda la moneda de su cuenta y guarda `exchange_rate` y `amount_base` (moneda base del perfil), calculados en BD | Reportes y presupuestos suman `amount_base`; cambiar tasas/moneda base → `rpc('recalculate_base_amounts')`. |
| Transferencias | Tipo `transfer` con `to_account_id` y `to_amount` (se calcula con la tasa si las monedas difieren; editable) | Soporta BOB→USD sin perder exactitud. |
| Subcategorías | `categories.parent_id` (1 nivel) | Un solo CRUD para categorías y subcategorías. |
| Recurrentes | `generate_recurring_transactions()` (RPC). La app la llama al abrir; Vercel Cron la llama para todos con `service_role` | Funciona aunque el usuario no abra la app. La n-ésima fecha se calcula desde el inicio (sin deriva 31→28). |
| Deudas | `remaining = principal − pagos`; bola de nieve / avalancha se calculan en la app con `interest_rate` y `min_payment` | Las estrategias son lógica de presentación, no de datos. |
| Recibos | Bucket privado, ruta `{user_id}/{transaction_id}/{archivo}`, URLs firmadas de corta vida | Nadie accede a recibos ajenos; `receipt_path` debe empezar con el propio uid (CHECK). |
| Service role | Solo en `lib/supabase/admin.ts` (`server-only`) | El build falla si se importa desde un Client Component. |
| Cuentas compartidas (opcional #17) | **Diferido.** Requiere pasar de `user_id` a `workspace_id` + tabla de miembros/roles en todas las políticas | Se decide en Fase 8 para no complicar las RLS antes de tiempo. |

## 3. Modelo de datos

```mermaid
erDiagram
  profiles ||--o{ accounts : tiene
  profiles ||--o{ categories : tiene
  profiles ||--o{ exchange_rates : define
  categories ||--o{ categories : subcategorias
  accounts ||--o{ transactions : origen
  accounts ||--o{ transactions : destino_transfer
  categories ||--o{ transactions : clasifica
  recurring_payments ||--o{ transactions : genera
  categories ||--o{ budgets : presupuesto_mensual
  goals ||--o{ goal_contributions : aportes
  debts ||--o{ debt_payments : pagos
  accounts ||--o{ recurring_payments : cargo
```

## 4. Seguridad (resumen)

- RLS activado en las 11 tablas; `anon` sin acceso a `public`.
- Triggers/funciones internas son `SECURITY DEFINER` con `search_path = ''` y sin `EXECUTE` para clientes.
- RPCs expuestas (solo `authenticated`): `generate_recurring_transactions`, `recalculate_base_amounts`, `restore_default_categories`, `delete_my_data`, `monthly_summary`, `category_spending`, `period_series`.
- Storage: políticas por carpeta `uid`.
- Headers de seguridad en `next.config.ts`; validación de env con Zod.
- Service worker sin caché de datos autenticados; `/api/*` responde 401 (no redirige) sin sesión; `/api/cron` se autentica con `CRON_SECRET`.

## 5. Estado del proyecto

| Fase | Contenido | Estado |
|---|---|---|
| 1 | Arquitectura, esquema SQL, configuración | ✅ |
| 2 | Autenticación y layout glassmorphism | ✅ |
| 3 | Cuentas, categorías y transacciones | ✅ |
| 4 | Dashboard y gráficos | ✅ |
| 5 | Presupuestos, metas, recurrentes y deudas | ✅ |
| 6 | Planificador y reportes | ✅ |
| 7 | Exportar/importar Excel | ✅ |
| 8 | PWA, configuración, pulido y despliegue | ✅ |
| — | Cuentas compartidas (opcional #17) | ⏳ Pendiente de diseño |

### Evolución: cuentas compartidas
Requiere `workspaces` + `workspace_members (role)`, sustituir `user_id` por `workspace_id` en cada tabla y reescribir las políticas RLS como «el usuario es miembro del workspace (con rol suficiente)». Los triggers y funciones RPC deben recibir el workspace activo. Es un cambio transversal: conviene hacerlo como migración dedicada y con pruebas de RLS.
