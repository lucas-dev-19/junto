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
 * Velocidade de reprodução da voz traduzida conforme o atraso acumulado.
 * O modelo às vezes entrega áudio mais rápido que o tempo real; acelerar um pouco evita o atraso crescer.
 */
export function catchUpRate(backlogSeconds: number): number {
  if (backlogSeconds > 2) return 1.4;
  if (backlogSeconds > 1) return 1.25;
  if (backlogSeconds > 0.5) return 1.1;
  return 1;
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
