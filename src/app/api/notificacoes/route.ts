import { NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { limitHit } from "@/lib/rate-limit";
import { pedidoDoProprioSite } from "@/lib/seguranca";
import { notificacaoSchema } from "@/lib/validation";
import { chavesVapid, enviarPush, type Aviso } from "@/lib/push";
import { resumoDaMensagem, textoNoIdioma } from "@/lib/conversa";

/**
 * Notificação no celular ou no computador de quem recebe (Web Push).
 * O navegador de quem enviou a mensagem (ou ligou) avisa o que aconteceu; o servidor confere no banco, com o login de
 * quem pediu, que foi essa pessoa mesmo e que é recente, e monta o aviso. Ninguém escolhe o texto nem para quem vai.
 * Sem as chaves VAPID ou sem a chave de serviço, não envia nada (o resto do app funciona igual).
 */
export async function POST(req: Request) {
  if (!pedidoDoProprioSite(req.headers)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const rl = await limitHit(supabase, { bucket: "notificar", localKey: `notificar:${user.id}`, limit: 60, windowSec: 60 });
  if (!rl.ok) return NextResponse.json({ error: "rate_limited" }, { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } });

  const parsed = notificacaoSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  const pedido = parsed.data;

  const chaves = chavesVapid();
  if (!chaves) return NextResponse.json({ enviados: 0 });
  let admin: ReturnType<typeof createServiceClient>;
  try { admin = createServiceClient(); } catch { return NextResponse.json({ enviados: 0 }); }

  const agora = Date.now();
  const recente = (iso: string | null | undefined, ms: number) => !!iso && agora - Date.parse(iso) < ms && Date.parse(iso) - agora < 60_000;
  const { data: eu } = await supabase.from("profiles").select("display_name").eq("id", user.id).single();
  const nome = eu?.display_name ?? "Alguém";

  let destinatarios: string[] = [];
  let montar: (idioma: string | null) => Aviso;
  /** Nome do grupo, quando a conversa é um grupo (0018). Com o login de quem pediu: só quem está no grupo vê. */
  const nomeDoGrupo = async (conversa: string) => {
    const { data } = await supabase.from("conversations").select("grupo, nome").eq("id", conversa).maybeSingle();
    return data?.grupo ? (data.nome as string | null) ?? "Grupo" : null;
  };

  if (pedido.tipo === "mensagem") {
    // Com o login de quem pediu: a RLS só mostra mensagens das conversas da pessoa.
    const { data: m } = await supabase.from("messages")
      .select("id, conversation_id, sender_id, original_text, original_language, image_path, audio_path, deleted_at, created_at").eq("id", pedido.id).maybeSingle();
    if (!m || m.sender_id !== user.id || m.deleted_at || !recente(m.created_at, 2 * 60_000)) return NextResponse.json({ error: "not_found" }, { status: 404 });
    const [{ data: membros }, grupo] = await Promise.all([
      supabase.from("conversation_members").select("user_id").eq("conversation_id", m.conversation_id),
      nomeDoGrupo(m.conversation_id),
    ]);
    destinatarios = (membros ?? []).map((x) => x.user_id);
    const { data: traducoes } = await admin.from("message_translations").select("target_language, translated_text, status").eq("message_id", m.id);
    montar = (idioma) => ({
      tipo: "mensagem", titulo: grupo ? `${nome} · ${grupo}` : nome, url: `/c/${m.conversation_id}`, tag: `conversa-${m.conversation_id}`,
      corpo: resumoDaMensagem(m, textoNoIdioma(m.original_text, m.original_language, idioma, traducoes ?? []), 200),
    });
  } else if (pedido.tipo === "convite_chamada") {
    const { data: c } = await supabase.from("call_invites").select("call_id, user_id, invited_by, created_at")
      .eq("call_id", pedido.id).eq("user_id", pedido.para).maybeSingle();
    if (!c || c.invited_by !== user.id || !recente(c.created_at, 60_000)) return NextResponse.json({ error: "not_found" }, { status: 404 });
    destinatarios = [c.user_id];
    montar = () => ({ tipo: "chamada", titulo: `${nome} chamou você para uma chamada`, corpo: "Toque para entrar.", url: `/chamada/${c.call_id}`, tag: `chamada-${c.call_id}` });
  } else {
    const { data: k } = await supabase.from("calls").select("id, conversation_id, caller_id, callee_id, status, created_at, answered_at").eq("id", pedido.id).maybeSingle();
    const tocando = pedido.tipo === "chamada";
    // Perdida: terminou sem ninguém atender (deu o tempo, ou quem ligou desistiu antes).
    const situacaoCerta = tocando ? k?.status === "ringing" : (k?.status === "missed" || k?.status === "ended") && !k?.answered_at;
    if (!k || k.caller_id !== user.id || !situacaoCerta || !recente(k.created_at, tocando ? 60_000 : 5 * 60_000)) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    // No grupo, quem foi chamado junto (convidado já enquanto toca) também recebe o aviso.
    const grupo = await nomeDoGrupo(k.conversation_id);
    destinatarios = [k.callee_id];
    if (grupo) {
      const { data: convidados } = await supabase.from("call_invites").select("user_id").eq("call_id", k.id);
      destinatarios.push(...(convidados ?? []).map((c) => c.user_id as string));
    }
    // Mesma tag: o aviso de chamada perdida substitui o de "está ligando".
    montar = () => tocando
      ? grupo
        ? { tipo: "chamada", titulo: `${nome} · ${grupo}`, corpo: "Chamada no grupo. Toque para entrar.", url: `/chamada/${k.id}`, tag: `chamada-${k.id}` }
        : { tipo: "chamada", titulo: `${nome} está ligando`, corpo: "Toque para atender.", url: `/chamada/${k.id}`, tag: `chamada-${k.id}` }
      : { tipo: "chamada_perdida", titulo: "Chamada perdida", corpo: grupo ? `${nome} ligou no grupo ${grupo}.` : `${nome} ligou para você.`, url: "/chamadas", tag: `chamada-${k.id}` };
  }

  // Ninguém recebe aviso de quem bloqueou ou foi bloqueado.
  const { data: bloqueios } = await admin.from("blocks").select("blocker_id, blocked_id").or(`blocker_id.eq.${user.id},blocked_id.eq.${user.id}`);
  const bloqueados = new Set((bloqueios ?? []).flatMap((b) => [b.blocker_id, b.blocked_id]));
  const para = [...new Set(destinatarios)].filter((d) => d !== user.id && !bloqueados.has(d)).slice(0, 3);
  if (!para.length) return NextResponse.json({ enviados: 0 });

  const [{ data: perfis }, { data: inscricoes }] = await Promise.all([
    admin.from("profiles").select("id, primary_language").in("id", para),
    admin.from("push_inscricoes").select("id, user_id, endpoint, p256dh, auth").in("user_id", para),
  ]);
  const idioma = new Map((perfis ?? []).map((p) => [p.id as string, p.primary_language as string]));
  const resultados = await Promise.all((inscricoes ?? []).map(async (i) => {
    const r = await enviarPush(i, montar(idioma.get(i.user_id) ?? null), chaves);
    // O aparelho desligou as notificações ou desinstalou o app: a inscrição não serve mais.
    if (r === "expirada") await admin.from("push_inscricoes").delete().eq("id", i.id);
    return r;
  }));
  return NextResponse.json({ enviados: resultados.filter((r) => r === "enviado").length });
}
