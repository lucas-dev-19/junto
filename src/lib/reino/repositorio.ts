// Somente servidor. Leitura do código do Junto direto do GitHub (repositório público, sem token).
import { REPOSITORIO } from "./github";

const IGNORAR = /^(node_modules\/|\.next\/|package-lock\.json$|tsconfig\.tsbuildinfo$)/;
const TEXTO = /\.(ts|tsx|js|mjs|cjs|json|md|sql|sh|yml|yaml|css|txt|example|gitignore|gitattributes)$|^[^.]+$/i;
const LIMITE_ARQUIVO = 40_000;

/** Caminhos que nenhum funcionário altera: workflows (o GitHub também recusa) e arquivos de segredos. */
export function caminhoProtegido(c: string): boolean {
  const nome = c.split("/").pop() ?? "";
  return c.startsWith(".github/") || nome.startsWith(".env") || c.startsWith(".git/");
}

/** Caminho relativo seguro: sem "..", sem barra inicial, só caracteres comuns. */
export function caminhoValido(c: string): boolean {
  return /^[\w.\-/[\]()@ ]{1,300}$/.test(c) && !c.startsWith("/") && !c.split("/").includes("..");
}

export async function listarArquivos(branch: string): Promise<string[] | null> {
  try {
    const r = await fetch(`https://api.github.com/repos/${REPOSITORIO}/git/trees/${encodeURIComponent(branch)}?recursive=1`, {
      headers: { Accept: "application/vnd.github+json", "User-Agent": "junto-reino" },
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(10_000),
    });
    if (!r.ok) return null;
    const j = (await r.json()) as { tree?: { path: string; type: string }[] };
    return (j.tree ?? []).filter((t) => t.type === "blob" && !IGNORAR.test(t.path)).map((t) => t.path);
  } catch {
    return null;
  }
}

export async function lerArquivo(branch: string, caminho: string, limite = LIMITE_ARQUIVO): Promise<string | null> {
  if (!caminhoValido(caminho)) return null;
  try {
    const url = `https://raw.githubusercontent.com/${REPOSITORIO}/${encodeURIComponent(branch)}/${caminho.split("/").map(encodeURIComponent).join("/")}`;
    const r = await fetch(url, { next: { revalidate: 300 }, signal: AbortSignal.timeout(10_000) });
    if (!r.ok) return null;
    const t = await r.text();
    return t.length > limite ? `${t.slice(0, limite)}\n… (arquivo cortado em ${limite} caracteres)` : t;
  } catch {
    return null;
  }
}

/** Busca um texto (sem diferenciar maiúsculas) nos arquivos de texto sob um prefixo. Devolve linhas com número. */
export async function buscarNoCodigo(branch: string, termo: string, prefixo = "", maxArquivos = 60): Promise<{ arquivo: string; linha: number; texto: string }[] | null> {
  const todos = await listarArquivos(branch);
  if (!todos) return null;
  const alvo = termo.toLowerCase();
  const candidatos = todos.filter((a) => a.startsWith(prefixo) && TEXTO.test(a.split("/").pop() ?? "")).slice(0, maxArquivos);
  const achados: { arquivo: string; linha: number; texto: string }[] = [];
  await Promise.all(candidatos.map(async (arquivo) => {
    const conteudo = await lerArquivo(branch, arquivo);
    if (!conteudo) return;
    conteudo.split("\n").forEach((l, i) => { if (l.toLowerCase().includes(alvo)) achados.push({ arquivo, linha: i + 1, texto: l.trim().slice(0, 200) }); });
  }));
  return achados.sort((a, b) => a.arquivo.localeCompare(b.arquivo) || a.linha - b.linha).slice(0, 80);
}
