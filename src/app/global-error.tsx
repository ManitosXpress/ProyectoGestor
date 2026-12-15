"use client";

/** Último recurso: falla el layout raíz, así que debe traer su propio <html> y estilos mínimos. */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="es">
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif", background: "#0a0d1c", color: "#f4f6fb", display: "flex", minHeight: "100vh", alignItems: "center", justifyContent: "center", padding: 24 }}>
        <div style={{ maxWidth: 420, textAlign: "center" }}>
          <h1 style={{ fontSize: 24 }}>Algo salió mal</h1>
          <p style={{ opacity: 0.8 }}>Ocurrió un error crítico. Recarga para continuar; tus datos están a salvo.</p>
          <button onClick={reset} style={{ marginTop: 12, padding: "10px 20px", borderRadius: 12, border: 0, background: "#7c3aed", color: "#fff", fontWeight: 600, cursor: "pointer" }}>
            Reintentar
          </button>
        </div>
      </body>
    </html>
  );
}
