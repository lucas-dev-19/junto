import { ImageResponse } from "next/og";
import { IMAGEM_COMPARTILHAR } from "@/lib/site";

/** Imagem de compartilhamento (WhatsApp, redes sociais, Google): 1200×630, gerada no build, nas cores da marca. */
export const alt = IMAGEM_COMPARTILHAR.alt;
export const size = { width: IMAGEM_COMPARTILHAR.width, height: IMAGEM_COMPARTILHAR.height };
export const contentType = "image/png";

const BALAO_A = "M4 8a6 6 0 0 1 6-6h16a6 6 0 0 1 6 6v12a6 6 0 0 1-6 6H16l-7 6v-6a6 6 0 0 1-5-6z";
const BALAO_B = "M44 28a6 6 0 0 0-6-6H22a6 6 0 0 0-6 6v12a6 6 0 0 0 6 6h10l7 6v-6a6 6 0 0 0 5-6z";

export function imagemDeCompartilhamento() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "72px 80px", background: "linear-gradient(135deg, #16142B 0%, #2A2470 60%, #5B4FE0 100%)", color: "#FFFFFF", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <svg width="88" height="88" viewBox="0 0 48 48">
            <path d={BALAO_A} fill="#FFFFFF" />
            <path d={BALAO_B} fill="#FF8A65" transform="translate(0 -4)" />
          </svg>
          <div style={{ fontSize: 64, fontWeight: 800, letterSpacing: -2 }}>junto</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ fontSize: 68, fontWeight: 800, lineHeight: 1.08, letterSpacing: -2 }}>Conexões sem fronteiras.</div>
          <div style={{ fontSize: 68, fontWeight: 800, lineHeight: 1.08, letterSpacing: -2, color: "#FF9A7A" }}>Conversas sem barreiras.</div>
          <div style={{ fontSize: 32, color: "#D9D6FF", marginTop: 8 }}>Mensagens e chamadas traduzidas por IA. Cada um no seu idioma.</div>
        </div>
        <div style={{ display: "flex", gap: 14, fontSize: 26, color: "#FFFFFF" }}>
          {["Português", "Español", "English", "Français", "Deutsch", "Italiano"].map((l) => (
            <div key={l} style={{ display: "flex", padding: "8px 20px", borderRadius: 999, background: "rgba(255,255,255,0.14)" }}>{l}</div>
          ))}
        </div>
      </div>
    ),
    size,
  );
}

export default function Image() {
  return imagemDeCompartilhamento();
}
