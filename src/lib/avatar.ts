/** Avatar: cores e foto de perfil. Funções puras, exceto prepararFoto (usa o navegador). Testadas em tests/lib.test.ts. */

/** Cores que a pessoa pode escolher no perfil, com o nome lido em voz alta. Todas aceitam texto branco (contraste AA). */
export const CORES_AVATAR_NOMEADAS = [
  { cor: "#0E7A55", nome: "verde-esmeralda" },
  { cor: "#1E4A3A", nome: "verde-pinho" },
  { cor: "#5C6661", nome: "grafite" },
  { cor: "#232826", nome: "carvão" },
  { cor: "#8B2E2E", nome: "vinho" },
] as const;
export const CORES_AVATAR: string[] = CORES_AVATAR_NOMEADAS.map((c) => c.cor);

/** Cor de avatar de quem ainda não escolheu uma: esmeralda. */
export const COR_AVATAR_PADRAO = "#0E7A55";

/** Nome da cor para o leitor de tela ("Cor verde-esmeralda"). */
export function nomeDaCor(cor: string): string {
  return CORES_AVATAR_NOMEADAS.find((c) => c.cor === cor)?.nome ?? "personalizada";
}

/** Cores de paletas antigas ainda gravadas no banco viram a cor equivalente da paleta atual. */
const COR_ANTIGA: Record<string, string> = {
  // roxo, coral, amarelo, verde-água, azul (primeira versão; o padrão do banco é #8263DC)
  "#8263DC": "#0E7A55", "#FF866C": "#8B2E2E", "#F5BC64": "#5C6661", "#4FB39A": "#1E4A3A", "#4A90D9": "#232826",
  // primeira versão sálvia e marinho
  "#1F3A5F": "#0E7A55", "#2F5D8A": "#232826", "#4A6B4F": "#1E4A3A", "#3D6B62": "#1E4A3A", "#56677F": "#5C6661",
  // segunda versão sálvia e marinho (até 06/12/2026)
  "#2B4A6F": "#0E7A55", "#3F6E9E": "#232826", "#4E7454": "#1E4A3A", "#6F9A75": "#8B2E2E", "#5D6B80": "#5C6661",
  // anil e coral (até 13/12/2026): anil, azul, verde-água, coral, ameixa
  "#5B4FE0": "#0E7A55", "#3B82C4": "#232826", "#2F9E8F": "#1E4A3A", "#E0674A": "#8B2E2E", "#8E4FB8": "#5C6661",
};
/** Só cor #RRGGBB vai para o style: qualquer outro texto (ex.: url(...) rastreando quem vê) vira a cor padrão. */
export function corDoAvatar(color: string | null | undefined): string {
  if (!color || !/^#[0-9A-Fa-f]{6}$/.test(color)) return COR_AVATAR_PADRAO;
  return COR_ANTIGA[color.toUpperCase()] ?? color;
}

/** Fotos ficam no bucket público "avatars", na pasta de cada pessoa: <id>/<nome>.jpg. */
export const BUCKET_FOTOS = "avatars";
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const CAMINHO = new RegExp(`^${UUID}/[a-z0-9]{1,40}\\.jpg$`);

/** Mesma regra da constraint do banco (supabase/migrations/0010.sql). */
export function caminhoFotoValido(path: string | null | undefined): path is string {
  return typeof path === "string" && CAMINHO.test(path);
}

/** Nome novo a cada envio: a URL muda e nenhum navegador mostra a foto antiga do cache. */
export function novoCaminhoFoto(userId: string, agora = Date.now()): string {
  return `${userId}/${agora.toString(36)}.jpg`;
}

/** URL pública da foto. Caminho inválido vira null e o avatar mostra a inicial. */
export function urlDaFoto(path: string | null | undefined, base = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""): string | null {
  if (!caminhoFotoValido(path) || !base) return null;
  return `${base.replace(/\/$/, "")}/storage/v1/object/public/${BUCKET_FOTOS}/${path}`;
}

/** Lado da foto gravada, em pixels: nítida até no avatar grande (64 px em tela retina) e leve (~20 KB). */
export const LADO_FOTO = 256;
export const TIPOS_FOTO = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/heic", "image/heif"];
/** Limite do arquivo escolhido (antes de reduzir). Fotos de celular passam com folga. */
export const MAX_FOTO_ORIGINAL = 15 * 1024 * 1024;

/** Recorte quadrado central: devolve a área da imagem de origem a desenhar. */
export function recorteQuadrado(largura: number, altura: number) {
  const lado = Math.min(largura, altura);
  return { sx: Math.round((largura - lado) / 2), sy: Math.round((altura - lado) / 2), lado };
}

/** Mensagem simples para foto recusada antes do envio; null quando o arquivo serve. */
export function problemaDaFoto(file: { type: string; size: number }): string | null {
  if (file.type && !file.type.startsWith("image/")) return "Escolha um arquivo de imagem.";
  if (file.size > MAX_FOTO_ORIGINAL) return "Essa imagem é grande demais. Escolha uma de até 15 MB.";
  return null;
}

/** Reduz a foto para um JPEG quadrado de LADO_FOTO px. Roda no navegador. */
export async function prepararFoto(file: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const { sx, sy, lado } = recorteQuadrado(bmp.width, bmp.height);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = LADO_FOTO;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas");
    ctx.fillStyle = "#FFFFFF"; // PNG transparente não vira fundo preto no JPEG
    ctx.fillRect(0, 0, LADO_FOTO, LADO_FOTO);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bmp, sx, sy, lado, lado, 0, 0, LADO_FOTO, LADO_FOTO);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("jpeg"))), "image/jpeg", 0.85));
  } finally {
    bmp.close();
  }
}
