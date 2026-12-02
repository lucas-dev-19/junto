import { ultimasExecucoes } from "@/lib/reino/github";
import { dataHora } from "@/lib/reino/formato";
import { PaginaReino, Painel, Selo, Vazio } from "@/components/reino/ui";

export default async function Vercel() {
  const execucoes = (await ultimasExecucoes(30))?.filter((e) => e.nome === "Publicar") ?? null;
  const site = process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "https://junto-omega.vercel.app";
  const versao = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7);
  return (
    <PaginaReino titulo="Vercel" icone="vercel" subtitulo="O site só é publicado pelo workflow Publicar, a partir da main e com a sua aprovação. Nenhum funcionário publica em produção.">
      <div className="grid gap-4 md:grid-cols-2">
        <Painel titulo="Produção">
          <p className="text-sm"><a href={site} target="_blank" rel="noreferrer" className="text-[var(--r-verde)] hover:underline">{site}</a></p>
          <p className="mt-1 text-sm text-[var(--r-texto-suave)]">Esta tela está rodando {versao ? <>o commit <b className="font-mono">{versao}</b></> : "fora da Vercel (no seu computador)"}.</p>
        </Painel>
        <Painel titulo="Como publica">
          <ol className="list-decimal space-y-1 pl-5 text-sm">
            <li>Na quarta, a branch da semana vira um pull request para a main.</li>
            <li>Você aprova; as verificações precisam estar verdes.</li>
            <li>O Publicar migra o banco TESTE, depois o PRINCIPAL, e chama o gancho da Vercel.</li>
            <li>Ele espera a versão nova entrar no ar antes de terminar.</li>
          </ol>
        </Painel>
      </div>
      <Painel titulo="Execuções do Publicar" className="mt-4">
        {execucoes === null ? <Vazio>O GitHub não respondeu agora.</Vazio> : execucoes.length === 0 ? <Vazio>Nenhuma execução recente.</Vazio> : (
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-[var(--r-texto-suave)]"><tr><th className="py-1.5">Branch</th><th>O que faz</th><th>Resultado</th><th>Quando</th></tr></thead>
            <tbody>
              {execucoes.map((e) => (
                <tr key={e.id} className="border-t border-[var(--r-borda)]">
                  <td className="py-1.5"><a href={e.url} target="_blank" rel="noreferrer" className="hover:text-[var(--r-verde)]">{e.branch}</a></td>
                  <td className="text-[var(--r-texto-suave)]">{e.branch === "main" ? "migra os bancos e publica o site" : "migra o banco TESTE"}</td>
                  <td>{e.status !== "completed" ? <Selo valor="em_andamento" rotulo="Rodando" /> : e.conclusao === "success" ? <Selo valor="sucesso" rotulo="Passou" /> : <Selo valor="falha" rotulo={e.conclusao === "cancelled" ? "Cancelado" : "Falhou"} />}</td>
                  <td className="text-[var(--r-texto-suave)]">{dataHora(e.quando)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Painel>
    </PaginaReino>
  );
}
