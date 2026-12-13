"use client";
import { useId } from "react";

const BALAO_A = "M4 8a6 6 0 0 1 6-6h16a6 6 0 0 1 6 6v12a6 6 0 0 1-6 6H16l-7 6v-6a6 6 0 0 1-5-6z";
const BALAO_B = "M44 28a6 6 0 0 0-6-6H22a6 6 0 0 0-6 6v12a6 6 0 0 0 6 6h10l7 6v-6a6 6 0 0 0 5-6z";

/** Tom "claro" para o fundo do app (segue o modo claro/escuro); tom "escuro" para fundo sempre escuro (marca ou noite). */
type Tom = "claro" | "escuro";

export function LogoMark({ size = 36, tom = "claro" }: { size?: number; tom?: Tom }) {
  // Dois balões de conversa que se encontram: esmeralda (ou branco) e menta; a interseção vira verde escuro.
  const clip = `jb-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" role="img" aria-label="Junto">
      <defs><clipPath id={clip}><path d={BALAO_A} /></clipPath></defs>
      <path d={BALAO_A} style={{ fill: tom === "escuro" ? "#FFFFFF" : "var(--color-realce)" }} />
      <path d={BALAO_B} style={{ fill: "var(--color-acento)" }} transform="translate(0 -4)" />
      <g clipPath={`url(#${clip})`}><path d={BALAO_B} style={{ fill: "var(--color-acento-escuro)" }} transform="translate(0 -4)" /></g>
    </svg>
  );
}

export function Logo({ size = 36, tom = "claro" }: { size?: number; tom?: Tom }) {
  return (
    <span className="inline-flex items-center gap-2">
      <LogoMark size={size} tom={tom} />
      <span className={`text-2xl font-extrabold tracking-tight ${tom === "escuro" ? "text-white" : "text-realce"}`}>junto</span>
    </span>
  );
}
