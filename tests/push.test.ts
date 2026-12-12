import { describe, it, expect } from "vitest";
import { createDecipheriv, createECDH, createPublicKey, hkdfSync, verify } from "node:crypto";
import { b64url, chavesVapid, cifrar, gerarChavesVapid, deB64url, encurtar, enviarPush, ENDPOINT_PUSH_VALIDO, jwtVapid, type Aviso } from "@/lib/push";

// RFC 8291, Apêndice A.
const RFC = {
  texto: "When I grow up, I want to be a watermelon",
  asPrivada: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw",
  uaPublica: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
  uaPrivada: "q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94",
  auth: "BTBZMqHH6r4Tts7J_aSIgg",
  salt: "DGv6ra1nlYgDCS1FRnbzlw",
  corpo: "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
};

/** Decifra como o navegador faz (só para o teste). */
function decifrar(corpo: Buffer, uaPrivada: Buffer, auth: Buffer) {
  const salt = corpo.subarray(0, 16), idlen = corpo[20], asPublica = corpo.subarray(21, 21 + idlen), cifrado = corpo.subarray(21 + idlen);
  const ecdh = createECDH("prime256v1"); ecdh.setPrivateKey(uaPrivada);
  const uaPublica = ecdh.getPublicKey();
  const info = (t: string, ...e: Buffer[]) => Buffer.concat([Buffer.from(t), Buffer.from([0]), ...e]);
  const ikm = Buffer.from(hkdfSync("sha256", ecdh.computeSecret(asPublica), auth, info("WebPush: info", uaPublica, asPublica), 32));
  const chave = Buffer.from(hkdfSync("sha256", ikm, salt, info("Content-Encoding: aes128gcm"), 16));
  const nonce = Buffer.from(hkdfSync("sha256", ikm, salt, info("Content-Encoding: nonce"), 12));
  const d = createDecipheriv("aes-128-gcm", chave, nonce);
  d.setAuthTag(cifrado.subarray(cifrado.length - 16));
  const claro = Buffer.concat([d.update(cifrado.subarray(0, cifrado.length - 16)), d.final()]);
  expect(claro[claro.length - 1]).toBe(2);
  return claro.subarray(0, claro.length - 1).toString();
}

const parDeChaves = gerarChavesVapid;

describe("Web Push: cifragem (RFC 8291)", () => {
  it("bate com o vetor de teste da RFC", () => {
    const corpo = cifrar(Buffer.from(RFC.texto), { p256dh: RFC.uaPublica, auth: RFC.auth }, { servidor: deB64url(RFC.asPrivada), salt: deB64url(RFC.salt) });
    expect(b64url(corpo)).toBe(RFC.corpo);
  });

  it("o navegador decifra o aviso, e cada aviso sai diferente (chave e salt novos)", () => {
    const a = cifrar(Buffer.from("Olá, Junto"), { p256dh: RFC.uaPublica, auth: RFC.auth });
    const b = cifrar(Buffer.from("Olá, Junto"), { p256dh: RFC.uaPublica, auth: RFC.auth });
    expect(a.equals(b)).toBe(false);
    expect(decifrar(a, deB64url(RFC.uaPrivada), deB64url(RFC.auth))).toBe("Olá, Junto");
  });

  it("recusa inscrição com chaves no formato errado", () => {
    expect(() => cifrar(Buffer.from("x"), { p256dh: "AAAA", auth: RFC.auth })).toThrow(/inscricao_invalida/);
    expect(() => cifrar(Buffer.from("x"), { p256dh: RFC.uaPublica, auth: "AAAA" })).toThrow(/inscricao_invalida/);
  });
});

describe("Web Push: VAPID (RFC 8292)", () => {
  it("gerarChavesVapid: chave pública de 65 bytes e privada de 32, sempre", () => {
    for (let i = 0; i < 50; i++) {
      const p = gerarChavesVapid();
      expect(deB64url(p.publica)).toHaveLength(65);
      expect(deB64url(p.privada)).toHaveLength(32);
    }
  });

  it("chavesVapid: sem as duas variáveis, ou com tamanho errado, as notificações ficam desligadas", () => {
    const p = parDeChaves();
    expect(chavesVapid({})).toBeNull();
    expect(chavesVapid({ NEXT_PUBLIC_VAPID_PUBLIC_KEY: p.publica })).toBeNull();
    expect(chavesVapid({ NEXT_PUBLIC_VAPID_PUBLIC_KEY: p.publica, VAPID_PRIVATE_KEY: "curta" })).toBeNull();
    expect(chavesVapid({ NEXT_PUBLIC_VAPID_PUBLIC_KEY: p.publica, VAPID_PRIVATE_KEY: p.privada })).toEqual(p);
  });

  it("o JWT é ES256, assinado pela chave do Junto, para a origem do serviço de push, e vale 12 h", () => {
    const p = parDeChaves();
    const jwt = jwtVapid("https://fcm.googleapis.com/fcm/send/abc", p, 1_000);
    const [h, c, s] = jwt.split(".");
    expect(JSON.parse(deB64url(h).toString())).toEqual({ typ: "JWT", alg: "ES256" });
    const claims = JSON.parse(deB64url(c).toString());
    expect(claims.aud).toBe("https://fcm.googleapis.com");
    expect(claims.exp).toBe(1_000 + 12 * 3600);
    expect(claims.sub).toMatch(/^https:\/\//);
    const pub = deB64url(p.publica);
    const chave = createPublicKey({ format: "jwk", key: { kty: "EC", crv: "P-256", x: b64url(pub.subarray(1, 33)), y: b64url(pub.subarray(33)) } });
    expect(verify("sha256", Buffer.from(`${h}.${c}`), { key: chave, dsaEncoding: "ieee-p1363" }, deB64url(s))).toBe(true);
  });
});

describe("Web Push: envio", () => {
  const aviso: Aviso = { tipo: "mensagem", titulo: "Ana", corpo: "Oi!", url: "/c/1", tag: "conversa-1" };
  const insc = { endpoint: "https://fcm.googleapis.com/fcm/send/abc", p256dh: RFC.uaPublica, auth: RFC.auth };

  it("só envia para os serviços de push conhecidos", async () => {
    for (const e of ["https://fcm.googleapis.com/x", "https://updates.push.services.mozilla.com/wpush/v2/x", "https://web.push.apple.com/x", "https://wns2-par02p.notify.windows.com/w/x"])
      expect(ENDPOINT_PUSH_VALIDO.test(e)).toBe(true);
    for (const e of ["http://fcm.googleapis.com/x", "https://fcm.googleapis.com.evil.com/x", "https://evil.com/fcm.googleapis.com/", "https://localhost/x", "https://169.254.169.254/"])
      expect(ENDPOINT_PUSH_VALIDO.test(e)).toBe(false);
    let chamou = false;
    const r = await enviarPush({ ...insc, endpoint: "https://evil.com/x" }, aviso, parDeChaves(), (async () => { chamou = true; return new Response(null, { status: 201 }); }) as typeof fetch);
    expect(r).toBe("falhou");
    expect(chamou).toBe(false);
  });

  it("manda o aviso cifrado, com VAPID, e o navegador lê o JSON", async () => {
    const p = parDeChaves();
    let pedido: { url: string; init: RequestInit } | null = null;
    const r = await enviarPush(insc, aviso, p, (async (url: string, init: RequestInit) => { pedido = { url, init }; return new Response(null, { status: 201 }); }) as unknown as typeof fetch);
    expect(r).toBe("enviado");
    const h = pedido!.init.headers as Record<string, string>;
    expect(h.Authorization).toMatch(new RegExp(`^vapid t=[\\w-]+\\.[\\w-]+\\.[\\w-]+, k=${p.publica}$`));
    expect(h["Content-Encoding"]).toBe("aes128gcm");
    expect(h.TTL).toBe("86400");
    expect(pedido!.init.redirect).toBe("error");
    const lido = JSON.parse(decifrar(Buffer.from(pedido!.init.body as Uint8Array), deB64url(RFC.uaPrivada), deB64url(RFC.auth)));
    expect(lido).toEqual(aviso);
  });

  it("chamada: urgente e vale só 45 s; 404/410 marcam a inscrição como expirada; erro de rede não derruba", async () => {
    let h: Record<string, string> = {};
    await enviarPush(insc, { ...aviso, tipo: "chamada" }, parDeChaves(), (async (_u: string, i: RequestInit) => { h = i.headers as Record<string, string>; return new Response(null, { status: 201 }); }) as unknown as typeof fetch);
    expect(h.TTL).toBe("45");
    expect(h.Urgency).toBe("high");
    expect(await enviarPush(insc, aviso, parDeChaves(), (async () => new Response(null, { status: 410 })) as typeof fetch)).toBe("expirada");
    expect(await enviarPush(insc, aviso, parDeChaves(), (async () => new Response(null, { status: 404 })) as typeof fetch)).toBe("expirada");
    expect(await enviarPush(insc, aviso, parDeChaves(), (async () => new Response(null, { status: 429 })) as typeof fetch)).toBe("falhou");
    expect(await enviarPush(insc, aviso, parDeChaves(), (async () => { throw new Error("rede"); }) as typeof fetch)).toBe("falhou");
  });

  it("texto longo é encurtado para caber no aviso", async () => {
    expect(encurtar("  a   b  ", 10)).toBe("a b");
    expect(encurtar("x".repeat(300), 10)).toBe("x".repeat(9) + "…");
    let tamanho = 0;
    await enviarPush(insc, { ...aviso, corpo: "é".repeat(5000) }, parDeChaves(), (async (_u: string, i: RequestInit) => { tamanho = (i.body as Uint8Array).length; return new Response(null, { status: 201 }); }) as unknown as typeof fetch);
    expect(tamanho).toBeGreaterThan(0);
    expect(tamanho).toBeLessThan(4096);
  });
});
