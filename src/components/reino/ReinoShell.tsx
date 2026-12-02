"use client";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import CenaReino from "./cena/CenaReino";
import type { Aparencia, Cargo, EstadoFuncionario, Foco } from "./cena/tipos";
import { Brasao, Icone, Selo, Sparkline, type NomeIcone } from "./ui";
import { dinheiroUsd, NOME_ESTADO, numero } from "@/lib/reino/formato";

export type FuncionarioShell = { id: string; slug: string; nome: string; cargo: Cargo; cargoNome: string; estado: EstadoFuncionario; aparencia: Aparencia };

type Props = {
  funcionarios: FuncionarioShell[];
  dono: { nome: string; aparencia: Aparencia };
  cabecalho: {
    ativos: number; total: number; comErro: number;
    consumoHojeUsd: number; tokensHoje: number; serie7d: number[];
    semana: string; consolidacao: string; pedidosAtivos: number;
  };
  children: ReactNode;
};

const MENU: { href: string; rotulo: string; icone: NomeIcone }[] = [
  { href: "/reino", rotulo: "Visão Geral", icone: "visao" },
  { href: "/reino/escritorio", rotulo: "Meu Escritório", icone: "escritorio" },
  { href: "/reino/trono", rotulo: "Sala do Trono", icone: "trono" },
  { href: "/reino/funcionarios", rotulo: "Funcionários", icone: "funcionarios" },
  { href: "/reino/pedidos", rotulo: "Pedidos", icone: "pedidos" },
  { href: "/reino/github", rotulo: "GitHub", icone: "github" },
  { href: "/reino/vercel", rotulo: "Vercel", icone: "vercel" },
  { href: "/reino/tesouraria", rotulo: "Tesouraria", icone: "tesouraria" },
  { href: "/reino/livro", rotulo: "Livro das Ocorrências", icone: "livro" },
  { href: "/reino/configuracoes", rotulo: "Configurações", icone: "config" },
];

function focoDaRota(caminho: string): Foco {
  if (caminho.startsWith("/reino/escritorio")) return "escritorio";
  if (caminho.startsWith("/reino/trono")) return "trono";
  if (caminho.startsWith("/reino/funcionarios") || caminho.startsWith("/reino/pedidos")) return "salao";
  return "geral";
}

export function ReinoShell({ funcionarios, dono, cabecalho, children }: Props) {
  const caminho = usePathname();
  const router = useRouter();
  const [selecionado, setSelecionado] = useState<string | null>(null);
  const visaoGeral = caminho === "/reino";

  // Os estados vêm do banco: a tela recarrega os dados a cada 8 s enquanto está visível.
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === "visible") router.refresh(); }, 8_000);
    return () => clearInterval(t);
  }, [router]);

  const cena = useMemo(() => funcionarios.map(({ id, nome, cargo, estado, aparencia }) => ({ id, nome, cargo, estado, aparencia })), [funcionarios]);
  const sel = funcionarios.find((f) => f.id === selecionado) ?? null;
  const consolidacao = new Date(cabecalho.consolidacao);
  const diaConsolidacao = consolidacao.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  const status = cabecalho.comErro > 0
    ? { texto: "Atenção", cor: "var(--r-alerta)", detalhe: `${cabecalho.comErro} com erro` }
    : { texto: "Operacional", cor: "var(--r-verde)", detalhe: "" };

  return (
    <div className="fixed inset-0 overflow-y-auto overflow-x-hidden bg-[var(--r-fundo)] md:overflow-hidden">
      <div className={`relative aspect-video w-full md:absolute md:inset-0 md:aspect-auto ${visaoGeral ? "" : "md:brightness-[0.55]"}`}>
        <CenaReino className="absolute inset-0" funcionarios={cena} dono={dono} foco={focoDaRota(caminho)}
          selecionado={selecionado} onSelecionar={setSelecionado} />
      </div>

      <div className="flex flex-col gap-3 py-3 md:pointer-events-none md:absolute md:inset-0 md:block md:py-0">
        {/* Cabeçalho */}
        <header className="flex flex-wrap items-stretch gap-3 px-3 md:pointer-events-auto md:absolute md:left-3 md:right-3 md:top-3 md:px-0">
          <Link href="/reino" className="flex items-center gap-3 pr-2">
            <Brasao className="h-14 w-12 drop-shadow-[0_0_8px_#3dff7a55]" />
            <span>
              <span className="reino-titulo block text-2xl font-semibold leading-tight text-[#f1e7cf]">Reino do Junto</span>
              <span className="reino-titulo block text-sm text-[var(--r-texto-suave)]">Código. Disciplina. Evolução.</span>
            </span>
          </Link>
          <div className="reino-painel flex min-w-[9.5rem] flex-col justify-center px-3 py-1.5">
            <span className="text-xs text-[var(--r-texto-suave)]">Status do Reino</span>
            <span className="reino-titulo flex items-center gap-1.5 text-lg" style={{ color: status.cor }}>
              <span className="h-2 w-2 rounded-full" style={{ background: status.cor }} />{status.texto}
              {status.detalhe && <span className="text-xs text-[var(--r-texto-suave)]">· {status.detalhe}</span>}
            </span>
          </div>
          <div className="reino-painel flex min-w-[8rem] flex-col justify-center px-3 py-1.5">
            <span className="text-xs text-[var(--r-texto-suave)]">Agentes Ativos</span>
            <span className="reino-titulo text-lg">{cabecalho.ativos} / {cabecalho.total}</span>
          </div>
          <div className="reino-painel flex min-w-[13rem] items-center gap-3 px-3 py-1.5">
            <span className="flex flex-col">
              <span className="text-xs text-[var(--r-texto-suave)]">Consumo Hoje <span className="opacity-70">(estimado)</span></span>
              <span className="reino-titulo text-lg text-[var(--r-verde)]">{dinheiroUsd(cabecalho.consumoHojeUsd)}</span>
              <span className="text-[0.7rem] text-[var(--r-texto-suave)]">{numero(cabecalho.tokensHoje)} tokens</span>
            </span>
            <Sparkline valores={cabecalho.serie7d} className="h-8 w-20" />
          </div>
          <div className="reino-painel ml-auto flex items-center gap-3 px-3 py-1.5">
            <Icone nome="calendario" className="h-7 w-7 text-[var(--r-esmeralda)]" />
            <span className="flex flex-col text-sm leading-tight">
              <span>Semana <b className="font-semibold text-[var(--r-verde-suave)]">{cabecalho.semana}</b></span>
              <span className="text-xs text-[var(--r-texto-suave)]">Quarta {diaConsolidacao}: consolidação na main, com sua aprovação</span>
            </span>
          </div>
        </header>

        {/* Menu */}
        <nav aria-label="Reino" className="reino-painel mx-3 p-1.5 md:pointer-events-auto md:absolute md:left-3 md:top-[5.75rem] md:mx-0 md:w-56">
          <ul className="grid grid-cols-2 gap-0.5 md:grid-cols-1">
            {MENU.map((m) => {
              const ativo = m.href === "/reino" ? caminho === "/reino" : caminho.startsWith(m.href);
              return (
                <li key={m.href}>
                  <Link href={m.href} aria-current={ativo ? "page" : undefined}
                    className={`flex items-center gap-2.5 rounded px-2.5 py-2 text-[0.95rem] transition-colors ${ativo ? "border border-[var(--r-borda-viva)] bg-[#0d2a19] text-[var(--r-verde)] shadow-[0_0_14px_#3dff7a22]" : "border border-transparent text-[var(--r-texto)] hover:bg-[#0b1a11]"}`}>
                    <Icone nome={m.icone} className="h-5 w-5 shrink-0" />
                    <span className="reino-titulo">{m.rotulo}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Funcionário escolhido na cena */}
        {sel && (
          <div role="dialog" aria-label={`Funcionário ${sel.nome}`} className="reino-painel mx-3 flex flex-wrap items-center gap-3 p-3 md:pointer-events-auto md:absolute md:left-1/2 md:top-[5.75rem] md:mx-0 md:-translate-x-1/2">
            <div>
              <p className="reino-titulo text-lg font-semibold text-[#f1e7cf]">{sel.nome}</p>
              <p className="text-sm text-[var(--r-texto-suave)]">{sel.cargoNome}</p>
            </div>
            <Selo valor={sel.estado} rotulo={NOME_ESTADO[sel.estado]} />
            <Link href={`/reino/funcionarios/${sel.slug}`} className="reino-botao text-sm">Ver perfil</Link>
            <Link href={`/reino/pedidos?para=${sel.slug}`} className="reino-botao text-sm">Delegar pedido</Link>
            <button type="button" onClick={() => setSelecionado(null)} className="text-sm text-[var(--r-texto-suave)] hover:text-[var(--r-texto)]" aria-label="Fechar">✕</button>
          </div>
        )}

        {children}
      </div>
    </div>
  );
}
