/**
 * Fotos e emojis no chat. Fotos ficam no bucket PRIVADO "fotos-chat", na pasta de quem enviou (<id>/<nome>.jpg);
 * só quem está na conversa consegue abrir (migration 0012). Funções puras testadas em tests/lib.test.ts,
 * exceto reduzirFotoChat (usa o navegador).
 */
export const BUCKET_FOTOS_CHAT = "fotos-chat";

/** Maior lado da foto enviada: nítida na tela do celular e leve (~150–300 KB). */
export const LADO_MAX_FOTO_CHAT = 1600;

/** Caminho novo e imprevisível a cada envio (o nome não diz nada sobre a foto). */
export function novoCaminhoFotoChat(userId: string, aleatorio = crypto.randomUUID()): string {
  return `${userId}/${aleatorio.replace(/-/g, "").slice(0, 24)}.jpg`;
}

/** Tamanho final mantendo a proporção, sem passar de `max` no maior lado (nunca aumenta). */
export function tamanhoReduzido(largura: number, altura: number, max = LADO_MAX_FOTO_CHAT): { w: number; h: number } {
  const escala = Math.min(1, max / Math.max(largura, altura));
  return { w: Math.max(1, Math.round(largura * escala)), h: Math.max(1, Math.round(altura * escala)) };
}

/** Reduz a foto para JPEG (corrige a rotação do celular). Roda no navegador. */
export async function reduzirFotoChat(file: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const { w, h } = tamanhoReduzido(bmp.width, bmp.height);
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas");
    ctx.fillStyle = "#FFFFFF"; // PNG transparente não vira fundo preto no JPEG
    ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bmp, 0, 0, w, h);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("jpeg"))), "image/jpeg", 0.82));
  } finally {
    bmp.close();
  }
}

/** Emojis do botão 😊, em grupos. No celular, o teclado também tem os emojis do sistema. */
export const EMOJIS: { nome: string; lista: string[] }[] = [
  { nome: "Carinhas", lista: ["😀", "😂", "🤣", "😊", "😍", "🥰", "😘", "😉", "😎", "🤩", "🥳", "😅", "🙂", "🤔", "😴", "😢", "😭", "😡", "😱", "🤗", "🙄", "😬", "🤭", "😇"] },
  { nome: "Gestos", lista: ["👍", "👎", "👏", "🙌", "🙏", "👋", "🤝", "💪", "✌️", "🤞", "👌", "🫶"] },
  { nome: "Corações", lista: ["❤️", "🧡", "💛", "💚", "💙", "💜", "🖤", "🤍", "💕", "💔"] },
  { nome: "Outros", lista: ["🎉", "🔥", "✨", "⭐", "🌎", "☕", "🍕", "🎂", "⚽", "🎵", "📷", "✅"] },
];

/** Põe o emoji onde o cursor está (ou no fim) e devolve o texto novo e a posição do cursor. */
export function inserirNoCursor(texto: string, emoji: string, inicio?: number | null, fim?: number | null): { texto: string; cursor: number } {
  const a = inicio ?? texto.length, b = fim ?? a;
  return { texto: texto.slice(0, a) + emoji + texto.slice(b), cursor: a + emoji.length };
}
