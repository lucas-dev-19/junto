/**
 * Permissões do aparelho (microfone e câmera). O pedido aparece na primeira entrada em cada aparelho
 * (src/components/PortaoDePermissoes.tsx) e volta enquanto a pessoa não permitir.
 */
export const CHAVE_PERMISSOES = "junto.permissoes";

export type ResultadoPedido = "ok" | "bloqueado";

/** Erros do getUserMedia que significam "a pessoa ou o navegador recusou" (o resto é falta de aparelho ou falha). */
export function foiRecusa(erro: unknown): boolean {
  const nome = (erro as { name?: string } | null)?.name ?? "";
  return nome === "NotAllowedError" || nome === "SecurityError" || nome === "PermissionDeniedError";
}

/**
 * Pede microfone e câmera ao navegador e solta na hora (só para registrar a permissão).
 * Sem câmera, pede só o microfone. Aparelho sem microfone nenhum segue mesmo assim: dá para usar o chat.
 */
export async function pedirMicrofoneECamera(): Promise<ResultadoPedido> {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) return "ok";
  for (const pedido of [{ audio: true, video: true }, { audio: true }] as MediaStreamConstraints[]) {
    try {
      const s = await navigator.mediaDevices.getUserMedia(pedido);
      s.getTracks().forEach((t) => t.stop());
      return "ok";
    } catch (e) {
      if (foiRecusa(e)) return "bloqueado";
      // NotFoundError / NotReadableError / OverconstrainedError: tenta só o microfone; se nem isso, segue.
    }
  }
  return "ok";
}

export function marcarPermissoesDadas(): void {
  try { localStorage.setItem(CHAVE_PERMISSOES, "ok"); } catch { /* sem armazenamento */ }
}

/**
 * Precisa mostrar o pedido? Sim se este aparelho nunca permitiu, ou se o navegador está bloqueando o microfone agora.
 * (No iPhone a permissão volta a "perguntar" a cada visita: a marca local evita pedir toda vez.)
 */
export async function precisaPedirPermissoes(): Promise<boolean> {
  let estado: PermissionState | null = null;
  try { estado = (await navigator.permissions.query({ name: "microphone" as PermissionName })).state; } catch { /* Firefox e outros */ }
  if (estado === "denied") return true;
  let marcado = false;
  try { marcado = localStorage.getItem(CHAVE_PERMISSOES) === "ok"; } catch { /* sem armazenamento */ }
  if (marcado) return false;
  if (estado === "granted") { marcarPermissoesDadas(); return false; }
  return true;
}
