import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { publicEnv } from "@/lib/env";

/** Rutas accesibles sin sesión. /api/cron se autentica solo con CRON_SECRET (no hay sesión de usuario). */
const PUBLIC_PATHS = ["/login", "/registro", "/recuperar", "/auth", "/api/cron", "/offline"];
/** Rutas que no tienen sentido con sesión iniciada. */
const GUEST_ONLY_PATHS = ["/login", "/registro", "/recuperar"];

function matches(path: string, list: string[]): boolean {
  return list.some((p) => path === p || path.startsWith(`${p}/`));
}

export async function updateSession(request: NextRequest): Promise<NextResponse> {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(publicEnv.NEXT_PUBLIC_SUPABASE_URL, publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookiesToSet: { name: string; value: string; options: CookieOptions }[]) => {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // Rendimiento: getSession() lee la cookie (y solo va a la red si hay que renovar el token). getUser() hacía
  // una consulta a Supabase Auth en CADA navegación entre pestañas. Aquí solo se decide una redirección; la
  // autorización real sigue siendo estricta: el layout y las acciones/APIs validan con getUser() y los datos
  // los protege RLS, que verifica la firma del JWT en la base de datos.
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const user = session !== null;

  const path = request.nextUrl.pathname;
  const redirectTo = (pathname: string, search = ""): NextResponse => {
    const url = request.nextUrl.clone();
    url.pathname = pathname;
    url.search = search;
    const redirect = NextResponse.redirect(url);
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  };

  if (!user && !matches(path, PUBLIC_PATHS)) {
    // Las APIs responden 401 (los fetch del cliente no deben seguir una redirección al HTML de login).
    if (path.startsWith("/api/")) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
    const next = path === "/" ? "" : `?next=${encodeURIComponent(path + request.nextUrl.search)}`;
    return redirectTo("/login", next);
  }
  if (user && matches(path, GUEST_ONLY_PATHS)) {
    return redirectTo("/dashboard");
  }
  return response;
}
