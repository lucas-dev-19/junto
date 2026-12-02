/**
 * Personagens em pixel art, montados em camadas: corpo, cabeça, capuz/chifres e o acessório do cargo.
 * Cada combinação vira um pequeno canvas guardado em cache; o quadro só copia a imagem.
 */
import type { Aparencia, Cargo } from "./tipos";

export type Pose = "parado" | "andando" | "digitando" | "carregando" | "sentado";

/** Largura e altura do sprite; os pés ficam em (ANCORA_X, ANCORA_Y). */
const W = 22, H = 28, ANCORA_X = 11, ANCORA_Y = 26;

function clarear(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (s: number) => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * f + (f > 1 ? 18 * (f - 1) : 0))));
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}

type Grade = (string | null)[][];

function nova(): Grade { return Array.from({ length: H }, () => Array<string | null>(W).fill(null)); }
function p(g: Grade, x: number, y: number, cor: string) {
  const X = ANCORA_X + x, Y = ANCORA_Y + y;
  if (X >= 0 && X < W && Y >= 0 && Y < H) g[Y][X] = cor;
}
function linha(g: Grade, x1: number, x2: number, y: number, cor: string) { for (let x = x1; x <= x2; x++) p(g, x, y, cor); }

function montar(a: Aparencia, cargo: Cargo | "dono", pose: Pose, quadro: number): Grade {
  const g = nova();
  const alto = cargo === "orquestrador" || cargo === "dono" ? 2 : 0;
  const sentado = pose === "sentado";
  const roupa = a.roupa, sombra = clarear(a.roupa, 0.6), luz = clarear(a.roupa, 1.55);
  const pele = a.pele, peleSombra = clarear(a.pele, 0.75);
  const topoCorpo = -9 - alto + (sentado ? 3 : 0);

  // manto: alarga para baixo; contorno de luz à direita, sombra à esquerda
  for (let y = topoCorpo; y <= 0; y++) {
    const meia = 3 + Math.floor((y - topoCorpo) / 4);
    let x1 = -meia, x2 = meia;
    if (y >= -1 && pose === "andando") { if (quadro % 2) x1 += 1; else x2 -= 1; }
    linha(g, x1, x2, y, roupa);
    p(g, x1, y, sombra); p(g, x2, y, luz);
  }
  if (sentado) linha(g, -5, 5, -1, sombra);
  // faixa na cintura com a cor de detalhe
  linha(g, -4, 4, topoCorpo + 4, a.detalhe);
  if (cargo === "outro") for (let i = 0; i < 5; i++) p(g, -3 + i, topoCorpo + 1 + i, a.detalhe);
  if (cargo === "dono") { for (let y = topoCorpo + 1; y <= 0; y++) { p(g, -1, y, a.detalhe); } }

  // braços e mãos
  const maoY = topoCorpo + 5 + (pose === "digitando" ? (quadro % 2) : 0);
  const bracosErguidos = pose === "carregando";
  for (const s of [-1, 1]) {
    for (let y = topoCorpo + 1; y < maoY; y++) p(g, s * 4, y, sombra);
    if (!bracosErguidos) p(g, s * 4, maoY, pele);
  }

  // cabeça
  const topoCabeca = topoCorpo - 6;
  for (let y = topoCabeca; y < topoCorpo; y++) linha(g, -2, 2, y, pele);
  p(g, -2, topoCorpo - 1, peleSombra); p(g, 2, topoCorpo - 1, peleSombra);
  const olhoY = topoCabeca + 3;
  if (a.capuz) {
    for (let y = topoCabeca - 1; y < topoCorpo + 1; y++) linha(g, -3, 3, y, y === topoCabeca - 1 ? sombra : roupa);
    linha(g, -2, 2, topoCabeca - 2, sombra);
    for (let y = topoCabeca + 1; y < topoCorpo; y++) linha(g, -1, 1, y, "#040705");
    p(g, -1, olhoY, a.detalhe); p(g, 1, olhoY, a.detalhe);
    p(g, 3, topoCabeca + 1, luz);
  } else {
    linha(g, -2, 2, topoCabeca, cargo === "dono" ? "#1a120c" : sombra); // cabelo
    p(g, -1, olhoY, "#0a0d0b"); p(g, 1, olhoY, "#0a0d0b");
    p(g, 0, olhoY + 2, peleSombra);
  }
  if (a.chifres) { p(g, -3, topoCabeca, "#d8cfb8"); p(g, -4, topoCabeca - 1, "#d8cfb8"); p(g, -4, topoCabeca - 2, "#b8ae98"); p(g, 3, topoCabeca, "#d8cfb8"); p(g, 4, topoCabeca - 1, "#d8cfb8"); p(g, 4, topoCabeca - 2, "#b8ae98"); }
  if (cargo === "dono") {
    const cy = topoCabeca - (a.capuz ? 3 : 1);
    linha(g, -2, 2, cy, "#c9a24a"); p(g, -2, cy - 1, "#f0d98a"); p(g, 0, cy - 1, "#f0d98a"); p(g, 2, cy - 1, "#f0d98a"); p(g, 0, cy, "#3dff7a");
  }

  // acessório do cargo
  const peito = topoCorpo + 3;
  switch (cargo) {
    case "orquestrador":
    case "dono": {
      if (cargo === "dono") break;
      for (let y = topoCabeca - 4; y <= 0; y++) p(g, 6, y, "#5a3a1e");
      p(g, 5, topoCabeca - 6, "#3dff7a"); p(g, 6, topoCabeca - 6, "#e6fff0"); p(g, 7, topoCabeca - 6, "#3dff7a"); p(g, 6, topoCabeca - 7, "#3dff7a"); p(g, 6, topoCabeca - 5, "#1fb563");
      break;
    }
    case "desenvolvedor":
      linha(g, -2, 2, olhoY, a.capuz ? a.detalhe : a.detalhe);
      if (pose !== "carregando") { linha(g, -2, 1, peito + 1, a.detalhe); linha(g, -2, 1, peito + 2, "#e6fff0"); linha(g, -2, 1, peito + 3, a.detalhe); }
      break;
    case "pesquisador":
      if (pose !== "carregando") { linha(g, -3, 1, peito + 1, "#e8dcc0"); linha(g, -3, 1, peito + 2, "#c8bca0"); p(g, -1, peito + 1, "#6a5a40"); }
      p(g, 6, peito, "#5a4a30"); p(g, 6, peito + 1, "#ffd36a"); p(g, 6, peito + 2, "#ffe9a8"); p(g, 7, peito + 1, "#ffd36a");
      break;
    case "revisor":
      if (pose !== "carregando") for (let y = peito - 1; y <= peito + 3; y++) { p(g, -5, y, "#e8dcc0"); p(g, -6, y, "#c8bca0"); }
      p(g, 5, peito - 2, "#c9a24a"); p(g, 7, peito - 2, "#c9a24a"); p(g, 6, peito - 3, "#c9a24a"); p(g, 6, peito - 1, "#c9a24a"); p(g, 6, peito - 2, "#cfe8d8"); p(g, 7, peito, "#5a3a1e"); p(g, 8, peito + 1, "#5a3a1e");
      break;
    case "testador":
      p(g, -3, peito + 2, "#5fd6c8"); p(g, -3, peito + 3, "#9ff0e4"); p(g, 3, peito + 2, "#5fd6c8"); p(g, 3, peito + 3, "#9ff0e4");
      for (let y = peito - 1; y <= peito + 4; y++) p(g, 6, y, "#5a3a1e");
      linha(g, 5, 8, peito - 2, "#8a8f8c"); linha(g, 5, 8, peito - 3, "#b0b6b2");
      break;
    default: break;
  }

  // pilha de papéis da audiência, carregada à frente do peito
  if (pose === "carregando") {
    for (let y = peito - 3; y <= peito + 1; y++) linha(g, -3, 3, y, y % 2 ? "#e8dcc0" : "#cfc2a2");
    linha(g, -2, 2, peito - 4, "#f4ead2");
    p(g, -4, peito, pele); p(g, 4, peito, pele);
  }

  // contorno escuro para destacar do fundo
  const contorno = "#010201";
  const copia = g.map((l) => [...l]);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (copia[y][x]) continue;
    if ((copia[y - 1]?.[x]) || (copia[y + 1]?.[x]) || copia[y][x - 1] || copia[y][x + 1]) g[y][x] = contorno;
  }
  return g;
}

const cache = new Map<string, HTMLCanvasElement>();

export function sprite(a: Aparencia, cargo: Cargo | "dono", pose: Pose, quadro: number): { img: HTMLCanvasElement; ax: number; ay: number } {
  const q = pose === "andando" || pose === "digitando" ? quadro % 2 : 0;
  const chave = `${a.pele}${a.roupa}${a.detalhe}${a.capuz ? 1 : 0}${a.chifres ? 1 : 0}|${cargo}|${pose}|${q}`;
  let img = cache.get(chave);
  if (!img) {
    img = document.createElement("canvas");
    img.width = W; img.height = H;
    const c = img.getContext("2d")!;
    const g = montar(a, cargo, pose, q);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const cor = g[y][x]; if (cor) { c.fillStyle = cor; c.fillRect(x, y, 1, 1); } }
    if (cache.size > 400) cache.clear();
    cache.set(chave, img);
  }
  return { img, ax: ANCORA_X, ay: ANCORA_Y };
}

/** Altura aproximada do personagem acima dos pés (para ícones e rótulos). */
export const ALTURA_PERSONAGEM = 18;
