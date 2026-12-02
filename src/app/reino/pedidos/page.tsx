import Link from "next/link";
import { carregarEstado, listarPedidos } from "@/lib/reino/dados";
import { dataHora, MOTORES_LIGADOS, NOME_STATUS_PEDIDO } from "@/lib/reino/formato";
import { repetirPedido } from "../acoes";
import { FormPedido } from "@/components/reino/Formularios";
import { PaginaReino, Painel, Selo, TextoFormatado, Vazio } from "@/components/reino/ui";

export default async function Pedidos({ searchParams }: { searchParams: Promise<{ para?: string }> }) {
  const { para } = await searchParams;
  const [estado, pedidos] = await Promise.all([carregarEstado(), listarPedidos()]);
  const funcionarios = estado.funcionarios.map((f) => ({ slug: f.slug, nome: f.nome, cargo: f.cargo.nome, motorLigado: MOTORES_LIGADOS.has(f.motor_provedor) }));
  return (
    <PaginaReino titulo="Pedidos" icone="pedidos" subtitulo="Delegue trabalho a um funcionário. Ele responde com a identidade, as instruções e o motor dele.">
      <div className="grid gap-6 xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
        <Painel titulo="Novo pedido" icone="pedidos">
          <FormPedido funcionarios={funcionarios} para={para} />
          <p className="mt-3 text-xs leading-relaxed text-[var(--r-texto-suave)]">
            Nesta fase os funcionários respondem com o conhecimento do modelo: ainda não leem o repositório nem executam comandos.
            Quem usa o motor Gemini responde na hora. Quem usa o Claude Code guarda o pedido até os trabalhadores no GitHub Actions serem ligados.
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
