import { NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { LIMITE_DIARIO, limitHit, UM_DIA } from "@/lib/rate-limit";
import { pedidoDoProprioSite } from "@/lib/seguranca";
import { translateRequestSchema } from "@/lib/validation";
import { getGeminiApiKey } from "@/lib/gemini/server";
import { BUCKET_AUDIOS_CHAT, BYTES_MAX_AUDIO } from "@/lib/audios-chat";
import { tipoDoAudio, transcreverAudio } from "@/lib/translation/gemini-audio";
import { TranslationUnavailableError, type TranslationErrorReason } from "@/lib/translation";

/**
 * Transcreve uma mensagem de voz e grava o texto (e o idioma falado) na mensagem. Depois o navegador pede a tradução,
 * como em qualquer mensagem. Quem pede é quem enviou, logo depois de enviar; se não deu certo, quem recebe pede de novo.
 * Só uma vez por mensagem: com o texto já gravado, devolve o que existe.
 */
export async function POST(req: Request) {
  if (!pedidoDoProprioSite(req.headers)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const rl = await limitHit(supabase, { bucket: "audio", localKey: `audio:${user.id}`, limit: 20, windowSec: 60 });
  if (!rl.ok) return NextResponse.json({ error: "rate_limited", reason: "throttled" }, { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } });

  const parsed = translateRequestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid_input" }, { status: 400 });

  // RLS: só quem está na conversa enxerga a mensagem e o áudio.
  const { data: m } = await supabase.from("messages")
    .select("id, conversation_id, sender_id, original_text, original_language, audio_path, deleted_at").eq("id", parsed.data.message_id).maybeSingle();
  if (!m) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (!m.audio_path || m.deleted_at) return NextResponse.json({ texto: "", pronto: true });
  if (m.original_text.trim()) return NextResponse.json({ texto: m.original_text, idioma: m.original_language, pronto: true });

  const dia = await limitHit(supabase, { bucket: "audio-dia", localKey: `audio-dia:${user.id}`, limit: LIMITE_DIARIO.mensagensDeVoz, windowSec: UM_DIA });
  if (!dia.ok) return NextResponse.json({ error: "rate_limited", reason: "daily_limit" }, { status: 429, headers: { "Retry-After": String(dia.retryAfterSec) } });

  const apiKey = getGeminiApiKey();
  if (!apiKey) return NextResponse.json({ error: "unavailable", reason: "not_configured" }, { status: 503 });
  let admin: ReturnType<typeof createServiceClient>;
  try { admin = createServiceClient(); } catch { return NextResponse.json({ error: "unavailable", reason: "not_configured" }, { status: 503 }); }

  const tipo = tipoDoAudio(m.audio_path);
  const { data: arquivo, error: erroArquivo } = await supabase.storage.from(BUCKET_AUDIOS_CHAT).download(m.audio_path);
  if (!tipo || erroArquivo || !arquivo) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (arquivo.size > BYTES_MAX_AUDIO) return NextResponse.json({ error: "invalid_input" }, { status: 400 });

  try {
    const t = await transcreverAudio({ dados: new Uint8Array(await arquivo.arrayBuffer()), tipo, idiomaProvavel: m.original_language, apiKey });
    if (t.texto) {
      // Só se continua sem texto e não foi apagada (quem enviou pode ter corrigido ou apagado enquanto isso).
      await admin.from("messages").update({ original_text: t.texto, original_language: t.idioma })
        .eq("id", m.id).eq("original_text", "").is("deleted_at", null);
    }
    return NextResponse.json({ texto: t.texto, idioma: t.idioma, pronto: true });
  } catch (err) {
    // Só o motivo (um código) volta ao navegador; detalhes técnicos e credenciais ficam no servidor.
    const reason: TranslationErrorReason = err instanceof TranslationUnavailableError ? err.reason : "unavailable";
    return NextResponse.json({ error: "unavailable", reason }, { status: 502 });
  }
}
