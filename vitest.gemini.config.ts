import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

/** Teste opcional contra o Gemini REAL (usa a cota gratuita): npm run testar:gemini */
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: { include: ["tests/gemini.real.ts"], testTimeout: 60000 },
});
