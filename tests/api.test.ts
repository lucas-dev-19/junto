import { describe, it, expect, vi, beforeEach } from "vitest";

type Row = Record<string, unknown> | null;
let user: { id: string } | null = { id: "u1" };
let callRow: Row = { id: "c1", status: "active" };
let msgRow: Row = null;
let members: { user_id: string; profiles: { primary_language: string } | null }[] = [];
let existingTranslation: Row = null;
let serviceRoleConfigured = false;
const upserts: Record<string, unknown>[] = [];

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user } }) },
    from: (table: string) => ({
      select: () => ({
        eq: () => table === "conversation_members"
          ? Promise.resolve({ data: members })
          : { maybeSingle: async () => ({ data: table === "messages" ? msgRow : callRow }) },
      }),
    }),
  }),
  createServiceClient: () => {
    if (!serviceRoleConfigured) throw new Error("sem service role");
    return {
      from: () => ({
        select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: existingTranslation }) }) }) }),
        upsert: async (row: Record<string, unknown>) => { upserts.push(row); return { error: null }; },
      }),
    };
  },
}));

import { POST as sessionPOST } from "@/app/api/calls/translation-session/route";
import { POST as translatePOST } from "@/app/api/translate/route";
import { _resetRateLimits } from "@/lib/rate-limit";

const ID = "00000000-0000-4000-8000-000000000001";
const req = (body: unknown) => new Request("http://x", { method: "POST", body: JSON.stringify(body) });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const apiError = (status: number, message: string, statusText: string) => json({ error: { code: status, message, status: statusText } }, status);

beforeEach(() => {
  user = { id: "u1" }; callRow = { id: "c1", status: "active" };
  msgRow = null; members = []; existingTranslation = null; serviceRoleConfigured = false; upserts.length = 0;
  _resetRateLimits(); delete process.env.GEMINI_API_KEY; vi.unstubAllGlobals();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("/api/calls/translation-session", () => {
  it("401 sem login", async () => { user = null; expect((await sessionPOST(req({}))).status).toBe(401); });
  it("400 com entrada inválida", async () => { expect((await sessionPOST(req({ call_id: "x", target_language: "pt" }))).status).toBe(400); });
  it("403 quando a chamada não é visível ao usuário (RLS) ou já terminou", async () => {
    callRow = null; expect((await sessionPOST(req({ call_id: ID, target_language: "es" }))).status).toBe(403);
    callRow = { id: "c1", status: "ended" }; expect((await sessionPOST(req({ call_id: ID, target_language: "es" }))).status).toBe(403);
  });
  it("503 com estado de configuração pendente quando falta a chave — sem simular sucesso", async () => {
    const f = vi.fn(); vi.stubGlobal("fetch", f);
    const res = await sessionPOST(req({ call_id: ID, target_language: "es" }));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "not_configured", reason: "not_configured" });
    expect(f).not.toHaveBeenCalled();
  });
  it("devolve só o token efêmero do Gemini, nunca a chave permanente", async () => {
    process.env.GEMINI_API_KEY = "AIza-PERMANENTE";
    const f = vi.fn().mockResolvedValue(json({ name: "auth_tokens/temp123" }));
    vi.stubGlobal("fetch", f);
    const res = await sessionPOST(req({ call_id: ID, target_language: "es" }));
    const text = await res.text();
    expect(res.status).toBe(200);
    expect(text).toContain("auth_tokens/temp123");
    expect(text).not.toContain("AIza-PERMANENTE");
    const body = JSON.parse(text);
    expect(body.model).toBe("gemini-3.5-live-translate-preview");
    expect(body.api_version).toBe("v1beta");
    expect(body.config.translationConfig.targetLanguageCode).toBe("es");
    const [url, init] = f.mock.calls[0];
    expect(String(url)).toBe("https://generativelanguage.googleapis.com/v1beta/auth_tokens");
    expect(JSON.parse(init.body).bidiGenerateContentSetup.generationConfig.translationConfig.targetLanguageCode).toBe("es");
  });
  it("traduz falhas do Gemini em respostas seguras: cota, chave inválida, rede", async () => {
    process.env.GEMINI_API_KEY = "AIza-PERMANENTE";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(apiError(429, "Resource has been exhausted (e.g. check quota).", "RESOURCE_EXHAUSTED")));
    let res = await sessionPOST(req({ call_id: ID, target_language: "es" }));
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: "provider_error", reason: "rate_limited" });

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(apiError(400, "API key not valid. Please pass a valid API key.", "INVALID_ARGUMENT")));
    res = await sessionPOST(req({ call_id: ID, target_language: "es" }));
    const text = await res.text();
    expect(res.status).toBe(503);
    expect(JSON.parse(text)).toEqual({ error: "provider_error", reason: "invalid_key" });
    expect(text).not.toContain("AIza");

    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
    res = await sessionPOST(req({ call_id: ID, target_language: "es" }));
    expect(res.status).toBe(502);
    expect((await res.json()).reason).toBe("network");
  });
  it("429 ao exceder o limite de uso", async () => {
    let last = 0;
    for (let i = 0; i < 35; i++) last = (await sessionPOST(req({ call_id: ID, target_language: "es" }))).status;
    expect(last).toBe(429);
  });
});

describe("/api/translate", () => {
  const MSG = "00000000-0000-4000-8000-0000000000aa";
  const setupConversation = () => {
    msgRow = { id: MSG, conversation_id: "conv", sender_id: "u2", original_text: "Olá, tudo bem?", original_language: "pt" };
    members = [{ user_id: "u1", profiles: { primary_language: "es" } }, { user_id: "u2", profiles: { primary_language: "pt" } }];
    serviceRoleConfigured = true;
  };

  it("401 sem login e 400 com entrada inválida", async () => {
    user = null; expect((await translatePOST(req({ message_id: ID }))).status).toBe(401);
    user = { id: "u1" }; expect((await translatePOST(req({ message_id: "nope" }))).status).toBe(400);
  });
  it("traduz com o Gemini e grava a tradução para o idioma do destinatário", async () => {
    setupConversation();
    process.env.GEMINI_API_KEY = "AIza-PERMANENTE";
    const f = vi.fn().mockResolvedValue(json({ candidates: [{ content: { role: "model", parts: [{ text: "Hola, ¿todo bien?" }] }, finishReason: "STOP" }] }));
    vi.stubGlobal("fetch", f);
    const res = await translatePOST(req({ message_id: MSG }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ results: [{ target_language: "es", status: "ok" }] });
    expect(upserts).toEqual([{ message_id: MSG, target_language: "es", translated_text: "Hola, ¿todo bien?", status: "ok", provider: "gemini" }]);
    expect(String(f.mock.calls[0][0])).toContain("/v1beta/models/gemini-3.5-flash-lite:generateContent");
  });
  it("cota esgotada: marca como falha, devolve só o motivo e o original continua intacto", async () => {
    setupConversation();
    process.env.GEMINI_API_KEY = "AIza-PERMANENTE";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(apiError(429, "Resource has been exhausted (e.g. check quota).", "RESOURCE_EXHAUSTED")));
    const res = await translatePOST(req({ message_id: MSG }));
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ results: [{ target_language: "es", status: "failed", reason: "rate_limited" }] });
    expect(text).not.toMatch(/AIza|exhausted|quota/i);
    expect(upserts[0]).toMatchObject({ status: "failed", translated_text: null, provider: "gemini" });
  });
  it("sem GEMINI_API_KEY: falha com motivo 'not_configured' sem chamar a rede", async () => {
    setupConversation();
    const f = vi.fn(); vi.stubGlobal("fetch", f);
    const res = await translatePOST(req({ message_id: MSG }));
    expect((await res.json()).results[0]).toEqual({ target_language: "es", status: "failed", reason: "not_configured" });
    expect(f).not.toHaveBeenCalled();
  });
  it("sem a chave de serviço do Supabase o chat ainda traduz: devolve o texto a quem pediu, sem gravar", async () => {
    setupConversation(); serviceRoleConfigured = false;
    process.env.GEMINI_API_KEY = "AIza-PERMANENTE";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ candidates: [{ content: { role: "model", parts: [{ text: "Hola, ¿todo bien?" }] }, finishReason: "STOP" }] })));
    const res = await translatePOST(req({ message_id: MSG }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ results: [{ target_language: "es", status: "ok", translated_text: "Hola, ¿todo bien?" }], persisted: false });
    expect(upserts).toHaveLength(0);
  });
  it("sem a chave de serviço, o remetente não dispara tradução nenhuma", async () => {
    setupConversation(); serviceRoleConfigured = false; user = { id: "u2" };
    const f = vi.fn(); vi.stubGlobal("fetch", f);
    expect(await (await translatePOST(req({ message_id: MSG }))).json()).toEqual({ results: [], persisted: false });
    expect(f).not.toHaveBeenCalled();
  });
  it("não retraduz o que já foi traduzido", async () => {
    setupConversation();
    existingTranslation = { status: "ok" };
    const f = vi.fn(); vi.stubGlobal("fetch", f);
    expect((await (await translatePOST(req({ message_id: MSG }))).json()).results[0].status).toBe("ok");
    expect(f).not.toHaveBeenCalled();
  });
});

describe("teto diário por pessoa", () => {
  it("tradução de texto: depois do teto diário responde 429 com motivo daily_limit", async () => {
    const { LIMITE_DIARIO, rateLimit, UM_DIA } = await import("@/lib/rate-limit");
    // Sem banco no teste, o limitador local conta; enche o balde diário deste usuário.
    for (let i = 0; i < LIMITE_DIARIO.traducoes; i++) rateLimit("translate-dia:u1", LIMITE_DIARIO.traducoes, UM_DIA * 1000);
    const res = await translatePOST(req({ message_id: ID }));
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: "rate_limited", reason: "daily_limit" });
  });
  it("tradução de voz: depois do teto diário não emite token", async () => {
    const { LIMITE_DIARIO, rateLimit, UM_DIA } = await import("@/lib/rate-limit");
    process.env.GEMINI_API_KEY = "AIza-PERMANENTE";
    const f = vi.fn(); vi.stubGlobal("fetch", f);
    for (let i = 0; i < LIMITE_DIARIO.sessoesDeVoz; i++) rateLimit("call-session-dia:u1", LIMITE_DIARIO.sessoesDeVoz, UM_DIA * 1000);
    const res = await sessionPOST(req({ call_id: ID, target_language: "es" }));
    expect(res.status).toBe(429);
    expect((await res.json()).reason).toBe("daily_limit");
    expect(f).not.toHaveBeenCalled();
  });
});
