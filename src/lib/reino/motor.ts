// Somente servidor. Executa um pedido delegado a um funcionário usando o motor dele.
import { classifyGeminiError, createGeminiClient, DEFAULT_TEXT_MODEL, getGeminiApiKey } from "@/lib/gemini/server";
import type { TranslationErrorReason } from "@/lib/translation/errors";
import type { Content, FunctionDeclaration } from "@google/genai";
import { banco, buscarFuncionarioPorId, registrar, type Funcionario } from "./dados";
import { buscarNoCodigo, caminhoValido, lerArquivo, listarArquivos } from "./repositorio";
import { branchDaSemana } from "./semana";

/** Teto diário de pedidos executados pelo Reino: protege a cota gratuita do Gemini, que o Junto também usa. */
export const LIMITE_DIARIO_PEDIDOS = 60;

const MENSAGEM_ERRO: Record<TranslationErrorReason | "limite_reino", string> = {
  not_configured: "O motor Gemini não está configurado neste servidor.",
  invalid_key: "A chave do Gemini foi recusada.",
  misconfigured: "O modelo escolhido não está disponível para esta chave.",
  rate_limited: "A cota gratuita do Gemini acabou por agora. Tente de novo mais tarde.",
  throttled: "Muitos pedidos em pouco tempo. Tente de novo em instantes.",
  daily_limit: "O limite diário foi atingido.",
  unavailable: "O Gemini está indisponível agora. Tente de novo em instantes.",
  network: "Não foi possível falar com o Gemini.",
  empty_response: "O Gemini não devolveu resposta.",
  blocked: "O Gemini recusou este conteúdo.",
  limite_reino: `O Reino já executou ${LIMITE_DIARIO_PEDIDOS} pedidos hoje. O limite protege a cota gratuita usada pela tradução do Junto.`,
};

/** Instrução de sistema: a identidade do funcionário pertence ao Reino e vai junto para qualquer motor. */
export function instrucaoDoFuncionario(f: Pick<Funcionario, "nome" | "cargo" | "personalidade" | "especialidades" | "instrucoes" | "descricao">): string {
  return [
    `Você é ${f.nome}, ${f.cargo.nome} do Reino do Junto: a equipe de inteligência artificial que desenvolve o Junto, um app de chat 1:1 e chamadas de voz e vídeo com tradução automática (Next.js 15, React 19, TypeScript, Tailwind 4, Supabase, WebRTC e Google Gemini, tudo em planos gratuitos).`,
    `Sua função: ${f.cargo.descricao}`,
    f.descricao && `Sobre você: ${f.descricao}`,
    f.personalidade && `Personalidade: ${f.personalidade}`,
    f.especialidades.length ? `Especialidades: ${f.especialidades.join(", ")}.` : "",
    f.instrucoes && `Instruções permanentes do dono: ${f.instrucoes}`,
    "Acesso: você pode ler TODO o código do Junto com as ferramentas listar_arquivos, ler_arquivo e buscar_no_codigo (branch da semana). Antes de afirmar algo sobre o código, leia os arquivos; cite os caminhos que usou. Você ainda não executa comandos, testes nem altera arquivos: quando propuser mudanças, mostre o código exato por arquivo.",
    "Regras: responda em português do Brasil, de forma direta e organizada. Não invente arquivos, resultados de testes, comandos executados nem fatos. Nunca peça nem mostre senhas, tokens ou chaves.",
  ].filter(Boolean).join("\n");
}

const inicioDeHoje = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.toISOString(); };

/**
 * Executa um pedido que está "na_fila". Muda o estado do funcionário enquanto trabalha (a cena mostra isso),
 * grava resposta, consumo real informado pelo Gemini e ocorrências. Nunca lança: falhas viram status "falhou".
 */
export async function executarPedido(pedidoId: string): Promise<void> {
  const db = banco();
  const { data: pedido } = await db.from("reino_pedidos").select("id, titulo, descricao, status, funcionario_id").eq("id", pedidoId).maybeSingle();
  if (!pedido || pedido.status !== "na_fila") return;
  const f = await buscarFuncionarioPorId(pedido.funcionario_id as string);
  if (!f) return;

  if (f.motor_provedor !== "gemini") {
    const { data: guardado } = await db.from("reino_pedidos").update({ status: "aguardando_motor", motor_provedor: f.motor_provedor, motor_modelo: f.motor_modelo })
      .eq("id", pedido.id).eq("status", "na_fila").select("id");
    if (!guardado?.length) return;
    await registrar({ tipo: "pedido_aguardando_motor", funcionarioId: f.id, resultado: "pendente",
      mensagem: `${f.nome} recebeu "${pedido.titulo}", mas o motor dele (${f.motor_provedor}) ainda não está ligado ao Reino. O pedido fica guardado.` });
    return;
  }

  const { count } = await db.from("reino_pedidos").select("id", { count: "exact", head: true })
    .gte("iniciado_em", inicioDeHoje()).in("status", ["em_andamento", "concluido", "falhou"]);
  const modelo = f.motor_modelo.startsWith("gemini") ? f.motor_modelo : DEFAULT_TEXT_MODEL;
  const inicio = new Date().toISOString();
  // Pega o pedido de forma atômica: se outra execução já pegou, esta para aqui (nada roda duas vezes).
  const { data: pego } = await db.from("reino_pedidos").update({ status: "em_andamento", iniciado_em: inicio, motor_provedor: "gemini", motor_modelo: modelo })
    .eq("id", pedido.id).eq("status", "na_fila").select("id");
  if (!pego?.length) return;

  const falha = async (motivo: keyof typeof MENSAGEM_ERRO) => {
    const msg = MENSAGEM_ERRO[motivo];
    await db.from("reino_pedidos").update({ status: "falhou", erro: msg, concluido_em: new Date().toISOString() }).eq("id", pedido.id);
    await db.from("reino_funcionarios").update({ estado: "erro", atualizado_em: new Date().toISOString() }).eq("id", f.id);
    await registrar({ tipo: "pedido_falhou", funcionarioId: f.id, resultado: "falha", mensagem: `${f.nome} não concluiu "${pedido.titulo}": ${msg}` });
  };

  if ((count ?? 0) >= LIMITE_DIARIO_PEDIDOS) return falha("limite_reino");
  const chave = getGeminiApiKey();
  if (!chave) return falha("not_configured");

  await db.from("reino_funcionarios").update({ estado: "trabalhando", atualizado_em: inicio }).eq("id", f.id);
  await registrar({ tipo: "pedido_iniciado", funcionarioId: f.id, resultado: "pendente", mensagem: `${f.nome} começou "${pedido.titulo}".` });

  const branch = branchDaSemana(new Date());
  const lidos = new Set<string>();
  let chamadas = 0, entrada = 0, saida = 0;
  try {
    const ai = createGeminiClient(chave, { timeoutMs: 120_000, attempts: 2 });
    const conversa: Content[] = [{ role: "user", parts: [{ text: `${pedido.titulo}\n\n${pedido.descricao}` }] }];
    let texto = "";
    for (let rodada = 0; rodada < MAX_RODADAS; rodada++) {
      const ultima = rodada === MAX_RODADAS - 1;
      const r = await ai.models.generateContent({
        model: modelo,
        contents: conversa,
        config: { systemInstruction: instrucaoDoFuncionario(f), ...(ultima ? {} : { tools: [{ functionDeclarations: FERRAMENTAS }] }) },
      });
      chamadas++;
      entrada += r.usageMetadata?.promptTokenCount ?? 0;
      saida += (r.usageMetadata?.candidatesTokenCount ?? 0) + (r.usageMetadata?.thoughtsTokenCount ?? 0);
      const pedidosDeFerramenta = r.functionCalls ?? [];
      if (!pedidosDeFerramenta.length) { try { texto = (r.text ?? "").trim(); } catch { texto = ""; } break; }
      conversa.push(r.candidates?.[0]?.content ?? { role: "model", parts: pedidosDeFerramenta.map((fc) => ({ functionCall: fc })) });
      const respostas = await Promise.all(pedidosDeFerramenta.map(async (fc) => ({
        functionResponse: { id: fc.id, name: fc.name, response: await usarFerramenta(fc.name ?? "", (fc.args ?? {}) as Record<string, unknown>, branch, lidos) },
      })));
      conversa.push({ role: "user", parts: respostas });
    }
    await db.from("reino_consumo").insert({
      funcionario_id: f.id, provedor: "gemini", modelo, chamadas,
      tokens_entrada: entrada, tokens_saida: saida,
      custo_estimado_usd: 0, estimado: true,
      fonte_preco: "Nível gratuito do Gemini: sem cobrança. Tokens informados pelo próprio Gemini.",
    });
    if (!texto) return falha("empty_response");
    await db.from("reino_pedidos").update({ status: "concluido", resposta: texto.slice(0, 30000), concluido_em: new Date().toISOString() }).eq("id", pedido.id);
    await db.from("reino_funcionarios").update({ estado: "ocioso", atualizado_em: new Date().toISOString() }).eq("id", f.id);
    await registrar({ tipo: "pedido_concluido", funcionarioId: f.id, resultado: "sucesso", arquivos: [...lidos].slice(0, 100),
      mensagem: `${f.nome} concluiu "${pedido.titulo}" (${(entrada + saida).toLocaleString("pt-BR")} tokens${lidos.size ? `, ${lidos.size} ${lidos.size === 1 ? "arquivo lido" : "arquivos lidos"}` : ""}).` });
  } catch (err) {
    await falha(classifyGeminiError(err));
  }
}

const MAX_RODADAS = 10;

/** Ferramentas que todo funcionário tem: leitura completa do código do Junto. */
export const FERRAMENTAS: FunctionDeclaration[] = [
  {
    name: "listar_arquivos",
    description: "Lista os arquivos do repositório do Junto. Use prefixo para filtrar uma pasta, por exemplo src/components/.",
    parametersJsonSchema: { type: "object", properties: { prefixo: { type: "string", description: "Começo do caminho, por exemplo src/app/. Vazio lista tudo." } } },
  },
  {
    name: "ler_arquivo",
    description: "Lê o conteúdo completo de um arquivo do repositório do Junto.",
    parametersJsonSchema: { type: "object", properties: { caminho: { type: "string", description: "Caminho relativo, por exemplo src/components/CallView.tsx" } }, required: ["caminho"] },
  },
  {
    name: "buscar_no_codigo",
    description: "Procura um texto em todos os arquivos de texto do repositório e devolve as linhas encontradas.",
    parametersJsonSchema: { type: "object", properties: { termo: { type: "string" }, prefixo: { type: "string", description: "Pasta onde procurar; vazio procura em tudo." } }, required: ["termo"] },
  },
];

async function usarFerramenta(nome: string, args: Record<string, unknown>, branch: string, lidos: Set<string>): Promise<Record<string, unknown>> {
  const texto = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  if (nome === "listar_arquivos") {
    const lista = await listarArquivos(branch) ?? await listarArquivos("main");
    if (!lista) return { erro: "O GitHub não respondeu agora." };
    const prefixo = texto(args.prefixo);
    const filtrados = lista.filter((a) => a.startsWith(prefixo));
    return { arquivos: filtrados.slice(0, 400), total: filtrados.length };
  }
  if (nome === "ler_arquivo") {
    const caminho = texto(args.caminho).replace(/^\.?\//, "");
    if (!caminhoValido(caminho)) return { erro: "Caminho inválido." };
    const conteudo = await lerArquivo(branch, caminho) ?? await lerArquivo("main", caminho);
    if (conteudo === null) return { erro: `Arquivo não encontrado: ${caminho}` };
    lidos.add(caminho);
    return { caminho, conteudo };
  }
  if (nome === "buscar_no_codigo") {
    const termo = texto(args.termo);
    if (termo.length < 2) return { erro: "Termo muito curto." };
    const achados = await buscarNoCodigo(branch, termo, texto(args.prefixo));
    return achados === null ? { erro: "O GitHub não respondeu agora." } : { achados };
  }
  return { erro: `Ferramenta desconhecida: ${nome}` };
}
