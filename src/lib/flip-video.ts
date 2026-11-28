/**
 * Inverte a imagem da câmera (esquerda <-> direita) ANTES de enviar: quem recebe, e o seu próprio preview, veem a versão corrigida.
 * Útil quando a câmera/driver (ex.: celular usado como webcam) já entrega a imagem espelhada.
 */
export function createFlippedTrack(source: MediaStreamTrack, fps = 24): { track: MediaStreamTrack; stop(): void } {
  const video = document.createElement("video");
  video.muted = true; video.playsInline = true; video.srcObject = new MediaStream([source]);
  void video.play().catch(() => {});
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const track = canvas.captureStream(fps).getVideoTracks()[0];
  // setInterval (e não requestAnimationFrame): continua rodando com a janela em segundo plano.
  const timer = setInterval(() => {
    const w = video.videoWidth, h = video.videoHeight;
    if (!ctx || !w || !h || video.readyState < 2) return;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    ctx.setTransform(-1, 0, 0, 1, w, 0);
    ctx.drawImage(video, 0, 0, w, h);
  }, 1000 / fps);
  return { track, stop() { clearInterval(timer); track.stop(); video.srcObject = null; } };
}
