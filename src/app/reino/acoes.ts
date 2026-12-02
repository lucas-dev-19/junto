"use server";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { exigirDono } from "@/lib/reino/acesso";
import { banco, registrar } from "@/lib/reino/dados";
import { executarPedido } from "@/lib/reino/motor";
import { NOME_MODO } from "@/lib/reino/formato";

const cor = z.string().regex(/^#[0-9a-fA-F]{6}$/);

const pedidoSchema = z.object({
  funcionario: z.string().regex(/^[a-z0-9-]{2,40}$/),
  titulo: z.string().trim().min(3, "Dê um título com pelo menos 3 letras.").max(140),
  descricao: z.string().trim().min(3, "Descreva o pedido.").max(8000),
});

export type ResultadoAcao = { ok: boolean; mensagem: string };

/** O dono delega um pedido a um funcionário. A execução roda depois da resposta; a tela acompanha pelo estado. */
export async function delegarPedido(_: ResultadoAcao | null, form: FormData): Promise<ResultadoAcao> {
  await exigirDono();
  const p = pedidoSchema.safeParse({ funcionario: form.get("funcionario"), titulo: form.get("titulo"), descricao: form.get("descricao") });
  if (!p.success) return { ok: false, mensagem: p.error.issues[0]?.message ?? "Pedido inválido." };
  const db = banco();
  const { data: f } = await db.from("reino_funcionarios").select("id, nome, ativo").eq("slug", p.data.funcionario).maybeSingle();
  if (!f || !f.ativo) return { ok: false, mensagem: "Funcionário não encontrado." };
  const { data: novo, error } = await db.from("reino_pedidos")
    .insert({ funcionario_id: f.id, titulo: p.data.titulo, descricao: p.data.descricao }).select("id").single();
  if (error || !novo) return { ok: false, mensagem: "Não foi possível registrar o pedido." };
  await registrar({ tipo: "pedido_delegado", funcionarioId: f.id as string, resultado: "pendente", mensagem: `O dono delegou "${p.data.titulo}" a ${f.nome}.` });
  after(() => executarPedido(novo.id as string));
  revalidatePath("/reino", "layout");
  return { ok: true, mensagem: `Pedido entregue a ${f.nome}.` };
}

const configSchema = z.object({
  max_agentes_simultaneos: z.coerce.number().int().min(1).max(6),
  modo: z.enum(["economico", "equilibrado", "especializado", "offline"]),
});

export async function salvarConfig(_: ResultadoAcao | null, form: FormData): Promise<ResultadoAcao> {
  await exigirDono();
  const p = configSchema.safeParse({ max_agentes_simultaneos: form.get("max_agentes_simultaneos"), modo: form.get("modo") });
  if (!p.success) return { ok: false, mensagem: "Valores inválidos." };
  const { error } = await banco().from("reino_config").update({ ...p.data, atualizado_em: new Date().toISOString() }).eq("id", true);
  if (error) return { ok: false, mensagem: "Não foi possível salvar." };
  await registrar({ tipo: "configuracao_alterada", mensagem: `Configuração alterada: até ${p.data.max_agentes_simultaneos} agentes ao mesmo tempo, modo ${NOME_MODO[p.data.modo]}.` });
  revalidatePath("/reino", "layout");
  return { ok: true, mensagem: "Configuração salva." };
}

const donoSchema = z.object({
  dono_nome: z.string().trim().min(1).max(40),
  pele: cor, roupa: cor, detalhe: cor,
  capuz: z.boolean(), chifres: z.boolean(),
});

export async function salvarDono(_: ResultadoAcao | null, form: FormData): Promise<ResultadoAcao> {
  await exigirDono();
  const p = donoSchema.safeParse({
    dono_nome: form.get("dono_nome"), pele: form.get("pele"), roupa: form.get("roupa"), detalhe: form.get("detalhe"),
    capuz: form.get("capuz") === "on", chifres: form.get("chifres") === "on",
  });
  if (!p.success) return { ok: false, mensagem: "Valores inválidos." };
  const { dono_nome, ...aparencia } = p.data;
  const { error } = await banco().from("reino_config").update({ dono_nome, dono_aparencia: aparencia, atualizado_em: new Date().toISOString() }).eq("id", true);
  if (error) return { ok: false, mensagem: "Não foi possível salvar." };
  await registrar({ tipo: "avatar_do_dono_alterado", mensagem: "O dono mudou a aparência do avatar." });
  revalidatePath("/reino", "layout");
  return { ok: true, mensagem: "Avatar salvo." };
}

/** Atalho para formulários simples sem retorno (ex.: tentar de novo). */
export async function repetirPedido(form: FormData): Promise<void> {
  await exigirDono();
  const id = String(form.get("pedido") ?? "");
  if (!/^[0-9a-f-]{36}$/.test(id)) return;
  const db = banco();
  const { data } = await db.from("reino_pedidos").select("id, titulo, funcionario_id, status").eq("id", id).maybeSingle();
  if (!data || !["falhou", "aguardando_motor"].includes(data.status as string)) return;
  await db.from("reino_pedidos").update({ status: "na_fila", erro: null, iniciado_em: null, concluido_em: null }).eq("id", id);
  await registrar({ tipo: "pedido_repetido", funcionarioId: data.funcionario_id as string, resultado: "pendente", mensagem: `O dono pediu para tentar de novo "${data.titulo}".` });
  after(() => executarPedido(id));
  revalidatePath("/reino", "layout");
  redirect("/reino/pedidos");
}
