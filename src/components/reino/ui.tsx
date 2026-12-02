import type { ReactNode } from "react";
import { separarBlocos } from "@/lib/reino/formato";

export function Painel({ titulo, icone, children, className = "", acao }: { titulo?: string; icone?: NomeIcone; children: ReactNode; className?: string; acao?: ReactNode }) {
  return (
    <section className={`reino-painel p-3 ${className}`}>
      {titulo && (
        <header className="mb-2 flex items-center gap-2">
          {icone && <Icone nome={icone} className="h-4 w-4 text-[var(--r-esmeralda)]" />}
          <h2 className="reino-titulo flex-1 text-[1.05rem] font-semibold text-[var(--r-texto)]">{titulo}</h2>
          {acao}
        </header>
      )}
      {children}
    </section>
  );
}

/** Página comum do Reino: um painel grande ao lado do menu, por cima da cena escurecida. */
export function PaginaReino({ titulo, subtitulo, icone, children }: { titulo: string; subtitulo?: string; icone: NomeIcone; children: ReactNode }) {
  return (
    <main className="reino-painel reino-rolagem pointer-events-auto mx-3 mb-3 overflow-y-auto p-4 md:absolute md:bottom-3 md:left-[15.5rem] md:right-3 md:top-[5.75rem] md:mx-0 md:mb-0 md:p-6"
      style={{ background: "var(--r-painel-forte)" }}>
      <header className="mb-5 flex items-start gap-3 border-b border-[var(--r-borda)] pb-4">
        <Icone nome={icone} className="mt-1 h-6 w-6 text-[var(--r-verde)]" />
        <div>
          <h1 className="reino-titulo reino-brilho text-3xl font-semibold text-[var(--r-texto)]">{titulo}</h1>
          {subtitulo && <p className="mt-1 text-sm text-[var(--r-texto-suave)]">{subtitulo}</p>}
        </div>
      </header>
      {children}
    </main>
  );
}

export function Vazio({ children }: { children: ReactNode }) {
  return <p className="rounded border border-dashed border-[var(--r-borda)] p-4 text-sm text-[var(--r-texto-suave)]">{children}</p>;
}

const COR_ESTADO: Record<string, string> = {
  ocioso: "#8ea896", trabalhando: "#3dff7a", aguardando: "#e8c977", reuniao: "#7fd9a0", erro: "#ff6b4a", audiencia: "#c9a24a",
  na_fila: "#e8c977", em_andamento: "#3dff7a", concluido: "#1fb563", falhou: "#ff6b4a", cancelado: "#8ea896", aguardando_motor: "#e8c977",
  sucesso: "#1fb563", falha: "#ff6b4a", bloqueado: "#ff6b4a", pendente: "#e8c977", info: "#8ea896",
};

export function Selo({ valor, rotulo }: { valor: string; rotulo: string }) {
  const cor = COR_ESTADO[valor] ?? "#8ea896";
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-semibold" style={{ borderColor: `${cor}66`, color: cor }}>
      <span className={`h-1.5 w-1.5 rounded-full ${valor === "trabalhando" || valor === "em_andamento" ? "reino-pulso" : ""}`} style={{ background: cor }} />
      {rotulo}
    </span>
  );
}

export function Sparkline({ valores, className = "" }: { valores: number[]; className?: string }) {
  const max = Math.max(...valores, 0);
  const w = 100, h = 28;
  const pts = valores.map((v, i) => `${(i / Math.max(1, valores.length - 1)) * w},${max > 0 ? h - 3 - (v / max) * (h - 6) : h - 3}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={className} preserveAspectRatio="none" aria-hidden>
      <polyline points={pts} fill="none" stroke="var(--r-esmeralda)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function Brasao({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 72" className={className} aria-hidden>
      <defs>
        <linearGradient id="brasao-f" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#123b24" /><stop offset="1" stopColor="#04120a" /></linearGradient>
      </defs>
      <path d="M32 10 L56 18 V38 C56 54 44 64 32 70 C20 64 8 54 8 38 V18 Z" fill="url(#brasao-f)" stroke="#c9a24a" strokeWidth="2" />
      <path d="M22 9 L26 2 L30 8 L32 1 L34 8 L38 2 L42 9 Z" fill="#c9a24a" />
      <path d="M32 22 V58 M24 26 V36 C24 40 28 42 32 42 C36 42 40 40 40 36 V26 M24 26 L22 22 M40 26 L42 22 M32 22 L32 18" stroke="#3dff7a" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <path d="M26 52 H38" stroke="#3dff7a" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export type NomeIcone = "visao" | "escritorio" | "trono" | "funcionarios" | "pedidos" | "github" | "vercel" | "tesouraria" | "livro" | "config" | "calendario" | "alerta" | "commit" | "check" | "x" | "olho";

const CAMINHOS: Record<NomeIcone, ReactNode> = {
  visao: <><path d="M3 10 L12 3 L21 10 V21 H3 Z" /><path d="M9 21 V14 H15 V21" /></>,
  escritorio: <><path d="M4 21 V9 L12 3 L20 9 V21" /><path d="M8 21 V13 H16 V21" /><path d="M12 13 V21" /></>,
  trono: <><path d="M7 21 V8 L9 4 L12 7 L15 4 L17 8 V21" /><path d="M5 21 H19" /><path d="M7 14 H17" /></>,
  funcionarios: <><circle cx="9" cy="8" r="3" /><path d="M3 20 C3 15 15 15 15 20" /><circle cx="17" cy="9" r="2.5" /><path d="M16 14 C19 14 21 16 21 19" /></>,
  pedidos: <><path d="M6 3 H15 L19 7 V21 H6 Z" /><path d="M15 3 V7 H19" /><path d="M9 12 H16 M9 16 H14" /></>,
  github: <path d="M12 3 C7 3 3 7 3 12 C3 16 5.5 19 9 20.5 V17.5 C7 18 6 17 5.5 15.5 C7 16 8 16.5 9 17 C9 15.5 9.5 14.5 10.5 14 C7.5 13.5 6 12 6 9.5 C6 8.5 6.5 7.5 7 7 C7 6 7 5 7.5 4.5 C9 4.5 10 5.5 10.5 6 C11.5 5.8 12.5 5.8 13.5 6 C14 5.5 15 4.5 16.5 4.5 C17 5 17 6 17 7 C17.5 7.5 18 8.5 18 9.5 C18 12 16.5 13.5 13.5 14 C14.5 14.5 15 15.5 15 17 V20.5 C18.5 19 21 16 21 12 C21 7 17 3 12 3 Z" />,
  vercel: <path d="M12 4 L21 20 H3 Z" />,
  tesouraria: <><ellipse cx="12" cy="6" rx="7" ry="3" /><path d="M5 6 V12 C5 14 8 15 12 15 C16 15 19 14 19 12 V6" /><path d="M5 12 V18 C5 20 8 21 12 21 C16 21 19 20 19 18 V12" /></>,
  livro: <><path d="M4 4 H11 C12 4 12 5 12 6 V21 C12 20 11 19 10 19 H4 Z" /><path d="M20 4 H13 C12 4 12 5 12 6 V21 C12 20 13 19 14 19 H20 Z" /></>,
  config: <><circle cx="12" cy="12" r="3" /><path d="M12 2 V5 M12 19 V22 M2 12 H5 M19 12 H22 M4.9 4.9 L7 7 M17 17 L19.1 19.1 M4.9 19.1 L7 17 M17 7 L19.1 4.9" /></>,
  calendario: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10 H21 M8 3 V7 M16 3 V7" /><path d="M7 14 H9 M11 14 H13 M15 14 H17 M7 17 H9 M11 17 H13" /></>,
  alerta: <><path d="M12 3 L22 20 H2 Z" /><path d="M12 10 V14 M12 17 V17.5" /></>,
  commit: <><circle cx="12" cy="12" r="3.5" /><path d="M2 12 H8.5 M15.5 12 H22" /></>,
  check: <><rect x="3" y="3" width="18" height="18" rx="3" /><path d="M7 12 L10.5 15.5 L17 8.5" /></>,
  x: <><rect x="3" y="3" width="18" height="18" rx="3" /><path d="M8 8 L16 16 M16 8 L8 16" /></>,
  olho: <><path d="M2 12 C5 6 19 6 22 12 C19 18 5 18 2 12 Z" /><circle cx="12" cy="12" r="3" /></>,
};

export function Icone({ nome, className = "h-5 w-5" }: { nome: NomeIcone; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {CAMINHOS[nome]}
    </svg>
  );
}

function trechos(linha: string, chave: string): ReactNode[] {
  return linha.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((parte, i) => {
    if (/^\*\*[^*]+\*\*$/.test(parte)) return <strong key={chave + i} className="text-[#f1e7cf]">{parte.slice(2, -2)}</strong>;
    if (/^`[^`]+`$/.test(parte)) return <code key={chave + i} className="rounded bg-[#0b1a11] px-1 font-mono text-[0.85em] text-[var(--r-verde-suave)]">{parte.slice(1, -1)}</code>;
    return parte;
  });
}

/** Markdown simples das respostas (títulos, listas, negrito e código), montado como elementos React, sem HTML cru. */
export function TextoFormatado({ texto }: { texto: string }) {
  return (
    <div className="space-y-1.5 leading-relaxed">
      {separarBlocos(texto).map((b, k) => b.codigo ? (
        <pre key={`c${k}`} className="reino-rolagem overflow-x-auto rounded border border-[var(--r-borda)] bg-[#020503] p-2 font-mono text-xs leading-snug text-[var(--r-verde-suave)]">{b.linhas.join("\n")}</pre>
      ) : <LinhasFormatadas key={`t${k}`} linhas={b.linhas} />)}
    </div>
  );
}


function LinhasFormatadas({ linhas }: { linhas: string[] }) {
  return (
    <>
      {linhas.map((l, i) => {
        const t = l.trimEnd();
        if (!t.trim()) return <div key={i} className="h-1" />;
        const titulo = /^#{1,4}\s+(.*)/.exec(t);
        if (titulo) return <p key={i} className="reino-titulo pt-1 text-base font-semibold text-[#f1e7cf]">{trechos(titulo[1], `t${i}`)}</p>;
        const item = /^(\s*)([-*•]|\d+[.)])\s+(.*)/.exec(t);
        if (item) {
          return (
            <p key={i} className="flex gap-2" style={{ paddingLeft: Math.min(3, Math.floor(item[1].length / 2)) * 16 }}>
              <span className="text-[var(--r-esmeralda)]">{/\d/.test(item[2]) ? item[2] : "•"}</span>
              <span>{trechos(item[3], `l${i}`)}</span>
            </p>
          );
        }
        return <p key={i}>{trechos(t, `p${i}`)}</p>;
      })}
    </>
  );
}
