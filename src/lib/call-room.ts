/** Regras puras da sala de chamada (grade de vídeos, escala dos botões, quem oferece a conexão). Testadas em tests/lib.test.ts. */
import { languageName } from "./languages";
import type { TranslationState } from "./call-state";

/** Pessoas na mesma chamada, contando com você. Malha WebRTC (P2P): acima disso o upload do celular não aguenta. */
export const MAX_CALL_PARTICIPANTS = 4;

/** Quem tem o id menor faz a oferta WebRTC: evita os dois ofertarem ao mesmo tempo. */
export function shouldOffer(myId: string, otherId: string): boolean {
  return myId < otherId;
}

/** Melhor grade para `count` vídeos 4:3 numa área width x height: células iguais, maior área de vídeo possível. */
export function bestGrid(count: number, width: number, height: number, aspect = 4 / 3): { cols: number; rows: number } {
  const n = Math.max(1, Math.floor(count));
  if (!(width > 0 && height > 0)) { const cols = Math.min(2, n); return { cols, rows: Math.ceil(n / cols) }; }
  let best = { cols: 1, rows: n };
  let bestArea = -1;
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols);
    const tw = Math.min(width / cols, (height / rows) * aspect);
    const area = tw * (tw / aspect);
    if (area > bestArea + 1e-6) { best = { cols, rows }; bestArea = area; }
  }
  return best;
}

/** Fator de escala da interface da chamada: botões e textos crescem com o vídeo e encolhem quando a sala enche. */
export function uiScale(tileWidth: number, tileHeight: number): number {
  const base = Math.min(tileWidth, tileHeight * 1.25);
  if (!Number.isFinite(base) || base <= 0) return 1;
  return Math.min(1.15, Math.max(0.6, base / 520));
}

/** Bitrate de vídeo por conexão: o upload se divide entre todos os que estão na sala. */
export function videoBitrateFor(remotePeers: number, max = 700_000): number {
  return Math.round(max / Math.max(1, remotePeers * 0.75 + 0.25));
}

/** audioLevel (0..1) do RTCRtpSynchronizationSource: acima disso a pessoa está falando. */
export function isSpeaking(level: number | undefined): boolean {
  return typeof level === "number" && level > 0.02;
}

/** Texto que deixa claro em que idioma a pessoa fala e o que você está ouvindo. */
export function languageLine(opts: { self: boolean; language: string; myLanguage: string; translation: TranslationState }): string {
  const lang = languageName(opts.language);
  if (opts.self) return `Você fala ${languageName(opts.myLanguage)}`;
  // A tradução fica sempre ligada: o idioma do perfil pode estar errado (o cadastro vem com Português marcado).
  // Mesmo idioma: você ouve a voz original; se a pessoa falar outra língua, a tradução entra sozinha.
  if (opts.translation === "translating") return opts.language === opts.myLanguage ? `Fala ${lang} · tradução ligada` : `Fala ${lang} · você ouve em ${languageName(opts.myLanguage)}`;
  if (opts.translation === "connecting") return `Fala ${lang} · preparando tradução…`;
  if (opts.translation === "unavailable") return `Fala ${lang} · tradução indisponível`;
  return `Fala ${lang}`;
}
