// Somente servidor. Lê o repositório público pela API do GitHub, sem token, com cache de 5 minutos.
export const REPOSITORIO = "lucas-dev-19/junto";

export type Commit = { sha: string; mensagem: string; autor: string; quando: string; url: string };
export type Execucao = { id: number; nome: string; branch: string; evento: string; status: string; conclusao: string | null; quando: string; url: string };

async function github<T>(caminho: string): Promise<T | null> {
  try {
    const r = await fetch(`https://api.github.com/repos/${REPOSITORIO}${caminho}`, {
      headers: { Accept: "application/vnd.github+json", "User-Agent": "junto-reino" },
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(8_000),
    });
    if (!r.ok) return null;
    return (await r.json()) as T;
  } catch {
    return null;
  }
}

type CommitApi = { sha: string; html_url: string; commit: { message: string; author: { name: string; date: string } | null } };
type RunApi = { id: number; name: string; head_branch: string; event: string; status: string; conclusion: string | null; created_at: string; html_url: string };

/** null quando o GitHub não respondeu (limite da API sem token, rede): a tela diz isso em vez de inventar. */
export async function ultimosCommits(branch: string, quantidade = 5): Promise<Commit[] | null> {
  const lista = await github<CommitApi[]>(`/commits?sha=${encodeURIComponent(branch)}&per_page=${quantidade}`);
  if (!Array.isArray(lista)) return null;
  return lista.map((c) => ({
    sha: c.sha.slice(0, 7),
    mensagem: c.commit.message.split("\n")[0],
    autor: c.commit.author?.name ?? "",
    quando: c.commit.author?.date ?? "",
    url: c.html_url,
  }));
}

export async function ultimasExecucoes(quantidade = 10): Promise<Execucao[] | null> {
  const r = await github<{ workflow_runs: RunApi[] }>(`/actions/runs?per_page=${quantidade}`);
  if (!r || !Array.isArray(r.workflow_runs)) return null;
  return r.workflow_runs.map((w) => ({
    id: w.id, nome: w.name, branch: w.head_branch, evento: w.event, status: w.status,
    conclusao: w.conclusion, quando: w.created_at, url: w.html_url,
  }));
}
