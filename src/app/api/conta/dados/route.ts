import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { limitHit } from "@/lib/rate-limit";
import { VERSAO_PRIVACIDADE } from "@/lib/privacidade";
import { pedidoDoProprioSite } from "@/lib/seguranca";
import { BUCKET_FOTOS_CHAT } from "@/lib/fotos-chat";
import { BUCKET_AUDIOS_CHAT } from "@/lib/audios-chat";

/**
 * LGPD, art. 18, II e V: cópia dos dados da pessoa, em JSON (formato aberto, serve para levar a outro serviço).
 * Tudo é lido com o login da própria pessoa: a RLS garante que só sai o que é dela.
 * Mensagens: só as que ela enviou (as recebidas são dados de quem escreveu).
 */
export async function GET(req: Request) {
  if (!pedidoDoProprioSite(req.headers)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const rl = await limitHit(supabase, { bucket: "conta-dados", localKey: `conta-dados:${user.id}`, limit: 5, windowSec: 3600 });
  if (!rl.ok) return NextResponse.json({ error: "rate_limited" }, { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } });

  const me = user.id;
  const [perfil, amizades, bloqueios, denuncias, convites, conversas, mensagens, chamadas, participacoes, pedidos, reacoes, aparelhos] = await Promise.all([
    // O perfil completo (com maioridade e data do aceite) só sai pela função meu_perfil(): a tabela esconde essas colunas.
    supabase.rpc("meu_perfil"),
    supabase.from("friendships").select("*").or(`requester_id.eq.${me},addressee_id.eq.${me}`),
    supabase.from("blocks").select("*").eq("blocker_id", me),
    supabase.from("reports").select("*").eq("reporter_id", me),
    supabase.from("invites").select("*").eq("inviter_id", me),
    // Com a conversa: no grupo, o nome e quem criou (0018).
    supabase.from("conversation_members").select("*, conversations(grupo, nome, criada_por, created_at)").eq("user_id", me),
    supabase.from("messages").select("*, message_translations(target_language, translated_text, status)").eq("sender_id", me).order("created_at").limit(50_000),
    supabase.from("calls").select("*").or(`caller_id.eq.${me},callee_id.eq.${me}`),
    supabase.from("call_participants").select("*").eq("user_id", me),
    supabase.from("privacidade_pedidos").select("*").eq("user_id", me),
    supabase.from("message_reactions").select("message_id, emoji, updated_at").eq("user_id", me).not("emoji", "is", null),
    supabase.from("push_inscricoes").select("endpoint, criada_em").eq("user_id", me),
  ]);

  // Fotos enviadas no chat: links temporários (24 h) para baixar os arquivos.
  const caminhos = (mensagens.data ?? []).map((m) => m.image_path as string | null).filter((p): p is string => !!p);
  const links = caminhos.length ? (await supabase.storage.from(BUCKET_FOTOS_CHAT).createSignedUrls(caminhos, 86_400)).data ?? [] : [];
  // Mensagens de voz: também por links temporários (24 h).
  const audios = (mensagens.data ?? []).map((m) => m.audio_path as string | null).filter((p): p is string => !!p);
  const linksAudio = audios.length ? (await supabase.storage.from(BUCKET_AUDIOS_CHAT).createSignedUrls(audios, 86_400)).data ?? [] : [];

  const dados = {
    gerado_em: new Date().toISOString(),
    politica_de_privacidade: { versao_em_vigor: VERSAO_PRIVACIDADE, endereco: "/privacidade" },
    conta: { id: me, email: user.email, criada_em: user.created_at, ultimo_login: user.last_sign_in_at },
    perfil: perfil.data,
    amizades: amizades.data ?? [],
    bloqueios_feitos: bloqueios.data ?? [],
    denuncias_feitas: denuncias.data ?? [],
    convites_criados: convites.data ?? [],
    conversas: conversas.data ?? [],
    mensagens_enviadas: mensagens.data ?? [],
    reacoes_feitas: reacoes.data ?? [],
    fotos_do_chat: links.map((l) => ({ caminho: l.path, link_para_baixar_24h: l.signedUrl })),
    mensagens_de_voz: linksAudio.map((l) => ({ caminho: l.path, link_para_baixar_24h: l.signedUrl })),
    chamadas: chamadas.data ?? [],
    participacoes_em_chamadas: participacoes.data ?? [],
    pedidos_de_privacidade: pedidos.data ?? [],
    // O endereço completo funciona como uma chave para entregar avisos: sai só o serviço de notificações e a data.
    aparelhos_com_notificacoes: (aparelhos.data ?? []).map((a) => ({ servico: new URL(a.endpoint as string).host, ativado_em: a.criada_em })),
    observacoes: [
      "O áudio e o vídeo das chamadas não são gravados pelo Junto.",
      "A preferência de modo claro ou escuro fica só no seu navegador.",
    ],
  };
  const nome = `junto-meus-dados-${new Date().toISOString().slice(0, 10)}.json`;
  return new NextResponse(JSON.stringify(dados, null, 2), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="${nome}"`, "Cache-Control": "no-store" },
  });
}
