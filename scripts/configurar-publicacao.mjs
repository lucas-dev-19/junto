// Configuração única da publicação gratuita do Junto (Supabase + Vercel + GitHub).
// Uso (na pasta do projeto): npm run publicar:configurar   |   npm run publicar:checar
// Seguro para rodar de novo: reaproveita o que já existe e gera senhas novas de banco.
// Lê SUPABASE_ACCESS_TOKEN e VERCEL_TOKEN do .env.local. Nunca imprime segredos.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";

import sodium from "libsodium-wrappers";

const PROJ = process.cwd();
const SO_CHECAR = process.argv.includes("--checar");

const REPO = "lucas-dev-19/junto";
const NOME_PRINCIPAL = "junto-principal";
const DOMINIO_PRINCIPAL = "junto-lucasdev19.vercel.app";

// ---------------------------------------------------------------- utilitários
const envPath = join(PROJ, ".env.local");
const env = Object.fromEntries(readFileSync(envPath, "utf8").split(/\r?\n/)
  .map((l) => /^([A-Z0-9_]+)=(.*)$/.exec(l.trim())).filter(Boolean).map((m) => [m[1], m[2].trim()]));
const log = (...a) => console.log(...a);
const senha = () => randomBytes(24).toString("base64").replace(/[^A-Za-z0-9]/g, "").slice(0, 28) + "Jt7";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(base, token, method, path, body, { ok = [200, 201, 204], allow = [] } = {}) {
  const r = await fetch(base + path, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json", "User-Agent": "junto-setup" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await r.text();
  let data; try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!ok.includes(r.status) && !allow.includes(r.status)) {
    const msg = typeof data === "object" ? JSON.stringify(data).slice(0, 300) : String(data).slice(0, 300);
    throw new Error(`${method} ${base.replace(/https:\/\//, "")}${path.split("?")[0]} -> ${r.status} ${msg}`);
  }
  return { status: r.status, data };
}
const sb = (m, p, b, o) => api("https://api.supabase.com", env.SUPABASE_ACCESS_TOKEN, m, p, b, o);
const vc = (m, p, b, o) => api("https://api.vercel.com", env.VERCEL_TOKEN, m, p, b, o);
const ghToken = execSync("git credential fill", { input: "protocol=https\nhost=github.com\nusername=lucas-dev-19\n\n", env: { ...process.env, GCM_INTERACTIVE: "never" } })
  .toString().match(/^password=(.*)$/m)?.[1];
const gh = (m, p, b, o) => api("https://api.github.com", ghToken, m, p, b, o);

// ---------------------------------------------------------------- 0. tokens
if (!env.SUPABASE_ACCESS_TOKEN || !env.VERCEL_TOKEN) throw new Error("Faltam SUPABASE_ACCESS_TOKEN e/ou VERCEL_TOKEN no .env.local");
const { data: vUser } = await vc("GET", "/v2/user");
const teamId = vUser.user.defaultTeamId;
const q = teamId ? `teamId=${teamId}` : "";
const { data: orgs } = await sb("GET", "/v1/organizations");
const { data: projetos } = await sb("GET", "/v1/projects");
const refTeste = new URL(env.NEXT_PUBLIC_SUPABASE_URL).hostname.split(".")[0];
const teste = projetos.find((p) => p.ref === refTeste);
log(`Vercel: ${vUser.user.username} (time ${teamId ?? "pessoal"})`);
log(`Supabase: ${orgs.length} organização(ões); projetos: ${projetos.map((p) => `${p.name}[${p.ref}, ${p.status}, ${p.region}]`).join("; ")}`);
if (!teste) throw new Error(`O token do Supabase não enxerga o projeto TESTE ${refTeste}`);
const orgSlug = teste.organization_slug ?? orgs.find((o) => o.id === teste.organization_id)?.slug;
log(`TESTE: ${teste.name} [${teste.ref}] na organização ${orgSlug}`);
if (SO_CHECAR) { log("Tokens OK (modo --checar: nada foi alterado)."); process.exit(0); }

// ---------------------------------------------------------------- 1. Supabase PRINCIPAL
let principal = projetos.find((p) => p.name === NOME_PRINCIPAL && p.organization_slug === orgSlug);
const senhaPrincipal = senha();
if (!principal) {
  const ativos = projetos.filter((p) => p.organization_slug === orgSlug && !["INACTIVE", "REMOVED", "PAUSING"].includes(p.status));
  log(`Criando ${NOME_PRINCIPAL} em São Paulo (projetos ativos na organização: ${ativos.length})…`);
  ({ data: principal } = await sb("POST", "/v1/projects", {
    name: NOME_PRINCIPAL, organization_slug: orgSlug, db_pass: senhaPrincipal,
    region_selection: { type: "specific", code: "sa-east-1" },
  }));
} else {
  log(`PRINCIPAL já existe: ${principal.ref}`);
}
for (let i = 0; i < 60; i++) {
  const { data } = await sb("GET", `/v1/projects/${principal.ref}`);
  if (data.status === "ACTIVE_HEALTHY") break;
  if (i === 0 || i % 6 === 0) log(`  aguardando PRINCIPAL ficar pronto (${data.status})…`);
  if (i === 59) throw new Error(`PRINCIPAL não ficou pronto (${data.status})`);
  await sleep(10_000);
}
log(`PRINCIPAL pronto: ${principal.ref}`);

// ---------------------------------------------------------------- 2. chaves, senha do banco e pooler
async function chaves(ref) {
  let keys = [];
  for (let i = 0; i < 10; i++) {
    const r = await sb("GET", `/v1/projects/${ref}/api-keys?reveal=true`, undefined, { allow: [400, 404, 503] });
    if (r.status === 200 && Array.isArray(r.data) && r.data.length) { keys = r.data; break; }
    await sleep(6000);
  }
  for (const type of ["publishable", "secret"]) {
    if (!keys.some((k) => k.type === type)) {
      await sb("POST", `/v1/projects/${ref}/api-keys?reveal=true`, { type, name: type === "secret" ? "junto_servidor" : "junto_publica" });
      ({ data: keys } = await sb("GET", `/v1/projects/${ref}/api-keys?reveal=true`));
    }
  }
  const pub = keys.find((k) => k.type === "publishable")?.api_key;
  const sec = keys.find((k) => k.type === "secret")?.api_key;
  if (!pub || !sec || sec.includes("·")) throw new Error(`Não consegui ler as chaves do projeto ${ref}`);
  return { pub, sec };
}
async function urlDoBanco(ref, novaSenha) {
  await sb("PATCH", `/v1/projects/${ref}/database/password`, { password: novaSenha });
  const { data } = await sb("GET", `/v1/projects/${ref}/config/database/pooler`);
  const p = (Array.isArray(data) ? data : [data]).find((x) => x.database_type === "PRIMARY") ?? data[0];
  if (!p?.db_host || !p?.db_user) throw new Error(`Pooler sem host/usuário no projeto ${ref}`);
  return `postgresql://${p.db_user}:${encodeURIComponent(novaSenha)}@${p.db_host}:5432/${p.db_name || "postgres"}`;
}
const kTeste = await chaves(teste.ref);
const kPrincipal = await chaves(principal.ref);
const dbTeste = await urlDoBanco(teste.ref, senha());
const dbPrincipal = await urlDoBanco(principal.ref, senhaPrincipal);
log("Chaves e conexões dos dois bancos: ok (senhas novas, guardadas só nos segredos do GitHub)");

// ---------------------------------------------------------------- 3. Vercel
let proj = (await vc("GET", `/v9/projects/junto?${q}`, undefined, { allow: [404] })).data;
if (!proj?.id) ({ data: proj } = await vc("POST", `/v11/projects?${q}`, { name: "junto", framework: "nextjs" }));
const orgId = proj.accountId ?? teamId ?? vUser.user.id;
const envs = (target, url, k) => [
  ["NEXT_PUBLIC_SUPABASE_URL", url], ["NEXT_PUBLIC_SUPABASE_ANON_KEY", k.pub], ["SUPABASE_SERVICE_ROLE_KEY", k.sec],
  ["GEMINI_API_KEY", env.GEMINI_API_KEY], ["CLOUDFLARE_TURN_KEY_ID", env.CLOUDFLARE_TURN_KEY_ID], ["CLOUDFLARE_TURN_API_TOKEN", env.CLOUDFLARE_TURN_API_TOKEN],
].filter(([, v]) => v).map(([key, value]) => ({ key, value, type: "encrypted", target: [target] }));
await vc("POST", `/v10/projects/${proj.id}/env?upsert=true&${q}`, envs("production", `https://${principal.ref}.supabase.co`, kPrincipal));
const dom = await vc("POST", `/v10/projects/${proj.id}/domains?${q}`, { name: DOMINIO_PRINCIPAL }, { allow: [400, 409] });
if (dom.status >= 400 && !JSON.stringify(dom.data).includes("already")) throw new Error(`Domínio ${DOMINIO_PRINCIPAL}: ${JSON.stringify(dom.data).slice(0, 200)}`);
log(`Vercel: projeto ${proj.name} [${proj.id}] com as variáveis de Production (Supabase PRINCIPAL). Só a main é publicada.`);

// ---------------------------------------------------------------- 4. login sem confirmação de e-mail + endereços permitidos
await sb("PATCH", `/v1/projects/${teste.ref}/config/auth`, {
  // TESTE só é usado no localhost.
  mailer_autoconfirm: true, site_url: "http://localhost:3000", uri_allow_list: "http://localhost:3000/**",
});
await sb("PATCH", `/v1/projects/${principal.ref}/config/auth`, {
  mailer_autoconfirm: true, site_url: `https://${DOMINIO_PRINCIPAL}`, uri_allow_list: `https://${DOMINIO_PRINCIPAL}/**`,
});
log("Supabase: confirmação de e-mail desligada; TESTE liberado para o localhost e PRINCIPAL para o site");

// ---------------------------------------------------------------- 5. GitHub: segredos e variável
await sodium.ready;
const { data: pk } = await gh("GET", `/repos/${REPO}/actions/secrets/public-key`);
const selar = (v) => sodium.to_base64(sodium.crypto_box_seal(sodium.from_string(v), sodium.from_base64(pk.key, sodium.base64_variants.ORIGINAL)), sodium.base64_variants.ORIGINAL);
const segredos = {
  VERCEL_TOKEN: env.VERCEL_TOKEN, VERCEL_ORG_ID: orgId, VERCEL_PROJECT_ID: proj.id,
  SUPABASE_DB_URL_TESTE: dbTeste, SUPABASE_DB_URL_PRINCIPAL: dbPrincipal,
};
for (const [nome, valor] of Object.entries(segredos)) {
  await gh("PUT", `/repos/${REPO}/actions/secrets/${nome}`, { encrypted_value: selar(valor), key_id: pk.key_id });
}
log(`GitHub: segredos ${Object.keys(segredos).join(", ")} gravados`);

// ---------------------------------------------------------------- 6. .env.local (só TESTE, como manda o CLAUDE.md)
let local = readFileSync(envPath, "utf8");
const setLocal = (k, v) => { local = new RegExp(`^${k}=.*$`, "m").test(local) ? local.replace(new RegExp(`^${k}=.*$`, "m"), `${k}=${v}`) : `${local.trimEnd()}\n${k}=${v}\n`; };
setLocal("SUPABASE_SERVICE_ROLE_KEY", kTeste.sec);
setLocal("NEXT_PUBLIC_SUPABASE_ANON_KEY", kTeste.pub);
writeFileSync(envPath, local);
log(".env.local: chave secret do Supabase TESTE preenchida");

log(`
TESTE:          http://localhost:3000  (Supabase ${teste.ref})`);
log(`Site PRINCIPAL: https://${DOMINIO_PRINCIPAL}  (Supabase ${principal.ref})`);
log("Configuração concluída.");
