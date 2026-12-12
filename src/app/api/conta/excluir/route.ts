import { NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { limitHit } from "@/lib/rate-limit";
import { BUCKET_FOTOS } from "@/lib/avatar";
import { BUCKET_FOTOS_CHAT } from "@/lib/fotos-chat";
import { BUCKET_AUDIOS_CHAT } from "@/lib/audios-chat";
import { confirmacaoValida } from "@/lib/privacidade";
import { pedidoDoProprioSite } from "@/lib/seguranca";

/**
 * LGPD, art. 18, VI: a pessoa apaga a própria conta. Apagar o usuário do Auth apaga em cascata o perfil, as mensagens
 * enviadas, as traduções delas, amizades, bloqueios, denúncias feitas, convites, chamadas e pedidos de privacidade.
 * A foto de perfil, as fotos e as mensagens de voz enviadas no chat ficam no Storage e são apagadas aqui antes.
 * Grupos (0018): a pessoa sai de todos antes; se era a última de um grupo, ele some com os arquivos de quem já tinha saído.
 */
export async function POST(req: Request) {
  if (!pedidoDoProprioSite(req.headers)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const rl = await limitHit(supabase, { bucket: "conta-excluir", localKey: `conta-excluir:${user.id}`, limit: 5, windowSec: 3600 });
  if (!rl.ok) return NextResponse.json({ error: "rate_limited" }, { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } });

  const body = await req.json().catch(() => null) as { confirmacao?: unknown } | null;
  if (!confirmacaoValida(body?.confirmacao)) return NextResponse.json({ error: "confirmacao" }, { status: 400 });

  let admin: ReturnType<typeof createServiceClient>;
  try { admin = createServiceClient(); } catch { return NextResponse.json({ error: "indisponivel" }, { status: 503 }); }

  // Grupos: sai de cada um com o próprio login (sair_do_grupo). Arquivos de grupo apagado, de qualquer pessoa, saem aqui.
  const { data: grupos } = await supabase.from("conversations").select("id").eq("grupo", true);
  for (const g of grupos ?? []) {
    const { data: sobras } = await supabase.rpc("sair_do_grupo", { p_conversa: g.id });
    for (const bucket of [BUCKET_FOTOS_CHAT, BUCKET_AUDIOS_CHAT]) {
      const caminhos = ((sobras ?? []) as { bucket: string; caminho: string }[]).filter((a) => a.bucket === bucket).map((a) => a.caminho);
      for (let i = 0; i < caminhos.length; i += 1000) await admin.storage.from(bucket).remove(caminhos.slice(i, i + 1000));
    }
  }

  // Fotos: todos os arquivos da pasta da pessoa.
  const { data: arquivos, error: erroLista } = await admin.storage.from(BUCKET_FOTOS).list(user.id, { limit: 1000 });
  if (erroLista) return NextResponse.json({ error: "indisponivel" }, { status: 503 });
  if (arquivos?.length) {
    const { error } = await admin.storage.from(BUCKET_FOTOS).remove(arquivos.map((a) => `${user.id}/${a.name}`));
    if (error) return NextResponse.json({ error: "indisponivel" }, { status: 503 });
  }
  // Fotos e mensagens de voz do chat: a pasta da pessoa em cada bucket privado, em lotes de 1000.
  for (const bucket of [BUCKET_FOTOS_CHAT, BUCKET_AUDIOS_CHAT]) {
    for (;;) {
      const { data: lote, error: e } = await admin.storage.from(bucket).list(user.id, { limit: 1000 });
      if (e) return NextResponse.json({ error: "indisponivel" }, { status: 503 });
      if (!lote?.length) break;
      const { error } = await admin.storage.from(bucket).remove(lote.map((a) => `${user.id}/${a.name}`));
      if (error) return NextResponse.json({ error: "indisponivel" }, { status: 503 });
      if (lote.length < 1000) break;
    }
  }
  // Contagem do limitador não tem chave estrangeira: apaga à parte.
  await admin.from("rate_limit_hits").delete().eq("user_id", user.id);

  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return NextResponse.json({ error: "indisponivel" }, { status: 503 });
  await supabase.auth.signOut().catch(() => {});
  return NextResponse.json({ ok: true });
}
