import { headers } from "next/headers";
import { HEADER_CAMINHO, HEADER_USUARIO, idValido } from "@/lib/usuario-header";
import { caminhoInterno } from "@/lib/redirect";

/**
 * Id do usuário logado, para páginas e layouts (Server Components). Vem do middleware, que já validou o login neste
 * mesmo pedido: não gasta outra ida ao Supabase. As consultas continuam protegidas pela RLS com o token da sessão.
 * Rotas de API não passam pelo middleware: nelas use supabase.auth.getUser().
 */
export async function idDoUsuario(): Promise<string | null> {
  const id = (await headers()).get(HEADER_USUARIO);
  return idValido(id) ? id : null;
}

/** Caminho que a pessoa pediu neste acesso (só caminhos deste site). */
export async function caminhoPedido(): Promise<string> {
  return caminhoInterno((await headers()).get(HEADER_CAMINHO));
}
