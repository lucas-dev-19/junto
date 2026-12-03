import { LogoMark } from "@/components/Logo";

/** Aparece na hora em que a pessoa toca numa conversa ou aba, enquanto a tela carrega: o toque nunca parece "não funcionar". */
export default function Carregando() {
  return (
    <div role="status" aria-label="Carregando" className="m-auto flex flex-col items-center gap-3 p-8 text-tinta-suave">
      <span className="pulso inline-block"><LogoMark size={48} /></span>
      <span className="text-sm font-semibold">Carregando…</span>
    </div>
  );
}
