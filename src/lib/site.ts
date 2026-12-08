/**
 * Dados públicos do site para SEO (títulos, descrição, endereço oficial). Só informação verdadeira:
 * nada de empresa, endereço ou contato que não existam.
 */

/** Endereço oficial (canonical, sitemap, Open Graph). Troque por SITE_URL na Vercel se mudar de domínio. */
export const SITE_URL = (process.env.SITE_URL || "https://junto-omega.vercel.app").replace(/\/$/, "");

export const SITE_NOME = "Junto";
export const SITE_TITULO = "Junto | Conexões sem fronteiras";
export const SITE_DESCRICAO =
  "Conheça o Junto, uma plataforma que utiliza inteligência artificial para aproximar pessoas e facilitar a comunicação entre diferentes idiomas.";

/** Imagem de compartilhamento (gerada em src/app/opengraph-image.tsx). */
export const IMAGEM_COMPARTILHAR = {
  url: "/opengraph-image",
  width: 1200,
  height: 630,
  alt: "Junto: conexões sem fronteiras, conversas sem barreiras. Converse com qualquer pessoa, cada um no seu idioma.",
};

/**
 * Open Graph completo de uma página. O Next não junta o openGraph da página com o do layout (a página substitui),
 * então toda página usa esta função para não perder tipo, nome do site, idioma e imagem.
 */
export function openGraph(pagina: { title: string; description: string; url: string }) {
  return { type: "website" as const, siteName: SITE_NOME, locale: "pt_BR", images: [IMAGEM_COMPARTILHAR], ...pagina };
}

/** Páginas públicas que podem aparecer no Google. Todo o resto (login, cadastro, app) é noindex. */
export const PAGINAS_INDEXAVEIS = ["/", "/privacidade", "/termos"] as const;

/**
 * Código de verificação do Google Search Console (método "Tag HTML"). Vem da variável de ambiente
 * GOOGLE_SITE_VERIFICATION na Vercel; sem ela, a tag não é gerada. Veja PUBLICAR.md, "Google Search Console".
 */
export const VERIFICACAO_GOOGLE = process.env.GOOGLE_SITE_VERIFICATION?.trim() || undefined;

/** Dados estruturados (Schema.org) da página inicial: só o que é verdade sobre o Junto. */
export function dadosEstruturados(idiomas: string[]) {
  return [
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: SITE_NOME,
      url: `${SITE_URL}/`,
      description: SITE_DESCRICAO,
      inLanguage: "pt-BR",
    },
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: SITE_NOME,
      url: `${SITE_URL}/`,
      description: SITE_DESCRICAO,
      applicationCategory: "CommunicationApplication",
      operatingSystem: "Web (navegador do celular ou do computador)",
      inLanguage: "pt-BR",
      availableLanguage: idiomas,
      isAccessibleForFree: true,
      offers: { "@type": "Offer", price: "0", priceCurrency: "BRL" },
    },
  ];
}
