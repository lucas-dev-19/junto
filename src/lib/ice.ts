/**
 * Servidores ICE (STUN/TURN) para as chamadas WebRTC — SOMENTE SERVIDOR.
 * Sem TURN, a chamada falha quando alguém está em rede móvel ou atrás de NAT restritivo.
 * TURN gratuito: Cloudflare Realtime (credenciais temporárias geradas aqui, o token fica no servidor)
 * ou qualquer provedor com credencial fixa via ICE_SERVERS (ex.: Metered).
 */
export type IceServer = { urls: string | string[]; username?: string; credential?: string };

const PADRAO: IceServer[] = [{ urls: "stun:stun.l.google.com:19302" }];
const CLOUDFLARE_TTL_SEGUNDOS = 6 * 60 * 60;

function isIceServer(v: unknown): v is IceServer {
  const u = (v as IceServer | null)?.urls;
  return typeof u === "string" || (Array.isArray(u) && u.every((x) => typeof x === "string"));
}

/** Lê ICE_SERVERS (JSON). Valor ausente ou inválido usa o STUN público do Google. */
export function parseIceServers(raw: string | undefined): IceServer[] {
  if (!raw) return PADRAO;
  try {
    const parsed: unknown = JSON.parse(raw);
    const list = Array.isArray(parsed) ? parsed : [parsed];
    return list.every(isIceServer) && list.length ? (list as IceServer[]) : PADRAO;
  } catch {
    return PADRAO;
  }
}

/** Navegadores bloqueiam a porta 53; a Cloudflare recomenda removê-la. */
function semPorta53(s: IceServer): IceServer {
  const urls = (Array.isArray(s.urls) ? s.urls : [s.urls]).filter((u) => !/:53(\?|$)/.test(u));
  return { ...s, urls };
}

export async function getIceServers(
  env: Record<string, string | undefined> = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<IceServer[]> {
  const base = parseIceServers(env.ICE_SERVERS);
  const keyId = env.CLOUDFLARE_TURN_KEY_ID?.trim();
  const token = env.CLOUDFLARE_TURN_API_TOKEN?.trim();
  if (!keyId || !token) return base;
  try {
    const r = await fetchImpl(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(keyId)}/credentials/generate-ice-servers`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ ttl: CLOUDFLARE_TTL_SEGUNDOS }),
      signal: AbortSignal.timeout(5000),
    });
    if (!r.ok) return base;
    const data = (await r.json()) as { iceServers?: unknown };
    const list = Array.isArray(data.iceServers) ? data.iceServers : data.iceServers ? [data.iceServers] : [];
    const turn = list.filter(isIceServer).map(semPorta53).filter((s) => s.urls.length > 0);
    return turn.length ? [...base, ...turn] : base;
  } catch {
    // Sem TURN a chamada ainda funciona na maioria das redes domésticas.
    return base;
  }
}
