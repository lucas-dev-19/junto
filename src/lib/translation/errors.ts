/**
 * Motivos de falha da tradução e as mensagens mostradas ao usuário.
 * Este arquivo é seguro para o navegador: não contém segredos nem detalhes técnicos.
 */
export type TranslationErrorReason =
  | "not_configured" // GEMINI_API_KEY (ou outra configuração do servidor) ausente
  | "invalid_key" // chave recusada pelo Google
  | "misconfigured" // modelo inexistente, projeto sem acesso ao nível gratuito, região não suportada
  | "rate_limited" // limite do nível gratuito do Gemini atingido
  | "throttled" // limite do próprio Junto (muitas requisições seguidas)
  | "daily_limit" // teto diário por pessoa do próprio Junto
  | "unavailable" // Gemini fora do ar ou sobrecarregado (5xx)
  | "network" // falha de comunicação com o Gemini
  | "empty_response" // resposta vazia ou inválida
  | "blocked"; // conteúdo recusado pelos filtros do provedor

export const TRANSLATION_ERROR_MESSAGE: Record<TranslationErrorReason, string> = {
  not_configured: "A tradução automática ainda não foi configurada neste servidor.",
  invalid_key: "O serviço de tradução está com um problema de configuração. Avise o administrador do Junto.",
  misconfigured: "O serviço de tradução está com um problema de configuração. Avise o administrador do Junto.",
  rate_limited: "O limite gratuito do serviço de tradução foi atingido. Tente de novo em alguns minutos.",
  throttled: "Muitas traduções em pouco tempo. Aguarde um minuto e tente de novo.",
  daily_limit: "Você chegou ao limite diário de traduções do Junto. Ele volta amanhã.",
  unavailable: "O serviço de tradução está temporariamente indisponível. Tente de novo em instantes.",
  network: "Não foi possível conectar ao serviço de tradução. Tente de novo em instantes.",
  empty_response: "O serviço de tradução não devolveu uma resposta válida. Tente de novo.",
  blocked: "Este conteúdo não pôde ser traduzido automaticamente.",
};

const REASONS = new Set(Object.keys(TRANSLATION_ERROR_MESSAGE));
export function isTranslationErrorReason(v: unknown): v is TranslationErrorReason {
  return typeof v === "string" && REASONS.has(v);
}
export function translationErrorMessage(reason: unknown): string {
  return isTranslationErrorReason(reason) ? TRANSLATION_ERROR_MESSAGE[reason] : TRANSLATION_ERROR_MESSAGE.unavailable;
}

/** Aviso na chamada enquanto a tradução de voz se reconecta sozinha (ela não desiste enquanto a chamada durar). */
export function reconnectingMessage(reason: unknown): string {
  if (reason === "rate_limited") return "O limite gratuito do tradutor foi atingido. O Junto tenta de novo sozinho.";
  if (reason === "throttled" || reason === "daily_limit") return "Muitas traduções em pouco tempo. O Junto tenta de novo sozinho.";
  if (reason === "invalid_key" || reason === "misconfigured" || reason === "not_configured") return "O tradutor está com um problema de configuração. O Junto continua tentando.";
  return "A tradução caiu. Reconectando sozinho…";
}
