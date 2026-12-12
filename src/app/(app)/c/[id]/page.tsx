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
  // Membros já com o perfil (o meu inclusive) e a conversa (grupo e nome). A RLS esconde conversas alheias e o perfil
  // de quem bloqueou ou foi bloqueado (no grupo, essa pessoa continua contando, mas sem nome).
  const [{ data: conversa }, { data: members }] = await Promise.all([
    supabase.from("conversations").select("grupo, nome").eq("id", id).maybeSingle(),
    supabase.from("conversation_members").select("user_id, profiles(id, username, display_name, primary_language, avatar_color, avatar_path)").eq("conversation_id", id),
  ]);
  const linhas = members ?? [];
  const me = linhas.find((m) => m.user_id === meuId)?.profiles as unknown as Profile | undefined;
  const outros = linhas.filter((m) => m.user_id !== meuId).map((m) => m.profiles as unknown as Profile | null).filter((p): p is Profile => !!p)
    .sort((a, b) => a.display_name.localeCompare(b.display_name, "pt-BR"));
  if (!conversa || !me) notFound();
  if (conversa.grupo) {
    return <ChatView key={id} conversationId={id} meId={me.id} myLanguage={me.primary_language} membros={outros} grupo={{ nome: conversa.nome ?? "Grupo", total: linhas.length }} />;
  }
  if (!outros[0]) notFound();
  return <ChatView key={id} conversationId={id} meId={me.id} myLanguage={me.primary_language} membros={outros.slice(0, 1)} grupo={null} />;
}
