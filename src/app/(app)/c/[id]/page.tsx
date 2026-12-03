import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ChatView } from "@/components/ChatView";

export default async function ChatPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) notFound();
  const { data: members } = await supabase.from("conversation_members").select("user_id, profiles(id, username, display_name, primary_language, avatar_color, avatar_path)").eq("conversation_id", id);
  if (!members?.some((m) => m.user_id === user.id)) notFound(); // RLS já esconde conversas alheias
  const other = members.find((m) => m.user_id !== user.id)?.profiles as unknown as { id: string; username: string; display_name: string; primary_language: string; avatar_color: string; avatar_path: string | null } | undefined;
  const { data: me } = await supabase.from("profiles").select("id, primary_language").eq("id", user.id).single();
  if (!other || !me) notFound();
  return <ChatView conversationId={id} meId={me.id} myLanguage={me.primary_language} other={other} />;
}
