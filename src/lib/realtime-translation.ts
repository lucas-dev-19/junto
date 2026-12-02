"use client";
import type { LiveConnectConfig, LiveServerMessage, Session } from "@google/genai";
import type { TranslationState } from "./call-state";
import { isTranslationErrorReason, translationErrorMessage, type TranslationErrorReason } from "./translation/errors";
import {
  base64ToPcm16, CaptionAccumulator, classifyLiveClose, int16ToBase64, LIVE_INPUT_RATE, LIVE_OUTPUT_RATE, parsePcmRate, Pcm16Downsampler, pcm16ToFloat32, silenceTrimFor, trimSilence,
} from "./gemini/live-audio";

export type TranslationSession = { close(): void };

type Handlers = {
  onState(s: TranslationState): void;
  onCaption(text: string, final: boolean): void;
  /** Texto do que a pessoa disse, no idioma original (transcrição de entrada). */
  onSourceCaption?(text: string): void;
  onAudio(stream: MediaStream): void;
  /** Mensagem compreensível quando a tradução falha (sem detalhes técnicos); null limpa. */
  onError?(message: string | null): void;
};

/** Resposta de POST /api/calls/translation-session: só o token efêmero, nunca a chave permanente. */
type SessionGrant = { secret: string; model: string; api_version: string; config: LiveConnectConfig };

const MAX_RETRIES = 3;
const STABLE_SESSION_MS = 60_000;
/** Blocos de áudio enviados ao tradutor: menores = menos atraso (a documentação recomenda 100 ms, 40 ms funciona bem). */
const SEND_CHUNK_MS = 40;

/** Captura o áudio do interlocutor no AudioWorklet e entrega blocos de ~50 ms ao thread principal. */
const CAPTURE_WORKLET = `
class JuntoCapture extends AudioWorkletProcessor {
  constructor() { super(); this.size = Math.max(128, Math.round(sampleRate / 50)); this.buf = new Float32Array(this.size); this.len = 0; }
  process(inputs) {
    const input = inputs[0];
    if (input && input.length) {
      const chs = input.length, n = input[0].length;
      for (let i = 0; i < n; i++) {
        let v = 0;
        for (let c = 0; c < chs; c++) v += input[c][i];
        this.buf[this.len++] = v / chs;
        if (this.len === this.size) { this.port.postMessage(this.buf, [this.buf.buffer]); this.buf = new Float32Array(this.size); this.len = 0; }
      }
    }
    return true;
  }
}
registerProcessor("junto-capture", JuntoCapture);
`;

class GrantError extends Error {
  constructor(readonly reason: TranslationErrorReason, readonly retry: boolean) { super(reason); }
}

async function requestGrant(callId: string, targetLanguage: string): Promise<SessionGrant> {
  let r: Response;
  try {
    r = await fetch("/api/calls/translation-session", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ call_id: callId, target_language: targetLanguage }),
    });
  } catch { throw new GrantError("network", true); }
  const body = (await r.json().catch(() => null)) as (Partial<SessionGrant> & { reason?: unknown }) | null;
  if (r.ok && body?.secret && body.model && body.config) return body as SessionGrant;
  if (r.ok) throw new GrantError("empty_response", true);
  const reason: TranslationErrorReason = isTranslationErrorReason(body?.reason) ? body.reason : r.status === 429 ? "throttled" : "unavailable";
  // 401/403: sessão expirada ou chamada encerrada; cota, chave e configuração também não se resolvem repetindo.
  const retry = r.status !== 401 && r.status !== 403 && (reason === "unavailable" || reason === "network" || reason === "empty_response");
  throw new GrantError(reason, retry);
}

/**
 * Abre a tradução de voz para UM sentido da conversa, com a Live API do Gemini
 * (modelo dedicado de tradução fala → fala):
 * entrada = áudio do interlocutor; saída = áudio traduzido para o MEU idioma.
 * O áudio traduzido só vai para os meus alto-falantes — nunca volta ao fluxo de entrada
 * (nem ao tradutor, nem ao interlocutor).
 */
export async function openTranslationSession(opts: {
  callId: string; targetLanguage: string; input: MediaStreamTrack;
} & Handlers): Promise<TranslationSession | null> {
  opts.onState("connecting");
  opts.onError?.(null);

  let closed = false;
  let session: Session | null = null;
  let ready = false;
  let failures = 0;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let ctx: AudioContext | null = null;
  let workletUrl: string | null = null;
  let sink: HTMLAudioElement | null = null;
  let playhead = 0;
  const playing = new Set<AudioBufferSourceNode>();
  const captions = new CaptionAccumulator();
  const resumeAudio = () => { void ctx?.resume().catch(() => {}); };

  const stopPlayback = () => {
    playing.forEach((s) => { try { s.stop(); } catch { /* já parou */ } });
    playing.clear();
    playhead = 0;
  };
  const teardown = () => {
    closed = true; ready = false;
    clearTimeout(retryTimer);
    const s = session; session = null;
    try { s?.close(); } catch { /* já fechada */ }
    stopPlayback();
    window.removeEventListener("pointerdown", resumeAudio);
    if (sink) { sink.srcObject = null; sink = null; }
    void ctx?.close().catch(() => {}); ctx = null;
    if (workletUrl) { URL.revokeObjectURL(workletUrl); workletUrl = null; }
  };
  const fail = (reason: TranslationErrorReason) => {
    if (closed) return;
    teardown();
    opts.onError?.(translationErrorMessage(reason));
    opts.onState("unavailable");
  };

  let out: MediaStreamAudioDestinationNode;
  let down: Pcm16Downsampler;
  try {
    ctx = new AudioContext({ latencyHint: "interactive" });
    const inputStream = new MediaStream([opts.input]);
    // O Chrome só entrega áudio WebRTC remoto ao Web Audio se o stream também estiver num elemento de mídia.
    sink = new Audio(); sink.muted = true; sink.srcObject = inputStream; sink.play().catch(() => {});
    workletUrl = URL.createObjectURL(new Blob([CAPTURE_WORKLET], { type: "application/javascript" }));
    await ctx.audioWorklet.addModule(workletUrl);

    const source = ctx.createMediaStreamSource(inputStream);
    const capture = new AudioWorkletNode(ctx, "junto-capture", { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
    const silent = ctx.createGain(); silent.gain.value = 0; // mantém o worklet ativo sem tocar o áudio original
    source.connect(capture).connect(silent).connect(ctx.destination);
    out = ctx.createMediaStreamDestination();
    opts.onAudio(out.stream);

    down = new Pcm16Downsampler(ctx.sampleRate, LIVE_INPUT_RATE, SEND_CHUNK_MS);
    const mimeType = `audio/pcm;rate=${down.outputRate}`;
    capture.port.onmessage = (ev: MessageEvent<Float32Array>) => {
      if (!ready || !session) return;
      for (const chunk of down.push(ev.data)) {
        try { session.sendRealtimeInput({ audio: { data: int16ToBase64(chunk), mimeType } }); } catch { /* conexão caindo: o onclose cuida */ }
      }
    };
    void ctx.resume().catch(() => {});
    window.addEventListener("pointerdown", resumeAudio); // caso o navegador exija um toque para liberar o áudio
  } catch {
    fail("unavailable");
    return null;
  }

  const play = (b64: string, mime?: string) => {
    if (!ctx) return;
    const pcm = base64ToPcm16(b64);
    if (!pcm.length) return;
    const sampleRate = parsePcmRate(mime, LIVE_OUTPUT_RATE);
    let samples = pcm16ToFloat32(pcm);
    // Atraso acumulado: corta pausas em vez de acelerar (acelerar deixaria a voz aguda, de "esquilo").
    const trim = silenceTrimFor(playhead - ctx.currentTime);
    if (trim) samples = trimSilence(samples, sampleRate, trim);
    if (!samples.length) return;
    const buf = ctx.createBuffer(1, samples.length, sampleRate);
    buf.copyToChannel(samples, 0);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(out);
    const at = Math.max(ctx.currentTime + 0.02, playhead);
    src.start(at);
    playhead = at + buf.duration;
    playing.add(src);
    src.onended = () => playing.delete(src);
  };

  const onMessage = (msg: LiveServerMessage) => {
    const c = msg.serverContent;
    if (!c) return;
    for (const part of c.modelTurn?.parts ?? []) if (part.inlineData?.data) play(part.inlineData.data, part.inlineData.mimeType);
    const src = c.inputTranscription?.text;
    if (src) opts.onSourceCaption?.(src);
    const t = c.outputTranscription?.text;
    if (t) {
      opts.onCaption(t, false);
      const full = captions.add(t);
      if (full) opts.onCaption(full, true);
    }
    if (c.interrupted) stopPlayback();
    if (c.turnComplete || c.generationComplete) {
      const full = captions.flush();
      if (full) opts.onCaption(full, true);
    }
  };

  const scheduleRetry = (reason: TranslationErrorReason) => {
    if (closed) return;
    failures += 1;
    if (failures > MAX_RETRIES) return fail(reason);
    opts.onState("connecting");
    retryTimer = setTimeout(() => { void connect(); }, 1000 * 2 ** (failures - 1));
  };

  const connect = async (): Promise<void> => {
    if (closed) return;
    ready = false;
    let grant: SessionGrant;
    try { grant = await requestGrant(opts.callId, opts.targetLanguage); }
    catch (e) {
      const g = e instanceof GrantError ? e : new GrantError("network", true);
      return g.retry ? scheduleRetry(g.reason) : fail(g.reason);
    }
    if (closed) return;

    let opened: Session | null = null;
    let startedAt = 0;
    let lastClose = { code: 1006, reason: "" };
    try {
      // SDK oficial carregado só quando a tradução é necessária (fora do bundle inicial da página).
      const { GoogleGenAI } = await import("@google/genai");
      const ai = new GoogleGenAI({ apiKey: grant.secret, httpOptions: { apiVersion: grant.api_version } });
      opened = await ai.live.connect({
        model: grant.model,
        config: grant.config, // igual à configuração travada no token pelo servidor
        callbacks: {
          onmessage: onMessage,
          onerror: () => { /* o onclose decide se reconecta */ },
          onclose: (e: CloseEvent) => {
            lastClose = { code: e.code, reason: e.reason };
            if (!opened || session !== opened || closed) return;
            session = null; ready = false;
            const verdict = classifyLiveClose(e.code, e.reason);
            if (!verdict.retry) return fail(verdict.reason);
            if (Date.now() - startedAt > STABLE_SESSION_MS) failures = 0;
            scheduleRetry(verdict.reason);
          },
        },
      });
    } catch {
      const verdict = classifyLiveClose(lastClose.code, lastClose.reason);
      return verdict.retry ? scheduleRetry(verdict.reason) : fail(verdict.reason);
    }
    if (closed) { try { opened.close(); } catch { /* ignore */ } return; }
    session = opened;
    startedAt = Date.now();
    ready = true;
    opts.onError?.(null);
    opts.onState("translating");
  };

  void connect();
  return { close: teardown };
}
