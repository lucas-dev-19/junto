// Aplica no diretório atual as alterações de arquivos feitas por um funcionário do Reino.
// Uso: node scripts/aplicar-alteracoes.mjs <alteracao.json>
// Recusa caminhos fora do repositório, workflows (.github/) e arquivos de segredos (.env*).
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve, sep } from "node:path";

export function caminhoPermitido(c) {
  const nome = c.split("/").pop() ?? "";
  return typeof c === "string"
    && /^[\w.\-/[\]()@ ]{1,300}$/.test(c)
    && !c.startsWith("/")
    && !c.split("/").includes("..")
    && !c.startsWith(".github/")
    && !c.startsWith(".git/")
    && !nome.startsWith(".env");
}

export function aplicar(alteracao, raiz = process.cwd()) {
  const feitos = [];
  for (const { caminho, conteudo } of alteracao.arquivos ?? []) {
    if (!caminhoPermitido(caminho)) throw new Error(`Caminho recusado: ${caminho}`);
    const alvo = resolve(raiz, caminho);
    if (!alvo.startsWith(resolve(raiz) + sep)) throw new Error(`Caminho fora do repositório: ${caminho}`);
    if (conteudo === null) { rmSync(alvo, { force: true }); feitos.push(`apagado ${caminho}`); }
    else { mkdirSync(dirname(alvo), { recursive: true }); writeFileSync(alvo, String(conteudo)); feitos.push(`escrito ${caminho}`); }
  }
  return feitos;
}

if (process.argv[2]) {
  const alteracao = JSON.parse(readFileSync(process.argv[2], "utf8"));
  for (const linha of aplicar(alteracao)) console.log(linha);
}
