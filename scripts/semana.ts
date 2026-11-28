/**
 * Nome da branch da semana: s<N>_<mês>
 * - A semana vai de segunda a domingo e pertence ao mês da sua segunda-feira.
 * - N = qual segunda-feira do mês ela é (1ª segunda = s1, 2ª = s2, ...).
 * - Mês em minúsculas e sem acento (março = marco).
 * Ex.: semana de segunda 09/11/2026 → s2_novembro.
 *
 * Uso: npm run semana
 */
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

export const MESES = [
  "janeiro", "fevereiro", "marco", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
] as const;

/** Mesma regra usada nos workflows do GitHub. */
export const PADRAO_BRANCH_DA_SEMANA = new RegExp(`^s[1-5]_(${MESES.join("|")})$`);

export function branchDaSemana(data: Date = new Date()): string {
  const segunda = new Date(data.getFullYear(), data.getMonth(), data.getDate());
  segunda.setDate(segunda.getDate() - ((segunda.getDay() + 6) % 7));
  return `s${Math.ceil(segunda.getDate() / 7)}_${MESES[segunda.getMonth()]}`;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(branchDaSemana());
}
