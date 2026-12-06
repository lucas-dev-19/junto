/**
 * Utilitários da Live API do Gemini usados no navegador.
 * Funções puras (sem segredos nem APIs do DOM), testadas em tests/lib.test.ts.
 */
import type { TranslationErrorReason } from "../translation/errors";

/** Entrada da Live API: PCM 16 bits, little-endian, mono, 16 kHz. */
export const LIVE_INPUT_RATE = 16_000;
/** Saída da Live API: PCM 16 bits, little-endian, 24 kHz. */
export const LIVE_OUTPUT_RATE = 24_000;

/**
 * Converte amostras float (taxa do AudioContext, ex. 48 kHz) em blocos PCM16 de 16 kHz.
 * A documentação recomenda enviar o áudio em blocos de 100 ms.
 */
export class Pcm16Downsampler {
  readonly outputRate: number;
  private readonly ratio: number;
  private chunk: Int16Array;
  private len = 0;
  private acc = 0;
  private count = 0;
  private pos = 0;

  constructor(inputRate: number, targetRate = LIVE_INPUT_RATE, chunkMs = 100) {
    this.outputRate = Math.min(inputRate, targetRate);
    this.ratio = inputRate / this.outputRate;
    this.chunk = new Int16Array(Math.max(1, Math.round((this.outputRate * chunkMs) / 1000)));
  }

  /** Recebe amostras e devolve os blocos completos (cada um com chunkMs de áudio). */
  push(samples: Float32Array): Int16Array[] {
    const out: Int16Array[] = [];
    for (let i = 0; i < samples.length; i++) {
      // Média das amostras de cada janela: filtro passa-baixa simples antes de reduzir a taxa.
      this.acc += samples[i];
      this.count += 1;
      this.pos += 1;
      if (this.pos >= this.ratio) {
        this.pos -= this.ratio;
        this.emit(this.acc / this.count, out);
        this.acc = 0;
        this.count = 0;
      }
    }
    return out;
  }

  private emit(value: number, out: Int16Array[]) {
    const s = Math.max(-1, Math.min(1, value));
    this.chunk[this.len++] = s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff);
    if (this.len === this.chunk.length) {
      out.push(this.chunk);
      this.chunk = new Int16Array(this.chunk.length);
      this.len = 0;
    }
  }
}

export function int16ToBase64(pcm: Int16Array): string {
  const bytes = new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

export function base64ToPcm16(b64: string): Int16Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Int16Array(bytes.buffer, 0, bytes.length >> 1);
}

export function pcm16ToFloat32(pcm: Int16Array): Float32Array<ArrayBuffer> {
  const out = new Float32Array(pcm.length);
  for (let i = 0; i < pcm.length; i++) out[i] = pcm[i] / 0x8000;
  return out;
}

/** Lê a taxa de "audio/pcm;rate=24000"; usa o padrão se ausente. */
export function parsePcmRate(mimeType: string | undefined, fallback = LIVE_OUTPUT_RATE): number {
  const m = /rate=(\d+)/i.exec(mimeType ?? "");
  const rate = m ? Number(m[1]) : NaN;
  return Number.isFinite(rate) && rate >= 8000 && rate <= 96000 ? rate : fallback;
}

/**
 * Quanto silêncio dá para tirar da voz traduzida, conforme o atraso acumulado (null = não mexer).
 * O modelo às vezes entrega o áudio em rajadas. Para o atraso não crescer, cortamos pausas, nunca aceleramos:
 * acelerar um AudioBufferSourceNode deixa a voz aguda e estraga o timbre parecido com o de quem falou.
 */
/** Há voz neste pedaço? (pico acima do ruído; o modelo envia silêncio contínuo entre as falas) */
export function temVoz(samples: Float32Array, limiar = 0.02): boolean {
  for (let i = 0; i < samples.length; i++) if (Math.abs(samples[i]) > limiar) return true;
  return false;
}

export function silenceTrimFor(backlogSeconds: number): { minSilenceMs: number; keepMs: number } | null {
  if (backlogSeconds > 1.5) return { minSilenceMs: 60, keepMs: 20 };
  if (backlogSeconds > 0.4) return { minSilenceMs: 120, keepMs: 60 };
  return null;
}

/**
 * Tira trechos de silêncio da voz traduzida sem mudar o tom nem a velocidade da fala.
 * Analisa janelas de 10 ms: uma pausa interna com pelo menos `minSilenceMs` encolhe para `keepMs`
 * (metade antes e metade depois). Silêncio encostado no começo ou no fim do pedaço some por inteiro,
 * porque pode ser o meio de uma pausa que continua nos pedaços vizinhos.
 */
export function trimSilence(
  samples: Float32Array,
  sampleRate: number,
  opts: { minSilenceMs: number; keepMs: number; threshold?: number },
): Float32Array<ArrayBuffer> {
  const threshold = opts.threshold ?? 0.012;
  const win = Math.max(1, Math.round(sampleRate / 100));
  const n = Math.ceil(samples.length / win);
  const silent = new Uint8Array(n);
  for (let w = 0; w < n; w++) {
    let peak = 0;
    for (let i = w * win, end = Math.min(samples.length, i + win); i < end; i++) peak = Math.max(peak, Math.abs(samples[i]));
    silent[w] = peak < threshold ? 1 : 0;
  }
  const keep = new Uint8Array(n).fill(1);
  const minWins = Math.max(1, Math.ceil(opts.minSilenceMs / 10));
  const keepWins = Math.max(0, Math.floor(opts.keepMs / 10));
  for (let w = 0; w < n; ) {
    if (!silent[w]) { w++; continue; }
    let e = w;
    while (e < n && silent[e]) e++;
    const atStart = w === 0, atEnd = e === n;
    if (atStart || atEnd || e - w >= minWins) {
      const head = atStart ? 0 : Math.ceil(keepWins / 2);
      const tail = atEnd ? 0 : Math.floor(keepWins / 2);
      for (let k = w + head; k < e - tail; k++) keep[k] = 0;
    }
    w = e;
  }
  let total = 0;
  for (let w = 0; w < n; w++) if (keep[w]) total += Math.min(samples.length, (w + 1) * win) - w * win;
  const out = new Float32Array(total);
  let o = 0;
  for (let w = 0; w < n; w++) {
    if (!keep[w]) continue;
    const start = w * win, end = Math.min(samples.length, start + win);
    out.set(samples.subarray(start, end), o);
    o += end - start;
  }
  return out;
}

/** Fim de frase: . ! ? … (com aspas ou parênteses de fechamento opcionais). */
const SENTENCE_END = /[.!?…。！？]["'”’)\]»]*\s*$/;

/**
 * Junta os pedaços de transcrição da tradução em legendas.
 * O modelo de tradução ao vivo transmite sem parar e não sinaliza fim de turno,
 * então a legenda fecha a cada frase, no fim do turno (se vier) ou quando fica longa demais.
 */
export class CaptionAccumulator {
  private text = "";
  constructor(private readonly maxLength = 220) {}
  /** Adiciona um pedaço; devolve a legenda final quando a frase termina ou fica longa demais. */
  add(chunk: string): string | null {
    if (!chunk) return null;
    this.text += chunk;
    return this.text.length >= this.maxLength || (this.text.trim().length > 1 && SENTENCE_END.test(this.text)) ? this.flush() : null;
  }
  /** Fecha a legenda atual (fim do turno). */
  flush(): string | null {
    const t = this.text.trim();
    this.text = "";
    return t || null;
  }
}

/**
 * Decide o que fazer quando a conexão com a Live API cai.
 * retry=false: problema que não se resolve sozinho (cota, chave, configuração).
 */
export function classifyLiveClose(code: number, reason: string): { reason: TranslationErrorReason; retry: boolean } {
  const r = reason ?? "";
  if (/quota|exhaust|rate.?limit|too many|429/i.test(r)) return { reason: "rate_limited", retry: false };
  if (/api.?key/i.test(r)) return { reason: "invalid_key", retry: false };
  if (/not found|not supported|unsupported|is not available|location|free tier|billing/i.test(r)) return { reason: "misconfigured", retry: false };
  if (code === 1007 || code === 1003) return { reason: "misconfigured", retry: false };
  // 1000/1001 (fim normal da conexão, ex. limite de ~10 min), 1006 (rede), 1011 (erro interno): reconectar.
  return { reason: code === 1006 ? "network" : "unavailable", retry: true };
}

/** Limites de cota (do Gemini grátis ou do próprio Junto): repetir logo não adianta, espera mais. */
export function erroDeCota(reason: TranslationErrorReason): boolean {
  return reason === "rate_limited" || reason === "throttled" || reason === "daily_limit";
}

/**
 * Quanto esperar antes de reabrir a tradução, em ms. A tradução nunca desiste enquanto a chamada durar:
 * 1 s, 2 s, 4 s, 8 s, 16 s e depois a cada 30 s. Limite de cota espera pelo menos 30 s (ou o Retry-After, até 5 min).
 */
export function esperaReconexao(tentativa: number, reason: TranslationErrorReason, retryAfterSec?: number): number {
  if (erroDeCota(reason)) return Math.min(300_000, Math.max(30_000, (retryAfterSec ?? 0) * 1000));
  return Math.min(30_000, 1000 * 2 ** Math.max(0, tentativa - 1));
}
