import { GeminiTextProvider } from "./gemini-text";
import { DEFAULT_TEXT_MODEL, getGeminiApiKey } from "../gemini/server";
import type { TranslationProvider } from "./types";

export function getTextProvider(): TranslationProvider {
  return new GeminiTextProvider(getGeminiApiKey(), process.env.GEMINI_TEXT_MODEL || DEFAULT_TEXT_MODEL);
}
export * from "./types";
