import { describe, it, expect, vi } from "vitest";
import { NextRequest } from "next/server";
import { jsonParaScript, novoNonce, pedidoDoProprioSite, politicaDeSeguranca } from "@/lib/seguranca";

vi.mock("@supabase/ssr", () => ({ createServerClient: () => ({ auth: { getUser: async () => ({ data: { user: null } }) } }) }));
import { middleware } from "@/middleware";
import config from "../next.config";

const cab = (o: Record<string, string>) => new Headers(o);
const diretiva = (csp: string, nome: string) => csp.split("; ").find((d) => d.startsWith(nome + " "))?.split(" ").slice(1) ?? [];

describe("Content-Security-Policy", () => {
  const csp = politicaDeSeguranca({ nonce: "abc123", supabaseUrl: "https://projeto.supabase.co" });

  it("script só do próprio site ou com o nonce; nada de inline solto nem eval em produção", () => {
    const s = diretiva(csp, "script-src");
    expect(s).toContain("'self'");
    expect(s).toContain("'nonce-abc123'");
    expect(s).not.toContain("'unsafe-inline'");
    expect(s).not.toContain("'unsafe-eval'");
    expect(diretiva(csp, "object-src")).toEqual(["'none'"]);
    expect(diretiva(csp, "frame-ancestors")).toEqual(["'none'"]);
    expect(diretiva(csp, "base-uri")).toEqual(["'self'"]);
    expect(diretiva(csp, "form-action")).toEqual(["'self'"]);
    expect(csp).toContain("upgrade-insecure-requests");
  });

  it("conexões só com o próprio site, o Supabase do projeto e o Gemini", () => {
    expect(diretiva(csp, "connect-src")).toEqual(["'self'", "https://projeto.supabase.co", "wss://projeto.supabase.co", "https://generativelanguage.googleapis.com", "wss://generativelanguage.googleapis.com"]);
    expect(diretiva(csp, "img-src")).toEqual(["'self'", "data:", "blob:", "https://projeto.supabase.co"]);
    // Mensagens de voz tocam pelo link temporário do Storage do Supabase.
    expect(diretiva(csp, "media-src")).toEqual(["'self'", "blob:", "https://projeto.supabase.co"]);
    expect(csp).not.toMatch(/\*/);
  });

  it("no build de produção em http://localhost não força https (o site publicado continua forçando)", () => {
    expect(politicaDeSeguranca({ nonce: "n", https: false })).not.toContain("upgrade-insecure-requests");
    expect(politicaDeSeguranca({ nonce: "n" })).toContain("upgrade-insecure-requests");
  });

  it("em desenvolvimento libera eval e o websocket do recarregamento, e não força https", () => {
    const dev = politicaDeSeguranca({ nonce: "n", supabaseUrl: "https://projeto.supabase.co", desenvolvimento: true });
    expect(diretiva(dev, "script-src")).toContain("'unsafe-eval'");
    expect(diretiva(dev, "connect-src")).toContain("ws:");
    expect(dev).not.toContain("upgrade-insecure-requests");
  });

  it("nonce muda a cada pedido e tem 128 bits", () => {
    const a = novoNonce(), b = novoNonce();
    expect(a).not.toBe(b);
    expect(atob(a)).toHaveLength(16);
  });

  it("o middleware manda a CSP com nonce na resposta e repassa o mesmo nonce à página", async () => {
    const r = await middleware(new NextRequest(new URL("http://localhost:3000/login")));
    const csp = r.headers.get("content-security-policy")!;
    const nonce = /'nonce-([^']+)'/.exec(csp)?.[1];
    expect(nonce).toBeTruthy();
    expect(r.headers.get("x-middleware-request-x-nonce")).toBe(nonce);
    // Também nos redirecionamentos e no rewrite da apresentação.
    for (const c of ["/", "/contatos"]) expect((await middleware(new NextRequest(new URL("http://localhost:3000" + c)))).headers.get("content-security-policy")).toContain("'nonce-");
  });

  it("o cabeçalho de usuário vindo do navegador é apagado também no rewrite da apresentação", async () => {
    const r = await middleware(new NextRequest(new URL("http://localhost:3000/"), { headers: { "x-junto-usuario": "forjado" } }));
    expect(r.headers.get("x-middleware-request-x-junto-usuario")).toBeNull();
  });
});

describe("cabeçalhos de segurança (next.config)", () => {
  it("HSTS, nosniff, sem iframe, COOP e permissões mínimas em todas as respostas", async () => {
    expect(config.poweredByHeader).toBe(false);
    const regras = await config.headers!();
    const h = Object.fromEntries(regras.find((r) => r.source === "/(.*)")!.headers.map((x) => [x.key, x.value]));
    expect(h["Strict-Transport-Security"]).toMatch(/max-age=63072000/);
    expect(h["X-Content-Type-Options"]).toBe("nosniff");
    expect(h["X-Frame-Options"]).toBe("DENY");
    expect(h["Cross-Origin-Opener-Policy"]).toBe("same-origin");
    expect(h["Permissions-Policy"]).toContain("microphone=(self)");
    expect(h["Permissions-Policy"]).toContain("geolocation=()");
    // A CSP não pode ficar aqui: sem o nonce, ela bloquearia os scripts do Next.
    expect(h["Content-Security-Policy"]).toBeUndefined();
  });
});

describe("pedido do próprio site (CSRF)", () => {
  it("aceita o próprio site, endereço digitado e programas fora do navegador", () => {
    expect(pedidoDoProprioSite(cab({ "sec-fetch-site": "same-origin", origin: "https://junto-omega.vercel.app", host: "junto-omega.vercel.app" }))).toBe(true);
    expect(pedidoDoProprioSite(cab({ "sec-fetch-site": "none" }))).toBe(true);
    expect(pedidoDoProprioSite(cab({ host: "junto-omega.vercel.app" }))).toBe(true);
  });
  it("recusa pedido de outro site, mesmo de outro subdomínio", () => {
    expect(pedidoDoProprioSite(cab({ "sec-fetch-site": "cross-site", host: "junto-omega.vercel.app" }))).toBe(false);
    expect(pedidoDoProprioSite(cab({ "sec-fetch-site": "same-site", host: "junto-omega.vercel.app" }))).toBe(false);
    expect(pedidoDoProprioSite(cab({ origin: "https://mal.example", host: "junto-omega.vercel.app" }))).toBe(false);
    expect(pedidoDoProprioSite(cab({ origin: "lixo", host: "junto-omega.vercel.app" }))).toBe(false);
  });
  it("todas as rotas de API com login conferem a origem (achadas sozinhas: rota nova não escapa)", async () => {
    const { readFileSync, readdirSync } = await import("node:fs");
    const rotas = (readdirSync("src/app/api", { recursive: true }) as string[])
      .map((f) => f.replace(/\\/g, "/")).filter((f) => f.endsWith("/route.ts")).map((f) => f.replace(/\/route\.ts$/, ""));
    // /api/health é pública (sem login) e só responde GET.
    const comLogin = rotas.filter((r) => r !== "health");
    expect(comLogin).toEqual(expect.arrayContaining(["translate", "calls/translation-session", "ice", "conta/dados", "conta/excluir", "notificacoes"]));
    for (const r of comLogin) expect(readFileSync(`src/app/api/${r}/route.ts`, "utf8"), r).toContain("pedidoDoProprioSite(req.headers)");
  });
});

describe("segredos só no servidor", () => {
  it("nenhum arquivo do navegador (\"use client\") importa os arquivos que leem segredos", async () => {
    const { readFileSync, readdirSync } = await import("node:fs");
    const SO_SERVIDOR = [/lib\/push["']/, /lib\/ice["']/, /gemini\/server["']/, /supabase\/server["']/];
    const arquivos = (readdirSync("src", { recursive: true }) as string[]).map((f) => f.split(String.fromCharCode(92)).join("/")).filter((f) => /\.tsx?$/.test(f));
    const cliente = arquivos.filter((f) => /^\s*["']use client["']/.test(readFileSync(`src/${f}`, "utf8")));
    expect(cliente.length).toBeGreaterThan(10);
    for (const f of cliente) {
      const importacoes = readFileSync(`src/${f}`, "utf8").split("\n").filter((l) => /^\s*import\s/.test(l) && !/^\s*import\s+type\s/.test(l));
      for (const proibido of SO_SERVIDOR) expect(importacoes.filter((l) => proibido.test(l)), `${f} importa ${proibido}`).toEqual([]);
    }
  });
});

describe("JSON dentro de <script>", () => {
  it("nenhum texto consegue fechar a tag", () => {
    const s = jsonParaScript({ nome: "</script><script>alert(1)</script>" });
    expect(s).not.toContain("<");
    expect(JSON.parse(s)).toEqual({ nome: "</script><script>alert(1)</script>" });
  });
});

describe("GitHub Actions e banco", () => {
  it("workflows só usam ações da própria GitHub (o repositório bloqueia as outras)", async () => {
    const { readdirSync, readFileSync } = await import("node:fs");
    for (const f of readdirSync(".github/workflows")) {
      for (const [, acao] of readFileSync(`.github/workflows/${f}`, "utf8").matchAll(/uses:\s*([^\s#]+)/g)) {
        expect(acao, `${f}: ${acao}`).toMatch(/^actions\//);
      }
    }
  });

  it("toda conexão direta com o banco exige SSL", async () => {
    const { readFileSync } = await import("node:fs");
    expect(readFileSync("scripts/migrar.sh", "utf8")).toMatch(/export PGSSLMODE="\$\{PGSSLMODE:-require\}"/);
    expect(readFileSync(".github/workflows/funcionarios.yml", "utf8")).toMatch(/^env:\n(?:.*\n)*?\s+PGSSLMODE: require/m);
  });
});
