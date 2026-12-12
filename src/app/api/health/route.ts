import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** Alcança o Supabase? Qualquer resposta abaixo de 500 prova que o projeto está no ar (e conta como atividade, o que evita a pausa do plano gratuito). */
async function supabaseReachable(): Promise<boolean> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return false;
  try {
    const r = await fetch(`${url}/rest/v1/profiles?select=id&limit=1`, { headers: { apikey: key }, signal: AbortSignal.timeout(5_000), cache: "no-store" });
    return r.status < 500;
  } catch { return false; }
}

/**
 * Saúde do sistema, para monitor externo (UptimeRobot, Better Stack…): 200 = tudo certo, 503 = banco inalcançável.
 * Público: só diz se o banco responde e qual commit está no ar (o repositório é público). Não revela quais chaves estão configuradas.
 * O workflow Publicar usa `versao` para saber quando a publicação nova entrou no ar.
 */
export async function GET() {
  const database = await supabaseReachable();
  const body = {
    ok: database,
    checks: { database },
    versao: process.env.VERCEL_GIT_COMMIT_SHA ?? null,
    time: new Date().toISOString(),
  };
  return NextResponse.json(body, { status: database ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
