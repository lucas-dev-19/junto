import { REPOSITORIO, ultimasExecucoes, ultimosCommits } from "@/lib/reino/github";
import { branchDaSemana } from "@/lib/reino/semana";
import { dataHora } from "@/lib/reino/formato";
import { PaginaReino, Painel, Selo, Vazio } from "@/components/reino/ui";

const CONCLUSAO: Record<string, [string, string]> = {
  success: ["sucesso", "Passou"], failure: ["falha", "Falhou"], cancelled: ["info", "Cancelado"], skipped: ["info", "Pulado"],
};

function ListaCommits({ commits }: { commits: Awaited<ReturnType<typeof ultimosCommits>> }) {
  if (commits === null) return <Vazio>O GitHub não respondeu agora (sem token, a API pública tem limite por hora). Tento de novo em alguns minutos.</Vazio>;
  if (commits.length === 0) return <Vazio>Nenhum commit.</Vazio>;
  return (
    <ul className="space-y-1.5 text-sm">
      {commits.map((c) => (
        <li key={c.sha} className="flex gap-2">
          <a href={c.url} target="_blank" rel="noreferrer" className="font-mono text-xs text-[var(--r-verde-suave)] hover:underline">{c.sha}</a>
          <span className="flex-1">{c.mensagem}</span>
          <span className="whitespace-nowrap text-xs text-[var(--r-texto-suave)]">{dataHora(c.quando)}</span>
        </li>
      ))}
    </ul>
  );
}

export default async function GitHub() {
  const semana = branchDaSemana(new Date());
  const [daSemana, daMain, execucoes] = await Promise.all([ultimosCommits(semana, 10), ultimosCommits("main", 6), ultimasExecucoes(15)]);
  return (
    <PaginaReino titulo="GitHub" icone="github" subtitulo={`Repositório ${REPOSITORIO}. Na branch da semana o código só foi enviado; na main ele foi aprovado e incorporado; publicado é o que o workflow Publicar colocou no site.`}>
      <div className="grid gap-4 xl:grid-cols-2">
        <Painel titulo={`Branch da semana · ${semana} (enviado, ainda não aprovado)`} icone="commit"><ListaCommits commits={daSemana} /></Painel>
        <Painel titulo="main (aprovado e incorporado)" icone="commit"><ListaCommits commits={daMain} /></Painel>
      </div>
      <Painel titulo="Execuções dos workflows" icone="check" className="mt-4">
        {execucoes === null ? <Vazio>O GitHub não respondeu agora.</Vazio> : execucoes.length === 0 ? <Vazio>Nenhuma execução.</Vazio> : (
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-[var(--r-texto-suave)]"><tr><th className="py-1.5">Workflow</th><th>Branch</th><th>Resultado</th><th>Quando</th></tr></thead>
            <tbody>
              {execucoes.map((e) => {
                const [valor, rotulo] = e.status !== "completed" ? ["em_andamento", "Rodando"] : CONCLUSAO[e.conclusao ?? ""] ?? ["info", e.conclusao ?? "—"];
                return (
                  <tr key={e.id} className="border-t border-[var(--r-borda)]">
                    <td className="py-1.5"><a href={e.url} target="_blank" rel="noreferrer" className="hover:text-[var(--r-verde)]">{e.nome}</a></td>
                    <td>{e.branch}</td><td><Selo valor={valor} rotulo={rotulo} /></td><td className="text-[var(--r-texto-suave)]">{dataHora(e.quando)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Painel>
    </PaginaReino>
  );
}
