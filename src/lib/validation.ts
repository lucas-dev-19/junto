import { z } from "zod";
import { LANGUAGE_CODES } from "./languages";

export const usernameSchema = z.string().trim().toLowerCase().regex(/^[a-z0-9_]{3,24}$/, "Use 3 a 24 letras minúsculas, números ou _");
export const signupSchema = z.object({
  email: z.string().trim().email("E-mail inválido"),
  password: z.string().min(8, "A senha precisa de pelo menos 8 caracteres").max(72),
  username: usernameSchema,
  display_name: z.string().trim().min(1, "Informe seu nome").max(60),
  primary_language: z.enum(LANGUAGE_CODES),
});
export const messageSchema = z.object({
  conversation_id: z.string().uuid(),
  text: z.string().trim().min(1, "Mensagem vazia").max(4000, "Mensagem muito longa"),
});
export const translateRequestSchema = z.object({ message_id: z.string().uuid() });
/** Sair de um grupo (0018). */
export const sairDoGrupoSchema = z.object({ conversation_id: z.string().uuid() });
export const reportSchema = z.object({
  reported_id: z.string().uuid(),
  reason: z.enum(["spam", "harassment", "inappropriate", "impersonation", "other"]),
  details: z.string().trim().max(1000).optional(),
});
export const callSessionSchema = z.object({
  call_id: z.string().uuid(),
  target_language: z.enum(LANGUAGE_CODES),
});
/** Pedido de notificação (/api/notificacoes): quem envia diz o que aconteceu; o servidor confere no banco e monta o aviso. */
export const notificacaoSchema = z.discriminatedUnion("tipo", [
  z.object({ tipo: z.literal("mensagem"), id: z.string().uuid() }),
  z.object({ tipo: z.literal("chamada"), id: z.string().uuid() }),
  z.object({ tipo: z.literal("chamada_perdida"), id: z.string().uuid() }),
  z.object({ tipo: z.literal("convite_chamada"), id: z.string().uuid(), para: z.string().uuid() }),
]);
export type PedidoDeNotificacao = z.infer<typeof notificacaoSchema>;
