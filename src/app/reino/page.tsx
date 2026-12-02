import Link from "next/link";
import { carregarEstado, listarOcorrencias } from "@/lib/reino/dados";
import { ultimasExecucoes, ultimosCommits } from "@/lib/reino/github";
import { branchDaSemana } from "@/lib/reino/semana";
import { dinheiroUsd, ha, numero } from "@/lib/reino/formato";
import { Icone, Painel, Sparkline } from "@/components/reino/ui";

const NOME_CONCLUSAO: Record<string, string> = { success: "passou", failure: "falhou", cancelled: "cancelado", skipped: "pulado" };

export default async function VisaoGeral() {
  const semana = branchDaSemana(new Date());
  const [estado, commits, execucoes, livro] = await Promise.all([
    carregarEstado(), ultimosCommits(semana, 4), ultimasExecucoes(8), listarOcorrencias({ limite: 6 }),
  ]);
  const atividades = [
    ...livro.map((o) => ({ chave: `o${o.id}`, texto: o.mensagem, quando: o.quando, ok: o.resultado !== "falha", href: "/reino/livro" })),
    ...(execucoes ?? []).filter((e) => e.status === "completed").map((e) => ({
      chave: `e${e.id}`, texto: `${e.nome} em ${e.branch}: ${NOME_CONCLUSAO[e.conclusao ?? ""] ?? e.conclusao}`, quando: e.quando,
      ok: e.conclusao === "success" || e.conclusao === "skipped", href: e.url,
    })),
  ].sort((a, b) => b.quando.localeCompare(a.quando)).slice(0, 6);
  const c = estado.consumo;

  return (
    <>
      <div className="flex flex-col gap-3 px-3 md:pointer-events-auto md:absolute md:bottom-3 md:right-3 md:top-[52%] md:w-[21rem] md:px-0">
        <Painel titulo={`Últimos commits · ${semana}`} icone="commit">
          {commits === null ? (
            <p className="text-sm text-[var(--r-texto-suave)]">O GitHub não respondeu agora. Tento de novo em alguns minutos.</p>
          ) : commits.length === 0 ? (
            <p className="text-sm text-[var(--r-texto-suave)]">Nenhum commit nesta branch ainda.</p>
          ) : (
            <ul className="space-y-1.5">
              {commits.map((cm) => (
                <li key={cm.sha} className="flex items-baseline gap-2 text-sm">
                  <Icone nome="github" className="h-3.5 w-3.5 shrink-0 translate-y-0.5 text-[var(--r-texto-suave)]" />
                  <a href={cm.url} target="_blank" rel="noreferrer" className="flex-1 truncate hover:text-[var(--r-verde)]" title={cm.mensagem}>{cm.mensagem}</a>
                  <span className="shrink-0 text-xs text-[var(--r-texto-suave)]">{ha(cm.quando)}</span>
                </li>
              ))}
            </ul>
          )}
        </Painel>
        <Painel titulo="Últimas atividades" icone="livro" className="md:min-h-0 md:flex-1 md:overflow-y-auto reino-rolagem">
          {atividades.length === 0 ? <p className="text-sm text-[var(--r-texto-suave)]">Nada aconteceu ainda.</p> : (
            <ul className="space-y-2">
              {atividades.map((a) => (
                <li key={a.chave} className="flex gap-2 text-sm">
                  <Icone nome={a.ok ? "check" : "x"} className={`mt-0.5 h-4 w-4 shrink-0 ${a.ok ? "text-[var(--r-esmeralda)]" : "text-[var(--r-erro)]"}`} />
                  <span className="min-w-0">
                    <Link href={a.href} className="line-clamp-2 hover:text-[var(--r-verde)]">{a.texto}</Link>
                    <span className="text-xs text-[var(--r-texto-suave)]">{ha(a.quando)}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Painel>
      </div>

      <div className="mx-3 md:pointer-events-auto md:absolute md:bottom-3 md:left-3 md:mx-0 md:w-[23rem]">
        <Painel titulo="Tesouraria do Reino" icone="tesouraria">
          <div className="flex items-end gap-4">
            <div>
              <p className="reino-titulo text-3xl text-[var(--r-verde)]">{dinheiroUsd(c.hojeUsd)}</p>
              <p className="text-xs text-[var(--r-texto-suave)]">gasto hoje · {numero(c.chamadasHoje)} chamadas</p>
            </div>
            <Sparkline valores={c.serie7d} className="h-10 flex-1" />
            <div className="text-right">
              <p className="reino-titulo text-xl">{dinheiroUsd(c.mesUsd)}</p>
              <p className="text-xs text-[var(--r-texto-suave)]">este mês</p>
            </div>
          </div>
          <p className="mt-2 text-[0.7rem] text-[var(--r-texto-suave)]">Valores estimados. O Gemini gratuito não cobra; os tokens vêm do próprio Gemini.</p>
        </Painel>
      </div>

      <div className="mx-3 md:pointer-events-auto md:absolute md:bottom-4 md:left-[calc(23rem+1.5rem)] md:right-[calc(21rem+1.5rem)] md:mx-0 md:flex md:justify-center">
        {estado.audienciasPendentes > 0 ? (
          <div className="reino-painel flex items-center gap-3 px-4 py-3" style={{ borderColor: "#c9a24a88" }}>
            <Icone nome="alerta" className="h-7 w-7 text-[var(--r-ouro-claro)]" />
            <div>
              <p className="text-sm">{estado.audienciasPendentes === 1 ? "Um funcionário aguarda" : `${estado.audienciasPendentes} funcionários aguardam`} sua audiência no topo da escadaria.</p>
              <Link href="/reino/trono" className="reino-botao mt-1.5 text-sm">Ver detalhes →</Link>
            </div>
          </div>
        ) : (
          <div className="reino-painel flex items-center gap-3 px-4 py-3">
            <Icone nome="pedidos" className="h-6 w-6 text-[var(--r-esmeralda)]" />
            <p className="text-sm">
              {estado.pedidosAtivos > 0 ? `${estado.pedidosAtivos} ${estado.pedidosAtivos === 1 ? "pedido em andamento" : "pedidos em andamento"}.` : "Nenhuma audiência pendente."}
            </p>
            <Link href="/reino/pedidos" className="reino-botao text-sm">Delegar um pedido →</Link>
          </div>
        )}
      </div>
    </>
  );
}
