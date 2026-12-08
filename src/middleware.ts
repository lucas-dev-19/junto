import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { HEADER_CAMINHO, HEADER_USUARIO } from "@/lib/usuario-header";

// /privacidade (e /privacidade/aceitar) abre sem login: a política precisa ser lida antes do cadastro. A tela de aceite confere o login sozinha.
// /apresentacao e /termos são as páginas públicas do site (a apresentação aparece em "/" para quem não entrou).
const PUBLIC = ["/login", "/cadastro", "/recuperar", "/auth/callback", "/privacidade", "/termos", "/apresentacao"];
// Prévias de desenvolvimento (/dev/...) só existem fora da produção; a própria página também recusa em produção.
const PUBLICO_EM_DESENVOLVIMENTO = process.env.NODE_ENV === "production" ? [] : ["/dev/"];

/**
 * Confere o login uma vez por pedido (getUser valida o token no Supabase e renova a sessão se preciso) e repassa o id
 * verificado às páginas no cabeçalho HEADER_USUARIO. Assim layout e páginas não repetem a consulta: cada navegação
 * economiza idas e voltas ao Supabase. O cabeçalho que vier do navegador é sempre apagado antes, então não dá para forjar.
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
  const { data: { user } } = await supabase.auth.getUser();
  const path = req.nextUrl.pathname;
  const isPublic = [...PUBLIC, ...PUBLICO_EM_DESENVOLVIMENTO].some((p) => path.startsWith(p));
  const comCookies = (res: NextResponse) => { novosCookies.forEach(({ name, value, options }) => res.cookies.set(name, value, options)); return res; };

  // Visitante sem login em "/": mostra a apresentação do Junto no próprio endereço "/" (bom para o Google e para quem
  // chega pelo link). Quem já entrou continua vendo as conversas em "/".
  if (!user && path === "/") {
    const url = req.nextUrl.clone();
    url.pathname = "/apresentacao";
    return comCookies(NextResponse.rewrite(url));
  }
  if (!user && !isPublic) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", path);
    return comCookies(NextResponse.redirect(url));
  }
  if (user && (path === "/login" || path === "/cadastro")) {
    const url = req.nextUrl.clone();
    url.pathname = "/"; url.search = "";
    return comCookies(NextResponse.redirect(url));
  }
  const headers = new Headers(req.headers); // já traz os cookies renovados (req.cookies.set acima)
  headers.delete(HEADER_USUARIO);
  if (user) headers.set(HEADER_USUARIO, user.id);
  headers.set(HEADER_CAMINHO, path + req.nextUrl.search);
  return comCookies(NextResponse.next({ request: { headers } }));
}
// Fora do middleware: API, arquivos do Next, ícones e os arquivos públicos de SEO (robots, sitemap e imagens de compartilhamento).
export const config = { matcher: ["/((?!api/|_next/static|_next/image|favicon.ico|icon.svg|apple-icon|robots.txt|sitemap.xml|opengraph-image|twitter-image).*)"] };
