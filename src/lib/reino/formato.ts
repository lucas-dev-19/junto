/** Formatação para as telas do Reino. Funções puras, seguras no navegador. */
const TZ = "America/Sao_Paulo";

export function dinheiroUsd(v: number): string {
  return `US$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: v > 0 && v < 0.01 ? 4 : 2 })}`;
}

export function numero(v: number): string {
  return v.toLocaleString("pt-BR");
}

export function dataHora(iso: string): string {
  return new Date(iso).toLocaleString("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

/** "há 3 min", "há 2 h", "há 4 dias". */
export function ha(iso: string, agora = Date.now()): string {
  const s = Math.max(0, Math.round((agora - new Date(iso).getTime()) / 1000));
  if (s < 60) return "agora";
  const m = Math.round(s / 60);
  if (m < 60) return `há ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  return `há ${d} ${d === 1 ? "dia" : "dias"}`;
}

export const NOME_ESTADO: Record<string, string> = {
  ocioso: "Ocioso", trabalhando: "Trabalhando", aguardando: "Aguardando", reuniao: "Em reunião", erro: "Com erro", audiencia: "Aguardando audiência",
};

export const NOME_STATUS_PEDIDO: Record<string, string> = {
  na_fila: "Na fila", em_andamento: "Em andamento", concluido: "Concluído", falhou: "Falhou", cancelado: "Cancelado", aguardando_motor: "Aguardando motor",
};

export const NOME_STATUS_ALTERACAO: Record<string, string> = {
  pendente: "Na fila do GitHub", aplicando: "Testando no GitHub", integrada: "Integrada na branch da semana", falhou: "Não passou nas verificações",
};

export const NOME_MOTOR: Record<string, string> = {
  gemini: "Google Gemini (nível gratuito)", "claude-code": "Claude Code (assinatura do Lucas)", anthropic: "API da Anthropic", openai: "API da OpenAI", local: "Modelo local",
};

/** Motores que já executam pedidos no Reino. */
export const MOTORES_LIGADOS = new Set(["gemini"]);

export const NOME_MODO: Record<string, string> = {
  economico: "Econômico", equilibrado: "Equilibrado", especializado: "Especializado", offline: "Offline",
};

/** Separa o texto em blocos comuns e blocos de código cercados por três crases. */
export function separarBlocos(texto: string): { codigo: boolean; linhas: string[] }[] {
  const blocos: { codigo: boolean; linhas: string[] }[] = [{ codigo: false, linhas: [] }];
  let emCodigo = false;
  for (const l of texto.split("\n")) {
    if (l.trimStart().startsWith("```")) { emCodigo = !emCodigo; blocos.push({ codigo: emCodigo, linhas: [] }); continue; }
    blocos[blocos.length - 1].linhas.push(l);
  }
  return blocos.filter((b) => b.linhas.length > 0);
}
