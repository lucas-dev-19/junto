"use client";
import { useEffect, useRef, useState } from "react";
import type { CenaProps, FuncionarioNaCena } from "./tipos";
import {
  ALTURA, caminhoEntre, destinos, distribuirMesas, enquadrar, LARGURA, LUGARES, lugarMaisProximo, MESAS, rota, vizinhoNaDirecao, type Ponto,
} from "./mapa";
import { CHAMAS, pintarCenario, rng, telaDaMesa } from "./pintura";
import { ALTURA_PERSONAGEM, sprite, type Pose } from "./personagens";
import { atualizarFagulhas, brilho, CENTRO_PORTAL, chama, desenharFagulhas, icone, LAVA, pintarLava, pintarVinheta, tela, type Fagulha, type TelaEstado } from "./efeitos";

type Ator = { x: number; y: number; caminho: Ponto[]; destino: Ponto; f: FuncionarioNaCena };
type Dono = { x: number; y: number; lugar: string; caminho: { nome: string; p: Ponto }[] };

const NOME_ESTADO: Record<string, string> = {
  ocioso: "ocioso", trabalhando: "trabalhando", aguardando: "aguardando", reuniao: "em reunião", erro: "com erro", audiencia: "aguardando audiência",
};

function resumo(funcs: FuncionarioNaCena[]): string {
  const cont = new Map<string, number>();
  for (const f of funcs) cont.set(f.estado, (cont.get(f.estado) ?? 0) + 1);
  const partes = [...cont.entries()].map(([e, n]) => `${n} ${NOME_ESTADO[e]}`);
  return `Reino do Junto: ${funcs.length} ${funcs.length === 1 ? "funcionário" : "funcionários"}${partes.length ? `; ${partes.join(", ")}` : ""}.`;
}

export default function CenaReino({ funcionarios, dono, foco = "geral", selecionado = null, onSelecionar, className }: CenaProps) {
  const caixa = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const rotulo = useRef<HTMLDivElement>(null);
  const [visao, setVisao] = useState({ escala: 1, x: 0, y: 0 });
  const [pairando, setPairando] = useState<string | null>(null);
  // A câmera só desliza quando o foco muda (troca de página); no carregamento e no redimensionamento ela pula direto.
  const [animarCamera, setAnimarCamera] = useState(false);
  const focoAnterior = useRef(foco);

  // Valores atuais lidos pelo laço de desenho (sem recriar o laço).
  const estado = useRef({ funcionarios, dono, selecionado, pairando, visao, onSelecionar });
  estado.current = { funcionarios, dono, selecionado, pairando, visao, onSelecionar };
  const atores = useRef(new Map<string, Ator>());
  const donoAtor = useRef<Dono>({ ...LUGARES.trono, lugar: "trono", caminho: [] });
  const redesenhar = useRef<() => void>(() => {});
  const movimentoReduzido = useRef(false);

  // Enquadramento "cover" com foco; recalcula quando o contêiner muda de tamanho.
  useEffect(() => {
    const el = caixa.current; if (!el) return;
    const medir = () => setVisao(enquadrar(el.clientWidth || 1, el.clientHeight || 1, foco));
    const trocouFoco = focoAnterior.current !== foco;
    focoAnterior.current = foco;
    setAnimarCamera(trocouFoco);
    medir();
    let primeira = true;
    const ro = new ResizeObserver(() => { if (!primeira) setAnimarCamera(false); primeira = false; medir(); }); ro.observe(el);
    return () => ro.disconnect();
  }, [foco]);

  // Estados vindos dos dados: define para onde cada funcionário vai.
  useEffect(() => {
    const alvo = destinos(funcionarios);
    const mapa = atores.current;
    for (const id of [...mapa.keys()]) if (!funcionarios.some((f) => f.id === id)) mapa.delete(id);
    for (const f of funcionarios) {
      const d = alvo.get(f.id)!;
      const a = mapa.get(f.id);
      if (!a || movimentoReduzido.current) mapa.set(f.id, { x: d.x, y: d.y, caminho: [], destino: d, f });
      else {
        if (a.destino.x !== d.x || a.destino.y !== d.y) { a.caminho = caminhoEntre({ x: a.x, y: a.y }, d); a.destino = d; }
        a.f = f;
      }
    }
    redesenhar.current();
  }, [funcionarios]);

  useEffect(() => { redesenhar.current(); }, [dono, selecionado, pairando, visao]);

  // Laço de desenho.
  useEffect(() => {
    const cv = canvas.current; if (!cv) return;
    const ctx = cv.getContext("2d"); if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    movimentoReduzido.current = mq.matches;

    const cenario = document.createElement("canvas"); cenario.width = LARGURA; cenario.height = ALTURA;
    pintarCenario(cenario.getContext("2d")!);
    const vinheta = document.createElement("canvas"); vinheta.width = LARGURA; vinheta.height = ALTURA;
    pintarVinheta(vinheta.getContext("2d")!);
    const lavaCanvas = document.createElement("canvas"); lavaCanvas.width = LAVA.w; lavaCanvas.height = LAVA.h;
    const lavaCtx = lavaCanvas.getContext("2d")!;
    const lavaImg = lavaCtx.createImageData(LAVA.w, LAVA.h);
    const luzVerde = brilho([61, 255, 122], 22), luzVerdeGrande = brilho([61, 255, 122], 70);
    const luzLaranja = brilho([255, 110, 20], 90), luzMonitor = brilho([61, 255, 122], 10), luzOuro = brilho([255, 210, 120], 12);
    const fagulhas: Fagulha[] = [];
    const aleatorio = rng(7);

    let ultimo = performance.now(), t = 0, quadro = 0, raf = 0, rodando = false, visivel = true, naTela = true;

    const andar = (pos: { x: number; y: number }, caminho: Ponto[], dt: number) => {
      let resta = dt;
      while (caminho.length && resta > 0) {
        const alvo = caminho[0];
        const naEscada = pos.x > 380 && pos.y < 284;
        const vel = naEscada ? 9 : 24;
        const dx = alvo.x - pos.x, dy = alvo.y - pos.y, d = Math.hypot(dx, dy);
        if (d <= vel * resta) { pos.x = alvo.x; pos.y = alvo.y; caminho.shift(); resta -= d / vel; }
        else { pos.x += (dx / d) * vel * resta; pos.y += (dy / d) * vel * resta; resta = 0; }
      }
    };

    const desenhar = (dt: number) => {
      const { funcionarios: funcs, dono: d, selecionado: sel, pairando: hov } = estado.current;
      const parado = movimentoReduzido.current;
      // lava (por baixo do cenário, aparece pelo recorte do abismo)
      pintarLava(lavaImg, t, parado);
      lavaCtx.putImageData(lavaImg, 0, 0);
      ctx.drawImage(lavaCanvas, LAVA.x, LAVA.y);
      ctx.drawImage(cenario, 0, 0);

      // telas: mostram o estado real de quem ocupa a mesa
      const mesas = distribuirMesas(funcs);
      const porMesa = new Map<number, FuncionarioNaCena>();
      for (const f of funcs) { const m = mesas.get(f.id); if (m !== undefined) porMesa.set(m, f); }
      MESAS.forEach((m, i) => {
        const f = porMesa.get(i);
        const a = f ? atores.current.get(f.id) : undefined;
        const naMesa = a && Math.hypot(a.x - (m.x + 6), a.y - m.y) < 3;
        const e: TelaEstado = !f ? "desligada" : !naMesa ? "descanso" : f.estado === "trabalhando" ? "trabalho" : f.estado === "erro" ? "erro" : f.estado === "aguardando" ? "espera" : "descanso";
        const r = telaDaMesa(m);
        tela(ctx, r, e, t, i * 13);
        if (e !== "desligada") { ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = e === "trabalho" ? 0.9 : 0.4; ctx.drawImage(e === "erro" ? luzOuro : luzMonitor, r.x + r.w / 2 - 10, r.y + r.h / 2 - 10); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over"; }
      });

      // atores, do fundo para a frente
      const lista: { y: number; desenhar: () => void }[] = [];
      for (const a of atores.current.values()) {
        if (!parado) andar(a, a.caminho, dt);
        const andando = a.caminho.length > 0;
        const f = a.f;
        const pose: Pose = f.estado === "audiencia" ? "carregando" : andando ? "andando" : f.estado === "trabalhando" ? "digitando" : "parado";
        lista.push({
          y: a.y, desenhar: () => {
            const subindo = andando && a.x > 380 && a.y < 284;
            const bob = subindo ? Math.round(Math.abs(Math.sin(t * 5))) : !andando && f.estado === "ocioso" ? (Math.sin(t * 1.3 + a.x) > 0.6 ? 1 : 0) : 0;
            const s = sprite(f.aparencia, f.cargo, pose, Math.floor(t * (andando ? 6 : 3)));
            const x = Math.round(a.x) - s.ax, y = Math.round(a.y) - s.ay + bob;
            if (f.id === sel || f.id === hov) {
              ctx.fillStyle = f.id === sel ? "#c9a24a" : "#7fd9a0";
              for (let i = -5; i <= 5; i++) { const h = Math.round(Math.sqrt(25 - i * i) * 0.4); ctx.fillRect(Math.round(a.x) + i, Math.round(a.y) - h + 1, 1, 1); ctx.fillRect(Math.round(a.x) + i, Math.round(a.y) + h + 1, 1, 1); }
            }
            ctx.drawImage(s.img, x, y);
            const topo = Math.round(a.y) - ALTURA_PERSONAGEM - 4;
            if (!andando && f.estado === "aguardando") icone(ctx, "aguardando", Math.round(a.x), topo, t);
            if (f.estado === "erro") icone(ctx, "erro", Math.round(a.x), topo, t);
            if (!andando && f.estado === "reuniao") icone(ctx, "reuniao", Math.round(a.x), topo, t);
          },
        });
      }
      // avatar do dono
      const dn = donoAtor.current;
      if (!parado) {
        let resta = dt;
        while (dn.caminho.length && resta > 0) {
          const alvo = dn.caminho[0];
          const vel = dn.y < 284 && dn.x > 380 && dn.lugar !== "trono" ? 14 : 30;
          const dx = alvo.p.x - dn.x, dy = alvo.p.y - dn.y, dist = Math.hypot(dx, dy);
          if (dist <= vel * resta) { dn.x = alvo.p.x; dn.y = alvo.p.y; dn.lugar = alvo.nome; dn.caminho.shift(); resta -= dist / vel; }
          else { dn.x += (dx / dist) * vel * resta; dn.y += (dy / dist) * vel * resta; resta = 0; }
        }
      }
      lista.push({
        y: dn.y, desenhar: () => {
          const sentado = dn.lugar === "trono" && dn.caminho.length === 0;
          const s = sprite(d.aparencia, "dono", sentado ? "sentado" : dn.caminho.length ? "andando" : "parado", Math.floor(t * 6));
          ctx.drawImage(s.img, Math.round(dn.x) - s.ax, Math.round(dn.y) - s.ay + (sentado ? 1 : 0));
        },
      });
      lista.sort((a, b) => a.y - b.y).forEach((i) => i.desenhar());

      // chamas e luzes
      CHAMAS.forEach((c, i) => chama(ctx, c.x, c.y, c.tamanho, t, i, parado));
      ctx.globalCompositeOperation = "lighter";
      CHAMAS.forEach((c, i) => {
        ctx.globalAlpha = (c.tamanho > 1 ? 0.75 : 0.5) * (parado ? 1 : 0.85 + 0.15 * Math.sin(t * 8 + i));
        const l = c.tamanho > 1 ? luzVerdeGrande : luzVerde;
        ctx.drawImage(l, c.x - l.width / 2, c.y - 4 - l.height / 2);
      });
      ctx.globalAlpha = parado ? 0.7 : 0.6 + 0.12 * Math.sin(t * 1.1);
      ctx.drawImage(luzVerdeGrande, CENTRO_PORTAL.x - 70, CENTRO_PORTAL.y - 70, 140, 140);
      ctx.globalAlpha = parado ? 0.8 : 0.7 + 0.15 * Math.sin(t * 3) * Math.sin(t * 1.7);
      ctx.drawImage(luzLaranja, 400, 260, 240, 200);
      ctx.drawImage(luzLaranja, 330, 290, 180, 120);
      ctx.globalAlpha = 1;
      if (!parado) atualizarFagulhas(fagulhas, dt, aleatorio);
      desenharFagulhas(ctx, fagulhas);
      ctx.globalCompositeOperation = "source-over";
      ctx.drawImage(vinheta, 0, 0);

      // rótulo com o nome (escolhido ou sob o mouse), em HTML para ficar nítido
      const alvoRotulo = sel ?? hov;
      const el = rotulo.current;
      if (el) {
        const a = alvoRotulo ? atores.current.get(alvoRotulo) : undefined;
        if (a) {
          const v = estado.current.visao;
          el.style.display = "block";
          el.style.transform = `translate(${v.x + a.x * v.escala}px, ${v.y + (a.y - ALTURA_PERSONAGEM - 9) * v.escala}px) translate(-50%, -100%)`;
          el.textContent = `${a.f.nome} · ${NOME_ESTADO[a.f.estado]}`;
        } else el.style.display = "none";
      }
    };

    const passo = (agora: number) => {
      raf = requestAnimationFrame(passo);
      const dt = Math.min(0.1, (agora - ultimo) / 1000);
      if (dt < 1 / 31) return; // 30 quadros por segundo bastam
      ultimo = agora; t += dt; quadro++;
      desenhar(dt);
    };
    const ligar = () => {
      const deve = !movimentoReduzido.current && visivel && naTela;
      if (deve && !rodando) { rodando = true; ultimo = performance.now(); raf = requestAnimationFrame(passo); }
      if (!deve && rodando) { rodando = false; cancelAnimationFrame(raf); }
    };
    redesenhar.current = () => { if (!rodando) desenhar(0); };
    const aoMudarVisibilidade = () => { visivel = document.visibilityState === "visible"; ligar(); };
    const aoMudarMovimento = () => { movimentoReduzido.current = mq.matches; ligar(); desenhar(0); };
    const io = new IntersectionObserver(([e]) => { naTela = e.isIntersecting; ligar(); });
    io.observe(cv);
    document.addEventListener("visibilitychange", aoMudarVisibilidade);
    mq.addEventListener("change", aoMudarMovimento);
    desenhar(0);
    ligar();
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      document.removeEventListener("visibilitychange", aoMudarVisibilidade);
      mq.removeEventListener("change", aoMudarMovimento);
      redesenhar.current = () => {};
    };
  }, []);

  // Coordenada lógica a partir do mouse.
  const logico = (e: { clientX: number; clientY: number }): Ponto | null => {
    const cv = canvas.current; if (!cv) return null;
    const r = cv.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * LARGURA, y: ((e.clientY - r.top) / r.height) * ALTURA };
  };
  const atorEm = (p: Ponto): string | null => {
    let melhor: string | null = null, dist = 12;
    for (const a of atores.current.values()) {
      const d = Math.hypot(a.x - p.x, a.y - 8 - p.y);
      if (d < dist) { dist = d; melhor = a.f.id; }
    }
    return melhor;
  };
  const moverDono = (para: string) => {
    const dn = donoAtor.current;
    const origem = dn.caminho.length ? dn.caminho[0].nome : dn.lugar;
    dn.caminho = rota(origem, para).slice(origem === dn.lugar ? 1 : 0).map((nome) => ({ nome, p: LUGARES[nome] }));
    if (movimentoReduzido.current) { const fim = LUGARES[para]; dn.x = fim.x; dn.y = fim.y; dn.lugar = para; dn.caminho = []; }
    redesenhar.current();
  };

  return (
    <div ref={caixa} className={className} style={{ overflow: "hidden", background: "#020403" }}>
      <canvas
        ref={canvas}
        width={LARGURA}
        height={ALTURA}
        tabIndex={0}
        role="img"
        aria-label={`${resumo(funcionarios)} Clique para escolher um funcionário; use as setas para andar com o seu avatar.`}
        style={{
          position: "absolute", left: 0, top: 0, width: LARGURA, height: ALTURA, imageRendering: "pixelated",
          transformOrigin: "0 0", transform: `translate(${visao.x}px, ${visao.y}px) scale(${visao.escala})`,
          transition: animarCamera ? "transform 0.7s ease" : "none", outline: "none", cursor: pairando ? "pointer" : "default",
        }}
        onPointerMove={(e) => { const p = logico(e); const id = p ? atorEm(p) : null; if (id !== pairando) setPairando(id); }}
        onPointerLeave={() => setPairando(null)}
        onClick={(e) => {
          const p = logico(e); if (!p) return;
          const id = atorEm(p);
          if (id) { onSelecionar?.(id); return; }
          onSelecionar?.(null);
          const lugar = lugarMaisProximo(p, 46);
          if (lugar) moverDono(lugar);
        }}
        onKeyDown={(e) => {
          const dir: Record<string, [number, number]> = { ArrowUp: [0, -1], w: [0, -1], W: [0, -1], ArrowDown: [0, 1], s: [0, 1], S: [0, 1], ArrowLeft: [-1, 0], a: [-1, 0], A: [-1, 0], ArrowRight: [1, 0], d: [1, 0], D: [1, 0] };
          const v = dir[e.key]; if (!v) return;
          e.preventDefault();
          const dn = donoAtor.current;
          const de = dn.caminho.length ? dn.caminho[dn.caminho.length - 1].nome : dn.lugar;
          const prox = vizinhoNaDirecao(de, v[0], v[1]);
          if (prox) { dn.caminho.push({ nome: prox, p: LUGARES[prox] }); if (movimentoReduzido.current) moverDono(prox); }
        }}
      />
      <div ref={rotulo} aria-hidden style={{
        position: "absolute", left: 0, top: 0, display: "none", pointerEvents: "none", whiteSpace: "nowrap",
        font: "600 13px Georgia, serif", color: "#f1e7cf", background: "rgba(3,8,5,0.85)", border: "1px solid #c9a24a88",
        borderRadius: 4, padding: "2px 7px", textShadow: "0 1px 0 #000",
      }} />
      <ul className="sr-only">
        {funcionarios.map((f) => (
          <li key={f.id}>
            <button type="button" onClick={() => onSelecionar?.(f.id)} aria-pressed={selecionado === f.id}>{f.nome}: {NOME_ESTADO[f.estado]}</button>
          </li>
        ))}
      </ul>
    </div>
  );
}
