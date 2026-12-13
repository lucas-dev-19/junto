/**
 * Notificações e app instalável, do lado do navegador. Nada secreto aqui: a chave VAPID pública é pública por natureza
 * (o navegador a entrega ao serviço de push); a privada fica só no servidor (src/lib/push.ts).
 */
import type { PedidoDeNotificacao } from "./validation";

type Rpc = { rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ error: unknown }> };

const CHAVE_PUBLICA = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";
/** Marca, neste aparelho, que a pessoa ligou as notificações (para reinscrever ao abrir o app). */
export const chaveDaMarca = (userId: string) => `junto-notificacoes:${userId}`;
export const CHAVE_AVISO_DISPENSADO = "junto-aviso-notificacoes-dispensado";

export function suportaNotificacoes(): boolean {
  return typeof window !== "undefined" && !!CHAVE_PUBLICA && window.isSecureContext
    && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}
export const ehIphone = () => typeof navigator !== "undefined" && /iPhone|iPad|iPod/.test(navigator.userAgent);
export const estaInstalado = () => typeof window !== "undefined"
  && (window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);

/** base64url → bytes (applicationServerKey). */
export function deBase64Url(s: string): Uint8Array<ArrayBuffer> {
  const b = atob(s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "="));
  const out = new Uint8Array(new ArrayBuffer(b.length));
  for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
  return out;
}
/** Qualquer base64 → base64url sem "=" (formato que o banco aceita). */
export const paraBase64Url = (s: string) => s.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

function mesmaChave(a: ArrayBuffer | null | undefined, b: Uint8Array) {
  if (!a) return false;
  const x = new Uint8Array(a);
  return x.length === b.length && x.every((v, i) => v === b[i]);
}

export async function registrarServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator) || !window.isSecureContext) return null;
  try { return await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }); } catch { return null; }
}

export type ResultadoAtivar = "ativado" | "negado" | "sem-suporte" | "recusado-pelo-navegador" | "erro";

/** Inscreve este navegador e grava no banco (registrar_push). `pedir`: mostra o pedido de permissão do navegador. */
async function inscrever(supabase: Rpc, userId: string, pedir: boolean): Promise<ResultadoAtivar> {
  if (!suportaNotificacoes()) return "sem-suporte";
  const permissao = pedir ? await Notification.requestPermission() : Notification.permission;
  if (permissao !== "granted") return "negado";
  try {
    const reg = (await registrarServiceWorker()) && (await navigator.serviceWorker.ready);
    if (!reg) return "erro";
    const chave = deBase64Url(CHAVE_PUBLICA);
    let insc = await reg.pushManager.getSubscription();
    // A chave do servidor mudou: a inscrição antiga não recebe mais nada.
    if (insc && !mesmaChave(insc.options.applicationServerKey, chave)) { await insc.unsubscribe().catch(() => {}); insc = null; }
    // Janela anônima do Chrome e alguns navegadores recusam aqui, mesmo com a permissão dada.
    if (!insc) insc = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chave }).catch(() => null);
    if (!insc) return "recusado-pelo-navegador";
    const j = insc.toJSON();
    if (!j.endpoint || !j.keys?.p256dh || !j.keys?.auth) return "erro";
    const { error } = await supabase.rpc("registrar_push", { p_endpoint: j.endpoint, p_p256dh: paraBase64Url(j.keys.p256dh), p_auth: paraBase64Url(j.keys.auth) });
    if (error) return "erro";
    localStorage.setItem(chaveDaMarca(userId), "1");
    return "ativado";
  } catch {
    return "erro";
  }
}

export const ativarNotificacoes = (supabase: Rpc, userId: string) => inscrever(supabase, userId, true);

/** Ao abrir o app: se a pessoa ligou as notificações neste aparelho, confere a inscrição (o navegador pode tê-la trocado). */
export async function sincronizarNotificacoes(supabase: Rpc, userId: string) {
  if (!suportaNotificacoes() || !localStorage.getItem(chaveDaMarca(userId))) return;
  if (Notification.permission !== "granted") { localStorage.removeItem(chaveDaMarca(userId)); return; }
  await inscrever(supabase, userId, false);
}

/** Desliga as notificações neste aparelho (e ao sair da conta: o aparelho para de receber avisos dela). */
export async function desativarNotificacoes(supabase: Rpc, userId?: string) {
  if (typeof window === "undefined") return;
  if (userId) localStorage.removeItem(chaveDaMarca(userId));
  else Object.keys(localStorage).filter((k) => k.startsWith(chaveDaMarca(""))).forEach((k) => localStorage.removeItem(k));
  if (!("serviceWorker" in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration("/");
    const insc = await reg?.pushManager.getSubscription();
    if (!insc) return;
    await supabase.rpc("remover_push", { p_endpoint: insc.endpoint });
    await insc.unsubscribe();
  } catch { /* sem rede: a inscrição expira sozinha no próximo aviso que falhar */ }
}

export async function notificacoesLigadas(userId: string): Promise<boolean> {
  if (!suportaNotificacoes() || Notification.permission !== "granted" || !localStorage.getItem(chaveDaMarca(userId))) return false;
  const reg = await navigator.serviceWorker.getRegistration("/").catch(() => undefined);
  return !!(await reg?.pushManager.getSubscription().catch(() => null));
}

/** Pede ao servidor para avisar quem recebe. Nunca atrapalha o envio: erro é ignorado. */
export function notificar(pedido: PedidoDeNotificacao) {
  if (!CHAVE_PUBLICA) return;
  fetch("/api/notificacoes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(pedido), keepalive: true }).catch(() => {});
}

// ---------------------------------------------------------------- instalar o app (Android e computador)
type PedidoDeInstalacao = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
let pedidoGuardado: PedidoDeInstalacao | null = null;

/** O navegador avisa uma vez, cedo, que o app pode ser instalado: guardamos para o botão "Instalar" das configurações. */
export function guardarPedidoDeInstalacao() {
  if (typeof window === "undefined") return () => {};
  const guardar = (e: Event) => { e.preventDefault(); pedidoGuardado = e as PedidoDeInstalacao; window.dispatchEvent(new Event("junto:instalavel")); };
  const instalado = () => { pedidoGuardado = null; window.dispatchEvent(new Event("junto:instalavel")); };
  window.addEventListener("beforeinstallprompt", guardar);
  window.addEventListener("appinstalled", instalado);
  return () => { window.removeEventListener("beforeinstallprompt", guardar); window.removeEventListener("appinstalled", instalado); };
}
export const podeInstalar = () => !!pedidoGuardado;
export async function instalar(): Promise<boolean> {
  const p = pedidoGuardado;
  if (!p) return false;
  await p.prompt();
  const { outcome } = await p.userChoice;
  pedidoGuardado = null;
  window.dispatchEvent(new Event("junto:instalavel"));
  return outcome === "accepted";
}
