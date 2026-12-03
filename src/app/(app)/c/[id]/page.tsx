import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { idDoUsuario } from "@/lib/supabase/usuario";
import { ChatView } from "@/components/ChatView";
import type { Profile } from "@/lib/types";

export default async function ChatPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const meuId = await idDoUsuario();
  if (!meuId) notFound();
  const supabase = await createClient();
  // Uma consulta só: os dois membros já vêm com o perfil (o meu inclusive). A RLS esconde conversas alheias.
  const { data: members } = await supabase.from("conversation_members").select("user_id, profiles(id, username, display_name, primary_language, avatar_color, avatar_path)").eq("conversation_id", id);
  const linhas = members ?? [];
  const me = linhas.find((m) => m.user_id === meuId)?.profiles as unknown as Profile | undefined;
  const other = linhas.find((m) => m.user_id !== meuId)?.profiles as unknown as Profile | undefined;
  if (!me || !other) notFound();
  return <ChatView conversationId={id} meId={me.id} myLanguage={me.primary_language} other={other} />;
}
