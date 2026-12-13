/** Regras puras da tela de conversa (testadas em tests/lib.test.ts). */
import { EMOJIS_REACAO, type Message } from "./types";

/** Por quanto tempo "digitando…" continua aparecendo depois do último aviso. */
export const DIGITANDO_MS = 4_000;
/** Intervalo mínimo entre dois avisos de "digitando" de quem escreve. */
export const AVISO_DIGITANDO_MS = 2_500;

/** Texto curto para citar uma mensagem (resposta, notificação). `texto` é a tradução, quando houver. */
export function resumoDaMensagem(m: Pick<Message, "original_text" | "deleted_at" | "image_path"> & { audio_path?: string | null }, texto?: string | null, max = 90): string {
  if (m.deleted_at) return "Mensagem apagada";
  const t = (texto ?? m.original_text).trim().replace(/\s+/g, " ");
  const curto = t.length > max ? `${t.slice(0, max - 1)}…` : t;
  if (m.audio_path) return curto ? `🎤 ${curto}` : "🎤 Mensagem de voz";
  if (m.image_path) return curto ? `📷 ${curto}` : "📷 Foto";
  return curto;
}

/** Reações de uma mensagem agrupadas por emoji, na ordem da lista, com a minha marcada. */
export function contarReacoes(porPessoa: Record<string, string | null> | undefined, meId: string): { emoji: string; n: number; minha: boolean }[] {
  if (!porPessoa) return [];
  return EMOJIS_REACAO.map((emoji) => {
    const quem = Object.entries(porPessoa).filter(([, e]) => e === emoji).map(([u]) => u);
    return { emoji, n: quem.length, minha: quem.includes(meId) };
  }).filter((r) => r.n > 0);
}

/** Quantas das outras pessoas já leram até a data da mensagem (last_read_at de cada uma). */
export function quantosViram(leituras: Record<string, string>, criadaEm: string, meId: string): number {
  const t = Date.parse(criadaEm);
  return Object.entries(leituras).filter(([u, lida]) => u !== meId && Date.parse(lida) >= t).length;
}

/** Quem avisou que está digitando há menos de DIGITANDO_MS. */
export function digitandoAgora(avisos: Record<string, number>, agora = Date.now()): string[] {
  return Object.entries(avisos).filter(([, t]) => agora - t < DIGITANDO_MS).map(([u]) => u);
}

/** Texto da mensagem no idioma de quem recebe: a tradução pronta, ou o original (mesmo idioma ou tradução ainda não feita). */
export function textoNoIdioma(original: string, idiomaOriginal: string, idioma: string | null | undefined,
  traducoes: { target_language: string; translated_text: string | null; status: string }[]): string {
  if (!idioma || idioma === idiomaOriginal) return original;
  const t = traducoes.find((x) => x.target_language === idioma && x.status === "ok" && x.translated_text);
  return t?.translated_text ?? original;
}
