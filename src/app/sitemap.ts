import type { MetadataRoute } from "next";
import { PAGINAS_INDEXAVEIS, SITE_URL } from "@/lib/site";

/** /sitemap.xml: só as páginas públicas (apresentação, privacidade e termos). Login, cadastro e o app ficam de fora. */
export default function sitemap(): MetadataRoute.Sitemap {
  return PAGINAS_INDEXAVEIS.map((caminho) => ({
    url: `${SITE_URL}${caminho === "/" ? "/" : caminho}`,
    changeFrequency: caminho === "/" ? "weekly" : "monthly",
    priority: caminho === "/" ? 1 : 0.5,
  }));
}
