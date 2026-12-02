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

/** Quanto esperar o primeiro quadro da câmera antes de reabrir, e quantas vezes tentar. */
export const CAMERA_FIRST_FRAME_MS = 4_000;
export const CAMERA_OPEN_ATTEMPTS = 3;
export const CAMERA_RETRY_DELAY_MS = 500;

/** Erros de câmera que costumam passar sozinhos (ocupada por um instante, driver acordando, pedido exigente demais). */
export function isTransientCameraError(err: unknown): boolean {
  const name = (err as { name?: string } | null)?.name ?? "";
  return name === "NotReadableError" || name === "AbortError" || name === "OverconstrainedError" || name === "TrackStartError" || name === "NotFoundError";
}
export const CAMERA_NO_FRAMES_MESSAGE = "A câmera abriu, mas não está enviando imagem. Feche outros apps que usam a câmera e tente de novo.";
export const CAMERA_LOST_MESSAGE = "A câmera foi desconectada. Ligue de novo no botão da câmera.";

/**
 * Espera o primeiro quadro de uma faixa de câmera. Resolve true quando há imagem; false se a faixa terminar ou o tempo acabar.
 * Usa um <video> fora da tela: ele decodifica quadros de MediaStream mesmo sem estar no documento.
 */
export function waitFirstFrame(track: MediaStreamTrack, timeoutMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    v.muted = true; v.playsInline = true; v.srcObject = new MediaStream([track]);
    let done = false;
    const end = (ok: boolean) => {
      if (done) return;
      done = true; clearTimeout(timer); clearInterval(poll); v.pause(); v.srcObject = null; resolve(ok);
    };
    const timer = setTimeout(() => end(false), timeoutMs);
    const poll = setInterval(() => {
      if (track.readyState === "ended") end(false);
      else if (v.videoWidth > 0 && v.readyState >= 2) end(true);
    }, 100);
    v.play().catch(() => {});
  });
}

/** Mensagem de sinalização "camera" trocada pelo canal da chamada. */
export type CameraSignal = { on: boolean };
export function parseCameraSignal(payload: unknown): CameraSignal | null {
  const on = (payload as { on?: unknown } | null)?.on;
  return typeof on === "boolean" ? { on } : null;
}
