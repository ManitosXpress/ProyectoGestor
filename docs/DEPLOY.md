# Guía de despliegue: Supabase → GitHub → Vercel

Tiempo estimado: 20–30 minutos. Orden recomendado: **Supabase → GitHub → Vercel → Auth/Google → comprobaciones**.

---

## 1. Supabase

### 1.1 Crear el proyecto
1. En <https://supabase.com> → **New project**. Elige región cercana a tus usuarios y **guarda la contraseña de la base de datos**.
2. Espera a que el proyecto esté listo (1–2 min).

### 1.2 Crear el esquema
1. **SQL Editor → New query**.
2. Pega **todo** el contenido de [`supabase/schema_all_in_one.sql`](../supabase/schema_all_in_one.sql) y pulsa **Run**.
   - Incluye las 7 migraciones: tablas, funciones, triggers, RLS, bucket `receipts`, funciones de reportes y privilegios explícitos.
   - Si ya ejecutaste migraciones por separado, ejecuta solo las nuevas (`supabase/migrations/…`) en orden numérico.
3. Verifica en **Table Editor** que las 11 tablas muestran el candado de **RLS enabled**, y en **Storage** que existe el bucket `receipts` como **Private**.

### 1.3 Copiar las claves
**Project Settings → API** (o *API Keys*):
- **Project URL** → `NEXT_PUBLIC_SUPABASE_URL`
- Pestaña **Legacy**: **anon public** → `NEXT_PUBLIC_SUPABASE_ANON_KEY`, **service_role** → `SUPABASE_SERVICE_ROLE_KEY` (secreta).

### 1.4 Configurar Auth
**Authentication → URL Configuration**:
- **Site URL**: `https://TU-APP.vercel.app`
- **Redirect URLs** (añade ambas): `https://TU-APP.vercel.app/**` y `http://localhost:3000/**`

**Authentication → Providers → Email**: decide si exiges confirmar el correo (recomendado en producción).

> ⚠️ El correo integrado de Supabase tiene un límite muy bajo de envíos por hora. Para producción configura tu propio SMTP en **Authentication → SMTP Settings** (Resend, Brevo, SendGrid…).

### 1.5 Datos de demo (opcional)
Regístrate en la app y luego ejecuta [`supabase/seed.sql`](../supabase/seed.sql) en el SQL Editor: carga cuentas, 6 meses de movimientos, presupuestos, metas, deudas y recurrentes en tu usuario más reciente. Se niega a correr si ya tienes transacciones.

---

## 2. GitHub

```powershell
git init -b main
git add -A
git commit -m "FinFlow"
git remote add origin https://github.com/TU-USUARIO/TU-REPO.git
git push -u origin main
```

`.env*` está en `.gitignore`: **nunca** subas claves. Si el repositorio es público, no hay secretos en él (solo `.env.example`).

> Si `git push` responde **403**, tu sesión de Git es de otra cuenta: ejecuta `gh auth login` con la cuenta propietaria o elimina la credencial de github.com en el *Administrador de credenciales de Windows*.

---

## 3. Vercel

1. <https://vercel.com> → **Add New → Project** → importa el repositorio (inicia sesión con GitHub). Vercel detecta Next.js: no cambies el *build*.
2. **Antes de Deploy**, en *Environment Variables* añade (marca **Production, Preview y Development**):

| Variable | Tipo en Vercel | Valor |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Config | URL del proyecto |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Config | clave `anon` |
| `NEXT_PUBLIC_SITE_URL` | Config | `https://TU-APP.vercel.app` (sin `/` final) |
| `NEXT_PUBLIC_GOOGLE_AUTH_ENABLED` | Config | `false` (cámbialo a `true` en el paso 4) |
| `SUPABASE_SERVICE_ROLE_KEY` | **Secret** | clave `service_role` |
| `CRON_SECRET` | **Secret** | cadena aleatoria larga (ver abajo) |

   Generar `CRON_SECRET`:
   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
3. **Deploy**. Cada `git push` a `main` redespliega automáticamente.
4. Con la URL final, actualiza `NEXT_PUBLIC_SITE_URL` y las *Redirect URLs* de Supabase si cambió, y haz **Redeploy** (las variables nuevas solo aplican en un nuevo despliegue).

### Cron de pagos recurrentes
`vercel.json` programa `GET /api/cron/recurring` cada día a las 08:00 UTC. Vercel envía `Authorization: Bearer $CRON_SECRET` automáticamente. El plan *Hobby* permite cron diario.

Prueba manual:
```powershell
curl.exe -H "Authorization: Bearer TU_CRON_SECRET" https://TU-APP.vercel.app/api/cron/recurring
# → {"generated":0}
```

---

## 4. Login con Google (opcional)

1. <https://console.cloud.google.com> → crea un proyecto.
2. **APIs y servicios → Pantalla de consentimiento OAuth**: tipo *Externo*, nombre de la app, correo de soporte. Mientras esté en *Pruebas*, añade tu correo como usuario de prueba.
3. **Credenciales → Crear credenciales → ID de cliente de OAuth → Aplicación web**:
   - *Orígenes autorizados de JavaScript*: `https://TU-APP.vercel.app` y `http://localhost:3000`
   - *URI de redirección autorizados*: `https://<REF-DE-TU-PROYECTO>.supabase.co/auth/v1/callback`
4. Copia **Client ID** y **Client secret**.
5. Supabase → **Authentication → Providers → Google**: actívalo y pega ambos valores → **Save**.
6. Vercel → cambia `NEXT_PUBLIC_GOOGLE_AUTH_ENABLED` a `true` → **Redeploy**.

---

## 5. Comprobaciones finales

- [ ] Te registras y en **Cuentas** aparece «Efectivo»; en **Categorías**, las predeterminadas (prueba del trigger de alta).
- [ ] Creas una transacción: el saldo de la cuenta cambia; al borrarla, se revierte.
- [ ] Adjuntas un recibo y lo abres (bucket privado + URL firmada).
- [ ] **Recurrentes → Generar pendientes** crea las transacciones vencidas.
- [ ] **Exportar** descarga un `.xlsx` con 6 hojas.
- [ ] En el móvil: *Agregar a pantalla de inicio* / **Instalar app** (Configuración → Aplicación).
- [ ] Probar RLS: en el SQL Editor, `select count(*) from transactions;` como `anon` desde la API REST sin token debe devolver 0/401.

## 6. Endurecimiento antes de abrir al público

- SMTP propio y confirmación de correo activada.
- **Authentication → Policies/Password**: longitud mínima ≥ 8 y protección contra contraseñas filtradas (si tu plan la ofrece).
- Revisa **Authentication → Rate Limits**.
- Activa **backups** (plan Pro: PITR) o programa exportaciones.
- Rota la `service_role` si alguna vez se expuso, y actualízala en Vercel.
- Mantén Vercel y Supabase con 2FA.

## 7. Problemas frecuentes

| Síntoma | Causa probable |
|---|---|
| Error de `NEXT_PUBLIC_SUPABASE_URL` al iniciar | Falta la variable o tiene `/` o espacios; recuerda **Redeploy** tras cambiarla |
| «No encontramos tu perfil» en el resumen | El trigger de alta no se creó: vuelve a ejecutar el SQL completo y regístrate con un usuario nuevo |
| «permission denied for table …» (42501) al cargar o guardar | Faltan los privilegios de la migración 7 (`explicit_grants`): ejecútala en el SQL Editor |
| Los gráficos fallan / «function … does not exist» | Falta ejecutar las migraciones 5 y 6 (`dashboard_functions`, `period_series`) |
| Correos de confirmación no llegan | Límite del SMTP integrado; configura SMTP propio |
| Google: `redirect_uri_mismatch` | La URI de redirección en Google no es exactamente `https://<ref>.supabase.co/auth/v1/callback` |
| Tras iniciar sesión vuelve al login | `NEXT_PUBLIC_SITE_URL`/Redirect URLs de Supabase no coinciden con el dominio real |
| El cron responde 401 | `CRON_SECRET` ausente en Vercel o distinto al enviado |
| «Eliminar cuenta» falla | Falta `SUPABASE_SERVICE_ROLE_KEY` en Vercel |
