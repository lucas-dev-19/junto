"use client";
import type { CenaProps } from "./tipos";

/** Provisório: a cena desenhada substitui este arquivo. */
export default function CenaReino({ funcionarios, className }: CenaProps) {
  return (
    <div className={className} role="img" aria-label={`Reino do Junto com ${funcionarios.length} funcionários`}>
      <div style={{ position: "absolute", inset: 0, background: "#050806" }} />
    </div>
  );
}
