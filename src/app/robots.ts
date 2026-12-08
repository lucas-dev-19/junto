import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

/**
 * /robots.txt: libera o site (inclusive CSS e JS, que o Google precisa para ver a página) e só fecha a API.
 * Login, cadastro e o app não são bloqueados aqui de propósito: eles têm "noindex" na própria página,
 * e o Google só enxerga o noindex se puder abrir a página.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/"] }],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
