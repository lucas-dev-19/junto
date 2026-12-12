// Limitador em memória (janela fixa): vale só por instância do servidor. Use `limitHit` (abaixo), que usa o banco
// (vale para todas as instâncias) e cai neste limitador local se o banco não responder.
const buckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(key: string, limit: number, windowMs: number, now = Date.now()) {
  const b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, remaining: limit - 1, retryAfterSec: 0 };
  }
  if (b.count >= limit) return { ok: false, remaining: 0, retryAfterSec: Math.ceil((b.resetAt - now) / 1000) };
  b.count += 1;
  return { ok: true, remaining: limit - b.count, retryAfterSec: 0 };
}
export function _resetRateLimits() { buckets.clear(); }

/** Tetos diários por pessoa. Protegem a cota gratuita do Gemini, que é dividida entre todos os usuários. */
export const LIMITE_DIARIO = { traducoes: 1000, sessoesDeVoz: 400, mensagensDeVoz: 200 } as const;
export const UM_DIA = 86_400;

type RpcClient = { rpc?: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }> };

/**
 * Limite de uso durável: conta no Postgres (função rate_limit_hit, migration 0004), então vale mesmo com várias instâncias.
 * Se a função ainda não existir ou o banco falhar, usa o limitador local: o app nunca fica fora do ar por causa do limitador.
 */
export async function limitHit(supabase: RpcClient, o: { bucket: string; localKey: string; limit: number; windowSec: number }): Promise<{ ok: boolean; retryAfterSec: number }> {
  try {
    const { data, error } = await supabase.rpc!("rate_limit_hit", { p_bucket: o.bucket, p_limit: o.limit, p_window_seconds: o.windowSec });
    const d = data as { ok?: unknown; retry_after?: unknown } | null;
    if (!error && d && typeof d.ok === "boolean") return { ok: d.ok, retryAfterSec: Number(d.retry_after ?? o.windowSec) || o.windowSec };
  } catch { /* cai para o limitador local */ }
  const rl = rateLimit(o.localKey, o.limit, o.windowSec * 1000);
  return { ok: rl.ok, retryAfterSec: rl.retryAfterSec };
}
