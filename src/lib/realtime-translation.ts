"use client";
import type { LiveConnectConfig, LiveServerMessage, Session } from "@google/genai";
import type { TranslationState } from "./call-state";
import { isTranslationErrorReason, reconnectingMessage, translationErrorMessage, type TranslationErrorReason } from "./translation/errors";
import {
  base64ToPcm16, CaptionAccumulator, classifyLiveClose, erroDeCota, esperaReconexao, int16ToBase64, LIVE_INPUT_RATE, LIVE_OUTPUT_RATE, parsePcmRate, Pcm16Downsampler, pcm16ToFloat32, silenceTrimFor, temVoz, trimSilence,
} from "./gemini/live-audio";

export type TranslationSession = { close(): void };

type Handlers = {
  onState(s: TranslationState): void;
  onCaption(text: string, final: boolean): void;
  /** Texto do que a pessoa disse, no idioma original (transcrição de entrada). */
  onSourceCaption?(text: string): void;
  onAudio(stream: MediaStream): void;
  /**
   * true enquanto há voz traduzida tocando (e um instante depois): quem usa abafa o áudio original só nesse intervalo.
   * Quando a pessoa já fala o meu idioma, o modelo não gera voz (echoTargetLanguage: false) e o original toca sem atraso.
   */
  onDublagem?(ativa: boolean): void;
  /** Mensagem compreensível quando a tradução falha (sem detalhes técnicos); null limpa. */
  onError?(message: string | null): void;
};

/** Resposta de POST /api/calls/translation-session: só o token efêmero, nunca a chave permanente. */
type SessionGrant = { secret: string; model: string; api_version: string; config: LiveConnectConfig };

const STABLE_SESSION_MS = 60_000;
/** A partir desta tentativa seguida, a tela mostra o aviso e toca o áudio original enquanto reconecta. */
const AVISAR_APOS = 2;
/** Blocos de áudio enviados ao tradutor: menores = menos atraso (a documentação recomenda 100 ms, 40 ms funciona bem). */
const SEND_CHUNK_MS = 40;
/** Depois que a voz traduzida acaba, o original continua abafado por este tempo (evita o original "vazar" entre frases). */
const DUBLAGEM_FOLGA_MS = 900;

/** SDK do Gemini carregado uma vez só. A tela da chamada chama preloadTranslation() ao abrir, antes de alguém falar. */
let sdk: Promise<typeof import("@google/genai")> | null = null;
const carregarSdk = () => (sdk ??= import("@google/genai").catch((e) => { sdk = null; throw e; }));
export function preloadTranslation(): void { void carregarSdk().catch(() => {}); }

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
  /** fim = a chamada acabou ou a pessoa não está nela (403): aí não adianta tentar de novo. */
  constructor(readonly reason: TranslationErrorReason, readonly fim: boolean, readonly retryAfterSec?: number) { super(reason); }
}

async function requestGrant(callId: string, targetLanguage: string): Promise<SessionGrant> {
  let r: Response;
  try {
    r = await fetch("/api/calls/translation-session", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ call_id: callId, target_language: targetLanguage }),
    });
  } catch { throw new GrantError("network", false); }
  const body = (await r.json().catch(() => null)) as (Partial<SessionGrant> & { reason?: unknown }) | null;
  if (r.ok && body?.secret && body.model && body.config) return body as SessionGrant;
  if (r.ok) throw new GrantError("empty_response", false);
  const reason: TranslationErrorReason = isTranslationErrorReason(body?.reason) ? body.reason : r.status === 429 ? "throttled" : "unavailable";
  // Só a chamada encerrada (403) é definitiva. Cota, rede e até configuração são tentadas de novo, com espera maior.
  const retryAfter = Number(r.headers.get("Retry-After")) || undefined;
  throw new GrantError(reason, r.status === 403, retryAfter);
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
  let dublando = false;
  let fimDublagem: ReturnType<typeof setTimeout> | undefined;
  const dublagem = (ativa: boolean) => { if (dublando !== ativa) { dublando = ativa; opts.onDublagem?.(ativa); } };
  const playing = new Set<AudioBufferSourceNode>();
  const captions = new CaptionAccumulator();
  const resumeAudio = () => { void ctx?.resume().catch(() => {}); };

  const stopPlayback = () => {
    playing.forEach((s) => { try { s.stop(); } catch { /* já parou */ } });
    playing.clear();
    playhead = 0;
    clearTimeout(fimDublagem); dublagem(false);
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
    // O modelo manda pedaços de silêncio sem parar: só voz de verdade abafa o original.
    if (temVoz(samples)) {
      dublagem(true);
      clearTimeout(fimDublagem);
      fimDublagem = setTimeout(() => dublagem(false), (playhead - ctx.currentTime) * 1000 + DUBLAGEM_FOLGA_MS);
    }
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

  /** Nunca desiste enquanto a chamada durar: espera cada vez mais (até 30 s; cota, até 5 min) e tenta de novo. */
  const scheduleRetry = (reason: TranslationErrorReason, retryAfterSec?: number) => {
    if (closed) return;
    clearTimeout(retryTimer);
    failures += 1;
    if (failures >= AVISAR_APOS || erroDeCota(reason)) {
      // Aviso + áudio original (o CallView solta o áudio original no estado "unavailable"): a conversa não fica muda.
      opts.onError?.(reconnectingMessage(reason));
      opts.onState("unavailable");
    } else opts.onState("connecting");
    retryTimer = setTimeout(() => { void connect(); }, esperaReconexao(failures, reason, retryAfterSec));
  };

  let renovando = false;
  /**
   * O Google encerra cada sessão de voz depois de ~10 min e avisa antes (goAway). Abrimos a sessão nova ainda com a
   * antiga traduzindo e só então fechamos a antiga: a tradução não tem buraco.
   */
  const renovarAntes = () => {
    if (renovando || closed || !session) return;
    renovando = true;
    void connect(true).finally(() => { renovando = false; });
  };

  const connect = async (troca = false): Promise<void> => {
    if (closed) return;
    if (!troca) ready = false;
    const falhou = (reason: TranslationErrorReason, retryAfterSec?: number) => {
      // Numa troca, a sessão antiga ainda traduz: quem cuida da falha é o onclose dela.
      if (troca && session) return;
      scheduleRetry(reason, retryAfterSec);
    };
    // Autorização e SDK ao mesmo tempo: cada um leva centenas de ms; em sequência, a tradução demorava mais para começar.
    const sdkPronto = carregarSdk().catch(() => null);
    let grant: SessionGrant;
    try { grant = await requestGrant(opts.callId, opts.targetLanguage); }
    catch (e) {
      const g = e instanceof GrantError ? e : new GrantError("network", false);
      return g.fim ? fail(g.reason) : falhou(g.reason, g.retryAfterSec);
    }
    if (closed) return;

    let opened: Session | null = null;
    let startedAt = 0;
    let lastClose = { code: 1006, reason: "" };
    try {
      // SDK oficial carregado só quando a tradução é necessária (fora do bundle inicial da página).
      const mod = await sdkPronto;
      if (!mod) throw new Error("sdk");
      const { GoogleGenAI } = mod;
      const ai = new GoogleGenAI({ apiKey: grant.secret, httpOptions: { apiVersion: grant.api_version } });
      opened = await ai.live.connect({
        model: grant.model,
        config: grant.config, // igual à configuração travada no token pelo servidor
        callbacks: {
          onmessage: (m: LiveServerMessage) => {
            if (m.goAway && opened && session === opened) renovarAntes();
            onMessage(m);
          },
          onerror: () => { /* o onclose decide se reconecta */ },
          onclose: (e: CloseEvent) => {
            lastClose = { code: e.code, reason: e.reason };
            if (!opened || session !== opened || closed) return; // sessão já trocada ou tradução encerrada
            session = null; ready = false;
            if (renovando) return; // a sessão nova já está abrindo
            const verdict = classifyLiveClose(e.code, e.reason);
            if (Date.now() - startedAt > STABLE_SESSION_MS) failures = 0;
            scheduleRetry(verdict.reason);
          },
        },
      });
    } catch {
      return falhou(classifyLiveClose(lastClose.code, lastClose.reason).reason);
    }
    if (closed) { try { opened.close(); } catch { /* ignore */ } return; }
    const anterior = session;
    session = opened;
    startedAt = Date.now();
    ready = true; // o contador de falhas só zera depois de 1 min estável (onclose): sessão que cai na hora espera mais
    clearTimeout(retryTimer);
    if (anterior && anterior !== opened) { try { anterior.close(); } catch { /* já fechada */ } }
    opts.onError?.(null);
    opts.onState("translating");
  };

  void connect();
  return { close: teardown };
}
