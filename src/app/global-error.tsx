"use client";

/** Último recurso: erro no layout raiz. Precisa trazer o próprio <html>. */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="pt-BR">
      <body style={{ fontFamily: "system-ui, sans-serif", display: "flex", minHeight: "100dvh", alignItems: "center", justifyContent: "center", textAlign: "center", padding: 24 }}>
        <div>
          <h1>Algo deu errado</h1>
          <p>Tente de novo em instantes.</p>
          <button onClick={reset} style={{ padding: "12px 24px", borderRadius: 999, border: 0, background: "#8263DC", color: "#fff", fontWeight: 700 }}>Tentar de novo</button>
        </div>
      </body>
    </html>
  );
}
