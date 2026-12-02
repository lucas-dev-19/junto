import { NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { limitHit } from "@/lib/rate-limit";
import { BUCKET_FOTOS } from "@/lib/avatar";
import { confirmacaoValida, mesmaOrigem } from "@/lib/privacidade";

/**
 * LGPD, art. 18, VI: a pessoa apaga a própria conta. Apagar o usuário do Auth apaga em cascata o perfil, as mensagens
 * enviadas, as traduções delas, amizades, bloqueios, denúncias feitas, convites, chamadas e pedidos de privacidade.
 * A foto fica no Storage e é apagada aqui antes.
 */
export async function POST(req: Request) {
  if (!mesmaOrigem(req.headers.get("origin"), req.headers.get("host"))) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const rl = await limitHit(supabase, { bucket: "conta-excluir", localKey: `conta-excluir:${user.id}`, limit: 5, windowSec: 3600 });
  if (!rl.ok) return NextResponse.json({ error: "rate_limited" }, { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } });

  const body = await req.json().catch(() => null) as { confirmacao?: unknown } | null;
  if (!confirmacaoValida(body?.confirmacao)) return NextResponse.json({ error: "confirmacao" }, { status: 400 });

  let admin: ReturnType<typeof createServiceClient>;
  try { admin = createServiceClient(); } catch { return NextResponse.json({ error: "indisponivel" }, { status: 503 }); }

  // Fotos: todos os arquivos da pasta da pessoa.
  const { data: arquivos, error: erroLista } = await admin.storage.from(BUCKET_FOTOS).list(user.id, { limit: 1000 });
  if (erroLista) return NextResponse.json({ error: "indisponivel" }, { status: 503 });
  if (arquivos?.length) {
    const { error } = await admin.storage.from(BUCKET_FOTOS).remove(arquivos.map((a) => `${user.id}/${a.name}`));
    if (error) return NextResponse.json({ error: "indisponivel" }, { status: 503 });
  }
  // Contagem do limitador não tem chave estrangeira: apaga à parte.
  await admin.from("rate_limit_hits").delete().eq("user_id", user.id);

  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return NextResponse.json({ error: "indisponivel" }, { status: 503 });
  await supabase.auth.signOut().catch(() => {});
  return NextResponse.json({ ok: true });
}
