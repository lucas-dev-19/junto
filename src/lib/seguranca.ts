/**
 * Regras de segurança do navegador: Content-Security-Policy (CSP) e conferência de que o pedido veio do próprio site.
 * Funções puras, testadas em tests/seguranca.test.ts.
 */

/** Cabeçalho em que o middleware repassa o nonce da CSP para o layout (scripts inline com nonce). */
export const HEADER_NONCE = "x-nonce";

/** Nonce novo por pedido: 128 bits aleatórios em base64. */
export function novoNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes));
}

function origem(url: string | undefined): string | null {
  if (!url) return null;
  try { return new URL(url).origin; } catch { return null; }
}

/**
 * CSP do app. Só roda script do próprio site ou com o nonce do pedido (nada de script inline injetado nem eval em produção).
 * Exceções necessárias, cada uma com motivo:
 * - script-src blob: o worklet que captura o microfone para a tradução de voz é criado a partir de um Blob;
 * - style-src 'unsafe-inline': o React usa o atributo style (não executa código);
 * - img-src Supabase: fotos de perfil (bucket público) e fotos do chat (links temporários);
 * - connect-src Supabase (https e wss) e Google Gemini (a voz vai direto do navegador, com token efêmero);
 * - em desenvolvimento: 'unsafe-eval' e ws: para o recarregamento automático do Next.
 */
export function politicaDeSeguranca({ nonce, supabaseUrl, desenvolvimento = false, https = true }: { nonce: string; supabaseUrl?: string; desenvolvimento?: boolean; https?: boolean }): string {
  const supabase = origem(supabaseUrl);
  const supabaseWs = supabase?.replace(/^http/, "ws");
  const gemini = "https://generativelanguage.googleapis.com wss://generativelanguage.googleapis.com";
  const diretivas: [string, ...string[]][] = [
    ["default-src", "'self'"],
    ["script-src", "'self'", `'nonce-${nonce}'`, "blob:", ...(desenvolvimento ? ["'unsafe-eval'"] : [])],
    ["style-src", "'self'", "'unsafe-inline'"],
    ["img-src", "'self'", "data:", "blob:", ...(supabase ? [supabase] : [])],
    ["font-src", "'self'", "data:"],
    // Mensagens de voz: o áudio toca por link temporário do Storage do Supabase.
    ["media-src", "'self'", "blob:", ...(supabase ? [supabase] : [])],
    ["connect-src", "'self'", ...(supabase ? [supabase, supabaseWs!] : []), gemini, ...(desenvolvimento ? ["ws:", "wss:"] : [])],
    ["worker-src", "'self'", "blob:"],
    ["manifest-src", "'self'"],
    ["frame-src", "'none'"],
    ["object-src", "'none'"],
    ["base-uri", "'self'"],
    ["form-action", "'self'"],
    ["frame-ancestors", "'none'"],
  ];
  // Só no site em https: no build de produção rodando em http://localhost (npm run publico), forçar https quebrava a navegação.
  if (!desenvolvimento && https) diretivas.push(["upgrade-insecure-requests"]);
  return diretivas.map((d) => d.join(" ")).join("; ");
}

/**
 * O pedido veio de uma página do próprio Junto? Protege as rotas de API contra CSRF (outro site usando o login da pessoa).
 * - Sec-Fetch-Site (todos os navegadores atuais mandam): só "same-origin" ou "none" (endereço digitado) passam.
 * - Origin, quando vem, precisa ser o mesmo host.
 * Sem nenhum dos dois (programa fora do navegador) passa: aí não há login de vítima para abusar, só o do próprio programa.
 */
export function pedidoDoProprioSite(h: { get(nome: string): string | null }): boolean {
  const site = h.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return false;
  const origin = h.get("origin");
  if (!origin) return true;
  const host = h.get("x-forwarded-host") ?? h.get("host");
  try { return !!host && new URL(origin).host === host; } catch { return false; }
}

/** JSON seguro dentro de <script>: "<" vira \u003c, então nenhum texto consegue fechar a tag. */
export function jsonParaScript(valor: unknown): string {
  return JSON.stringify(valor).replace(/</g, "\\u003c");
}
