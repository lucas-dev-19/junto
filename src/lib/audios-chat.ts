/**
 * Mensagens de voz. O áudio fica no bucket PRIVADO "audios-chat", na pasta de quem enviou (<id>/<nome>.webm|m4a|ogg);
 * só quem está na conversa consegue ouvir (migration 0017). O servidor transcreve (/api/audio/transcrever) e a
 * transcrição é traduzida como qualquer mensagem. Funções puras testadas em tests/lib.test.ts, exceto o gravador.
 */
export const BUCKET_AUDIOS_CHAT = "audios-chat";
export const SEGUNDOS_MAX_AUDIO = 120;
/** Menos que isso é toque sem querer no botão: não envia. */
export const SEGUNDOS_MIN_AUDIO = 1;
export const BYTES_MAX_AUDIO = 2 * 1024 * 1024;

/** Formatos em ordem de preferência: Chrome e Android gravam webm/opus; Safari e iPhone, mp4/aac; Firefox, ogg/opus. */
const FORMATOS = [
  { mime: "audio/webm;codecs=opus", tipo: "audio/webm", ext: "webm" },
  { mime: "audio/webm", tipo: "audio/webm", ext: "webm" },
  { mime: "audio/mp4", tipo: "audio/mp4", ext: "m4a" },
  { mime: "audio/ogg;codecs=opus", tipo: "audio/ogg", ext: "ogg" },
] as const;
export type FormatoDeAudio = (typeof FORMATOS)[number];

export function escolherFormato(suporta: (mime: string) => boolean): FormatoDeAudio | null {
  return FORMATOS.find((f) => suporta(f.mime)) ?? null;
}

export function novoCaminhoAudio(userId: string, ext: string, aleatorio = crypto.randomUUID()): string {
  return `${userId}/${aleatorio.replace(/-/g, "").slice(0, 24)}.${ext}`;
}

/** "0:07", "1:30". */
export function duracaoCurta(segundos: number): string {
  const s = Math.max(0, Math.round(segundos));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function podeGravar(): boolean {
  return typeof window !== "undefined" && typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia
    && !!escolherFormato((m) => MediaRecorder.isTypeSupported(m));
}

export type Gravacao = { blob: Blob; segundos: number; formato: FormatoDeAudio };
export type Gravador = { parar(): Promise<Gravacao | null>; cancelar(): void; inicio: number };

/** Começa a gravar (pede o microfone). Para sozinho em SEGUNDOS_MAX_AUDIO e chama `aoAtingirOLimite`. */
export async function gravar(aoAtingirOLimite: () => void): Promise<Gravador> {
  const formato = escolherFormato((m) => MediaRecorder.isTypeSupported(m));
  if (!formato) throw new Error("sem_formato");
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  const rec = new MediaRecorder(stream, { mimeType: formato.mime, audioBitsPerSecond: 32_000 });
  const partes: Blob[] = [];
  rec.ondataavailable = (e) => { if (e.data.size) partes.push(e.data); };
  const inicio = Date.now();
  let cancelado = false;
  const fim = new Promise<Gravacao | null>((resolve) => {
    rec.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      const segundos = Math.min(SEGUNDOS_MAX_AUDIO, (Date.now() - inicio) / 1000);
      if (cancelado || segundos < SEGUNDOS_MIN_AUDIO) return resolve(null);
      resolve({ blob: new Blob(partes, { type: formato.tipo }), segundos: Math.max(1, Math.round(segundos)), formato });
    };
  });
  const limite = setTimeout(aoAtingirOLimite, SEGUNDOS_MAX_AUDIO * 1000);
  rec.start(1000);
  const parar = () => { clearTimeout(limite); if (rec.state !== "inactive") rec.stop(); return fim; };
  return { parar, cancelar: () => { cancelado = true; void parar(); }, inicio };
}
