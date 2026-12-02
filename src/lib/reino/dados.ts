// Somente servidor: usa a chave de serviço. Nunca importe em componente "use client".
import { cache } from "react";
import { createServiceClient } from "@/lib/supabase/server";
import type { Aparencia, Cargo, EstadoFuncionario } from "@/components/reino/cena/tipos";

export type ConfigReino = {
  max_agentes_simultaneos: number;
  modo: "economico" | "equilibrado" | "especializado" | "offline";
  dono_nome: string;
  dono_aparencia: Aparencia;
  atualizado_em: string;
};

export type Funcionario = {
  id: string;
  slug: string;
  nome: string;
  cargo: { slug: string; nome: string; tipo: Cargo; descricao: string };
  departamento: { nome: string } | null;
  personalidade: string;
  descricao: string;
  especialidades: string[];
  instrucoes: string;
  aparencia: Aparencia;
  motor_provedor: string;
  motor_modelo: string;
  autonomia: "baixa" | "media" | "alta";
  limite_custo_mensal_usd: number;
  estado: EstadoFuncionario;
  ativo: boolean;
  criado_em: string;
};

export type Ocorrencia = {
  id: number;
  quando: string;
  tipo: string;
  resultado: "sucesso" | "falha" | "bloqueado" | "pendente" | "info" | null;
  mensagem: string;
  arquivos: string[];
  funcionario: { nome: string; slug: string } | null;
};

export type Pedido = {
  id: string;
  titulo: string;
  descricao: string;
  status: "na_fila" | "em_andamento" | "concluido" | "falhou" | "cancelado" | "aguardando_motor";
  resposta: string | null;
  erro: string | null;
  motor_provedor: string | null;
  motor_modelo: string | null;
  criado_em: string;
  iniciado_em: string | null;
  concluido_em: string | null;
  funcionario: { nome: string; slug: string } | null;
};

export type Audiencia = {
  id: string;
  assunto: string;
  motivo: string;
  riscos: string;
  recomendacao: string;
  opcoes: unknown;
  status: string;
  criada_em: string;
  decidida_em: string | null;
  funcionario: { nome: string; slug: string } | null;
};

export type Consumo = {
  hojeUsd: number;
  mesUsd: number;
  chamadasHoje: number;
  chamadasMes: number;
  tokensHoje: number;
  tokensMes: number;
  /** Últimos 7 dias, do mais antigo para hoje, em US$. */
  serie7d: number[];
  porFuncionario: { nome: string; chamadas: number; tokens: number; usd: number }[];
};

export type EstadoReino = {
  config: ConfigReino;
  funcionarios: Funcionario[];
  audienciasPendentes: number;
  pedidosAtivos: number;
  consumo: Consumo;
};

const SELECT_FUNCIONARIO = "id, slug, nome, personalidade, descricao, especialidades, instrucoes, aparencia, motor_provedor, motor_modelo, autonomia, limite_custo_mensal_usd, estado, ativo, criado_em, cargo:reino_cargos(slug, nome, tipo, descricao), departamento:reino_departamentos(nome)";

export function banco() {
  return createServiceClient();
}

function falhar(onde: string, error: { message: string } | null): never {
  throw new Error(`Reino: falha ao ler ${onde}${error ? ` (${error.message})` : ""}`);
}

const inicioDoDia = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

export function resumirConsumo(
  linhas: { quando: string; chamadas: number; tokens_entrada: number; tokens_saida: number; custo_estimado_usd: number; funcionario: { nome: string } | null }[],
  agora = new Date(),
): Consumo {
  const hoje = inicioDoDia(agora).getTime();
  const mes = new Date(agora.getFullYear(), agora.getMonth(), 1).getTime();
  const serie7d = [0, 0, 0, 0, 0, 0, 0];
  const c: Consumo = { hojeUsd: 0, mesUsd: 0, chamadasHoje: 0, chamadasMes: 0, tokensHoje: 0, tokensMes: 0, serie7d, porFuncionario: [] };
  const por = new Map<string, { nome: string; chamadas: number; tokens: number; usd: number }>();
  for (const l of linhas) {
    const t = new Date(l.quando).getTime();
    const usd = Number(l.custo_estimado_usd) || 0;
    const tokens = (Number(l.tokens_entrada) || 0) + (Number(l.tokens_saida) || 0);
    const dia = Math.floor((hoje - inicioDoDia(new Date(t)).getTime()) / 86_400_000);
    if (dia >= 0 && dia < 7) serie7d[6 - dia] += usd;
    if (t >= hoje) { c.hojeUsd += usd; c.chamadasHoje += l.chamadas; c.tokensHoje += tokens; }
    if (t >= mes) {
      c.mesUsd += usd; c.chamadasMes += l.chamadas; c.tokensMes += tokens;
      const nome = l.funcionario?.nome ?? "Sem funcionário";
      const p = por.get(nome) ?? { nome, chamadas: 0, tokens: 0, usd: 0 };
      p.chamadas += l.chamadas; p.tokens += tokens; p.usd += usd;
      por.set(nome, p);
    }
  }
  c.porFuncionario = [...por.values()].sort((a, b) => b.tokens - a.tokens);
  return c;
}

/** Uma leitura por requisição, mesmo que o layout e a página peçam. */
export const carregarEstado = cache(async function carregarEstado(): Promise<EstadoReino> {
  const db = banco();
  const desde = new Date(); desde.setDate(desde.getDate() - 35);
  const [cfg, funcs, aud, ped, cons] = await Promise.all([
    db.from("reino_config").select("max_agentes_simultaneos, modo, dono_nome, dono_aparencia, atualizado_em").eq("id", true).single(),
    db.from("reino_funcionarios").select(SELECT_FUNCIONARIO).eq("ativo", true).order("criado_em"),
    db.from("reino_audiencias").select("id", { count: "exact", head: true }).eq("status", "pendente"),
    db.from("reino_pedidos").select("id", { count: "exact", head: true }).in("status", ["na_fila", "em_andamento"]),
    db.from("reino_consumo").select("quando, chamadas, tokens_entrada, tokens_saida, custo_estimado_usd, funcionario:reino_funcionarios(nome)").gte("quando", desde.toISOString()),
  ]);
  if (cfg.error || !cfg.data) falhar("a configuração", cfg.error);
  if (funcs.error) falhar("os funcionários", funcs.error);
  if (aud.error) falhar("as audiências", aud.error);
  if (ped.error) falhar("os pedidos", ped.error);
  if (cons.error) falhar("o consumo", cons.error);
  return {
    config: cfg.data as unknown as ConfigReino,
    funcionarios: (funcs.data ?? []) as unknown as Funcionario[],
    audienciasPendentes: aud.count ?? 0,
    pedidosAtivos: ped.count ?? 0,
    consumo: resumirConsumo((cons.data ?? []) as unknown as Parameters<typeof resumirConsumo>[0]),
  };
});

export async function buscarFuncionario(slug: string): Promise<Funcionario | null> {
  const { data, error } = await banco().from("reino_funcionarios").select(SELECT_FUNCIONARIO).eq("slug", slug).maybeSingle();
  if (error) falhar("o funcionário", error);
  return (data as unknown as Funcionario) ?? null;
}

/** Escapa % e _ para usar texto do usuário num filtro ilike. */
export function textoParaIlike(q: string): string {
  return `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
}

export async function listarOcorrencias(f: { tipo?: string; funcionarioId?: string; q?: string; limite?: number } = {}): Promise<Ocorrencia[]> {
  let q = banco().from("reino_ocorrencias")
    .select("id, quando, tipo, resultado, mensagem, arquivos, funcionario:reino_funcionarios(nome, slug)")
    .order("quando", { ascending: false }).order("id", { ascending: false }).limit(f.limite ?? 100);
  if (f.tipo) q = q.eq("tipo", f.tipo);
  if (f.funcionarioId) q = q.eq("funcionario_id", f.funcionarioId);
  if (f.q) q = q.ilike("mensagem", textoParaIlike(f.q));
  const { data, error } = await q;
  if (error) falhar("o Livro das Ocorrências", error);
  return (data ?? []) as unknown as Ocorrencia[];
}

export async function tiposDeOcorrencia(): Promise<string[]> {
  const { data, error } = await banco().from("reino_ocorrencias").select("tipo").order("tipo").limit(1000);
  if (error) falhar("os tipos de ocorrência", error);
  return [...new Set((data ?? []).map((r) => (r as { tipo: string }).tipo))];
}

export async function listarPedidos(f: { funcionarioId?: string; limite?: number } = {}): Promise<Pedido[]> {
  let q = banco().from("reino_pedidos")
    .select("id, titulo, descricao, status, resposta, erro, motor_provedor, motor_modelo, criado_em, iniciado_em, concluido_em, funcionario:reino_funcionarios(nome, slug)")
    .order("criado_em", { ascending: false }).limit(f.limite ?? 50);
  if (f.funcionarioId) q = q.eq("funcionario_id", f.funcionarioId);
  const { data, error } = await q;
  if (error) falhar("os pedidos", error);
  return (data ?? []) as unknown as Pedido[];
}

export async function listarAudiencias(): Promise<Audiencia[]> {
  const { data, error } = await banco().from("reino_audiencias")
    .select("id, assunto, motivo, riscos, recomendacao, opcoes, status, criada_em, decidida_em, funcionario:reino_funcionarios(nome, slug)")
    .order("criada_em", { ascending: false }).limit(50);
  if (error) falhar("as audiências", error);
  return (data ?? []) as unknown as Audiencia[];
}

export type NovaOcorrencia = {
  tipo: string;
  mensagem: string;
  resultado?: Ocorrencia["resultado"];
  funcionarioId?: string | null;
  arquivos?: string[];
  dados?: Record<string, unknown>;
};

/** Grava no Livro. Nunca grave segredos: a mensagem é cortada em 2000 caracteres e não deve conter chaves. */
export async function registrar(o: NovaOcorrencia): Promise<void> {
  const { error } = await banco().from("reino_ocorrencias").insert({
    tipo: o.tipo,
    mensagem: o.mensagem.slice(0, 2000),
    resultado: o.resultado ?? "info",
    funcionario_id: o.funcionarioId ?? null,
    arquivos: o.arquivos ?? [],
    dados: o.dados ?? {},
  });
  if (error) throw new Error(`Reino: falha ao gravar no Livro (${error.message})`);
}

export async function buscarFuncionarioPorId(id: string): Promise<Funcionario | null> {
  const { data, error } = await banco().from("reino_funcionarios").select(SELECT_FUNCIONARIO).eq("id", id).maybeSingle();
  if (error) falhar("o funcionário", error);
  return (data as unknown as Funcionario) ?? null;
}

/** Pedidos na fila há mais de 10 s (a execução anterior não começou ou foram devolvidos à fila). */
export async function pedidosParados(): Promise<string[]> {
  const limite = new Date(Date.now() - 10_000).toISOString();
  const { data, error } = await banco().from("reino_pedidos").select("id").eq("status", "na_fila").lt("criado_em", limite).order("criado_em").limit(3);
  if (error) return [];
  return (data ?? []).map((r) => (r as { id: string }).id);
}

export type Alteracao = {
  id: string;
  pedido_id: string | null;
  titulo: string;
  status: "pendente" | "aplicando" | "integrada" | "falhou";
  arquivos: { caminho: string; conteudo: string | null }[];
  branch: string | null;
  pr_url: string | null;
  resultado: string | null;
  criado_em: string;
};

export async function listarAlteracoes(limite = 50): Promise<Alteracao[]> {
  const { data, error } = await banco().from("reino_alteracoes")
    .select("id, pedido_id, titulo, status, arquivos, branch, pr_url, resultado, criado_em")
    .order("criado_em", { ascending: false }).limit(limite);
  if (error) return []; // antes da migration 0009 a tabela não existe: a tela segue sem alterações
  return (data ?? []) as unknown as Alteracao[];
}
