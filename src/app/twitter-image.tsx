import { imagemDeCompartilhamento } from "./opengraph-image";
import { IMAGEM_COMPARTILHAR } from "@/lib/site";

/** Mesma imagem de compartilhamento para o X (Twitter). */
export const alt = IMAGEM_COMPARTILHAR.alt;
export const size = { width: IMAGEM_COMPARTILHAR.width, height: IMAGEM_COMPARTILHAR.height };
export const contentType = "image/png";

export default function Image() {
  return imagemDeCompartilhamento();
}
