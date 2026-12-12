import { NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { pedidoDoProprioSite } from "@/lib/seguranca";
import { sairDoGrupoSchema } from "@/lib/validation";
import { BUCKET_FOTOS_CHAT } from "@/lib/fotos-chat";
import { BUCKET_AUDIOS_CHAT } from "@/lib/audios-chat";

/**
 * Sair de um grupo (0018). A saída é feita no banco com o login de quem pediu (sair_do_grupo). Se era a última pessoa,
 * o grupo e as mensagens deixam de existir, e o banco devolve as fotos e os áudios dele: o servidor apaga os arquivos
 * do Storage, que ficam nas pastas de quem enviou (cada pessoa só apaga a própria pasta pelo navegador).
 */
export async function POST(req: Request) {
  if (!pedidoDoProprioSite(req.headers)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const parsed = sairDoGrupoSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid_input" }, { status: 400 });

  const { data, error } = await supabase.rpc("sair_do_grupo", { p_conversa: parsed.data.conversation_id });
  if (error) return NextResponse.json({ error: error.message.includes("grupo_invalido") ? "grupo_invalido" : "indisponivel" }, { status: 400 });

  const arquivos = (data ?? []) as { bucket: string; caminho: string }[];
  if (arquivos.length) {
    try {
      const admin = createServiceClient();
      for (const bucket of [BUCKET_FOTOS_CHAT, BUCKET_AUDIOS_CHAT]) {
        const caminhos = arquivos.filter((a) => a.bucket === bucket).map((a) => a.caminho);
        for (let i = 0; i < caminhos.length; i += 1000) await admin.storage.from(bucket).remove(caminhos.slice(i, i + 1000));
      }
    } catch { /* sem a chave de serviço: os arquivos saem quando cada pessoa excluir a conta */ }
  }
  return NextResponse.json({ ok: true });
}
