/**
 * Integração com o Google Gemini — SOMENTE SERVIDOR.
 * A chave (GEMINI_API_KEY) é lida aqui e nunca é enviada ao navegador.
 * Não importe este arquivo em componentes "use client".
 */
import { ApiError, GoogleGenAI, Modality, type HttpOptions, type LiveConnectConfig } from "@google/genai";
import { TranslationUnavailableError, type TranslationErrorReason } from "../translation/types";

/** Modelo de texto estável do nível gratuito, indicado pelo Google para tradução. */
export const DEFAULT_TEXT_MODEL = "gemini-3.5-flash-lite";
/** Modelo da Live API dedicado à tradução de voz em tempo real (fala → fala). */
export const DEFAULT_LIVE_TRANSLATE_MODEL = "gemini-3.5-live-translate-preview";
/** A documentação exige v1beta para tokens efêmeros e para o modelo de tradução ao vivo. */
export const GEMINI_API_VERSION = "v1beta";

const PLACEHOLDER_KEYS = new Set(["sua_chave_aqui", "your_api_key_here", "changeme"]);

/** Lê a chave do ambiente do servidor. Valor vazio ou de exemplo conta como "não configurada". */
export function getGeminiApiKey(): string {
  if (typeof window !== "undefined") throw new Error("A chave do Gemini só pode ser lida no servidor.");
  const key = (process.env.GEMINI_API_KEY ?? "").trim();
  return PLACEHOLDER_KEYS.has(key.toLowerCase()) ? "" : key;
}

export type GeminiClientOptions = {
  /** fetch alternativo (usado nos testes). */
  fetch?: typeof fetch;
  apiVersion?: string;
  timeoutMs?: number;
  /** Tentativas totais em falhas temporárias (5xx). 429 não é repetido: no nível gratuito costuma ser cota esgotada. */
  attempts?: number;
};

export function createGeminiClient(apiKey: string, opts: GeminiClientOptions = {}): GoogleGenAI {
  const httpOptions: HttpOptions = {
    apiVersion: opts.apiVersion ?? GEMINI_API_VERSION,
    timeout: opts.timeoutMs ?? 20_000,
  };
  const attempts = opts.attempts ?? 2;
  if (attempts > 1) httpOptions.retryOptions = { attempts, initialDelay: 0.5, maxDelay: 3, httpStatusCodes: [500, 502, 503, 504] };
  if (opts.fetch) httpOptions.fetch = opts.fetch;
  return new GoogleGenAI({ apiKey, httpOptions });
}

/** Converte qualquer erro do SDK ou da rede em um motivo seguro de mostrar ao usuário. */
export function classifyGeminiError(err: unknown): TranslationErrorReason {
  if (err instanceof TranslationUnavailableError) return err.reason;
  const rawStatus = (err as { status?: unknown } | null)?.status;
  const status = err instanceof ApiError ? err.status : typeof rawStatus === "number" ? rawStatus : undefined;
  const text = err instanceof Error ? err.message : String(err ?? "");
  if (status !== undefined) {
    if (status === 429) return "rate_limited";
    if (status === 401) return "invalid_key";
    if (status === 400 && /API_KEY_INVALID|API key not valid|API key expired|invalid api key/i.test(text)) return "invalid_key";
    if (status === 403) return /API_KEY|api key/i.test(text) ? "invalid_key" : "misconfigured";
    if (status === 404) return "misconfigured";
    if (status === 400 && /FAILED_PRECONDITION|location is not supported|free tier/i.test(text)) return "misconfigured";
    return "unavailable";
  }
  const name = (err as { name?: string } | null)?.name ?? "";
  if (name === "AbortError" || name === "TimeoutError" || /timed? ?out|deadline/i.test(text)) return "unavailable";
  if (err instanceof TypeError || /fetch failed|network|ECONN|ENOTFOUND|EAI_AGAIN|socket/i.test(text)) return "network";
  return "unavailable";
}

/** Códigos BCP-47 aceitos pelo modelo de tradução ao vivo (o português exige a variante). */
const LIVE_LANGUAGE_CODE: Record<string, string> = { pt: "pt-BR" };
export function toLiveLanguageCode(code: string): string {
  return LIVE_LANGUAGE_CODE[code] ?? code;
}

/** Configuração da sessão de voz. Fica travada no token efêmero: o navegador não consegue alterá-la. */
export function buildLiveTranslationConfig(targetLanguage: string): LiveConnectConfig {
  return {
    responseModalities: [Modality.AUDIO],
    inputAudioTranscription: {},
    outputAudioTranscription: {},
    // Se o interlocutor já falar no meu idioma, o modelo NÃO repete a fala: quem ouve recebe a voz original, sem atraso.
    // O navegador só abafa o áudio original enquanto toca voz traduzida (onDublagem em realtime-translation.ts).
    translationConfig: { targetLanguageCode: toLiveLanguageCode(targetLanguage), echoTargetLanguage: false },
  };
}

export type LiveTranslationToken = {
  token: string;
  expiresAt: string;
  model: string;
  apiVersion: string;
  config: LiveConnectConfig;
};

/**
 * Emite um token EFÊMERO (uso único, 1 min para abrir a sessão, 30 min de validade),
 * restrito ao modelo e à configuração de tradução. A chave permanente não sai do servidor.
 */
export async function createLiveTranslationToken(opts: {
  apiKey: string; targetLanguage: string; model?: string; apiVersion?: string; fetch?: typeof fetch; now?: number;
}): Promise<LiveTranslationToken> {
  const now = opts.now ?? Date.now();
  const model = opts.model || DEFAULT_LIVE_TRANSLATE_MODEL;
  const apiVersion = opts.apiVersion || GEMINI_API_VERSION;
  const config = buildLiveTranslationConfig(opts.targetLanguage);
  const expiresAt = new Date(now + 30 * 60_000).toISOString();
  const ai = createGeminiClient(opts.apiKey, { fetch: opts.fetch, apiVersion, timeoutMs: 10_000, attempts: 1 });
  const token = await ai.authTokens.create({
    config: {
      uses: 1,
      expireTime: expiresAt,
      newSessionExpireTime: new Date(now + 60_000).toISOString(),
      liveConnectConstraints: { model, config },
      httpOptions: { apiVersion },
    },
  });
  if (!token?.name) throw new TranslationUnavailableError("Token efêmero vazio", "empty_response");
  return { token: token.name, expiresAt, model, apiVersion, config };
}
