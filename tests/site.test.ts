import { describe, it, expect, vi, beforeEach } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { NextRequest } from "next/server";

// Middleware com o Supabase simulado: "usuario" decide se há login.
let usuario: { id: string } | null = null;
vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({ auth: { getUser: async () => ({ data: { user: usuario } }) } }),
}));

import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { metadata as raiz } from "@/app/layout";
import { metadata as apresentacao } from "@/app/apresentacao/page";
import { metadata as privacidade } from "@/app/privacidade/page";
import { metadata as termos } from "@/app/termos/page";
import { middleware, config } from "@/middleware";
import { dadosEstruturados, PAGINAS_INDEXAVEIS, SITE_DESCRICAO, SITE_TITULO, SITE_URL } from "@/lib/site";

const pedir = (caminho: string) => middleware(new NextRequest(new URL(caminho, "http://localhost:3000")));

describe("SEO: robots.txt e sitemap.xml", () => {
  it("robots libera o site (CSS e JS inclusive), fecha só a API e aponta o sitemap", () => {
    const r = robots();
    const regras = Array.isArray(r.rules) ? r.rules : [r.rules];
    expect(regras).toHaveLength(1);
    expect(regras[0]).toMatchObject({ userAgent: "*", allow: "/" });
    expect(regras[0].disallow).toEqual(["/api/"]);
    expect(r.sitemap).toBe(`${SITE_URL}/sitemap.xml`);
    // Nada do app privado nem do painel do dono é citado no robots (citar só chamaria atenção).
    expect(JSON.stringify(r)).not.toMatch(/reino|_next|\.css|\.js/);
  });

  it("sitemap tem só as páginas públicas, com endereço completo", () => {
    const urls = sitemap().map((p) => p.url);
    expect(urls).toEqual(PAGINAS_INDEXAVEIS.map((c) => `${SITE_URL}${c}`));
    for (const privada of ["/login", "/cadastro", "/recuperar", "/ajustes", "/perfil", "/contatos", "/reino", "/c/", "/chamada"]) {
      expect(urls.some((u) => u.includes(privada))).toBe(false);
    }
  });
});

describe("SEO: metatags", () => {
  it("o padrão do site é noindex (login, cadastro e app não entram no Google)", () => {
    expect(raiz.robots).toMatchObject({ index: false });
    expect(raiz.metadataBase?.toString()).toBe(`${SITE_URL}/`);
    expect(raiz.twitter).toMatchObject({ card: "summary_large_image" });
    expect(raiz.openGraph).toMatchObject({ locale: "pt_BR", siteName: "Junto" });
  });

  it("só as páginas públicas pedem indexação, com canonical próprio", () => {
    expect(apresentacao.robots).toMatchObject({ index: true, follow: true });
    expect(apresentacao.alternates?.canonical).toBe("/");
    expect(apresentacao.title).toEqual({ absolute: SITE_TITULO });
    expect(apresentacao.description).toBe(SITE_DESCRICAO);
    expect(privacidade.robots).toMatchObject({ index: true });
    expect(privacidade.alternates?.canonical).toBe("/privacidade");
    expect(termos.robots).toMatchObject({ index: true });
    expect(termos.alternates?.canonical).toBe("/termos");
  });

  it("toda página pública mantém a imagem de compartilhamento, o tipo e o idioma no Open Graph", () => {
    for (const m of [raiz, apresentacao, privacidade, termos]) {
      expect(m.openGraph).toMatchObject({ type: "website", siteName: "Junto", locale: "pt_BR" });
      expect(m.openGraph?.images).toEqual([expect.objectContaining({ url: "/opengraph-image", width: 1200, height: 630 })]);
    }
  });

  it("nenhuma outra página ou layout pede indexação", () => {
    const publicas = new Set(["apresentacao/page.tsx", "privacidade/page.tsx", "termos/page.tsx"]);
    const raizApp = join(process.cwd(), "src/app");
    const visitar = (pasta: string): string[] => readdirSync(pasta).flatMap((n) => {
      const c = join(pasta, n);
      return statSync(c).isDirectory() ? visitar(c) : /^(page|layout)\.tsx$/.test(n) ? [c] : [];
    });
    for (const arquivo of visitar(raizApp)) {
      const rel = arquivo.slice(raizApp.length + 1).replace(/\\/g, "/");
      if (publicas.has(rel)) continue;
      expect(readFileSync(arquivo, "utf8"), rel).not.toMatch(/index:\s*true/);
    }
  });

  it("dados estruturados só com informação verdadeira (grátis, web, sem nota inventada)", () => {
    const [site, app] = dadosEstruturados(["Português", "Español"]);
    expect(site["@type"]).toBe("WebSite");
    expect(app).toMatchObject({ "@type": "SoftwareApplication", isAccessibleForFree: true, offers: { price: "0" } });
    expect(JSON.stringify([site, app])).not.toMatch(/aggregateRating|review|telephone|address|email/i);
  });
});

describe("middleware: apresentação em / e páginas protegidas", () => {
  beforeEach(() => { usuario = null; });

  it("visitante sem login em / vê a apresentação no próprio endereço /", async () => {
    const r = await pedir("/");
    expect(r.headers.get("x-middleware-rewrite")).toMatch(/\/apresentacao$/);
    expect(r.headers.get("location")).toBeNull();
  });

  it("com login, / continua sendo as conversas", async () => {
    usuario = { id: "u1" };
    const r = await pedir("/");
    expect(r.headers.get("x-middleware-rewrite")).toBeNull();
    expect(r.headers.get("location")).toBeNull();
  });

  it("páginas públicas abrem sem login", async () => {
    for (const c of ["/apresentacao", "/termos", "/privacidade", "/login", "/cadastro", "/recuperar"]) {
      const r = await pedir(c);
      expect(r.headers.get("location"), c).toBeNull();
    }
  });

  it("páginas do app continuam pedindo login", async () => {
    for (const c of ["/contatos", "/perfil", "/ajustes", "/c/123", "/chamada/123", "/reino"]) {
      const r = await pedir(c);
      expect(r.status, c).toBe(307);
      expect(new URL(r.headers.get("location")!).pathname, c).toBe("/login");
    }
  });

  it("logado em /login ou /cadastro vai para /", async () => {
    usuario = { id: "u1" };
    for (const c of ["/login", "/cadastro"]) {
      const r = await pedir(c);
      expect(new URL(r.headers.get("location")!).pathname).toBe("/");
    }
  });

  it("robots, sitemap, ícones, imagens de compartilhamento e arquivos do app instalável ficam fora do middleware", () => {
    const re = new RegExp(`^${config.matcher[0]}$`);
    for (const c of ["/robots.txt", "/sitemap.xml", "/opengraph-image", "/twitter-image", "/favicon.ico", "/icon.svg", "/apple-icon.png", "/api/health",
      "/sw.js", "/manifest.webmanifest", "/icones/192.png", "/icones/selo.png"]) expect(re.test(c), c).toBe(false);
    for (const c of ["/", "/login", "/contatos", "/chamadas", "/c/sw.js"]) expect(re.test(c), c).toBe(true);
  });
});
