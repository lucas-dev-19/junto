/** Cabeçalho interno com o id do usuário já verificado pelo middleware (src/middleware.ts). Nunca confie nele fora das páginas. */
export const HEADER_USUARIO = "x-junto-usuario";
/** Caminho pedido (com a busca), para a tela de aceite da política devolver a pessoa para onde ela ia (ex.: o link da chamada). */
export const HEADER_CAMINHO = "x-junto-caminho";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function idValido(id: string | null | undefined): id is string {
  return typeof id === "string" && UUID.test(id);
}
