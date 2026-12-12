import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { callSessionSchema } from "@/lib/validation";
import { pedidoDoProprioSite } from "@/lib/seguranca";
import { LIMITE_DIARIO, limitHit, UM_DIA } from "@/lib/rate-limit";
import { classifyGeminiError, createLiveTranslationToken, getGeminiApiKey } from "@/lib/gemini/server";
import type { TranslationErrorReason } from "@/lib/translation/errors";

/** Status HTTP devolvido ao navegador para cada motivo de falha do Gemini. */
const STATUS_BY_REASON: Record<TranslationErrorReason, number> = {
  not_configured: 503, invalid_key: 503, misconfigured: 503, rate_limited: 429, throttled: 429, daily_limit: 429,
  unavailable: 503, network: 502, empty_response: 502, blocked: 502,
};

/**
 * Emite um token EFÊMERO do Gemini para o navegador abrir uma sessão de tradução de voz (Live API).
 * A chave permanente (GEMINI_API_KEY) nunca sai do servidor.
 */
export async function POST(req: Request) {
  if (!pedidoDoProprioSite(req.headers)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const rl = await limitHit(supabase, { bucket: "call-session", localKey: `call-session:${user.id}`, limit: 30, windowSec: 60 });
  if (!rl.ok) return NextResponse.json({ error: "rate_limited", reason: "throttled" }, { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } });
  const dia = await limitHit(supabase, { bucket: "call-session-dia", localKey: `call-session-dia:${user.id}`, limit: LIMITE_DIARIO.sessoesDeVoz, windowSec: UM_DIA });
  if (!dia.ok) return NextResponse.json({ error: "rate_limited", reason: "daily_limit" }, { status: 429, headers: { "Retry-After": String(dia.retryAfterSec) } });

  const parsed = callSessionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid_input" }, { status: 400 });

  const { data: call } = await supabase.from("calls").select("id, status, caller_id, callee_id").eq("id", parsed.data.call_id).maybeSingle();
  if (!call || (call.status !== "active" && call.status !== "ringing")) return NextResponse.json({ error: "call_not_available" }, { status: 403 });

  const apiKey = getGeminiApiKey();
  if (!apiKey) return NextResponse.json({ error: "not_configured", reason: "not_configured" }, { status: 503 });

  try {
    const t = await createLiveTranslationToken({
      apiKey,
      targetLanguage: parsed.data.target_language,
      model: process.env.GEMINI_LIVE_TRANSLATE_MODEL,
      apiVersion: process.env.GEMINI_LIVE_API_VERSION,
    });
    return NextResponse.json({ secret: t.token, expires_at: t.expiresAt, model: t.model, api_version: t.apiVersion, config: t.config });
  } catch (err) {
    const reason = classifyGeminiError(err);
    console.error(`[translation-session] Gemini recusou o token efêmero (${reason})`);
    return NextResponse.json({ error: "provider_error", reason }, { status: STATUS_BY_REASON[reason] });
  }
}
