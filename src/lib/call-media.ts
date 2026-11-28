/** Mídia da chamada: restrições de câmera e mensagens de erro em português. Funções puras (testadas em tests/lib.test.ts). */

/** 640x480 a 24 fps: boa qualidade sem estourar a cota gratuita do TURN (1.000 GB/mês). */
export const VIDEO_CONSTRAINTS: MediaTrackConstraints = {
  facingMode: "user",
  width: { ideal: 640 },
  height: { ideal: 480 },
  frameRate: { ideal: 24, max: 30 },
};

/** Teto de bitrate do vídeo enviado, em bits por segundo. */
export const MAX_VIDEO_BITRATE = 700_000;

/** Traduz o erro do getUserMedia da câmera numa mensagem simples. */
export function cameraErrorMessage(err: unknown): string {
  const name = (err as { name?: string } | null)?.name ?? "";
  if (name === "NotAllowedError" || name === "SecurityError") return "Permita o acesso à câmera para usar o vídeo.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "Nenhuma câmera foi encontrada neste aparelho.";
  if (name === "NotReadableError" || name === "AbortError") return "A câmera está sendo usada por outro aplicativo.";
  return "Não foi possível ligar a câmera.";
}

/** Mensagem de sinalização "camera" trocada pelo canal da chamada. */
export type CameraSignal = { on: boolean };
export function parseCameraSignal(payload: unknown): CameraSignal | null {
  const on = (payload as { on?: unknown } | null)?.on;
  return typeof on === "boolean" ? { on } : null;
}
