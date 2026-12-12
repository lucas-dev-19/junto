export const LANGUAGES = [
  { code: "pt", name: "Português", native: "Português" },
  { code: "es", name: "Espanhol", native: "Español" },
  { code: "en", name: "Inglês", native: "English" },
  { code: "fr", name: "Francês", native: "Français" },
  { code: "de", name: "Alemão", native: "Deutsch" },
  { code: "it", name: "Italiano", native: "Italiano" },
  { code: "ja", name: "Japonês", native: "日本語" },
] as const;

export type LanguageCode = (typeof LANGUAGES)[number]["code"];
export const LANGUAGE_CODES = LANGUAGES.map((l) => l.code) as unknown as [LanguageCode, ...LanguageCode[]];

export function isLanguage(v: unknown): v is LanguageCode {
  return typeof v === "string" && LANGUAGES.some((l) => l.code === v);
}
export function languageName(code: string): string {
  return LANGUAGES.find((l) => l.code === code)?.name ?? code;
}
/** Idioma de destino = idioma principal do destinatário. */
export function targetLanguagesFor(senderId: string, members: { user_id: string; primary_language: string }[]): string[] {
  return [...new Set(members.filter((m) => m.user_id !== senderId).map((m) => m.primary_language))];
}

/** Código de voz (BCP 47) para ler em voz alta no idioma da mensagem. */
const VOZ: Record<string, string> = { pt: "pt-BR", es: "es-ES", en: "en-US", fr: "fr-FR", de: "de-DE", it: "it-IT", ja: "ja-JP" };
export function vozDoIdioma(code: string): string {
  return VOZ[code] ?? code;
}
