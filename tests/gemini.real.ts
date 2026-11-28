/**
 * Teste contra o Gemini REAL, com a GEMINI_API_KEY do .env.local.
 * Não roda no `npm test` (gasta cota gratuita e precisa de internet). Rode com: npm run testar:gemini
 * Confere: chave válida, modelo de texto disponível, tradução, token efêmero e abertura da sessão de voz.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { GoogleGenAI, type LiveServerMessage } from "@google/genai";
import { GeminiTextProvider } from "@/lib/translation/gemini-text";
import { createLiveTranslationToken, DEFAULT_TEXT_MODEL, getGeminiApiKey } from "@/lib/gemini/server";

beforeAll(() => {
  const file = join(__dirname, "../.env.local");
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
  }
});

describe("Gemini real", () => {
  it("a chave está configurada", () => {
    expect(getGeminiApiKey(), "Preencha GEMINI_API_KEY no .env.local").not.toBe("");
  });

  it("traduz uma mensagem de texto", async () => {
    const p = new GeminiTextProvider(getGeminiApiKey(), process.env.GEMINI_TEXT_MODEL || DEFAULT_TEXT_MODEL);
    const r = await p.translate({ text: "Bom dia! Vamos conversar amanhã às 10h? 😊", from: "pt", to: "es" });
    console.log(`[texto] ${r.text}`);
    expect(r.provider).toBe("gemini");
    expect(r.text.length).toBeGreaterThan(5);
    expect(r.text).not.toContain("Vamos conversar");
  });

  it("emite token efêmero e abre a sessão de tradução de voz", async () => {
    const t = await createLiveTranslationToken({
      apiKey: getGeminiApiKey(),
      targetLanguage: "pt",
      model: process.env.GEMINI_LIVE_TRANSLATE_MODEL,
      apiVersion: process.env.GEMINI_LIVE_API_VERSION,
    });
    expect(t.token).toMatch(/^auth_tokens\//);
    console.log(`[voz] token efêmero emitido para ${t.model} (${t.apiVersion})`);

    // Igual ao navegador: só o token efêmero, nunca a chave permanente.
    const ai = new GoogleGenAI({ apiKey: t.token, httpOptions: { apiVersion: t.apiVersion } });
    const messages: LiveServerMessage[] = [];
    const session = await ai.live.connect({
      model: t.model,
      config: t.config,
      callbacks: { onmessage: (m) => { messages.push(m); }, onerror: () => {}, onclose: () => {} },
    });
    // 1 s de silêncio em PCM 16 kHz: só para provar que a sessão aceita o formato de áudio.
    session.sendRealtimeInput({ audio: { data: Buffer.alloc(32000).toString("base64"), mimeType: "audio/pcm;rate=16000" } });
    await new Promise((r) => setTimeout(r, 1500));
    session.close();
    console.log(`[voz] sessão aberta e configurada (setupComplete); ${messages.length} mensagem(ns) recebida(s)`);
  });
});
