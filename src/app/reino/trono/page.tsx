import { listarAudiencias } from "@/lib/reino/dados";
import { dataHora } from "@/lib/reino/formato";
import { PaginaReino, Painel, Selo, Vazio } from "@/components/reino/ui";

const STATUS: Record<string, [string, string]> = {
  pendente: ["pendente", "Aguardando você"], aprovada: ["sucesso", "Aprovada"], rejeitada: ["falha", "Rejeitada"],
  mais_informacoes: ["pendente", "Mais informações pedidas"], cancelada: ["info", "Cancelada"],
};

export default async function SalaDoTrono() {
  const audiencias = await listarAudiencias();
  const pendentes = audiencias.filter((a) => a.status === "pendente");
  const decididas = audiencias.filter((a) => a.status !== "pendente");
  return (
    <PaginaReino titulo="Sala do Trono" icone="trono" subtitulo="Quando um funcionário precisa de uma decisão sua, ele sobe a escadaria com os papéis e espera aqui.">
      <h2 className="reino-titulo mb-3 text-xl">Audiências pendentes</h2>
      {pendentes.length === 0 ? (
        <Vazio>Nenhuma audiência pendente. A escadaria está vazia. As audiências passam a existir quando os funcionários começarem a executar tarefas que exigem sua aprovação (instalar dependência, apagar arquivo, publicar…).</Vazio>
      ) : (
        <ul className="space-y-3">
          {pendentes.map((a) => (
            <li key={a.id}>
              <Painel titulo={a.assunto}>
                <p className="text-xs text-[var(--r-texto-suave)]">{a.funcionario?.nome} · {dataHora(a.criada_em)}</p>
                {a.motivo && <p className="mt-2 text-sm"><b>Por quê:</b> {a.motivo}</p>}
                {a.riscos && <p className="mt-1 text-sm"><b>Riscos:</b> {a.riscos}</p>}
                {a.recomendacao && <p className="mt-1 text-sm"><b>Recomendação:</b> {a.recomendacao}</p>}
              </Painel>
            </li>
          ))}
        </ul>
      )}
      <h2 className="reino-titulo mb-3 mt-6 text-xl">Decididas</h2>
      {decididas.length === 0 ? <Vazio>Nenhuma decisão registrada ainda.</Vazio> : (
        <ul className="space-y-1.5 text-sm">
          {decididas.map((a) => {
            const [v, r] = STATUS[a.status] ?? ["info", a.status];
            return <li key={a.id} className="flex items-center gap-2"><Selo valor={v} rotulo={r} /><span className="flex-1">{a.assunto}</span><span className="text-xs text-[var(--r-texto-suave)]">{a.decidida_em ? dataHora(a.decidida_em) : ""}</span></li>;
          })}
        </ul>
      )}
    </PaginaReino>
  );
}
