import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { limitHit } from "@/lib/rate-limit";
import { getIceServers } from "@/lib/ice";

export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  // Protege a cota gratuita do TURN: cada chamada pede credenciais uma vez.
  const rl = await limitHit(supabase, { bucket: "ice", localKey: `ice:${user.id}`, limit: 20, windowSec: 60 });
  if (!rl.ok) return NextResponse.json({ error: "rate_limited" }, { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } });
  return NextResponse.json({ iceServers: await getIceServers() }, { headers: { "Cache-Control": "no-store" } });
}
