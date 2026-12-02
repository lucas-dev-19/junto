import { carregarEstado, listarOcorrencias, tiposDeOcorrencia } from "@/lib/reino/dados";
import { dataHora } from "@/lib/reino/formato";
import { PaginaReino, Selo, Vazio } from "@/components/reino/ui";

const NOME_RESULTADO: Record<string, string> = { sucesso: "Sucesso", falha: "Falha", bloqueado: "Bloqueado", pendente: "Pendente", info: "Registro" };

export default async function Livro({ searchParams }: { searchParams: Promise<{ tipo?: string; f?: string; q?: string }> }) {
  const sp = await searchParams;
  const tipo = sp.tipo && /^[a-z_]{2,40}$/.test(sp.tipo) ? sp.tipo : undefined;
  const q = sp.q?.trim().slice(0, 100) || undefined;
  const [estado, tipos] = await Promise.all([carregarEstado(), tiposDeOcorrencia()]);
  const func = estado.funcionarios.find((f) => f.slug === sp.f);
  const ocorrencias = await listarOcorrencias({ tipo, funcionarioId: func?.id, q, limite: 200 });
  return (
    <PaginaReino titulo="Livro das Ocorrências" icone="livro" subtitulo="Tudo o que aconteceu de verdade no Reino. Nada aqui pode ser alterado ou apagado.">
      <form className="mb-4 grid gap-2 sm:grid-cols-[1fr_12rem_12rem_auto]" role="search">
        <input name="q" defaultValue={q} placeholder="Buscar no texto" className="reino-campo" aria-label="Buscar no texto" />
        <select name="tipo" defaultValue={tipo ?? ""} className="reino-campo" aria-label="Tipo">
          <option value="">Todos os tipos</option>
          {tipos.map((t) => <option key={t} value={t}>{t.replace(/_/g, " ")}</option>)}
        </select>
        <select name="f" defaultValue={func?.slug ?? ""} className="reino-campo" aria-label="Funcionário">
          <option value="">Todos os funcionários</option>
          {estado.funcionarios.map((f) => <option key={f.slug} value={f.slug}>{f.nome}</option>)}
        </select>
        <button className="reino-botao">Filtrar</button>
      </form>
      {ocorrencias.length === 0 ? <Vazio>Nenhuma ocorrência com esses filtros.</Vazio> : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-[var(--r-texto-suave)]">
              <tr><th className="py-2 pr-3 font-medium">Quando</th><th className="py-2 pr-3 font-medium">Resultado</th><th className="py-2 pr-3 font-medium">Funcionário</th><th className="py-2 pr-3 font-medium">Tipo</th><th className="py-2 font-medium">Ocorrência</th></tr>
            </thead>
            <tbody>
              {ocorrencias.map((o) => (
                <tr key={o.id} className="border-t border-[var(--r-borda)] align-top">
                  <td className="whitespace-nowrap py-2 pr-3 text-[var(--r-texto-suave)]">{dataHora(o.quando)}</td>
                  <td className="py-2 pr-3">{o.resultado ? <Selo valor={o.resultado} rotulo={NOME_RESULTADO[o.resultado]} /> : "—"}</td>
                  <td className="whitespace-nowrap py-2 pr-3">{o.funcionario?.nome ?? "—"}</td>
                  <td className="whitespace-nowrap py-2 pr-3 text-[var(--r-texto-suave)]">{o.tipo.replace(/_/g, " ")}</td>
                  <td className="py-2">{o.mensagem}{o.arquivos.length > 0 && <details className="mt-1 text-xs text-[var(--r-texto-suave)]"><summary className="cursor-pointer">{o.arquivos.length} {o.arquivos.length === 1 ? "arquivo" : "arquivos"}</summary><ul className="mt-1 font-mono">{o.arquivos.map((a) => <li key={a}>{a}</li>)}</ul></details>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </PaginaReino>
  );
}
