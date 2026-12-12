import { NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { translateRequestSchema } from "@/lib/validation";
import { pedidoDoProprioSite } from "@/lib/seguranca";
import { LIMITE_DIARIO, limitHit, UM_DIA } from "@/lib/rate-limit";
import { getTextProvider, TranslationUnavailableError, type TranslationErrorReason } from "@/lib/translation";

export async function POST(req: Request) {
  if (!pedidoDoProprioSite(req.headers)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const rl = await limitHit(supabase, { bucket: "translate", localKey: `translate:${user.id}`, limit: 60, windowSec: 60 });
  if (!rl.ok) return NextResponse.json({ error: "rate_limited", reason: "throttled" }, { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } });
  const dia = await limitHit(supabase, { bucket: "translate-dia", localKey: `translate-dia:${user.id}`, limit: LIMITE_DIARIO.traducoes, windowSec: UM_DIA });
  if (!dia.ok) return NextResponse.json({ error: "rate_limited", reason: "daily_limit" }, { status: 429, headers: { "Retry-After": String(dia.retryAfterSec) } });

  const parsed = translateRequestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid_input" }, { status: 400 });

  // RLS garante que só membros da conversa enxergam a mensagem.
  const { data: msg } = await supabase.from("messages").select("id, conversation_id, sender_id, original_text, original_language, deleted_at").eq("id", parsed.data.message_id).maybeSingle();
  if (!msg) return NextResponse.json({ error: "not_found" }, { status: 404 });
  // Apagada ou só foto: não há texto para traduzir (e não gasta a cota do Gemini).
  if (msg.deleted_at || !msg.original_text.trim()) return NextResponse.json({ results: [] });

  const { data: members } = await supabase.from("conversation_members").select("user_id, profiles(primary_language)").eq("conversation_id", msg.conversation_id);
  const targets = [...new Set((members ?? []).filter((m) => m.user_id !== msg.sender_id)
    .map((m) => (m.profiles as unknown as { primary_language: string } | null)?.primary_language).filter((l): l is string => !!l && l !== msg.original_language))];

  let admin: ReturnType<typeof createServiceClient> | null = null;
  try { admin = createServiceClient(); } catch { admin = null; }
  const provider = getTextProvider();
  const results: { target_language: string; status: "ok" | "failed"; reason?: TranslationErrorReason; translated_text?: string }[] = [];

  // Sem SUPABASE_SERVICE_ROLE_KEY não dá para gravar a tradução. O chat continua funcionando:
  // traduzimos só para quem pediu e devolvemos o texto na resposta (não fica salvo; é pedido de novo ao reabrir).
  if (!admin) {
    const mine = (members ?? []).find((m) => m.user_id === user.id);
    const myLang = (mine?.profiles as unknown as { primary_language: string } | null)?.primary_language;
    if (!myLang || !targets.includes(myLang)) return NextResponse.json({ results: [], persisted: false });
    try {
      const r = await provider.translate({ text: msg.original_text, from: msg.original_language, to: myLang });
      return NextResponse.json({ results: [{ target_language: myLang, status: "ok", translated_text: r.text }], persisted: false });
    } catch (err) {
      const reason: TranslationErrorReason = err instanceof TranslationUnavailableError ? err.reason : "unavailable";
      return NextResponse.json({ results: [{ target_language: myLang, status: "failed", reason }], persisted: false });
    }
  }

  for (const to of targets) {
    const { data: existing } = await admin.from("message_translations").select("status").eq("message_id", msg.id).eq("target_language", to).maybeSingle();
    if (existing?.status === "ok") { results.push({ target_language: to, status: "ok" }); continue; }
    try {
      const r = await provider.translate({ text: msg.original_text, from: msg.original_language, to });
      await admin.from("message_translations").upsert({ message_id: msg.id, target_language: to, translated_text: r.text, status: "ok", provider: r.provider }, { onConflict: "message_id,target_language" });
      results.push({ target_language: to, status: "ok" });
    } catch (err) {
      // Só o motivo (um código) volta ao navegador; detalhes técnicos e credenciais ficam no servidor.
      const reason: TranslationErrorReason = err instanceof TranslationUnavailableError ? err.reason : "unavailable";
      await admin.from("message_translations").upsert({ message_id: msg.id, target_language: to, translated_text: null, status: "failed", provider: provider.name }, { onConflict: "message_id,target_language" });
      results.push({ target_language: to, status: "failed", reason });
    }
  }
  return NextResponse.json({ results });
}
