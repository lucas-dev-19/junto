/** Tudo o que anima a cada quadro: lava, chamas, fagulhas, telas e ícones. */
import { ALTURA, LARGURA, TRONO } from "./mapa";

type C = CanvasRenderingContext2D;

export function brilho(cor: [number, number, number], raio: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = c.height = raio * 2;
  const x = c.getContext("2d")!;
  const g = x.createRadialGradient(raio, raio, 0, raio, raio, raio);
  g.addColorStop(0, `rgba(${cor.join(",")},0.55)`);
  g.addColorStop(0.35, `rgba(${cor.join(",")},0.22)`);
  g.addColorStop(1, `rgba(${cor.join(",")},0)`);
  x.fillStyle = g; x.fillRect(0, 0, raio * 2, raio * 2);
  return c;
}

/** Ruído suave e barato (soma de senos) usado na lava e nas chamas. */
export const ondas = (x: number, y: number, t: number) =>
  Math.sin(x * 0.09 + t * 0.9) + Math.sin(y * 0.23 - t * 1.4 + x * 0.04) + Math.sin((x + y) * 0.05 + t * 0.6) * 0.8;

export const LAVA = { x: 344, y: 294, w: LARGURA - 344, h: ALTURA - 294 };

/** Desenha a lava num ImageData do tamanho do abismo: fluxo deformado, crosta escura com rachaduras incandescentes. */
export function pintarLava(img: ImageData, t: number, parado: boolean) {
  const { width: w, height: h, data } = img;
  const tt = parado ? 0 : t;
  for (let y = 0; y < h; y++) {
    const prof = y / h;
    for (let x = 0; x < w; x++) {
      const wx = x + Math.sin(y * 0.17 + tt * 0.45) * 7 + Math.sin(y * 0.05 - tt * 0.2) * 9;
      const wy = y + Math.sin(x * 0.06 - tt * 0.35) * 3;
      let v = 0.5 * Math.sin(wx * 0.09 + tt * 0.6) + 0.35 * Math.sin(wy * 0.33 + wx * 0.045 - tt * 0.9)
        + 0.25 * Math.sin((wx - wy * 1.6) * 0.17 + tt * 0.4) + 0.18 * Math.sin(wx * 0.29 + wy * 0.23 + tt * 1.3);
      v = (v + 1.28) / 2.56;
      // placas de crosta: ruído lento; a borda delas brilha
      const crosta = Math.sin(wx * 0.045 + Math.sin(wy * 0.21) * 1.6 + tt * 0.08) * Math.sin(wy * 0.14 + wx * 0.02 - tt * 0.05);
      let calor = Math.min(1, v * 0.85 + (y < 4 ? 0.3 - y * 0.06 : 0) + (1 - prof) * 0.05);
      if (crosta > 0.28) calor = crosta < 0.34 ? Math.max(calor, 0.82) : calor * 0.22;
      let r, g, b;
      if (calor > 0.8) { r = 255; g = 205 + (calor - 0.8) * 250; b = 110 + (calor - 0.8) * 500; }
      else if (calor > 0.58) { r = 255; g = 95 + (calor - 0.58) * 500; b = 12; }
      else if (calor > 0.38) { r = 190 + (calor - 0.38) * 320; g = 28 + (calor - 0.38) * 320; b = 2; }
      else { r = 40 + calor * 380; g = 6 + calor * 50; b = 4 + calor * 10; }
      const i = (y * w + x) * 4;
      data[i] = Math.min(255, r); data[i + 1] = Math.min(255, g); data[i + 2] = Math.min(255, b); data[i + 3] = 255;
    }
  }
}

const COR_CHAMA = ["#e6fff0", "#9dffc0", "#3dff7a", "#1fb563", "#0b6a34"];

/** Chama verde sobrenatural: colunas de pixels com altura que oscila. */
export function chama(c: C, x: number, y: number, tamanho: number, t: number, semente: number, parado: boolean) {
  const largura = tamanho + 1;
  const altura = 5 + tamanho * 4;
  for (let i = -largura; i <= largura; i++) {
    const ruido = parado ? 0.8 : 0.65 + 0.35 * Math.sin(t * 9 + semente * 3.1 + i * 1.7) * Math.sin(t * 5.3 + i);
    const h = Math.max(1, Math.round(altura * (1 - Math.abs(i) / (largura + 1)) * ruido));
    for (let k = 0; k < h; k++) {
      const f = k / h;
      c.fillStyle = COR_CHAMA[Math.min(4, Math.floor(f * 4 + Math.abs(i) * 0.6))];
      c.fillRect(x + i, y - k, 1, 1);
    }
  }
  if (!parado && Math.sin(t * 7 + semente) > 0.6) { c.fillStyle = COR_CHAMA[2]; c.fillRect(x + Math.round(Math.sin(t * 3 + semente) * 2), y - altura - 2, 1, 1); }
}

export type Fagulha = { x: number; y: number; vy: number; vx: number; vida: number };

export function atualizarFagulhas(f: Fagulha[], dt: number, aleatorio: () => number) {
  if (f.length < 70 && aleatorio() < 0.9) {
    f.push({ x: LAVA.x + aleatorio() * LAVA.w, y: LAVA.y + 6 + aleatorio() * 20, vy: -(10 + aleatorio() * 22), vx: (aleatorio() - 0.5) * 6, vida: 1 });
  }
  for (const p of f) { p.y += p.vy * dt; p.x += p.vx * dt + Math.sin(p.y * 0.1) * 0.15; p.vida -= dt * (0.35 + aleatorio() * 0.2); }
  for (let i = f.length - 1; i >= 0; i--) if (f[i].vida <= 0) f.splice(i, 1);
}

export function desenharFagulhas(c: C, f: Fagulha[]) {
  for (const p of f) {
    c.globalAlpha = Math.max(0, p.vida);
    c.fillStyle = p.vida > 0.6 ? "#ffd27a" : "#ff7a1a";
    c.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
  }
  c.globalAlpha = 1;
}

export type TelaEstado = "desligada" | "descanso" | "trabalho" | "erro" | "espera";

/** Tela de monitor CRT. Só mostra trabalho quando o funcionário da mesa está trabalhando de verdade. */
export function tela(c: C, r: { x: number; y: number; w: number; h: number }, estado: TelaEstado, t: number, semente: number) {
  const fundo = estado === "erro" ? "#3a1a06" : estado === "desligada" ? "#050907" : "#06240f";
  c.fillStyle = fundo; c.fillRect(r.x, r.y, r.w, r.h);
  if (estado === "trabalho") {
    const passo = Math.floor(t * 6 + semente);
    for (let l = 0; l < r.h; l++) {
      const comp = 2 + ((passo + l * 7 + semente) % (r.w - 2));
      c.fillStyle = l === r.h - 1 ? "#e6fff0" : "#3dff7a";
      c.fillRect(r.x + 1, r.y + l, Math.min(r.w - 2, comp), 1);
    }
  } else if (estado === "erro") {
    c.fillStyle = Math.sin(t * 6) > 0 ? "#ffb547" : "#ff7a1a";
    c.fillRect(r.x + Math.floor(r.w / 2), r.y + 1, 1, r.h - 3); c.fillRect(r.x + Math.floor(r.w / 2), r.y + r.h - 1, 1, 1);
  } else if (estado === "espera" || estado === "descanso") {
    c.fillStyle = "#1fb563"; c.fillRect(r.x + 1, r.y + 1, 3, 1);
    if (Math.sin(t * 3 + semente) > 0 || estado === "descanso") { c.fillStyle = "#3dff7a"; c.fillRect(r.x + 1, r.y + 3, 1, 1); }
  }
}

/** Ampulheta (aguardando) e alerta (erro) sobre a cabeça. */
export function icone(c: C, tipo: "aguardando" | "erro" | "reuniao", x: number, y: number, t: number) {
  const b = Math.round(Math.sin(t * 2.5) * 1);
  if (tipo === "aguardando") {
    c.fillStyle = "#c9a24a"; c.fillRect(x - 2, y - 6 + b, 5, 1); c.fillRect(x - 2, y + b, 5, 1);
    c.fillStyle = "#f0d98a"; c.fillRect(x - 1, y - 5 + b, 3, 1); c.fillRect(x, y - 4 + b, 1, 2); c.fillRect(x - 1, y - 1 + b, 3, 1);
  } else if (tipo === "erro") {
    c.globalAlpha = 0.6 + 0.4 * Math.sin(t * 6);
    c.fillStyle = "#ffb547";
    for (let i = 0; i < 4; i++) c.fillRect(x - i, y - 7 + i, i * 2 + 1, 1);
    for (let i = 0; i < 3; i++) c.fillRect(x - 2 + i, y - 3 + i, 5 - i * 2, 1);
    c.fillStyle = "#2a1200"; c.fillRect(x, y - 6, 1, 2); c.fillRect(x, y - 3, 1, 1);
    c.globalAlpha = 1;
  } else {
    if (Math.sin(t * 2) > 0.3) { c.fillStyle = "#7fd9a0"; c.fillRect(x - 2, y - 2, 1, 1); c.fillRect(x, y - 3, 1, 1); c.fillRect(x + 2, y - 2, 1, 1); }
  }
}

/** Escurece as bordas e espalha névoa: dá profundidade e foca no centro. */
export function pintarVinheta(c: C) {
  const g = c.createRadialGradient(LARGURA * 0.55, ALTURA * 0.45, ALTURA * 0.35, LARGURA * 0.55, ALTURA * 0.5, LARGURA * 0.75);
  g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,0.72)");
  c.fillStyle = g; c.fillRect(0, 0, LARGURA, ALTURA);
  const n = c.createLinearGradient(0, 120, 0, 230);
  n.addColorStop(0, "rgba(30,90,55,0)"); n.addColorStop(0.5, "rgba(30,90,55,0.07)"); n.addColorStop(1, "rgba(30,90,55,0)");
  c.fillStyle = n; c.fillRect(0, 0, LARGURA, ALTURA);
}

export const CENTRO_PORTAL = { x: TRONO.x, y: 62 };
