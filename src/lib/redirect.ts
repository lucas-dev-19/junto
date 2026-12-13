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

/**
 * Para onde vai quem já entrou e abriu a tela de login (ou de cadastro) com `next`: o caminho pedido, se for deste
 * site. Acontece quando a validação do login falhou por um instante (rede) e o pedido seguinte já reconhece a pessoa:
 * antes, ela caía no início e perdia, por exemplo, a chamada que estava abrindo. Nunca volta para o login (laço).
 */
export function destinoDepoisDoLogin(next: string | null | undefined): string {
  const destino = caminhoInterno(next);
  const caminho = destino.split(/[?#]/)[0];
  return caminho === "/login" || caminho === "/cadastro" ? "/" : destino;
}
