import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { HEADER_CAMINHO, HEADER_USUARIO } from "@/lib/usuario-header";
import { HEADER_NONCE, novoNonce, politicaDeSeguranca } from "@/lib/seguranca";
import { destinoDepoisDoLogin } from "@/lib/redirect";

// /privacidade (e /privacidade/aceitar) abre sem login: a política precisa ser lida antes do cadastro. A tela de aceite confere o login sozinha.
// /apresentacao e /termos são as páginas públicas do site (a apresentação aparece em "/" para quem não entrou).
const PUBLIC = ["/login", "/cadastro", "/recuperar", "/auth/callback", "/privacidade", "/termos", "/apresentacao"];
// Prévias de desenvolvimento (/dev/...) só existem fora da produção; a própria página também recusa em produção.
const PUBLICO_EM_DESENVOLVIMENTO = process.env.NODE_ENV === "production" ? [] : ["/dev/"];

/**
 * Confere o login uma vez por pedido (getUser valida o token no Supabase e renova a sessão se preciso) e repassa o id
 * verificado às páginas no cabeçalho HEADER_USUARIO. Assim layout e páginas não repetem a consulta: cada navegação
 * economiza idas e voltas ao Supabase. O cabeçalho que vier do navegador é sempre apagado antes, então não dá para forjar.
 *
 * Também gera um nonce por pedido e manda a Content-Security-Policy (src/lib/seguranca.ts): o Next põe o nonce nos
 * scripts dele, o layout põe nos scripts inline do Junto, e qualquer outro script inline (injetado) é bloqueado.
 */
export async function middleware(req: NextRequest) {
  const novosCookies: { name: string; value: string; options: CookieOptions }[] = [];
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list: { name: string; value: string; options: CookieOptions }[]) => {
        list.forEach(({ name, value }) => req.cookies.set(name, value));
        novosCookies.push(...list);
      },
    },
  });
  // Falha de rede com o Supabase não é "sem login": tenta de novo (2 vezes, em menos de 1 s) antes de tratar a pessoa
  // como visitante. Antes, uma oscilação de rede mandava quem estava entrando numa chamada para a tela de login.
  let { data: { user }, error: erroLogin } = await supabase.auth.getUser();
  for (let i = 0; !user && erroLogin && isAuthRetryableFetchError(erroLogin) && i < 2; i++) {
    await new Promise((r) => setTimeout(r, 250 * (i + 1)));
    ({ data: { user }, error: erroLogin } = await supabase.auth.getUser());
  }
  const path = req.nextUrl.pathname;
  const isPublic = [...PUBLIC, ...PUBLICO_EM_DESENVOLVIMENTO].some((p) => path.startsWith(p));
  const nonce = novoNonce();
  const csp = politicaDeSeguranca({ nonce, supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL, desenvolvimento: process.env.NODE_ENV !== "production", https: req.nextUrl.protocol === "https:" || req.headers.get("x-forwarded-proto") === "https" });
  const finalizar = (res: NextResponse) => {
    novosCookies.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
    res.headers.set("Content-Security-Policy", csp);
    return res;
  };
  // Cabeçalhos repassados à página: cookies renovados (req.cookies.set acima), id verificado (nunca o que veio do
  // navegador), caminho e o nonce. O Next lê a CSP do pedido para pôr o nonce nos próprios scripts.
  const headers = new Headers(req.headers);
  headers.delete(HEADER_USUARIO);
  if (user) headers.set(HEADER_USUARIO, user.id);
  headers.set(HEADER_CAMINHO, path + req.nextUrl.search);
  headers.set(HEADER_NONCE, nonce);
  headers.set("Content-Security-Policy", csp);

  // Visitante sem login em "/": mostra a apresentação do Junto no próprio endereço "/" (bom para o Google e para quem
  // chega pelo link). Quem já entrou continua vendo as conversas em "/".
  if (!user && path === "/") {
    const url = req.nextUrl.clone();
    url.pathname = "/apresentacao";
    return finalizar(NextResponse.rewrite(url, { request: { headers } }));
  }
  if (!user && !isPublic) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", path);
    return finalizar(NextResponse.redirect(url));
  }
  // Já entrou: volta para onde ia (next), só se for caminho deste site; senão, o início.
  if (user && (path === "/login" || path === "/cadastro")) {
    return finalizar(NextResponse.redirect(new URL(destinoDepoisDoLogin(req.nextUrl.searchParams.get("next")), req.url)));
  }
  return finalizar(NextResponse.next({ request: { headers } }));
}
// Fora do middleware: API, arquivos do Next, ícones, os arquivos públicos de SEO (robots, sitemap e imagens de
// compartilhamento) e os do app instalável (service worker, manifesto e ícones): o navegador busca o service worker
// mesmo sem login, para ver se há versão nova, e um redirecionamento para /login o quebraria.
export const config = { matcher: ["/((?!api/|_next/static|_next/image|favicon.ico|icon.svg|apple-icon|robots.txt|sitemap.xml|opengraph-image|twitter-image|sw.js|manifest.webmanifest|icones/).*)"] };
