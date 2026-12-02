import { describe, it, expect } from "vitest";
import { caminhoEntre, destinos, distribuirMesas, enquadrar, escada, ESCADA_TOPO, LARGURA, ALTURA, LIGACOES, LUGARES, lugarNaFila, rota, TRONO, vizinhoNaDirecao } from "@/components/reino/cena/mapa";
import { ehDono, idsDosDonos } from "@/lib/reino/acesso";
import { resumirConsumo, textoParaIlike } from "@/lib/reino/dados";
import { instrucaoDoFuncionario } from "@/lib/reino/motor";
import { proximaConsolidacao } from "@/lib/reino/semana";
import { ha } from "@/lib/reino/formato";

const A = "11111111-2222-3333-4444-555555555555";

describe("Reino: quem é o dono", () => {
  it("só ids de usuário válidos contam; e-mail não serve", () => {
    expect(idsDosDonos(` ${A.toUpperCase()} , lucas@x.com, nada`)).toEqual([A]);
    expect(ehDono(A, A)).toBe(true);
    expect(ehDono("99999999-2222-3333-4444-555555555555", A)).toBe(false);
    expect(ehDono(null, A)).toBe(false);
    expect(ehDono(A, "")).toBe(false); // sem configuração, ninguém entra
  });
});

describe("Reino: cena", () => {
  it("a escadaria termina diante do trono e a fila da audiência fica nela", () => {
    const topo = escada(1);
    expect(Math.abs(topo.x - TRONO.x)).toBeLessThan(12);
    expect(topo.y).toBe(ESCADA_TOPO.y);
    const primeiro = lugarNaFila(0), segundo = lugarNaFila(1);
    expect(primeiro.y).toBeLessThan(segundo.y); // o primeiro está mais alto, mais perto do trono
    expect(primeiro.y).toBeGreaterThan(TRONO.y); // e não ocupa o lugar do trono
  });

  it("cada funcionário ganha uma mesa diferente, preferindo a do seu cargo", () => {
    const m = distribuirMesas([{ id: "a", cargo: "desenvolvedor" }, { id: "b", cargo: "desenvolvedor" }, { id: "c", cargo: "revisor" }]);
    expect(new Set(m.values()).size).toBe(3);
  });

  it("o destino segue o estado real: audiência vai para a escadaria, o resto para a mesa ou o conselho", () => {
    const d = destinos([
      { id: "a", cargo: "revisor", estado: "audiencia" },
      { id: "b", cargo: "testador", estado: "ocioso" },
      { id: "c", cargo: "orquestrador", estado: "reuniao" },
    ]);
    expect(d.get("a")!.x).toBeGreaterThan(380);
    expect(d.get("b")!.y).toBeGreaterThan(200);
    expect(d.get("c")!.x).toBeGreaterThan(300);
  });

  it("para subir à audiência o caminho passa pela ponte e termina no lugar da fila", () => {
    const fila = lugarNaFila(0);
    const c = caminhoEntre({ x: 120, y: 266 }, fila);
    expect(c[c.length - 1]).toEqual(fila);
    expect(c.some((p) => p.x === 400 && p.y === 288)).toBe(true);
  });

  it("todos os lugares do avatar estão conectados e as rotas existem", () => {
    for (const [a, b] of LIGACOES) { expect(LUGARES[a]).toBeTruthy(); expect(LUGARES[b]).toBeTruthy(); }
    for (const nome of Object.keys(LUGARES)) expect(rota("trono", nome).at(-1)).toBe(nome);
    expect(vizinhoNaDirecao("trono", 1, 1)).toBe("topo");
  });

  it("o enquadramento cobre a tela sem sobras, em qualquer proporção", () => {
    for (const [w, h] of [[1672, 941], [390, 844], [1920, 1080], [800, 300]]) {
      for (const foco of ["geral", "trono", "escritorio", "salao"] as const) {
        const v = enquadrar(w, h, foco);
        expect(v.x).toBeLessThanOrEqual(0);
        expect(v.y).toBeLessThanOrEqual(0);
        expect(v.x + LARGURA * v.escala).toBeGreaterThanOrEqual(w - 0.001);
        expect(v.y + ALTURA * v.escala).toBeGreaterThanOrEqual(h - 0.001);
      }
    }
  });
});

describe("Reino: dados", () => {
  it("resume o consumo por dia, mês e funcionário", () => {
    const agora = new Date(2026, 11, 1, 15);
    const c = resumirConsumo([
      { quando: new Date(2026, 11, 1, 10).toISOString(), chamadas: 1, tokens_entrada: 100, tokens_saida: 50, custo_estimado_usd: 0, funcionario: { nome: "Sibila" } },
      { quando: new Date(2026, 10, 29, 10).toISOString(), chamadas: 2, tokens_entrada: 10, tokens_saida: 5, custo_estimado_usd: 0.5, funcionario: { nome: "Tomé" } },
    ], agora);
    expect(c.tokensHoje).toBe(150);
    expect(c.chamadasHoje).toBe(1);
    expect(c.tokensMes).toBe(150); // novembro não conta em dezembro
    expect(c.serie7d).toEqual([0, 0, 0, 0, 0.5, 0, 0]);
    expect(c.porFuncionario.map((p) => p.nome)).toEqual(["Sibila"]);
  });

  it("texto da busca não vira curinga", () => {
    expect(textoParaIlike("100%_ok")).toBe("%100\\%\\_ok%");
  });

  it("a identidade do funcionário vai junto para o motor, com as regras de honestidade", () => {
    const s = instrucaoDoFuncionario({ nome: "Sibila", cargo: { slug: "p", nome: "Pesquisador", tipo: "pesquisador", descricao: "Investiga." }, personalidade: "Curiosa.", especialidades: ["APIs"], instrucoes: "Cite fontes.", descricao: "" });
    expect(s).toContain("Você é Sibila, Pesquisador do Reino do Junto");
    expect(s).toContain("Cite fontes.");
    expect(s).toContain("Não invente");
    expect(s).toContain("ler TODO o código");
  });
});

describe("Reino: calendário e tempo", () => {
  it("a consolidação é na quarta de hoje ou na seguinte", () => {
    expect(proximaConsolidacao(new Date(2026, 11, 1)).getDate()).toBe(2); // terça → quarta 02/12
    expect(proximaConsolidacao(new Date(2026, 11, 2)).getDate()).toBe(2); // quarta → ela mesma
    expect(proximaConsolidacao(new Date(2026, 11, 3)).getDate()).toBe(9);
  });
  it("tempo relativo em português", () => {
    const agora = Date.parse("2026-12-01T12:00:00Z");
    expect(ha("2026-12-01T11:57:00Z", agora)).toBe("há 3 min");
    expect(ha("2026-12-01T09:00:00Z", agora)).toBe("há 3 h");
    expect(ha("2026-11-29T12:00:00Z", agora)).toBe("há 2 dias");
  });
});

describe("Reino: acesso ao código", () => {
  it("só aceita caminhos relativos dentro do repositório", async () => {
    const { caminhoValido } = await import("@/lib/reino/repositorio");
    expect(caminhoValido("src/components/CallView.tsx")).toBe(true);
    expect(caminhoValido("src/app/(app)/c/[id]/page.tsx")).toBe(true);
    for (const ruim of ["../.env.local", "/etc/passwd", "src/../../x", "", "a\nb"]) expect(caminhoValido(ruim)).toBe(false);
  });
  it("todo funcionário tem as três ferramentas de leitura", async () => {
    const { FERRAMENTAS } = await import("@/lib/reino/motor");
    expect(FERRAMENTAS.map((f) => f.name).slice(0, 3)).toEqual(["listar_arquivos", "ler_arquivo", "buscar_no_codigo"]);
  });
  it("separa blocos de código das respostas", async () => {
    const { separarBlocos } = await import("@/lib/reino/formato");
    const b = separarBlocos("Veja:\n```ts\nconst a = 1;\n```\nFim");
    expect(b).toEqual([{ codigo: false, linhas: ["Veja:"] }, { codigo: true, linhas: ["const a = 1;"] }, { codigo: false, linhas: ["Fim"] }]);
  });
});

describe("Reino: funcionários alteram o código", () => {
  it("o script do GitHub recusa caminhos perigosos e aplica escritas e exclusões", async () => {
    const { caminhoPermitido, aplicar } = await import("../scripts/aplicar-alteracoes.mjs");
    for (const ruim of [".github/workflows/x.yml", ".env.local", "src/.env", "../fora.ts", "/abs.ts", ".git/config"]) expect(caminhoPermitido(ruim)).toBe(false);
    expect(caminhoPermitido("src/app/(app)/c/[id]/page.tsx")).toBe(true);
    const { mkdtempSync, readFileSync, writeFileSync, existsSync } = await import("node:fs");
    const { join } = await import("node:path");
    const { tmpdir } = await import("node:os");
    const raiz = mkdtempSync(join(tmpdir(), "reino-aplicar-"));
    writeFileSync(join(raiz, "velho.ts"), "x");
    aplicar({ arquivos: [{ caminho: "src/novo.ts", conteudo: "export const a = 1;\n" }, { caminho: "velho.ts", conteudo: null }] }, raiz);
    expect(readFileSync(join(raiz, "src/novo.ts"), "utf8")).toBe("export const a = 1;\n");
    expect(existsSync(join(raiz, "velho.ts"))).toBe(false);
    expect(() => aplicar({ arquivos: [{ caminho: ".github/workflows/x.yml", conteudo: "x" }] }, raiz)).toThrow(/recusado/);
  });

  it("editar_arquivo troca um trecho único e recusa trecho ausente, repetido ou arquivo protegido", async () => {
    const { usarFerramenta } = await import("@/lib/reino/motor");
    const s = { branch: "s5_novembro", lidos: new Set<string>(), alteracoes: new Map<string, string | null>([["src/a.ts", "const a = 1;\nconst b = 2;\nconst b = 2;\n"]]) };
    expect(await usarFerramenta("editar_arquivo", { caminho: "src/a.ts", trecho_atual: "const a = 1;", trecho_novo: "const a = 10;" }, s)).toMatchObject({ ok: true });
    expect(s.alteracoes.get("src/a.ts")).toContain("const a = 10;");
    expect(await usarFerramenta("editar_arquivo", { caminho: "src/a.ts", trecho_atual: "const b = 2;", trecho_novo: "x" }, s)).toMatchObject({ erro: expect.stringMatching(/2 vezes/) });
    expect(await usarFerramenta("editar_arquivo", { caminho: "src/a.ts", trecho_atual: "não existe", trecho_novo: "x" }, s)).toMatchObject({ erro: expect.stringMatching(/não foi encontrado/) });
    expect(await usarFerramenta("escrever_arquivo", { caminho: ".github/workflows/publicar.yml", conteudo: "x" }, s)).toMatchObject({ erro: expect.stringMatching(/protegido/) });
    expect(await usarFerramenta("escrever_arquivo", { caminho: ".env.local", conteudo: "x" }, s)).toMatchObject({ erro: expect.stringMatching(/protegido/) });
    expect(await usarFerramenta("escrever_arquivo", { caminho: "src/novo.ts", conteudo: "ok" }, s)).toMatchObject({ ok: true });
    expect(await usarFerramenta("ler_arquivo", { caminho: "src/novo.ts" }, s)).toMatchObject({ conteudo: "ok" });
  });

  it("todo funcionário tem as ferramentas de leitura e de alteração", async () => {
    const { FERRAMENTAS } = await import("@/lib/reino/motor");
    expect(FERRAMENTAS.map((f) => f.name)).toEqual(["listar_arquivos", "ler_arquivo", "buscar_no_codigo", "editar_arquivo", "escrever_arquivo", "apagar_arquivo"]);
  });
});
