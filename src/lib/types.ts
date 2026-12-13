export type Profile = { id: string; username: string; display_name: string; primary_language: string; avatar_color: string; avatar_path: string | null };
/** Linha da lista de conversas (lista_de_conversas, 0018). No grupo, os campos other_* vêm vazios. */
export type Overview = {
  conversation_id: string; grupo: boolean; nome: string | null; membros: number;
  other_id: string | null; other_name: string | null; other_username: string | null; other_color: string | null; other_photo: string | null;
  other_language: string | null; last_text: string | null; last_sender_id: string | null; last_sender_name: string | null; last_at: string; unread: number;
};
/** Grupo aberto na tela do chat (0018). */
export type GrupoAberto = { nome: string; total: number };
export type Message = {
  id: string; conversation_id: string; sender_id: string; original_text: string; original_language: string; created_at: string;
  /** Mensagem editada (0012). */ edited_at?: string | null;
  /** Apagada para todos: texto e foto somem (0012). */ deleted_at?: string | null;
  /** Foto no bucket privado "fotos-chat" (0012). */ image_path?: string | null;
  /** Mensagem respondida, da mesma conversa (0015). */ reply_to?: string | null;
  /** Mensagem de voz no bucket privado "audios-chat" e a duração; o texto é a transcrição (0017). */ audio_path?: string | null;
  audio_segundos?: number | null;
};
/** Reação com emoji: uma por pessoa em cada mensagem; emoji vazio = reação tirada (0015). */
export type Reaction = { message_id: string; user_id: string; conversation_id: string; emoji: string | null };
/** Emojis aceitos pelo banco nas reações (0015). */
export const EMOJIS_REACAO = ["👍", "❤️", "😂", "😮", "😢", "🙏"] as const;
export type Translation = { id: string; message_id: string; target_language: string; translated_text: string | null; status: "ok" | "failed" };
