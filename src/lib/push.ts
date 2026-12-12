/**
 * Notificações Web Push — SOMENTE SERVIDOR (usa VAPID_PRIVATE_KEY). Sem dependência: só node:crypto.
 *
 * - Cifra o aviso para o navegador de quem recebe (RFC 8291, "aes128gcm"): o serviço de push do navegador
 *   (Google, Mozilla, Apple ou Microsoft) só repassa, sem conseguir ler.
 * - Assina o pedido com a chave VAPID do Junto (RFC 8292, ES256): o serviço de push só aceita avisos de quem tem a
 *   chave privada que combina com a chave pública usada na inscrição.
 * - Só faz pedido para os serviços de push conhecidos (mesma lista do banco, migration 0016): nada de endereço livre.
 */
import { createECDH, createPrivateKey, createCipheriv, generateKeyPairSync, hkdfSync, randomBytes, sign } from "node:crypto";
import { SITE_URL } from "./site";

export type Inscricao = { endpoint: string; p256dh: string; auth: string };
export type ChavesVapid = { publica: string; privada: string };
export type TipoDeAviso = "mensagem" | "chamada" | "chamada_perdida";
/** O que o service worker (public/sw.js) recebe e mostra. */
export type Aviso = { tipo: TipoDeAviso; titulo: string; corpo: string; url: string; tag: string };

/** Mesma lista da migration 0016 (push_endpoint_conhecido). */
export const ENDPOINT_PUSH_VALIDO =
  /^https:\/\/(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)?push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)\//;

const TAMANHO_DO_REGISTRO = 4096;
/** Avisos maiores que isso são recusados por alguns serviços de push. */
export const MAXIMO_DO_AVISO = 3000;

export const b64url = (b: Uint8Array) => Buffer.from(b).toString("base64url");
export const deB64url = (s: string) => Buffer.from(s, "base64url");

/** Par novo de chaves VAPID (o mesmo formato que scripts/configurar-publicacao.mjs grava). */
export function gerarChavesVapid(): ChavesVapid {
  const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const pub = publicKey.export({ format: "jwk" }), priv = privateKey.export({ format: "jwk" });
  return { publica: b64url(Buffer.concat([Buffer.from([4]), deB64url(pub.x!), deB64url(pub.y!)])), privada: priv.d! };
}

/** Chaves VAPID das variáveis de ambiente. Sem elas, as notificações ficam desligadas (o resto do app funciona). */
export function chavesVapid(env: Record<string, string | undefined> = process.env): ChavesVapid | null {
  const publica = env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim(), privada = env.VAPID_PRIVATE_KEY?.trim();
  if (!publica || !privada) return null;
  if (deB64url(publica).length !== 65 || deB64url(privada).length !== 32) return null;
  return { publica, privada };
}

/**
 * Cifra o aviso (RFC 8291). `servidor` e `salt` fixos só nos testes (vetor do Apêndice A da RFC);
 * de verdade, cada aviso usa um par de chaves e um salt novos.
 */
export function cifrar(conteudo: Uint8Array, inscricao: Pick<Inscricao, "p256dh" | "auth">, teste?: { servidor: Buffer; salt: Buffer }) {
  const uaPublica = deB64url(inscricao.p256dh), segredo = deB64url(inscricao.auth);
  if (uaPublica.length !== 65 || uaPublica[0] !== 4 || segredo.length !== 16) throw new Error("inscricao_invalida");
  const ecdh = createECDH("prime256v1");
  if (teste) ecdh.setPrivateKey(teste.servidor); else ecdh.generateKeys();
  const asPublica = ecdh.getPublicKey();
  const compartilhado = ecdh.computeSecret(uaPublica);
  const salt = teste?.salt ?? randomBytes(16);

  const info = (txt: string, ...extra: Buffer[]) => Buffer.concat([Buffer.from(txt, "latin1"), Buffer.from([0]), ...extra]);
  const ikm = Buffer.from(hkdfSync("sha256", compartilhado, segredo, info("WebPush: info", uaPublica, asPublica), 32));
  const chave = Buffer.from(hkdfSync("sha256", ikm, salt, info("Content-Encoding: aes128gcm"), 16));
  const nonce = Buffer.from(hkdfSync("sha256", ikm, salt, info("Content-Encoding: nonce"), 12));

  // Um registro só: o conteúdo seguido do delimitador de último registro (0x02).
  const cifra = createCipheriv("aes-128-gcm", chave, nonce);
  const corpo = Buffer.concat([cifra.update(Buffer.concat([Buffer.from(conteudo), Buffer.from([2])])), cifra.final(), cifra.getAuthTag()]);
  if (corpo.length > TAMANHO_DO_REGISTRO) throw new Error("aviso_grande");

  const cabecalho = Buffer.alloc(21);
  salt.copy(cabecalho, 0);
  cabecalho.writeUInt32BE(TAMANHO_DO_REGISTRO, 16);
  cabecalho.writeUInt8(asPublica.length, 20);
  return Buffer.concat([cabecalho, asPublica, corpo]);
}

/** JWT VAPID (RFC 8292) para o serviço de push do endereço. Vale 12 horas. */
export function jwtVapid(endpoint: string, chaves: ChavesVapid, agoraSeg = Math.floor(Date.now() / 1000)) {
  const pub = deB64url(chaves.publica);
  const chave = createPrivateKey({
    format: "jwk",
    key: { kty: "EC", crv: "P-256", x: b64url(pub.subarray(1, 33)), y: b64url(pub.subarray(33, 65)), d: chaves.privada },
  });
  const json = (o: object) => b64url(Buffer.from(JSON.stringify(o)));
  const dados = `${json({ typ: "JWT", alg: "ES256" })}.${json({ aud: new URL(endpoint).origin, exp: agoraSeg + 12 * 3600, sub: SITE_URL })}`;
  const assinatura = sign("sha256", Buffer.from(dados), { key: chave, dsaEncoding: "ieee-p1363" });
  return `${dados}.${b64url(assinatura)}`;
}

/** Texto curto: o aviso inteiro (com título e endereço) tem de caber no limite dos serviços de push. */
export function encurtar(texto: string, max: number) {
  const t = texto.replace(/\s+/g, " ").trim();
  return t.length <= max ? t : `${t.slice(0, max - 1).trimEnd()}…`;
}

export type ResultadoDoEnvio = "enviado" | "expirada" | "falhou";

/**
 * Envia um aviso para um aparelho. "expirada" (404/410): a pessoa desligou as notificações ou desinstalou;
 * quem chama apaga a inscrição.
 */
export async function enviarPush(inscricao: Inscricao, aviso: Aviso, chaves: ChavesVapid, fetchImpl: typeof fetch = fetch): Promise<ResultadoDoEnvio> {
  if (!ENDPOINT_PUSH_VALIDO.test(inscricao.endpoint)) return "falhou";
  const conteudo = Buffer.from(JSON.stringify({ ...aviso, titulo: encurtar(aviso.titulo, 80), corpo: encurtar(aviso.corpo, 240) }));
  if (conteudo.length > MAXIMO_DO_AVISO) return "falhou";
  let corpo: Buffer;
  try { corpo = cifrar(conteudo, inscricao); } catch { return "falhou"; }
  const chamada = aviso.tipo === "chamada";
  try {
    const r = await fetchImpl(inscricao.endpoint, {
      method: "POST",
      headers: {
        Authorization: `vapid t=${jwtVapid(inscricao.endpoint, chaves)}, k=${chaves.publica}`,
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        // Chamada tocando só serve por 45 s; mensagem pode esperar o aparelho ligar (1 dia).
        TTL: chamada ? "45" : "86400",
        Urgency: chamada ? "high" : "normal",
      },
      body: new Uint8Array(corpo),
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    if (r.status === 404 || r.status === 410) return "expirada";
    return r.ok ? "enviado" : "falhou";
  } catch {
    return "falhou";
  }
}
