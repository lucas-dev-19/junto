import { branchDaSemana } from "../../../scripts/semana";

export { branchDaSemana };

/** Dia da próxima consolidação: a quarta-feira de hoje ou a seguinte. */
export function proximaConsolidacao(agora: Date = new Date()): Date {
  const d = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
  d.setDate(d.getDate() + ((3 - d.getDay() + 7) % 7));
  return d;
}
