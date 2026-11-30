/**
 * Devolve `next` só se ele for um caminho deste site; senão, `padrao`.
 * Evita redirecionamento aberto: `//outro.com`, `/\outro.com` e variações com tab ou quebra de linha
 * são lidos pelo navegador como outro site.
 */
export function caminhoInterno(next: string | null | undefined, padrao = "/"): string {
  if (!next || !next.startsWith("/")) return padrao;
  const base = "https://junto.invalid";
  let url: URL;
  try { url = new URL(next, base); } catch { return padrao; }
  if (url.origin !== base) return padrao;
  return url.pathname + url.search + url.hash;
}
