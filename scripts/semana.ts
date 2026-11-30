/**
 * Nome da branch da semana: s<N>_<mês>
 * - A semana vai de quarta a terça e pertence ao mês da sua quarta-feira.
 * - N = qual quarta-feira do mês ela é (1ª quarta = s1, 2ª = s2, ...).
 * - Mês em minúsculas e sem acento (março = marco).
 * Ex.: semana de quarta 09/12/2026 → s2_dezembro.
 *
 * Na quarta, a branch da semana anterior é consolidada e vai para a `main` com a aprovação do Lucas;
 * a nova sai da `main` atualizada.
 *
 * Transição: até terça 01/12/2026 valia a regra antiga (semana de segunda a domingo, N contando segundas).
 * A última semana no formato antigo é a s5_novembro; a primeira no formato novo é a s1_dezembro (02/12/2026).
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

/** Primeira quarta-feira do ciclo novo. */
export const INICIO_CICLO_QUARTA = new Date(2026, 11, 2);

const SEGUNDA = 1;
const QUARTA = 3;

/** Dia em que começa a semana da data: a quarta (ciclo novo) ou a segunda (antes da transição). */
export function inicioDaSemana(data: Date = new Date()): Date {
  const dia = new Date(data.getFullYear(), data.getMonth(), data.getDate());
  const primeiro = dia >= INICIO_CICLO_QUARTA ? QUARTA : SEGUNDA;
  dia.setDate(dia.getDate() - ((dia.getDay() - primeiro + 7) % 7));
  return dia;
}

export function branchDaSemana(data: Date = new Date()): string {
  const inicio = inicioDaSemana(data);
  return `s${Math.ceil(inicio.getDate() / 7)}_${MESES[inicio.getMonth()]}`;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(branchDaSemana());
}
