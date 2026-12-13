import type { MetadataRoute } from "next";
import { SITE_DESCRICAO, SITE_NOME } from "@/lib/site";

/** App instalável (tela inicial do celular e do computador). Ícones gerados em src/app/icones/[nome]/route.tsx. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: SITE_NOME,
    short_name: SITE_NOME,
    description: SITE_DESCRICAO,
    lang: "pt-BR",
    dir: "ltr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#F4F7F5",
    theme_color: "#0E7A55",
    categories: ["social", "communication"],
    icons: [
      { src: "/icones/192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icones/512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icones/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
