/**
 * Pinta, uma única vez, tudo o que não se mexe na cena: céu, torres, Sala do Trono, escritório, salão,
 * escadaria, correntes. O abismo de lava fica recortado (transparente) para a lava animada aparecer por baixo.
 */
import { ALTURA, ESCADA_BASE, escada, FILEIRAS, LARGURA, MESAS, PATAMARES, PLATAFORMA_Y, TRONO, CONSELHO } from "./mapa";

type C = CanvasRenderingContext2D;

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const COR = {
  vazio: "#020403", ceu1: "#030806", ceu2: "#07150d",
  pedraLonge: "#07110b", pedraMeio: "#0b1710", pedra: "#101d15", pedraClara: "#1a2b20", pedraLuz: "#27402f",
  junta: "#040805", contorno: "#010201",
  verdeEscuro: "#0b3a20", esmeralda: "#1fb563", verde: "#3dff7a", verdeClaro: "#9dffc0", nucleo: "#e6fff0",
  ouro: "#c9a24a", ouroClaro: "#f0d98a", madeira: "#2a1a10", madeiraClara: "#4a2f1a",
  ferro: "#1c2420", ferroLuz: "#3a4a42", papel: "#e8dcc0", osso: "#d8cfb8",
  basalto: "#120a07", basaltoLuz: "#3a1a0c",
};

function ret(c: C, x: number, y: number, w: number, h: number, cor: string) {
  c.fillStyle = cor; c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/** Parede de tijolos com variação de tom (alvenaria gótica). */
function parede(c: C, x: number, y: number, w: number, h: number, base: string, r: () => number, alturaTijolo = 4) {
  ret(c, x, y, w, h, base);
  for (let yy = y; yy < y + h; yy += alturaTijolo) {
    let xx = x - ((yy / alturaTijolo) % 2) * 4;
    while (xx < x + w) {
      const tw = 6 + Math.floor(r() * 6);
      const v = r();
      if (v < 0.35) { c.globalAlpha = 0.25 + r() * 0.2; ret(c, Math.max(x, xx), yy, Math.min(tw - 1, x + w - Math.max(x, xx)), alturaTijolo - 1, v < 0.12 ? COR.pedraLuz : COR.pedraClara); c.globalAlpha = 1; }
      ret(c, Math.max(x, xx + tw - 1), yy, 1, alturaTijolo, COR.junta);
      xx += tw;
    }
    ret(c, x, yy + alturaTijolo - 1, w, 1, COR.junta);
  }
}

/** Arco ogival preenchido (meia-largura por linha calculada por dois arcos). */
function ogiva(c: C, cx: number, topo: number, largura: number, altura: number, cor: string | CanvasGradient) {
  c.fillStyle = cor;
  const r = largura;
  for (let y = 0; y < altura; y++) {
    const yy = y;
    const meia = yy < r ? Math.max(0, Math.sqrt(Math.max(0, r * r - (r - yy) * (r - yy))) - r / 2) : largura / 2;
    const m = Math.min(largura / 2, meia);
    c.fillRect(Math.round(cx - m), Math.round(topo + y), Math.max(1, Math.round(m * 2)), 1);
  }
}

function janelaGotica(c: C, cx: number, topo: number, w: number, h: number, acesa: number) {
  ogiva(c, cx, topo - 1, w + 2, h + 1, COR.contorno);
  const g = c.createLinearGradient(0, topo, 0, topo + h);
  g.addColorStop(0, `rgba(157,255,192,${0.55 * acesa})`);
  g.addColorStop(0.5, `rgba(61,255,122,${0.45 * acesa})`);
  g.addColorStop(1, `rgba(11,58,32,${0.7 * acesa})`);
  ogiva(c, cx, topo, w, h, g);
  ret(c, cx, topo + 2, 1, h - 2, COR.contorno);
  if (h > 10) ret(c, cx - w / 2, topo + Math.round(h * 0.55), w, 1, COR.contorno);
}

/** Torre gótica com telhado pontudo e janelas. */
function torre(c: C, x: number, base: number, w: number, h: number, cor: string, r: () => number, janelas: number) {
  ret(c, x, base - h, w, h, cor);
  const telhado = Math.round(w * (1.2 + r() * 1.4));
  for (let i = 0; i < telhado; i++) {
    const m = (w / 2) * (1 - i / telhado);
    ret(c, x + w / 2 - m, base - h - i, Math.max(1, m * 2), 1, cor);
  }
  ret(c, x + w / 2, base - h - telhado - 3, 1, 3, cor);
  for (let i = 0; i < janelas; i++) {
    const jy = base - h + 6 + i * 14;
    if (jy > base - 8) break;
    if (r() < 0.65) janelaGotica(c, x + w / 2, jy, Math.max(2, Math.round(w * 0.3)), 7, 0.35 + r() * 0.65);
  }
  // pináculos laterais
  if (w > 12) for (const px of [x, x + w - 2]) { ret(c, px, base - h - 6, 2, 6, cor); ret(c, px + 0.5, base - h - 9, 1, 3, cor); }
}

/** Corrente em catenária, elo por elo. */
export function corrente(c: C, x1: number, y1: number, x2: number, y2: number, flecha: number) {
  const n = Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 2.2);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = x1 + (x2 - x1) * t;
    const y = y1 + (y2 - y1) * t + Math.sin(t * Math.PI) * flecha;
    if (i % 2 === 0) { ret(c, x - 1, y, 3, 2, COR.contorno); ret(c, x, y, 1, 1, COR.ferroLuz); }
    else { ret(c, x, y - 1, 2, 3, COR.contorno); ret(c, x, y, 1, 1, COR.ferro); }
  }
}

function estandarte(c: C, x: number, y: number, w: number, h: number) {
  ret(c, x - 2, y - 2, w + 4, 2, COR.ouro);
  ret(c, x - 3, y - 3, 1, 4, COR.ferroLuz); ret(c, x + w + 2, y - 3, 1, 4, COR.ferroLuz);
  for (let i = 0; i < h; i++) {
    const corte = i > h - 8 ? Math.abs(w / 2 - 0) * ((i - (h - 8)) / 8) : 0;
    const left = x + (i > h - 8 ? corte * 0.0 : 0);
    const ondula = Math.round(Math.sin(i / 7) * 0.6);
    for (let xx = 0; xx < w; xx++) {
      const meio = Math.abs(xx - w / 2);
      if (i > h - 8 && meio < (i - (h - 8)) * (w / 16)) continue;
      const borda = xx === 0 || xx === w - 1;
      c.fillStyle = borda ? COR.ouro : xx < 2 ? "#06170d" : "#0c2b18";
      c.fillRect(left + xx + ondula, y + i, 1, 1);
    }
  }
  // brasão: coroa e tridente
  const cx = x + Math.floor(w / 2);
  ret(c, cx - 3, y + 6, 7, 1, COR.ouro); ret(c, cx - 3, y + 4, 1, 2, COR.ouro); ret(c, cx, y + 3, 1, 3, COR.ouro); ret(c, cx + 3, y + 4, 1, 2, COR.ouro);
  ret(c, cx, y + 9, 1, 14, COR.esmeralda);
  ret(c, cx - 3, y + 10, 1, 5, COR.esmeralda); ret(c, cx + 3, y + 10, 1, 5, COR.esmeralda); ret(c, cx - 3, y + 15, 7, 1, COR.esmeralda);
}

/** Estátua encapuzada gigante segurando uma lança. */
function estatua(c: C, cx: number, base: number, h: number, espelho: boolean) {
  const s = espelho ? -1 : 1;
  for (let i = 0; i < h; i++) {
    const t = i / h;
    let meia = t < 0.16 ? 4 + t * 25 : 8 + t * 9;
    if (t < 0.06) meia = 3 + t * 30;
    const y = base - h + i;
    ret(c, cx - meia - 1, y, meia * 2 + 2, 1, COR.contorno);
    ret(c, cx - meia, y, meia * 2, 1, COR.pedraMeio);
    ret(c, cx - meia, y, 2, 1, "#16261c");
    // luz verde do portal num dos lados
    c.globalAlpha = 0.55; ret(c, cx + s * (meia - 2) - (s < 0 ? 0 : 0), y, 2, 1, COR.esmeralda); c.globalAlpha = 1;
  }
  // rosto oculto
  ret(c, cx - 3, base - h + 6, 6, 5, "#010302");
  ret(c, cx - 2, base - h + 8, 1, 1, "#2a8a50"); ret(c, cx + 1, base - h + 8, 1, 1, "#2a8a50");
  // lança
  const lx = cx + s * 12;
  ret(c, lx, base - h - 14, 1, h + 10, COR.ferroLuz);
  for (let i = 0; i < 6; i++) ret(c, lx - Math.floor(i / 2), base - h - 14 - 6 + i, 1 + Math.floor(i / 2) * 2, 1, COR.ferroLuz);
  // pedestal
  ret(c, cx - 14, base, 28, 6, COR.pedra); ret(c, cx - 14, base, 28, 1, COR.pedraLuz); ret(c, cx - 15, base + 6, 30, 2, COR.contorno);
}

function trono(c: C) {
  const { x, y } = TRONO;
  // encosto alto com pontas
  for (let i = 0; i < 34; i++) {
    const meia = i < 6 ? 2 + i : 8;
    ret(c, x - meia - 1, y - 36 + i, meia * 2 + 2, 1, COR.contorno);
    ret(c, x - meia, y - 36 + i, meia * 2, 1, "#08100b");
  }
  for (const dx of [-8, 8]) { ret(c, x + dx - 1, y - 40, 2, 10, "#08100b"); ret(c, x + dx, y - 43, 1, 3, COR.ouro); }
  ret(c, x - 1, y - 44, 2, 8, "#08100b");
  // coroa dourada no topo
  ret(c, x - 4, y - 47, 9, 2, COR.ouro); ret(c, x - 4, y - 50, 1, 3, COR.ouroClaro); ret(c, x, y - 51, 1, 4, COR.ouroClaro); ret(c, x + 4, y - 50, 1, 3, COR.ouroClaro);
  ret(c, x, y - 46, 1, 1, COR.verde);
  // detalhes verdes no encosto
  ret(c, x - 5, y - 26, 10, 1, COR.verdeEscuro); ret(c, x, y - 30, 1, 14, COR.esmeralda);
  // braços e assento
  ret(c, x - 12, y - 10, 24, 3, "#0a140e"); ret(c, x - 12, y - 10, 24, 1, COR.pedraLuz);
  ret(c, x - 13, y - 12, 4, 12, "#0a140e"); ret(c, x + 9, y - 12, 4, 12, "#0a140e");
  ret(c, x - 13, y - 12, 4, 1, COR.ouro); ret(c, x + 9, y - 12, 4, 1, COR.ouro);
  ret(c, x - 10, y - 2, 20, 4, "#07100a");
}

/** Escadaria da Audiência: degraus irregulares, patamares, trechos quebrados, guarda-corpos e pilares no abismo. */
function escadaria(c: C, r: () => number) {
  // pilares de sustentação que mergulham no abismo
  for (const t of [0.08, 0.3, 0.52, 0.74]) {
    const e = escada(t);
    const w = 12 + Math.round(r() * 6);
    for (let y = Math.round(e.y + 2); y < ALTURA; y++) {
      const afina = Math.max(0, (y - e.y) / 90);
      const meia = w / 2 - afina * 2;
      ret(c, e.x - meia - 1, y, meia * 2 + 2, 1, COR.contorno);
      ret(c, e.x - meia, y, meia * 2, 1, COR.pedraMeio);
      ret(c, e.x + meia - 3, y, 2, 1, "#3a1a0c"); // reflexo quente da lava
    }
    // arco entre pilares
    ret(c, e.x - 10, e.y + 3, 20, 3, COR.pedra);
  }
  // degraus, de baixo para cima
  const yBase = ESCADA_BASE.y, yTopo = PLATAFORMA_Y + 2;
  let degrau = 0;
  for (let y = yBase; y >= yTopo; y--) {
    const t = (yBase - y) / (yBase - yTopo);
    const e = escada(t);
    const patamar = PATAMARES.some((p) => Math.abs(t - p) < 0.025);
    const larguraExtra = patamar ? 6 : 0;
    let esq = Math.round(e.x - e.meia - larguraExtra), dir = Math.round(e.x + e.meia + larguraExtra);
    // trechos quebrados nas bordas
    const quebra = r();
    if (quebra < 0.08) esq += 3 + Math.floor(r() * 4);
    if (quebra > 0.93) dir -= 3 + Math.floor(r() * 4);
    const espelho = (yBase - y) % 4;
    const cor = espelho === 0 ? COR.pedraLuz : espelho === 1 ? "#1e3225" : espelho === 2 ? COR.pedra : "#0c1610";
    ret(c, esq - 1, y, dir - esq + 2, 1, COR.contorno);
    ret(c, esq, y, dir - esq, 1, patamar ? "#1a2b20" : cor);
    if (espelho === 0) {
      degrau++;
      // lascas e rachaduras
      if (r() < 0.5) ret(c, esq + Math.floor(r() * (dir - esq)), y, 1 + Math.floor(r() * 3), 1, COR.junta);
      // leve brilho verde vindo do trono nos degraus de cima
      if (t > 0.7) { c.globalAlpha = (t - 0.7) * 1.2; ret(c, esq + 2, y, dir - esq - 4, 1, COR.verdeEscuro); c.globalAlpha = 1; }
    }
  }
  // guarda-corpos: postes nas duas bordas
  for (let t = 0.02; t < 0.98; t += 0.055) {
    const e = escada(t);
    for (const lado of [-1, 1]) {
      const x = Math.round(e.x + lado * (e.meia + 1));
      if (r() < 0.12) continue; // poste caído
      ret(c, x, Math.round(e.y) - 6, 2, 6, COR.contorno);
      ret(c, x, Math.round(e.y) - 6, 1, 5, COR.ferroLuz);
    }
  }
  // corrimão: correntes entre os postes
  for (const lado of [-1, 1]) {
    let ant: { x: number; y: number } | null = null;
    for (let t = 0.02; t < 0.98; t += 0.11) {
      const e = escada(t);
      const p = { x: e.x + lado * (e.meia + 1), y: e.y - 5 };
      if (ant) corrente(c, ant.x, ant.y, p.x, p.y, 2);
      ant = p;
    }
  }
}

function plataformaDoTrono(c: C) {
  const y = PLATAFORMA_Y;
  ret(c, 374, y, 100, 6, COR.pedra); ret(c, 374, y, 100, 1, COR.pedraLuz); ret(c, 373, y + 6, 102, 2, COR.contorno);
  for (let x = 376; x < 472; x += 8) ret(c, x, y + 1, 1, 5, COR.junta);
  // borda dourada
  ret(c, 374, y - 1, 100, 1, "#5a4a20");
}

function salaoDeTrabalho(c: C, r: () => number) {
  // parede do fundo com arcadas
  parede(c, 0, 146, 380, 64, "#0a150e", r, 5);
  for (let x = 20; x < 370; x += 46) {
    ogiva(c, x + 16, 154, 26, 46, "#040906");
    janelaGotica(c, x + 16, 160, 10, 22, 0.5 + r() * 0.4);
  }
  // pilares com braseiros
  for (const px of [56, 176, 300]) {
    ret(c, px - 4, 140, 8, 150, COR.pedraMeio);
    ret(c, px - 4, 140, 1, 150, COR.pedraLuz);
    ret(c, px - 6, 138, 12, 4, COR.pedra); ret(c, px - 6, 138, 12, 1, COR.pedraLuz);
    ret(c, px - 5, 134, 10, 4, COR.ferro); // braseiro
  }
  // terraços
  for (const [i, fy] of FILEIRAS.entries()) {
    const topo = fy - 10;
    ret(c, 0, topo, 384, 26, i === 0 ? "#0c1810" : i === 1 ? "#0e1b12" : "#101e15");
    ret(c, 0, topo, 384, 1, COR.pedraLuz);
    for (let x = 0; x < 384; x += 7 + Math.floor(r() * 5)) ret(c, x, topo + 1 + Math.floor(r() * 18), 1, 1, COR.junta);
    ret(c, 0, fy + 15, 384, 1, COR.contorno);
  }
  // estantes da Biblioteca (esquerda, fundo)
  for (let x = 4; x < 80; x += 18) estante(c, x, 168, 16, 40, r);
  // mesas
  for (const m of MESAS) mesa(c, m.x, m.y, r);
  // mesa do conselho
  const { x, y } = CONSELHO;
  for (let i = -6; i <= 6; i++) { const meia = Math.round(Math.sqrt(36 - i * i) * 3.2); ret(c, x - meia, y - 5 + i * 0.6, meia * 2, 1, i < -3 ? COR.madeiraClara : COR.madeira); }
  ret(c, x - 1, y - 12, 2, 5, COR.ferro);
}

function estante(c: C, x: number, y: number, w: number, h: number, r: () => number) {
  ret(c, x, y, w, h, COR.madeira); ret(c, x, y, w, 1, COR.madeiraClara);
  for (let yy = y + 2; yy < y + h - 2; yy += 7) {
    ret(c, x + 1, yy + 5, w - 2, 1, COR.madeiraClara);
    for (let xx = x + 1; xx < x + w - 1; xx += 2) {
      const tons = ["#3a1e12", "#1d3a24", "#4a3a1a", "#232a20", "#5a2a16", "#1a2f3a"];
      ret(c, xx, yy + (r() < 0.3 ? 1 : 0), 1 + (r() < 0.3 ? 1 : 0), 5 - (r() < 0.3 ? 1 : 0), tons[Math.floor(r() * tons.length)]);
    }
  }
}

function mesa(c: C, x: number, y: number, r: () => number) {
  // tampo e pés
  ret(c, x, y - 7, 26, 2, COR.madeiraClara); ret(c, x, y - 5, 26, 1, COR.madeira);
  ret(c, x + 1, y - 4, 2, 5, COR.madeira); ret(c, x + 23, y - 4, 2, 5, COR.madeira);
  // papéis espalhados
  if (r() < 0.7) ret(c, x + 3 + Math.floor(r() * 6), y - 8, 3, 1, COR.papel);
  // monitor CRT (a tela é desenhada em tempo real)
  ret(c, x + 13, y - 18, 12, 11, COR.contorno);
  ret(c, x + 14, y - 17, 10, 9, "#1b2420");
  ret(c, x + 17, y - 7, 4, 1, "#1b2420");
}

/** Retângulo da tela do monitor de uma mesa. */
export const telaDaMesa = (m: { x: number; y: number }) => ({ x: m.x + 15, y: m.y - 16, w: 8, h: 6 });

function escritorio(c: C, r: () => number) {
  // estrutura de ferro e vidro em ogivas: Meu Escritório
  const x = 120, topo = 60, w = 136, base = 138;
  estante(c, 84, 84, 18, 54, r); estante(c, 102, 84, 18, 54, r);
  ret(c, x - 2, topo + 20, w + 4, base - topo - 20, COR.contorno);
  for (let i = 0; i < 4; i++) {
    const cx = x + 17 + i * 34;
    ogiva(c, cx, topo + (i === 1 || i === 2 ? 0 : 8), 32, base - topo - (i === 1 || i === 2 ? 0 : 8), COR.contorno);
    const g = c.createLinearGradient(0, topo, 0, base);
    g.addColorStop(0, "rgba(160,255,200,0.55)"); g.addColorStop(0.45, "rgba(61,255,122,0.35)"); g.addColorStop(1, "rgba(10,60,32,0.7)");
    ogiva(c, cx, topo + 2 + (i === 1 || i === 2 ? 0 : 8), 28, base - topo - 4 - (i === 1 || i === 2 ? 0 : 8), g);
    // caixilhos
    for (let yy = topo + 14; yy < base - 2; yy += 9) ret(c, cx - 13, yy, 26, 1, COR.contorno);
    ret(c, cx - 5, topo + 10, 1, base - topo - 12, COR.contorno); ret(c, cx + 5, topo + 10, 1, base - topo - 12, COR.contorno);
  }
  // silhuetas de estantes e da mesa do dono atrás do vidro
  for (let xx = x + 6; xx < x + w - 6; xx += 12) ret(c, xx, base - 26, 8, 24, "rgba(4,20,10,0.75)");
  ret(c, x + 52, base - 12, 32, 4, "rgba(2,10,5,0.9)");
  // sacada com guarda-corpo
  ret(c, x - 8, base, w + 16, 5, COR.pedra); ret(c, x - 8, base, w + 16, 1, COR.pedraLuz); ret(c, x - 8, base + 5, w + 16, 2, COR.contorno);
  for (let xx = x - 6; xx < x + w + 8; xx += 5) ret(c, xx, base - 6, 1, 6, COR.ferroLuz);
  ret(c, x - 8, base - 7, w + 16, 1, COR.ferroLuz);
  // escada em caracol até o salão
  for (let y = base + 6; y < 206; y += 3) { const o = Math.round(Math.sin(y / 6) * 4); ret(c, 262 + o, y, 9, 2, y % 6 === 0 ? COR.pedraLuz : COR.pedra); ret(c, 261 + o, y + 2, 11, 1, COR.contorno); }
  ret(c, 265, base + 4, 2, 66, COR.ferro);
}

function salaDoTrono(c: C, r: () => number) {
  // massa da fortaleza atrás do trono
  parede(c, 330, 0, 190, PLATAFORMA_Y + 1, "#0b160f", r, 5);
  // contrafortes
  for (const bx of [334, 500]) { ret(c, bx, 0, 16, PLATAFORMA_Y, COR.pedraMeio); ret(c, bx, 0, 1, PLATAFORMA_Y, COR.pedraLuz); }
  // portal ogival brilhante
  ogiva(c, TRONO.x, 22, 80, 80, COR.contorno);
  const g = c.createRadialGradient(TRONO.x, 64, 4, TRONO.x, 64, 52);
  g.addColorStop(0, COR.nucleo); g.addColorStop(0.25, COR.verdeClaro); g.addColorStop(0.6, COR.verde); g.addColorStop(1, COR.verdeEscuro);
  ogiva(c, TRONO.x, 26, 72, 76, g);
  // rendilhado do vitral
  c.globalAlpha = 0.85;
  for (let i = -3; i <= 3; i++) ret(c, TRONO.x + i * 9, 40, 1, 62, "#0c3a22");
  for (let y = 50; y < 100; y += 12) ret(c, TRONO.x - 34, y, 68, 1, "#0c3a22");
  c.beginPath(); c.strokeStyle = "#0c3a22"; c.lineWidth = 1;
  c.arc(TRONO.x + 0.5, 46.5, 11, 0, Math.PI * 2); c.stroke();
  c.arc(TRONO.x + 0.5, 46.5, 5, 0, Math.PI * 2); c.stroke();
  c.globalAlpha = 1;
  // moldura do portal
  ogiva(c, TRONO.x, 18, 88, 6, "#1a2b20");
  estatua(c, 356, 96, 70, false);
  estatua(c, 490, 96, 70, true);
}

function fundoDistante(c: C, r: () => number) {
  const g = c.createLinearGradient(0, 0, 0, ALTURA);
  g.addColorStop(0, COR.ceu1); g.addColorStop(0.55, COR.ceu2); g.addColorStop(1, "#050a07");
  c.fillStyle = g; c.fillRect(0, 0, LARGURA, ALTURA);
  // brilho atrás do trono
  const h = c.createRadialGradient(TRONO.x, 70, 10, TRONO.x, 70, 260);
  h.addColorStop(0, "rgba(40,160,90,0.35)"); h.addColorStop(1, "rgba(0,0,0,0)");
  c.fillStyle = h; c.fillRect(0, 0, LARGURA, ALTURA);
  // três camadas de torres, da mais distante para a mais próxima
  const camadas: [string, number, number, number][] = [["#06100b", 230, 70, 160], ["#081309", 220, 50, 120], ["#0a170f", 210, 30, 95]];
  for (const [cor, base, n, maxH] of camadas) {
    for (let i = 0; i < n; i++) {
      const w = 6 + Math.floor(r() * 18);
      const x = Math.floor(r() * (LARGURA + 20)) - 10;
      torre(c, x, base, w, 30 + Math.floor(r() * maxH), cor, r, 4);
    }
    // névoa entre as camadas
    c.fillStyle = "rgba(20,60,38,0.10)"; c.fillRect(0, 0, LARGURA, base);
  }
  // chamas verdes altas e finas pelas torres (luz sobrenatural)
  for (let i = 0; i < 46; i++) {
    const x = Math.floor(r() * LARGURA), base = 40 + Math.floor(r() * 170), alt = 6 + Math.floor(r() * 18);
    if (x > 360 && x < 486 && base < 110) continue; // não cobre o portal
    const lg = c.createLinearGradient(0, base - alt, 0, base);
    lg.addColorStop(0, "rgba(61,255,122,0)"); lg.addColorStop(0.6, "rgba(61,255,122,0.35)"); lg.addColorStop(1, "rgba(157,255,192,0.7)");
    c.fillStyle = lg; c.fillRect(x, base - alt, 1 + (r() < 0.3 ? 1 : 0), alt);
    c.fillStyle = "rgba(31,181,99,0.12)"; c.fillRect(x - 2, base - alt / 2, 5, alt / 2);
  }
  // torres monumentais nas laterais
  torre(c, 6, 150, 30, 140, COR.pedraMeio, r, 7);
  torre(c, 540, 260, 40, 230, COR.pedraMeio, r, 12);
  torre(c, 590, 300, 30, 250, "#0c1a11", r, 12);
}

function primeiroPlano(c: C, r: () => number) {
  // chão de pedra embaixo à esquerda (onde fica a Tesouraria)
  ret(c, 0, 290, 350, 70, "#0a120d");
  for (let i = 0; i < 260; i++) { c.globalAlpha = 0.25 + r() * 0.3; ret(c, Math.floor(r() * 340), 292 + Math.floor(r() * 68), 2 + Math.floor(r() * 6), 1, r() < 0.5 ? COR.pedraClara : COR.junta); }
  c.globalAlpha = 1;
  for (const [x, y] of [[40, 318], [150, 340], [250, 312]]) { ret(c, x, y, 14, 4, COR.pedraMeio); ret(c, x + 2, y - 3, 9, 3, COR.pedra); ret(c, x + 2, y - 3, 9, 1, COR.pedraLuz); }
  ret(c, 0, 290, 350, 1, COR.pedraLuz);
  for (let y = 293; y < ALTURA; y += 6) for (let x = (y / 6) % 2 ? 0 : 8; x < 350; x += 16) { ret(c, x, y, 15, 1, COR.junta); ret(c, x + 15, y - 5, 1, 6, COR.junta); }
  // borda do precipício, quebrada, iluminada pela lava
  for (let y = 290; y < ALTURA; y++) {
    const bx = 340 + Math.round(Math.sin(y / 5) * 3 + r() * 4);
    ret(c, bx, y, 12, 1, COR.basalto); ret(c, bx + 10, y, 2, 1, COR.basaltoLuz);
  }
  // ponte do salão até a base da escadaria
  ret(c, 340, 284, ESCADA_BASE.x - 340, 6, COR.pedra); ret(c, 340, 284, ESCADA_BASE.x - 340, 1, COR.pedraLuz);
  ret(c, 340, 290, ESCADA_BASE.x - 340, 2, COR.contorno);
  for (let x = 350; x < ESCADA_BASE.x - 4; x += 22) { ogiva(c, x + 8, 292, 14, 30, COR.contorno); ret(c, x, 292, 4, 68, COR.pedraMeio); ret(c, x + 3, 292, 1, 68, COR.basaltoLuz); }
  // rochas na borda direita do abismo
  for (let i = 0; i < 18; i++) {
    const x = 360 + Math.floor(r() * 280), y = 330 + Math.floor(r() * 30), w = 6 + Math.floor(r() * 18);
    ret(c, x, y, w, ALTURA - y, COR.basalto); ret(c, x, y, w, 1, COR.basaltoLuz);
  }
}

/** Contorno do abismo de lava (embaixo da escadaria). */
export function abismo(c: C) {
  c.beginPath();
  c.moveTo(346, ALTURA); c.lineTo(348, 300); c.lineTo(390, 296); c.lineTo(440, 300); c.lineTo(520, 296); c.lineTo(600, 302); c.lineTo(LARGURA, 298); c.lineTo(LARGURA, ALTURA);
  c.closePath();
}

/** Pinta o cenário fixo inteiro num canvas fora da tela. */
export function pintarCenario(destino: CanvasRenderingContext2D) {
  const r = rng(20261130);
  const c = destino;
  c.imageSmoothingEnabled = false;
  fundoDistante(c, r);
  corrente(c, 0, 20, 300, 40, 26);
  corrente(c, 520, 36, LARGURA, 8, 14);
  corrente(c, 250, 4, 330, 30, 8);
  salaDoTrono(c, r);
  estandarte(c, 140, 36, 20, 56);
  estandarte(c, 548, 40, 20, 60);
  escritorio(c, r);
  salaoDeTrabalho(c, r);
  corrente(c, 0, 120, 120, 104, 14);
  corrente(c, 270, 96, 372, 120, 18);
  // recorta o abismo: a lava animada aparece por baixo
  c.save(); c.globalCompositeOperation = "destination-out"; abismo(c); c.fill(); c.restore();
  primeiroPlano(c, r);
  plataformaDoTrono(c);
  trono(c);
  escadaria(c, r);
  corrente(c, 500, 160, LARGURA, 128, 22);
  corrente(c, 372, 130, 410, 220, 10);
}

/** Pontos com chamas verdes (braseiros, postes, torres). Laranja só na lava. */
export const CHAMAS: { x: number; y: number; tamanho: number }[] = [
  { x: 56, y: 133, tamanho: 2 }, { x: 176, y: 133, tamanho: 2 }, { x: 300, y: 133, tamanho: 2 },
  { x: 378, y: PLATAFORMA_Y - 1, tamanho: 2 }, { x: 470, y: PLATAFORMA_Y - 1, tamanho: 2 },
  { x: 340, y: 282, tamanho: 1 }, { x: 330, y: 238, tamanho: 1 },
  { x: 21, y: 8, tamanho: 1 }, { x: 560, y: 30, tamanho: 1 }, { x: 605, y: 50, tamanho: 1 },
  { x: 118, y: 132, tamanho: 1 }, { x: 260, y: 132, tamanho: 1 },
  ...PATAMARES.flatMap((t) => { const e = escada(t); return [{ x: Math.round(e.x - e.meia - 7), y: Math.round(e.y) - 7, tamanho: 1 }, { x: Math.round(e.x + e.meia + 7), y: Math.round(e.y) - 7, tamanho: 1 }]; }),
];
