import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { idDoUsuario } from "@/lib/supabase/usuario";
import { CallView } from "@/components/CallView";
import type { Profile } from "@/lib/types";

export default async function CallPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ video?: string }> }) {
  const { id } = await params;
  const { video } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const meuId = await idDoUsuario(); // login já conferido pelo middleware
  if (!meuId) notFound();
  const user = { id: meuId };
  const supabase = await createClient();
  const { data: call } = await supabase.from("calls").select("id, conversation_id, caller_id, callee_id, status").eq("id", id).maybeSingle();
  if (!call) notFound();
  // Quem foi convidado depois (chamada em grupo) também vê quem iniciou a chamada.
  const others = [call.caller_id, call.callee_id].filter((p) => p !== user.id);
  // Chamada que começou num grupo (0018): a sala já abre no modo grupo. Quem foi convidado de fora do grupo não vê a conversa.
  const [{ data: peers }, { data: me }, { data: conversa }] = await Promise.all([
    supabase.from("profiles").select("id, username, display_name, primary_language, avatar_color, avatar_path").in("id", others),
    supabase.from("profiles").select("display_name, primary_language, avatar_color, avatar_path").eq("id", user.id).single(),
    supabase.from("conversations").select("grupo, nome").eq("id", call.conversation_id).maybeSingle(),
  ]);
  if (!peers?.length || !me) notFound();
  return <CallView callId={call.id} conversationId={call.conversation_id} meId={user.id} isCaller={call.caller_id === user.id}
    initialStatus={call.status} startWithVideo={video === "1"} myLanguage={me.primary_language} myName={me.display_name} myColor={me.avatar_color} myPhoto={me.avatar_path} initialPeers={peers as Profile[]}
    grupo={conversa?.grupo ? conversa.nome ?? "Grupo" : null} />;
}
