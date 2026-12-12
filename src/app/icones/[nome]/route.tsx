import { ImageResponse } from "next/og";

/**
 * Ícones do app instalado e das notificações, gerados no build a partir do mesmo desenho de src/app/icon.svg.
 * - 192.png e 512.png: ícone com cantos arredondados (purpose "any");
 * - maskable-512.png: fundo inteiro e desenho dentro da área segura (o celular recorta em círculo ou gota);
 * - selo.png: só a silhueta branca, para a barra de status do Android (ele usa só a transparência).
 */
const BALAO_A = "M4 8a6 6 0 0 1 6-6h16a6 6 0 0 1 6 6v12a6 6 0 0 1-6 6H16l-7 6v-6a6 6 0 0 1-5-6z";
const BALAO_B = "M44 28a6 6 0 0 0-6-6H22a6 6 0 0 0-6 6v12a6 6 0 0 0 6 6h10l7 6v-6a6 6 0 0 0 5-6z";

const ICONES = {
  "192.png": { tamanho: 192, cantos: 11, escala: 0.8 },
  "512.png": { tamanho: 512, cantos: 11, escala: 0.8 },
  "maskable-512.png": { tamanho: 512, cantos: 0, escala: 0.6 },
  "selo.png": { tamanho: 96, cantos: -1, escala: 0.9 },
} as const;
type Nome = keyof typeof ICONES;

export const dynamic = "force-static";
export const dynamicParams = false;
export function generateStaticParams() {
  return Object.keys(ICONES).map((nome) => ({ nome }));
}

export async function GET(_req: Request, { params }: { params: Promise<{ nome: string }> }) {
  const { nome } = await params;
  const icone = ICONES[nome as Nome];
  if (!icone) return new Response("Não encontrado", { status: 404 });
  const { tamanho, cantos, escala } = icone;
  const deslocamento = (48 - 48 * escala) / 2;
  const selo = cantos < 0;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex" }}>
      <svg width={tamanho} height={tamanho} viewBox="0 0 48 48">
        <defs><clipPath id="a"><path d={BALAO_A} /></clipPath></defs>
        {!selo && <rect width="48" height="48" rx={cantos} fill="#5B4FE0" />}
        <g transform={`translate(${deslocamento} ${deslocamento}) scale(${escala})`}>
          <path d={BALAO_A} fill="#FFFFFF" />
          <path d={BALAO_B} fill={selo ? "#FFFFFF" : "#FF8A65"} transform="translate(0 -4)" />
          {!selo && <g clipPath="url(#a)"><path d={BALAO_B} fill="#C4502E" transform="translate(0 -4)" /></g>}
        </g>
      </svg>
      </div>
    ),
    { width: tamanho, height: tamanho, headers: { "Cache-Control": "public, max-age=86400" } },
  );
}
