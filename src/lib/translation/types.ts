import type { TranslationErrorReason } from "./errors";

export type TranslateInput = { text: string; from: string; to: string };
export type TranslateResult = { text: string; provider: string };

/** Camada independente de provedores: qualquer implementação serve. */
export interface TranslationProvider {
  readonly name: string;
  translate(input: TranslateInput): Promise<TranslateResult>;
}
export class TranslationUnavailableError extends Error {
  constructor(message = "Tradução indisponível", readonly reason: TranslationErrorReason = "unavailable") {
    super(message);
    this.name = "TranslationUnavailableError";
  }
}
export type { TranslationErrorReason } from "./errors";
