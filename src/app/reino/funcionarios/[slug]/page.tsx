import Link from "next/link";
import { notFound } from "next/navigation";
import { buscarFuncionario, carregarEstado, listarOcorrencias, listarPedidos } from "@/lib/reino/dados";
import { dataHora, MOTORES_LIGADOS, NOME_ESTADO, NOME_MOTOR, NOME_STATUS_PEDIDO } from "@/lib/reino/formato";
import { FormPedido } from "@/components/reino/Formularios";
import { PaginaReino, Painel, Selo, Vazio } from "@/components/reino/ui";

const AUTONOMIA: Record<string, string> = { baixa: "Baixa", media: "Média", alta: "Alta" };

export default async function PerfilFuncionario({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-z0-9-]{2,40}$/.test(slug)) notFound();
  const f = await buscarFuncionario(slug);
  if (!f) notFound();
  const [estado, pedidos, livro] = await Promise.all([carregarEstado(), listarPedidos({ funcionarioId: f.id, limite: 10 }), listarOcorrencias({ funcionarioId: f.id, limite: 20 })]);
  const ligado = MOTORES_LIGADOS.has(f.motor_provedor);
  return (
    <PaginaReino titulo={f.nome} icone="funcionarios" subtitulo={`${f.cargo.nome}${f.departamento ? ` · ${f.departamento.nome}` : ""}`}>
      <div className="grid gap-5 xl:grid-cols-2">
        <Painel titulo="Identidade">
          <dl className="grid grid-cols-[8rem_1fr] gap-x-3 gap-y-2 text-sm">
            <dt className="text-[var(--r-texto-suave)]">Estado</dt><dd><Selo valor={f.estado} rotulo={NOME_ESTADO[f.estado]} /></dd>
            <dt className="text-[var(--r-texto-suave)]">Função</dt><dd>{f.cargo.descricao}</dd>
            <dt className="text-[var(--r-texto-suave)]">Personalidade</dt><dd>{f.personalidade || "—"}</dd>
            <dt className="text-[var(--r-texto-suave)]">Sobre</dt><dd>{f.descricao || "—"}</dd>
            <dt className="text-[var(--r-texto-suave)]">Especialidades</dt><dd>{f.especialidades.join(", ") || "—"}</dd>
            <dt className="text-[var(--r-texto-suave)]">Instruções</dt><dd className="whitespace-pre-wrap">{f.instrucoes || "Nenhuma instrução permanente."}</dd>
            <dt className="text-[var(--r-texto-suave)]">Motor</dt>
            <dd>{NOME_MOTOR[f.motor_provedor] ?? f.motor_provedor} · {f.motor_modelo}{ligado ? "" : <span className="block text-[var(--r-alerta)]">Ainda não ligado ao Reino: pedidos ficam guardados.</span>}</dd>
            <dt className="text-[var(--r-texto-suave)]">Autonomia</dt><dd>{AUTONOMIA[f.autonomia]}</dd>
            <dt className="text-[var(--r-texto-suave)]">Limite mensal</dt><dd>{Number(f.limite_custo_mensal_usd) > 0 ? `US$ ${f.limite_custo_mensal_usd}` : "Só motores gratuitos"}</dd>
            <dt className="text-[var(--r-texto-suave)]">No Reino desde</dt><dd>{dataHora(f.criado_em)}</dd>
          </dl>
        </Painel>
        <Painel titulo={`Delegar a ${f.nome}`} icone="pedidos">
          <FormPedido funcionarios={estado.funcionarios.filter((x) => x.slug === f.slug).map((x) => ({ slug: x.slug, nome: x.nome, cargo: x.cargo.nome, motorLigado: ligado }))} para={f.slug} />
        </Painel>
        <Painel titulo="Pedidos recentes" icone="pedidos">
          {pedidos.length === 0 ? <Vazio>{f.nome} ainda não recebeu pedidos.</Vazio> : (
            <ul className="space-y-2 text-sm">
              {pedidos.map((p) => (
                <li key={p.id} className="flex items-center gap-2">
                  <Selo valor={p.status} rotulo={NOME_STATUS_PEDIDO[p.status]} />
                  <Link href="/reino/pedidos" className="flex-1 truncate hover:text-[var(--r-verde)]">{p.titulo}</Link>
                  <span className="text-xs text-[var(--r-texto-suave)]">{dataHora(p.criado_em)}</span>
                </li>
              ))}
            </ul>
          )}
        </Painel>
        <Painel titulo="Histórico no Livro" icone="livro">
          {livro.length === 0 ? <Vazio>Nada registrado.</Vazio> : (
            <ul className="space-y-1.5 text-sm">
              {livro.map((o) => (
                <li key={o.id} className="flex gap-2"><span className="w-24 shrink-0 text-xs text-[var(--r-texto-suave)]">{dataHora(o.quando)}</span><span>{o.mensagem}</span></li>
              ))}
            </ul>
          )}
        </Painel>
      </div>
    </PaginaReino>
  );
}
