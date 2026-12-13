/** LGPD: versão da Política de Privacidade, tipos de pedido e regras simples. Funções puras (testadas em tests/lib.test.ts). */

/**
 * Data da versão em vigor da política (/privacidade). Mudou algo relevante na política? Troque a data:
 * todo mundo verá a tela de aceite de novo no próximo acesso.
 */
export const VERSAO_PRIVACIDADE = "2026-12-12";

export function precisaAceitar(versaoAceita: string | null | undefined): boolean {
  return versaoAceita !== VERSAO_PRIVACIDADE;
}

export const TIPOS_PEDIDO = [
  { valor: "duvida", nome: "Dúvida sobre meus dados" },
  { valor: "acesso", nome: "Quero saber quais dados vocês têm" },
  { valor: "correcao", nome: "Corrigir um dado" },
  { valor: "exclusao", nome: "Apagar dados" },
  { valor: "revogacao", nome: "Revogar consentimento" },
  { valor: "reclamacao", nome: "Reclamação" },
  { valor: "outro", nome: "Outro assunto" },
] as const;
export type TipoPedido = (typeof TIPOS_PEDIDO)[number]["valor"];

/** Palavra que a pessoa digita para confirmar a exclusão da conta. */
export const CONFIRMACAO_EXCLUSAO = "EXCLUIR";

export function confirmacaoValida(texto: unknown): boolean {
  return typeof texto === "string" && texto.trim().toUpperCase() === CONFIRMACAO_EXCLUSAO;
}
