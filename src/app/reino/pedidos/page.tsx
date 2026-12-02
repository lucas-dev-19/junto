import Link from "next/link";
import { carregarEstado, listarAlteracoes, listarPedidos } from "@/lib/reino/dados";
import { dataHora, MOTORES_LIGADOS, NOME_STATUS_ALTERACAO, NOME_STATUS_PEDIDO } from "@/lib/reino/formato";
import { repetirPedido } from "../acoes";
import { FormPedido } from "@/components/reino/Formularios";
import { PaginaReino, Painel, Selo, TextoFormatado, Vazio } from "@/components/reino/ui";

export default async function Pedidos({ searchParams }: { searchParams: Promise<{ para?: string }> }) {
  const { para } = await searchParams;
  const [estado, pedidos, alteracoes] = await Promise.all([carregarEstado(), listarPedidos(), listarAlteracoes()]);
  const COR_ALTERACAO: Record<string, string> = { pendente: "na_fila", aplicando: "em_andamento", integrada: "concluido", falhou: "falhou" };
  const funcionarios = estado.funcionarios.map((f) => ({ slug: f.slug, nome: f.nome, cargo: f.cargo.nome, motorLigado: MOTORES_LIGADOS.has(f.motor_provedor) }));
  return (
    <PaginaReino titulo="Pedidos" icone="pedidos" subtitulo="Delegue trabalho a um funcionário. Ele responde com a identidade, as instruções e o motor dele.">
      <div className="grid gap-6 xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
        <Painel titulo="Novo pedido" icone="pedidos">
          <FormPedido funcionarios={funcionarios} para={para} />
          <p className="mt-3 text-xs leading-relaxed text-[var(--r-texto-suave)]">
            Todos os funcionários leem e alteram o código inteiro do Junto (menos workflows e arquivos de segredos). As alterações vão para o GitHub,
            que roda typecheck, testes e build e, se passar, integra na branch da semana em poucos minutos. O site só muda na consolidação.
          </p>
        </Painel>
        <section>
          <h2 className="reino-titulo mb-3 text-xl">Histórico</h2>
          {pedidos.length === 0 ? <Vazio>Nenhum pedido ainda. O primeiro aparece aqui assim que você delegar.</Vazio> : (
            <ul className="space-y-3">
              {pedidos.map((p) => (
                <li key={p.id} className="rounded border border-[var(--r-borda)] bg-[#030805] p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="reino-titulo text-lg">{p.titulo}</span>
                    <Selo valor={p.status} rotulo={NOME_STATUS_PEDIDO[p.status]} />
                  </div>
                  <p className="mt-0.5 text-xs text-[var(--r-texto-suave)]">
                    Para {p.funcionario ? <Link className="underline decoration-dotted hover:text-[var(--r-verde)]" href={`/reino/funcionarios/${p.funcionario.slug}`}>{p.funcionario.nome}</Link> : "—"} · {dataHora(p.criado_em)}
                    {p.motor_modelo ? ` · ${p.motor_modelo}` : ""}
                  </p>
                  <details className="mt-2 text-sm">
                    <summary className="cursor-pointer text-[var(--r-texto-suave)]">Pedido</summary>
                    <p className="mt-1 whitespace-pre-wrap">{p.descricao}</p>
                  </details>
                  {p.resposta && (
                    <details open className="mt-2 text-sm">
                      <summary className="cursor-pointer text-[var(--r-verde-suave)]">Resposta</summary>
                      <div className="mt-1"><TextoFormatado texto={p.resposta} /></div>
                    </details>
                  )}
                  {alteracoes.filter((a) => a.pedido_id === p.id).map((a) => (
                    <div key={a.id} className="mt-2 rounded border border-[var(--r-borda)] p-2 text-sm">
                      <div className="flex flex-wrap items-center gap-2">
                        <Selo valor={COR_ALTERACAO[a.status]} rotulo={NOME_STATUS_ALTERACAO[a.status]} />
                        <span className="text-xs text-[var(--r-texto-suave)]">{a.arquivos.length} {a.arquivos.length === 1 ? "arquivo alterado" : "arquivos alterados"}</span>
                        {a.pr_url && <a href={a.pr_url} target="_blank" rel="noreferrer" className="text-xs text-[var(--r-verde)] underline">ver pull request</a>}
                      </div>
                      <ul className="mt-1 font-mono text-xs text-[var(--r-texto-suave)]">{a.arquivos.map((x) => <li key={x.caminho}>{x.conteudo === null ? "− " : "± "}{x.caminho}</li>)}</ul>
                      {a.resultado && <p className="mt-1 text-xs text-[var(--r-texto-suave)]">{a.resultado}</p>}
                    </div>
                  ))}
                  {p.erro && <p className="mt-2 text-sm text-[var(--r-erro)]">{p.erro}</p>}
                  {p.status === "aguardando_motor" && <p className="mt-2 text-sm text-[var(--r-alerta)]">O motor deste funcionário ainda não está ligado ao Reino. O pedido está guardado.</p>}
                  {(p.status === "falhou" || p.status === "aguardando_motor") && (
                    <form action={repetirPedido} className="mt-2"><input type="hidden" name="pedido" value={p.id} /><button className="reino-botao text-sm">Tentar de novo</button></form>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </PaginaReino>
  );
}
