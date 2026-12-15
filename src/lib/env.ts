import { z } from "zod";

/**
 * Variables públicas: seguras para el navegador.
 * Next.js solo inlinea `process.env.NEXT_PUBLIC_*` si se referencian literalmente,
 * por eso se listan una a una en vez de pasar `process.env` completo.
 */
const publicSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(20),
  NEXT_PUBLIC_SITE_URL: z.string().url().default("http://localhost:3000"),
  /** "true" cuando Google está configurado en Supabase (Authentication > Providers). */
  NEXT_PUBLIC_GOOGLE_AUTH_ENABLED: z
    .string()
    .optional()
    .transform((v) => v === "true"),
});

export const publicEnv = publicSchema.parse({
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  NEXT_PUBLIC_GOOGLE_AUTH_ENABLED: process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED,
});
