export type CallPhase = "idle" | "ringing" | "connecting" | "connected" | "reconnecting" | "ended";
export type CallEvent = "dial" | "accept" | "peer_connected" | "peer_lost" | "peer_recovered" | "hangup" | "decline" | "timeout";

const table: Record<CallPhase, Partial<Record<CallEvent, CallPhase>>> = {
  idle: { dial: "ringing" },
  ringing: { accept: "connecting", decline: "ended", hangup: "ended", timeout: "ended" },
  connecting: { peer_connected: "connected", hangup: "ended", peer_lost: "ended" },
  connected: { peer_lost: "reconnecting", hangup: "ended" },
  reconnecting: { peer_recovered: "connected", hangup: "ended", timeout: "ended" },
  ended: {},
};
export function nextPhase(phase: CallPhase, event: CallEvent): CallPhase {
  return table[phase][event] ?? phase;
}
export const PHASE_LABEL: Record<CallPhase, string> = {
  idle: "Pronto", ringing: "Chamando…", connecting: "Conectando…",
  connected: "Conectado", reconnecting: "Reconectando…", ended: "Chamada encerrada",
};
export type TranslationState = "off" | "connecting" | "translating" | "unavailable";
export const TRANSLATION_LABEL: Record<TranslationState, string> = {
  off: "Tradução desligada", connecting: "Preparando tradução…", translating: "Traduzindo", unavailable: "Tradução indisponível",
};
