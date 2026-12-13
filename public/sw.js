/*
 * Service worker do Junto: só notificações (Web Push). Não guarda páginas nem dados em cache: o Junto precisa de
 * internet de qualquer jeito, e nada de conversa fica salvo no aparelho por aqui.
 *
 * O aviso chega cifrado do servidor do Junto (src/lib/push.ts); o navegador decifra e entrega aqui como JSON:
 * { tipo: "mensagem" | "chamada" | "chamada_perdida", titulo, corpo, url, tag }.
 */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

/** Só caminhos do próprio Junto ("/c/…", "/chamada/…", "/chamadas"). Qualquer outra coisa abre a página inicial. */
function caminhoSeguro(url) {
  return typeof url === "string" && /^\/[a-z0-9/-]*$/i.test(url) && !url.startsWith("//") ? url : "/";
}

self.addEventListener("push", (e) => {
  let aviso = null;
  try { aviso = e.data ? e.data.json() : null; } catch { aviso = null; }
  if (!aviso || typeof aviso.titulo !== "string") return;
  const url = caminhoSeguro(aviso.url);
  e.waitUntil((async () => {
    const janelas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const naFrente = janelas.filter((j) => j.visibilityState === "visible" && j.focused);
    // Quem já está olhando a conversa não precisa de aviso; chamada com o Junto aberto já aparece na tela.
    if (aviso.tipo === "mensagem" && naFrente.some((j) => new URL(j.url).pathname === url)) return;
    if (aviso.tipo === "chamada" && naFrente.length) return;
    await self.registration.showNotification(aviso.titulo, {
      body: typeof aviso.corpo === "string" ? aviso.corpo : "",
      tag: typeof aviso.tag === "string" ? aviso.tag : undefined,
      renotify: typeof aviso.tag === "string",
      icon: "/icones/192.png",
      badge: "/icones/selo.png",
      lang: "pt-BR",
      data: { url },
      requireInteraction: aviso.tipo === "chamada",
      vibrate: aviso.tipo === "chamada" ? [500, 250, 500, 250, 500] : [120],
    });
  })());
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = caminhoSeguro(e.notification.data && e.notification.data.url);
  e.waitUntil((async () => {
    const janelas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    // Uma janela do Junto já aberta (e fora de uma chamada, que não pode ser interrompida): traz para a frente e abre ali.
    const janela = janelas.find((j) => new URL(j.url).origin === self.location.origin && !new URL(j.url).pathname.startsWith("/chamada/"));
    if (janela) {
      await janela.focus();
      janela.postMessage({ tipo: "junto:abrir", url });
      return;
    }
    await self.clients.openWindow(url);
  })());
});
