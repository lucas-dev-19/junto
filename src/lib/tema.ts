/** Modo claro, escuro ou automático (segue o aparelho). A escolha fica só neste navegador (localStorage). */

export type EscolhaTema = "claro" | "escuro" | "sistema";
export const CHAVE_TEMA = "junto-tema";
export const OPCOES_TEMA: { valor: EscolhaTema; nome: string }[] = [
  { valor: "sistema", nome: "Automático" },
  { valor: "claro", nome: "Claro" },
  { valor: "escuro", nome: "Escuro" },
];

export function lerEscolha(valor: string | null | undefined): EscolhaTema {
  return valor === "claro" || valor === "escuro" ? valor : "sistema";
}

export function temaEfetivo(escolha: EscolhaTema, aparelhoEscuro: boolean): "claro" | "escuro" {
  if (escolha === "sistema") return aparelhoEscuro ? "escuro" : "claro";
  return escolha;
}

/**
 * Roda no <head> antes da página aparecer: evita o "pisca branco" de quem usa o modo escuro.
 * No modo automático, acompanha a troca do aparelho (por exemplo, o escuro que liga à noite).
 */
export const SCRIPT_TEMA = `(function(){try{var q=matchMedia("(prefers-color-scheme: dark)");function a(){var e=localStorage.getItem("${CHAVE_TEMA}");var d=e==="escuro"||(e!=="claro"&&q.matches);document.documentElement.dataset.tema=d?"escuro":"claro"}a();q.addEventListener("change",a);window.addEventListener("storage",a)}catch(_){}})();`;

/** Grava a escolha e aplica na hora. */
export function aplicarTema(escolha: EscolhaTema) {
  try {
    if (escolha === "sistema") localStorage.removeItem(CHAVE_TEMA);
    else localStorage.setItem(CHAVE_TEMA, escolha);
  } catch { /* navegação privada: vale só nesta visita */ }
  const escuro = matchMedia("(prefers-color-scheme: dark)").matches;
  document.documentElement.dataset.tema = temaEfetivo(escolha, escuro);
}

export function escolhaSalva(): EscolhaTema {
  try { return lerEscolha(localStorage.getItem(CHAVE_TEMA)); } catch { return "sistema"; }
}
