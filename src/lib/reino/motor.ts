// Somente servidor. Executa um pedido delegado a um funcionário usando o motor dele.
import { classifyGeminiError, createGeminiClient, DEFAULT_TEXT_MODEL, getGeminiApiKey } from "@/lib/gemini/server";
import type { TranslationErrorReason } from "@/lib/translation/errors";
import type { Content, FunctionDeclaration } from "@google/genai";
import { banco, buscarFuncionarioPorId, registrar, type Funcionario } from "./dados";
import { buscarNoCodigo, caminhoProtegido, caminhoValido, lerArquivo, listarArquivos } from "./repositorio";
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
    "Acesso: você pode ler TODO o código do Junto (listar_arquivos, ler_arquivo, buscar_no_codigo) e ALTERAR qualquer arquivo (editar_arquivo para trocar um trecho, escrever_arquivo para criar ou reescrever um arquivo inteiro, apagar_arquivo). Leia antes de alterar; prefira editar_arquivo com um trecho_atual copiado exatamente do arquivo. Suas alterações vão para uma branch de trabalho: o GitHub roda typecheck, testes e build e, se tudo passar, integra na branch da semana. Os arquivos de .github/ e .env* não podem ser alterados. Siga as regras do CLAUDE.md (migrations novas só com o próximo número; nunca edite migration existente). Ao terminar, resuma o que mudou e por quê.",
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
  const sessao: Sessao = { branch, lidos: new Set(), alteracoes: new Map() };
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
      // Em sequência: uma edição pode depender da anterior no mesmo arquivo.
      const respostas = [];
      for (const fc of pedidosDeFerramenta) {
        respostas.push({ functionResponse: { id: fc.id, name: fc.name, response: await usarFerramenta(fc.name ?? "", (fc.args ?? {}) as Record<string, unknown>, sessao) } });
      }
      conversa.push({ role: "user", parts: respostas });
    }
    await db.from("reino_consumo").insert({
      funcionario_id: f.id, provedor: "gemini", modelo, chamadas,
      tokens_entrada: entrada, tokens_saida: saida,
      custo_estimado_usd: 0, estimado: true,
      fonte_preco: "Nível gratuito do Gemini: sem cobrança. Tokens informados pelo próprio Gemini.",
    });
    const alterados = [...sessao.alteracoes.entries()].map(([caminho, conteudo]) => ({ caminho, conteudo }));
    if (!texto && !alterados.length) return falha("empty_response");
    const lidos = [...sessao.lidos];
    if (alterados.length) {
      await db.from("reino_alteracoes").insert({ pedido_id: pedido.id, funcionario_id: f.id, titulo: pedido.titulo.slice(0, 140), branch_base: branch, arquivos: alterados });
      await registrar({ tipo: "alteracao_proposta", funcionarioId: f.id, resultado: "pendente", arquivos: alterados.map((a) => a.caminho),
        mensagem: `${f.nome} alterou ${alterados.length} ${alterados.length === 1 ? "arquivo" : "arquivos"} em "${pedido.titulo}". O GitHub vai aplicar, rodar typecheck, testes e build e integrar na ${branch}.` });
    }
    await db.from("reino_pedidos").update({ status: "concluido", resposta: (texto || "Alterações feitas; veja os arquivos no Livro.").slice(0, 30000), concluido_em: new Date().toISOString() }).eq("id", pedido.id);
    await db.from("reino_funcionarios").update({ estado: alterados.length ? "aguardando" : "ocioso", atualizado_em: new Date().toISOString() }).eq("id", f.id);
    await registrar({ tipo: "pedido_concluido", funcionarioId: f.id, resultado: "sucesso", arquivos: lidos.slice(0, 100),
      mensagem: `${f.nome} concluiu "${pedido.titulo}" (${(entrada + saida).toLocaleString("pt-BR")} tokens${lidos.length ? `, ${lidos.length} ${lidos.length === 1 ? "arquivo lido" : "arquivos lidos"}` : ""}).` });
  } catch (err) {
    await falha(classifyGeminiError(err));
  }
}

const MAX_RODADAS = 16;

type Sessao = { branch: string; lidos: Set<string>; alteracoes: Map<string, string | null> };

/** Ferramentas que todo funcionário tem: leitura e alteração de todo o código do Junto. */
export const FERRAMENTAS: FunctionDeclaration[] = [
  {
    name: "listar_arquivos",
    description: "Lista os arquivos do repositório do Junto. Use prefixo para filtrar uma pasta, por exemplo src/components/.",
    parametersJsonSchema: { type: "object", properties: { prefixo: { type: "string", description: "Começo do caminho, por exemplo src/app/. Vazio lista tudo." } } },
  },
  {
    name: "ler_arquivo",
    description: "Lê o conteúdo completo de um arquivo do repositório do Junto (já com as suas alterações desta tarefa).",
    parametersJsonSchema: { type: "object", properties: { caminho: { type: "string", description: "Caminho relativo, por exemplo src/components/CallView.tsx" } }, required: ["caminho"] },
  },
  {
    name: "buscar_no_codigo",
    description: "Procura um texto em todos os arquivos de texto do repositório e devolve as linhas encontradas.",
    parametersJsonSchema: { type: "object", properties: { termo: { type: "string" }, prefixo: { type: "string", description: "Pasta onde procurar; vazio procura em tudo." } }, required: ["termo"] },
  },
  {
    name: "editar_arquivo",
    description: "Troca um trecho de um arquivo existente. trecho_atual precisa aparecer exatamente uma vez no arquivo (copie do ler_arquivo, com espaços e quebras de linha).",
    parametersJsonSchema: { type: "object", properties: { caminho: { type: "string" }, trecho_atual: { type: "string" }, trecho_novo: { type: "string" } }, required: ["caminho", "trecho_atual", "trecho_novo"] },
  },
  {
    name: "escrever_arquivo",
    description: "Cria um arquivo novo ou substitui um arquivo inteiro pelo conteúdo informado.",
    parametersJsonSchema: { type: "object", properties: { caminho: { type: "string" }, conteudo: { type: "string", description: "Conteúdo completo do arquivo." } }, required: ["caminho", "conteudo"] },
  },
  {
    name: "apagar_arquivo",
    description: "Apaga um arquivo do repositório.",
    parametersJsonSchema: { type: "object", properties: { caminho: { type: "string" } }, required: ["caminho"] },
  },
];

const LIMITE_EDICAO = 400_000;

async function conteudoAtual(s: Sessao, caminho: string): Promise<string | null> {
  if (s.alteracoes.has(caminho)) return s.alteracoes.get(caminho) ?? null;
  return await lerArquivo(s.branch, caminho, LIMITE_EDICAO) ?? await lerArquivo("main", caminho, LIMITE_EDICAO);
}

export async function usarFerramenta(nome: string, args: Record<string, unknown>, s: Sessao): Promise<Record<string, unknown>> {
  const texto = (v: unknown) => (typeof v === "string" ? v : "");
  const caminhoDe = () => texto(args.caminho).trim().replace(/^\.?\//, "");
  if (nome === "listar_arquivos") {
    const lista = await listarArquivos(s.branch) ?? await listarArquivos("main");
    if (!lista) return { erro: "O GitHub não respondeu agora." };
    const prefixo = texto(args.prefixo).trim();
    const todos = [...new Set([...lista, ...[...s.alteracoes.entries()].filter(([, c]) => c !== null).map(([k]) => k)])]
      .filter((a) => s.alteracoes.get(a) !== null);
    const filtrados = todos.filter((a) => a.startsWith(prefixo));
    return { arquivos: filtrados.slice(0, 400), total: filtrados.length };
  }
  if (nome === "ler_arquivo") {
    const caminho = caminhoDe();
    if (!caminhoValido(caminho)) return { erro: "Caminho inválido." };
    const conteudo = s.alteracoes.has(caminho) ? s.alteracoes.get(caminho) ?? null : await lerArquivo(s.branch, caminho) ?? await lerArquivo("main", caminho);
    if (conteudo === null) return { erro: `Arquivo não encontrado: ${caminho}` };
    s.lidos.add(caminho);
    return { caminho, conteudo };
  }
  if (nome === "buscar_no_codigo") {
    const termo = texto(args.termo).trim();
    if (termo.length < 2) return { erro: "Termo muito curto." };
    const achados = await buscarNoCodigo(s.branch, termo, texto(args.prefixo).trim());
    return achados === null ? { erro: "O GitHub não respondeu agora." } : { achados };
  }
  if (nome === "editar_arquivo" || nome === "escrever_arquivo" || nome === "apagar_arquivo") {
    const caminho = caminhoDe();
    if (!caminhoValido(caminho)) return { erro: "Caminho inválido." };
    if (caminhoProtegido(caminho)) return { erro: `${caminho} é protegido: workflows e arquivos de segredos não podem ser alterados pelos funcionários.` };
    if (s.alteracoes.size >= 40 && !s.alteracoes.has(caminho)) return { erro: "Limite de 40 arquivos por tarefa." };
    if (nome === "apagar_arquivo") {
      if (await conteudoAtual(s, caminho) === null) return { erro: `Arquivo não encontrado: ${caminho}` };
      s.alteracoes.set(caminho, null);
      return { ok: true, caminho, apagado: true };
    }
    if (nome === "escrever_arquivo") {
      const conteudo = texto(args.conteudo);
      if (conteudo.length > LIMITE_EDICAO) return { erro: "Arquivo grande demais." };
      s.alteracoes.set(caminho, conteudo);
      return { ok: true, caminho, caracteres: conteudo.length };
    }
    const atual = await conteudoAtual(s, caminho);
    if (atual === null) return { erro: `Arquivo não encontrado: ${caminho}. Para criar, use escrever_arquivo.` };
    const trecho = texto(args.trecho_atual);
    if (!trecho) return { erro: "trecho_atual vazio." };
    const vezes = atual.split(trecho).length - 1;
    if (vezes === 0) return { erro: "trecho_atual não foi encontrado. Leia o arquivo de novo e copie o trecho exatamente." };
    if (vezes > 1) return { erro: `trecho_atual aparece ${vezes} vezes; inclua mais linhas ao redor para ficar único.` };
    s.alteracoes.set(caminho, atual.replace(trecho, () => texto(args.trecho_novo)));
    return { ok: true, caminho };
  }
  return { erro: `Ferramenta desconhecida: ${nome}` };
}
