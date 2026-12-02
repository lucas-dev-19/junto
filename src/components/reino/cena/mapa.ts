/**
 * Geometria da cena (coordenadas lógicas 640×360). Funções puras: dá para testar sem navegador.
 */
import type { Cargo, EstadoFuncionario, Foco } from "./tipos";

export const LARGURA = 640;
export const ALTURA = 360;

export type Ponto = { x: number; y: number };

/** Trono (centro do assento) e plataforma do topo. */
export const TRONO: Ponto = { x: 422, y: 97 };
export const PLATAFORMA_Y = 101;

/** Escadaria: da base (junto ao salão, sobre o abismo) até a plataforma do trono. */
export const ESCADA_BASE: Ponto = { x: 472, y: 288 };
export const ESCADA_TOPO: Ponto = { x: 428, y: PLATAFORMA_Y + 2 };
export const PATAMARES = [0.34, 0.67];

/** Ponto e meia-largura da escadaria na fração t (0 = base, 1 = topo). Leve curva em S. */
export function escada(t: number): { x: number; y: number; meia: number } {
  const u = Math.min(1, Math.max(0, t));
  const x = ESCADA_BASE.x + (ESCADA_TOPO.x - ESCADA_BASE.x) * u + Math.sin(u * Math.PI * 2) * 9;
  const y = ESCADA_BASE.y + (ESCADA_TOPO.y - ESCADA_BASE.y) * u;
  const meia = 30 - 12 * u;
  return { x, y, meia };
}

/** Lugares de espera da audiência: o primeiro fica no último patamar, diante do trono. */
export function lugarNaFila(i: number): Ponto {
  const t = Math.max(0.2, 0.88 - i * 0.07);
  const p = escada(t);
  return { x: Math.round(p.x + (i % 2 === 0 ? -5 : 5)), y: Math.round(p.y) };
}

/** Andares (terraços) do salão de trabalho. */
export const FILEIRAS = [214, 240, 266];

/** Mesas: x é a borda esquerda, y é o chão do terraço. */
export const MESAS: { x: number; y: number; preferida: Cargo | null }[] = [
  { x: 296, y: 214, preferida: "orquestrador" },
  { x: 92, y: 214, preferida: "pesquisador" },
  { x: 96, y: 266, preferida: "desenvolvedor" },
  { x: 180, y: 240, preferida: "revisor" },
  { x: 240, y: 266, preferida: "testador" },
  { x: 144, y: 266, preferida: "desenvolvedor" },
  { x: 140, y: 214, preferida: "pesquisador" },
  { x: 228, y: 240, preferida: "revisor" },
  { x: 288, y: 266, preferida: "testador" },
  { x: 132, y: 240, preferida: null },
  { x: 188, y: 214, preferida: null },
  { x: 236, y: 214, preferida: null },
  { x: 84, y: 240, preferida: null },
  { x: 192, y: 266, preferida: null },
];

/** Onde o personagem fica em pé na mesa (à esquerda do monitor). */
export const lugarNaMesa = (m: { x: number; y: number }): Ponto => ({ x: m.x + 6, y: m.y });

/** Mesa redonda do conselho (reuniões). */
export const CONSELHO: Ponto = { x: 330, y: 246 };
export function lugarNoConselho(i: number): Ponto {
  const a = -Math.PI / 2 + i * ((Math.PI * 2) / 6) + Math.PI / 6;
  return { x: Math.round(CONSELHO.x + Math.cos(a) * 17), y: Math.round(CONSELHO.y + Math.sin(a) * 6) };
}

/** Distribui as mesas de forma estável: cada funcionário prefere a mesa do seu cargo. */
export function distribuirMesas(funcs: { id: string; cargo: Cargo }[]): Map<string, number> {
  const livres = new Set(MESAS.map((_, i) => i));
  const res = new Map<string, number>();
  for (const passo of ["preferida", "qualquer"] as const) {
    for (const f of funcs) {
      if (res.has(f.id)) continue;
      const i = [...livres].find((k) => (passo === "preferida" ? MESAS[k].preferida === f.cargo : true));
      if (i !== undefined) { res.set(f.id, i); livres.delete(i); }
    }
  }
  return res;
}

/** Para onde cada funcionário deve ir, de acordo com o estado real. */
export function destinos(funcs: { id: string; cargo: Cargo; estado: EstadoFuncionario }[]): Map<string, Ponto> {
  const mesas = distribuirMesas(funcs);
  const res = new Map<string, Ponto>();
  let fila = 0, conselho = 0;
  for (const f of funcs) {
    if (f.estado === "audiencia") res.set(f.id, lugarNaFila(fila++));
    else if (f.estado === "reuniao") res.set(f.id, lugarNoConselho(conselho++));
    else {
      const m = mesas.get(f.id);
      res.set(f.id, m === undefined ? { x: 60 + (fila++ % 8) * 12, y: 288 } : lugarNaMesa(MESAS[m]));
    }
  }
  return res;
}

/** Caminho a pé entre dois pontos do Reino (passa pela ponte e pela escadaria quando precisa). */
export function caminhoEntre(de: Ponto, para: Ponto): Ponto[] {
  const naEscada = (p: Ponto) => p.y < 280 && p.x > 380;
  if (naEscada(de) === naEscada(para)) {
    if (naEscada(para)) return trechoDaEscada(de, para);
    return [para];
  }
  const ponte: Ponto = { x: 400, y: 288 };
  const base: Ponto = { x: Math.round(ESCADA_BASE.x), y: ESCADA_BASE.y - 1 };
  if (naEscada(para)) return [{ x: de.x, y: 286 }, ponte, base, ...trechoDaEscada(base, para)];
  return [...trechoDaEscada(de, base), ponte, { x: para.x, y: 286 }, para];
}

function tDaEscada(p: Ponto): number {
  return Math.min(1, Math.max(0, (ESCADA_BASE.y - p.y) / (ESCADA_BASE.y - ESCADA_TOPO.y)));
}

function trechoDaEscada(de: Ponto, para: Ponto): Ponto[] {
  const a = tDaEscada(de), b = tDaEscada(para);
  const pts: Ponto[] = [];
  const passos = Math.max(1, Math.ceil(Math.abs(b - a) * 14));
  for (let i = 1; i <= passos; i++) {
    const t = a + ((b - a) * i) / passos;
    const e = escada(t);
    pts.push(i === passos ? para : { x: e.x + (para.x - escada(b).x), y: e.y });
  }
  return pts;
}

// ---------------------------------------------------------------- avatar do dono: grafo de lugares caminháveis
export const LUGARES: Record<string, Ponto> = {
  trono: TRONO,
  topo: { x: 432, y: PLATAFORMA_Y + 1 },
  escada3: escadaPonto(0.75),
  escada2: escadaPonto(0.5),
  escada1: escadaPonto(0.25),
  base: { x: ESCADA_BASE.x, y: ESCADA_BASE.y - 1 },
  ponte: { x: 400, y: 288 },
  salaoLeste: { x: 340, y: 278 },
  salaoCentro: { x: 220, y: 278 },
  salaoOeste: { x: 110, y: 278 },
  salaoFundo: { x: 262, y: 216 },
  escadaEscritorioBaixo: { x: 266, y: 200 },
  escadaEscritorioAlto: { x: 266, y: 142 },
  escritorio: { x: 196, y: 140 },
  escritorioOeste: { x: 140, y: 140 },
};

function escadaPonto(t: number): Ponto {
  const e = escada(t);
  return { x: Math.round(e.x), y: Math.round(e.y) };
}

export const LIGACOES: [string, string][] = [
  ["trono", "topo"], ["topo", "escada3"], ["escada3", "escada2"], ["escada2", "escada1"], ["escada1", "base"],
  ["base", "ponte"], ["ponte", "salaoLeste"], ["salaoLeste", "salaoCentro"], ["salaoCentro", "salaoOeste"],
  ["salaoCentro", "salaoFundo"], ["salaoLeste", "salaoFundo"], ["salaoFundo", "escadaEscritorioBaixo"],
  ["escadaEscritorioBaixo", "escadaEscritorioAlto"], ["escadaEscritorioAlto", "escritorio"], ["escritorio", "escritorioOeste"],
];

export function vizinhos(lugar: string): string[] {
  return LIGACOES.flatMap(([a, b]) => (a === lugar ? [b] : b === lugar ? [a] : []));
}

export function lugarMaisProximo(p: Ponto, raio = Infinity): string | null {
  let melhor: string | null = null, dist = raio;
  for (const [nome, q] of Object.entries(LUGARES)) {
    const d = Math.hypot(q.x - p.x, q.y - p.y);
    if (d < dist) { dist = d; melhor = nome; }
  }
  return melhor;
}

/** Busca em largura no grafo de lugares. */
export function rota(de: string, para: string): string[] {
  if (de === para) return [de];
  const anterior = new Map<string, string>([[de, de]]);
  const fila = [de];
  while (fila.length) {
    const atual = fila.shift()!;
    for (const v of vizinhos(atual)) {
      if (anterior.has(v)) continue;
      anterior.set(v, atual);
      if (v === para) {
        const r = [v];
        let c = v;
        while (c !== de) { c = anterior.get(c)!; r.unshift(c); }
        return r;
      }
      fila.push(v);
    }
  }
  return [de];
}

/** Vizinho que melhor corresponde a uma direção do teclado. */
export function vizinhoNaDirecao(lugar: string, dx: number, dy: number): string | null {
  const o = LUGARES[lugar];
  let melhor: string | null = null, pontuacao = 0.3;
  for (const v of vizinhos(lugar)) {
    const p = LUGARES[v];
    const vx = p.x - o.x, vy = p.y - o.y, n = Math.hypot(vx, vy) || 1;
    const s = (vx * dx + vy * dy) / n;
    if (s > pontuacao) { pontuacao = s; melhor = v; }
  }
  return melhor;
}

// ---------------------------------------------------------------- câmera ("cover" com foco)
export const FOCOS: Record<Foco, { x: number; y: number; zoom: number }> = {
  geral: { x: 320, y: 180, zoom: 1 },
  escritorio: { x: 190, y: 112, zoom: 1.35 },
  trono: { x: 425, y: 112, zoom: 1.35 },
  salao: { x: 215, y: 236, zoom: 1.25 },
};

/** Escala e deslocamento para cobrir o contêiner sem distorcer, centrando no foco. */
export function enquadrar(larguraTela: number, alturaTela: number, foco: Foco): { escala: number; x: number; y: number } {
  const f = FOCOS[foco];
  const escala = Math.max(larguraTela / LARGURA, alturaTela / ALTURA) * f.zoom;
  const limitar = (v: number, min: number) => Math.min(0, Math.max(min, v));
  return {
    escala,
    x: limitar(larguraTela / 2 - f.x * escala, larguraTela - LARGURA * escala),
    y: limitar(alturaTela / 2 - f.y * escala, alturaTela - ALTURA * escala),
  };
}
