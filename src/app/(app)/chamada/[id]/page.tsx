import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { CallView } from "@/components/CallView";

export default async function CallPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ video?: string }> }) {
  const { id } = await params;
  const { video } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) notFound();
  const { data: call } = await supabase.from("calls").select("id, conversation_id, caller_id, callee_id, status").eq("id", id).maybeSingle();
  if (!call) notFound();
  const otherId = call.caller_id === user.id ? call.callee_id : call.caller_id;
  const [{ data: other }, { data: me }] = await Promise.all([
    supabase.from("profiles").select("id, username, display_name, primary_language, avatar_color").eq("id", otherId).single(),
    supabase.from("profiles").select("primary_language").eq("id", user.id).single(),
  ]);
  if (!other || !me) notFound();
  return <CallView callId={call.id} conversationId={call.conversation_id} meId={user.id} isCaller={call.caller_id === user.id}
    initialStatus={call.status} startWithVideo={video === "1"} myLanguage={me.primary_language} other={other} />;
}
