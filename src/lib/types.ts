export type Profile = { id: string; username: string; display_name: string; primary_language: string; avatar_color: string; avatar_path: string | null };
export type Overview = {
  conversation_id: string; other_id: string; other_name: string; other_username: string; other_color: string; other_photo: string | null;
  other_language: string; last_text: string | null; last_at: string; unread: number;
};
export type Message = {
  id: string; conversation_id: string; sender_id: string; original_text: string; original_language: string; created_at: string;
  /** Mensagem editada (0012). */ edited_at?: string | null;
  /** Apagada para todos: texto e foto somem (0012). */ deleted_at?: string | null;
  /** Foto no bucket privado "fotos-chat" (0012). */ image_path?: string | null;
};
export type Translation = { id: string; message_id: string; target_language: string; translated_text: string | null; status: "ok" | "failed" };
