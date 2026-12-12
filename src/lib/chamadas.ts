/** Histórico de chamadas: como descrever cada uma (funções puras, testadas em tests/lib.test.ts). */

export type ChamadaDoHistorico = {
  id: string; conversation_id: string; caller_id: string; callee_id: string;
  status: "ringing" | "active" | "ended" | "declined" | "missed"; created_at: string; answered_at: string | null; ended_at: string | null;
};

/** Chamada "tocando" há mais que isso já não está tocando (quem ligou fechou o app antes de marcar como perdida). */
const TOQUE_MAXIMO_MS = 2 * 60_000;
/** Onde o app guarda quando a pessoa abriu o histórico pela última vez (para o número de chamadas perdidas na aba). */
export const CHAVE_CHAMADAS_VISTAS = "junto-chamadas-vistas";

/** Rótulo da chamada para quem está vendo, se foi perdida (destaque em vermelho) e a duração, quando houve conversa. */
export function descreverChamada(c: ChamadaDoHistorico, meId: string, agora = Date.now()): { rotulo: string; perdida: boolean; duracao: string | null } {
  const fiz = c.caller_id === meId;
  const atendida = !!c.answered_at;
  const tocandoAinda = c.status === "ringing" && agora - Date.parse(c.created_at) < TOQUE_MAXIMO_MS;
  if (tocandoAinda) return { rotulo: fiz ? "Chamando…" : "Tocando agora", perdida: false, duracao: null };
  if (c.status === "active") return { rotulo: "Em andamento", perdida: false, duracao: null };
  if (c.status === "declined") return { rotulo: "Recusada", perdida: false, duracao: null };
  if (!atendida) return fiz ? { rotulo: "Não atendida", perdida: false, duracao: null } : { rotulo: "Perdida", perdida: true, duracao: null };
  return { rotulo: fiz ? "Feita" : "Recebida", perdida: false, duracao: c.ended_at ? duracaoLegivel(Date.parse(c.ended_at) - Date.parse(c.answered_at!)) : null };
}

/** "45 s", "3 min", "1 h 05 min". */
export function duracaoLegivel(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s} s`;
  const min = Math.round(s / 60);
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")} min`;
}

/** "Hoje, 14:32", "Ontem, 09:10" ou "05/12, 18:00" (no fuso do aparelho). */
export function quandoFoi(iso: string, agora = new Date()): string {
  const d = new Date(iso);
  const hora = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  const dia = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const dias = Math.round((dia(agora) - dia(d)) / 86_400_000);
  if (dias === 0) return `Hoje, ${hora}`;
  if (dias === 1) return `Ontem, ${hora}`;
  return `${d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}, ${hora}`;
}

/** Chamadas perdidas por mim depois de `desde` (para o número na aba). */
export function contarPerdidas(chamadas: ChamadaDoHistorico[], meId: string, desde: number, agora = Date.now()): number {
  return chamadas.filter((c) => c.callee_id === meId && Date.parse(c.created_at) > desde && descreverChamada(c, meId, agora).perdida).length;
}
