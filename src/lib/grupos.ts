/** Conversas em grupo (migration 0018): regras que a tela e o banco compartilham, e os textos da tela. */

/** Você e mais até 3 pessoas (o limite das chamadas em grupo também é 4). */
export const MAX_PESSOAS_GRUPO = 4;
/** Para criar: você e mais 2 ou 3 amigos (com 1 amigo só, é a conversa normal). */
export const MIN_AMIGOS_GRUPO = 2;
export const MAX_AMIGOS_GRUPO = MAX_PESSOAS_GRUPO - 1;
export const NOME_MAX_GRUPO = 60;

/** O nome como o banco guarda: sem espaços nas pontas, de 1 a 60 caracteres. */
export function nomeDoGrupoValido(nome: string): string | null {
  const n = nome.trim();
  return n.length >= 1 && n.length <= NOME_MAX_GRUPO ? n : null;
}

/** "Sol", "Sol e Teo", "Sol, Teo e Uma". */
export function juntarNomes(nomes: string[]): string {
  if (nomes.length <= 1) return nomes[0] ?? "";
  return `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`;
}

/** Quem está digitando, em português: "Sol está digitando…", "Sol e Teo estão digitando…". */
export function quemDigita(nomes: string[]): string {
  if (!nomes.length) return "";
  return `${juntarNomes(nomes)} ${nomes.length === 1 ? "está" : "estão"} digitando…`;
}

/** "Visto" no grupo: por quantas das outras pessoas. */
export function vistoNoGrupo(viram: number, outras: number): string {
  if (viram <= 0) return "Enviado";
  return viram >= outras ? "Visto por todos" : `Visto por ${viram}`;
}

/** Erro do banco (criar_grupo, adicionar_ao_grupo, renomear_grupo, sair_do_grupo) em linguagem simples. */
export function erroDoGrupo(mensagem: string | null | undefined): string {
  const m = mensagem ?? "";
  if (m.includes("grupo_cheio")) return `O grupo já tem ${MAX_PESSOAS_GRUPO} pessoas.`;
  if (m.includes("nome_invalido")) return `O nome do grupo precisa ter de 1 a ${NOME_MAX_GRUPO} caracteres.`;
  if (m.includes("rate_limited")) return "Você criou muitos grupos hoje. Tente de novo amanhã.";
  if (m.includes("membros_invalidos")) return "Não foi possível incluir essas pessoas. Confira se todas são suas amigas.";
  if (m.includes("grupo_invalido")) return "Este grupo não existe mais ou você não faz parte dele.";
  return "Não foi possível concluir. Confira a internet e tente de novo.";
}

/** Linha da lista de conversas no grupo: "Você: oi", "Sol: hola"; sem mensagem ainda, um convite para começar. */
export function previaDoGrupo(texto: string | null, remetente: string | null, meId: string, nomeDoRemetente: string | null): string {
  if (!texto) return "Grupo criado. Diga olá 👋";
  const quem = remetente === meId ? "Você" : nomeDoRemetente ?? "Alguém";
  return `${quem}: ${texto}`;
}
