import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// /privacidade (e /privacidade/aceitar) abre sem login: a política precisa ser lida antes do cadastro. A tela de aceite confere o login sozinha.
const PUBLIC = ["/login", "/cadastro", "/recuperar", "/auth/callback", "/privacidade"];
// Prévias de desenvolvimento (/dev/...) só existem fora da produção; a própria página também recusa em produção.
const PUBLICO_EM_DESENVOLVIMENTO = process.env.NODE_ENV === "production" ? [] : ["/dev/"];

export async function middleware(req: NextRequest) {
  let res = NextResponse.next({ request: req });
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list: { name: string; value: string; options: CookieOptions }[]) => {
        list.forEach(({ name, value }) => req.cookies.set(name, value));
        res = NextResponse.next({ request: req });
        list.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
      },
    },
  });
  const { data: { user } } = await supabase.auth.getUser();
  const path = req.nextUrl.pathname;
  const isPublic = [...PUBLIC, ...PUBLICO_EM_DESENVOLVIMENTO].some((p) => path.startsWith(p));

  if (!user && !isPublic) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", path);
    return NextResponse.redirect(url);
  }
  if (user && (path === "/login" || path === "/cadastro")) {
    const url = req.nextUrl.clone();
    url.pathname = "/"; url.search = "";
    return NextResponse.redirect(url);
  }
  return res;
}
export const config = { matcher: ["/((?!api/|_next/static|_next/image|favicon.ico|icon.svg).*)"] };
