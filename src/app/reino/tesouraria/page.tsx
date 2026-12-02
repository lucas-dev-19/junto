import { carregarEstado } from "@/lib/reino/dados";
import { LIMITE_DIARIO_PEDIDOS } from "@/lib/reino/motor";
import { dinheiroUsd, numero } from "@/lib/reino/formato";
import { PaginaReino, Painel, Sparkline, Vazio } from "@/components/reino/ui";

export default async function Tesouraria() {
  const { consumo: c } = await carregarEstado();
  return (
    <PaginaReino titulo="Tesouraria do Reino" icone="tesouraria" subtitulo="Consumo real informado pelos motores. Custos em dólar são sempre estimativas.">
      <div className="grid gap-4 md:grid-cols-3">
        <Painel titulo="Hoje"><p className="reino-titulo text-3xl text-[var(--r-verde)]">{dinheiroUsd(c.hojeUsd)}</p><p className="text-sm text-[var(--r-texto-suave)]">{numero(c.chamadasHoje)} chamadas · {numero(c.tokensHoje)} tokens</p></Painel>
        <Painel titulo="Este mês"><p className="reino-titulo text-3xl">{dinheiroUsd(c.mesUsd)}</p><p className="text-sm text-[var(--r-texto-suave)]">{numero(c.chamadasMes)} chamadas · {numero(c.tokensMes)} tokens</p></Painel>
        <Painel titulo="Últimos 7 dias"><Sparkline valores={c.serie7d} className="h-14 w-full" /></Painel>
      </div>
      <Painel titulo="Por funcionário neste mês" className="mt-4">
        {c.porFuncionario.length === 0 ? <Vazio>Nenhum consumo registrado neste mês.</Vazio> : (
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-[var(--r-texto-suave)]"><tr><th className="py-1.5">Funcionário</th><th>Chamadas</th><th>Tokens</th><th>Custo estimado</th></tr></thead>
            <tbody>{c.porFuncionario.map((p) => (
              <tr key={p.nome} className="border-t border-[var(--r-borda)]"><td className="py-1.5">{p.nome}</td><td>{numero(p.chamadas)}</td><td>{numero(p.tokens)}</td><td>{dinheiroUsd(p.usd)}</td></tr>
            ))}</tbody>
          </table>
        )}
      </Painel>
      <Painel titulo="Proteções ativas" className="mt-4">
        <ul className="list-disc space-y-1 pl-5 text-sm">
          <li>Só motores gratuitos estão ligados. O Gemini gratuito não cobra; o Claude Code usa a sua assinatura e não gera cobrança extra.</li>
          <li>No máximo {LIMITE_DIARIO_PEDIDOS} pedidos executados por dia, para não esgotar a cota gratuita que a tradução do Junto também usa.</li>
          <li>Nenhum provedor pago entra sem a sua aprovação. Limites por funcionário em dólar chegam junto com os motores pagos, se você quiser ligar algum.</li>
        </ul>
      </Painel>
    </PaginaReino>
  );
}
