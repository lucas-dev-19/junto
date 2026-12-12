// Configuração da publicação gratuita do Junto (Supabase + Vercel + Cloudflare + GitHub).
// Uso (na pasta do projeto):  npm run publicar:checar      só lê e mostra o que falta
//                             npm run publicar:configurar  configura o que falta
// Seguro para rodar de novo: só mexe no que ainda não está configurado. Nunca imprime segredos.
// Regra do projeto: nada que custe dinheiro. Se algo puder gerar cobrança, o script para e avisa.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { execSync } from "node:child_process";
import { generateKeyPairSync, randomBytes } from "node:crypto";
import sodium from "libsodium-wrappers";

// ---------------------------------------------------------------- identidades fixas do projeto
const REPO = "lucas-dev-19/junto";
const PRINCIPAL_REF = "wkyzanpxhvgbywtmjqri"; // Supabase PRINCIPAL: usado só pelo site
const TESTE_REF = "cjmojhdgyzpxpwkmlpnk"; // Supabase TESTE ("Junto-Teste", organização Junto, plano Free): usado só pelo localhost
const VERCEL_ORG_ID = "team_fQc2uTS82cXyuJBwhbyMlnCJ";
const VERCEL_PROJECT_ID = "prj_ed3Hdi8yJ6uNouBGm7FQDnXtR1yS";
const SITE = "https://junto-omega.vercel.app";
const SITE_EQUIPE = "https://junto-lucas-a6f2.vercel.app";

const SO_CHECAR = process.argv.includes("--checar");
const envPath = join(process.cwd(), ".env.local");
const env = Object.fromEntries(readFileSync(envPath, "utf8").split(/\r?\n/)
  .map((l) => /^([A-Z0-9_]+)=(.*)$/.exec(l.trim())).filter(Boolean).map((m) => [m[1], m[2].trim()]));
const pendencias = [];
const log = (...a) => console.log(...a);
const senha = () => randomBytes(32).toString("base64").replace(/[^A-Za-z0-9]/g, "").slice(0, 32);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Par de chaves VAPID (P-256) em base64url: pública de 65 bytes, privada de 32 (mesmo formato de src/lib/push.ts). */
function parVapid() {
  const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const pub = publicKey.export({ format: "jwk" });
  const x = Buffer.from(pub.x, "base64url"), y = Buffer.from(pub.y, "base64url");
  return { publica: Buffer.concat([Buffer.from([4]), x, y]).toString("base64url"), privada: privateKey.export({ format: "jwk" }).d };
}

async function api(base, token, method, path, body, allow = []) {
  const r = await fetch(base + path, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json; charset=utf-8", Accept: "application/json", "User-Agent": "junto-setup" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await r.text();
  let data; try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (r.status >= 300 && !allow.includes(r.status)) {
    throw new Error(`${method} ${base.replace("https://", "")}${path.split("?")[0]} -> ${r.status} ${JSON.stringify(data).slice(0, 200)}`);
  }
  return { status: r.status, data };
}
const sb = (m, p, b, a) => api("https://api.supabase.com", env.SUPABASE_ACCESS_TOKEN, m, p, b, a);
const vc = (m, p, b, a) => api("https://api.vercel.com", env.VERCEL_TOKEN, m, p, b, a);
const cf = (m, p, b, a) => api("https://api.cloudflare.com/client/v4", env.CLOUDFLARE_API_TOKEN, m, p, b, a);
const ghToken = execSync("git credential fill", { input: "protocol=https\nhost=github.com\nusername=lucas-dev-19\n\n", env: { ...process.env, GCM_INTERACTIVE: "never" } })
  .toString().match(/^password=(.*)$/m)?.[1];
const gh = (m, p, b, a) => api("https://api.github.com", ghToken, m, p, b, a);
function setLocal(k, v) {
  let s = readFileSync(envPath, "utf8");
  const re = new RegExp(`^${k}=.*$`, "m");
  s = re.test(s) ? s.replace(re, `${k}=${v}`) : `${s.trimEnd()}\n${k}=${v}\n`;
  writeFileSync(envPath, s);
  env[k] = v;
}

// ---------------------------------------------------------------- GitHub
await sodium.ready;
const { data: pk } = await gh("GET", `/repos/${REPO}/actions/secrets/public-key`);
const { data: segredosAtuais } = await gh("GET", `/repos/${REPO}/actions/secrets`);
const temSegredo = (n) => segredosAtuais.secrets.some((s) => s.name === n);
async function gravarSegredo(nome, valor) {
  const sealed = sodium.to_base64(sodium.crypto_box_seal(sodium.from_string(valor), sodium.from_base64(pk.key, sodium.base64_variants.ORIGINAL)), sodium.base64_variants.ORIGINAL);
  await gh("PUT", `/repos/${REPO}/actions/secrets/${nome}`, { encrypted_value: sealed, key_id: pk.key_id });
  log(`  GitHub: segredo ${nome} gravado`);
}

// ---------------------------------------------------------------- Supabase: chaves, URL do banco e login
async function chaves(ref) {
  for (let i = 0; i < 10; i++) {
    const r = await sb("GET", `/v1/projects/${ref}/api-keys?reveal=true`, undefined, [400, 404, 503]);
    const keys = r.status === 200 && Array.isArray(r.data) ? r.data : [];
    const pub = keys.find((k) => k.type === "publishable")?.api_key;
    const sec = keys.find((k) => k.type === "secret")?.api_key;
    if (pub && sec && !sec.includes("·")) return { pub, sec };
    if (keys.length && !keys.some((k) => k.type === "secret")) await sb("POST", `/v1/projects/${ref}/api-keys`, { type: "secret", name: "junto_servidor" });
    await sleep(6000);
  }
  throw new Error(`Não consegui ler as chaves do projeto ${ref}`);
}
async function novaUrlDoBanco(ref) {
  const nova = senha();
  await sb("PATCH", `/v1/projects/${ref}/database/password`, { password: nova });
  const { data } = await sb("GET", `/v1/projects/${ref}/config/database/pooler`);
  const p = data.find((x) => x.database_type === "PRIMARY") ?? data[0];
  return `postgresql://${p.db_user}:${encodeURIComponent(nova)}@${p.db_host}:5432/${p.db_name || "postgres"}`;
}
async function login(ref, siteUrl, permitidos) {
  const { data: a } = await sb("GET", `/v1/projects/${ref}/config/auth`);
  const lista = permitidos.join(",");
  if (a.mailer_autoconfirm === true && a.site_url === siteUrl && a.uri_allow_list === lista) return log(`  Supabase ${ref}: login já configurado`);
  if (SO_CHECAR) return pendencias.push(`ajustar o login do Supabase ${ref}`);
  await sb("PATCH", `/v1/projects/${ref}/config/auth`, { mailer_autoconfirm: true, site_url: siteUrl, uri_allow_list: lista });
  log(`  Supabase ${ref}: confirmação de e-mail desligada, site ${siteUrl}`);
}

// ================================================================ 1. Supabase PRINCIPAL (site)
log("1. Supabase PRINCIPAL");
await sb("GET", `/v1/projects/${PRINCIPAL_REF}`);
await login(PRINCIPAL_REF, SITE, [`${SITE}/**`, `${SITE_EQUIPE}/**`]);
if (temSegredo("SUPABASE_DB_URL_PRINCIPAL")) log("  GitHub: SUPABASE_DB_URL_PRINCIPAL já existe");
else if (SO_CHECAR) pendencias.push("gravar SUPABASE_DB_URL_PRINCIPAL");
else await gravarSegredo("SUPABASE_DB_URL_PRINCIPAL", await novaUrlDoBanco(PRINCIPAL_REF));

// ================================================================ 2. Supabase TESTE (localhost)
log("2. Supabase TESTE");
// O projeto TESTE já existe (criado pelo Lucas no painel, plano Free). Aqui só conferimos o acesso.
let teste = null;
const t = await sb("GET", `/v1/projects/${TESTE_REF}`, undefined, [401, 403, 404]);
if (t.status === 200) teste = t.data;
else pendencias.push(`dar ao token do Supabase acesso ao projeto TESTE ${TESTE_REF} (organização Junto): hoje ele responde ${t.status}`);
if (teste) {
  for (let i = 0; i < 60; i++) {
    const { data } = await sb("GET", `/v1/projects/${teste.ref}`);
    if (data.status === "ACTIVE_HEALTHY") break;
    if (i % 6 === 0) log(`  aguardando o TESTE ficar pronto (${data.status})…`);
    await sleep(10_000);
  }
  await login(teste.ref, "http://localhost:3000", ["http://localhost:3000/**"]);
  if (temSegredo("SUPABASE_DB_URL_TESTE")) log("  GitHub: SUPABASE_DB_URL_TESTE já existe");
  else if (SO_CHECAR) pendencias.push("gravar SUPABASE_DB_URL_TESTE");
  else await gravarSegredo("SUPABASE_DB_URL_TESTE", await novaUrlDoBanco(teste.ref));
  // O .env.local passa a usar só o TESTE (regra: chaves do PRINCIPAL nunca no computador).
  if (!env.NEXT_PUBLIC_SUPABASE_URL?.includes(teste.ref)) {
    if (SO_CHECAR) pendencias.push(`apontar o .env.local para o TESTE (${teste.ref})`);
    else {
      const k = await chaves(teste.ref);
      setLocal("NEXT_PUBLIC_SUPABASE_URL", `https://${teste.ref}.supabase.co`);
      setLocal("NEXT_PUBLIC_SUPABASE_ANON_KEY", k.pub);
      setLocal("SUPABASE_SERVICE_ROLE_KEY", k.sec);
      log(`  .env.local agora usa o TESTE (${teste.ref})`);
    }
  } else log("  .env.local já usa o TESTE");
}

// ================================================================ 3. Cloudflare TURN (chamadas fora da rede de casa)
log("3. Cloudflare TURN");
if (env.CLOUDFLARE_TURN_KEY_ID && env.CLOUDFLARE_TURN_API_TOKEN) log("  chave de TURN já está no .env.local");
else if (!env.CLOUDFLARE_API_TOKEN) pendencias.push("TURN: falta CLOUDFLARE_API_TOKEN, ou CLOUDFLARE_TURN_KEY_ID + CLOUDFLARE_TURN_API_TOKEN, no .env.local");
else {
  const { data: contas } = await cf("GET", "/accounts");
  const conta = contas.result?.[0]?.id;
  const criar = SO_CHECAR ? null : await cf("POST", `/accounts/${conta}/calls/turn_keys`, { name: "junto" }, [401, 403]);
  if (SO_CHECAR) pendencias.push("criar a chave de TURN na Cloudflare");
  else if (criar.status !== 200 && criar.status !== 201) pendencias.push("TURN: o token da Cloudflare não pode criar chaves (precisa da permissão Realtime/Calls: Edit)");
  else {
    setLocal("CLOUDFLARE_TURN_KEY_ID", criar.data.result.uid);
    setLocal("CLOUDFLARE_TURN_API_TOKEN", criar.data.result.key);
    log("  chave de TURN criada e gravada no .env.local");
  }
}

// ================================================================ 3b. Notificações no localhost (chaves VAPID do TESTE)
log("3b. Notificações (VAPID)");
if (env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY) log("  chaves das notificações já estão no .env.local");
else if (SO_CHECAR) pendencias.push("criar as chaves das notificações (VAPID) no .env.local");
else {
  const par = parVapid();
  setLocal("NEXT_PUBLIC_VAPID_PUBLIC_KEY", par.publica);
  setLocal("VAPID_PRIVATE_KEY", par.privada);
  log("  chaves das notificações criadas e gravadas no .env.local");
}

// ================================================================ 4. Vercel (site = PRINCIPAL)
log("4. Vercel");
const { data: proj } = await vc("GET", `/v9/projects/${VERCEL_PROJECT_ID}?teamId=${VERCEL_ORG_ID}`);
const temEnv = (k) => (proj.env ?? []).some((e) => e.key === k && (e.target ?? []).includes("production"));
const faltando = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY", "GEMINI_API_KEY"].filter((k) => !temEnv(k));
if (faltando.length) pendencias.push(`Vercel: faltam variáveis de produção ${faltando.join(", ")}`);
if (env.CLOUDFLARE_TURN_KEY_ID && env.CLOUDFLARE_TURN_API_TOKEN && !temEnv("CLOUDFLARE_TURN_KEY_ID")) {
  if (SO_CHECAR) pendencias.push("Vercel: gravar as variáveis de TURN");
  else {
    await vc("POST", `/v10/projects/${VERCEL_PROJECT_ID}/env?upsert=true&teamId=${VERCEL_ORG_ID}`, ["CLOUDFLARE_TURN_KEY_ID", "CLOUDFLARE_TURN_API_TOKEN"]
      .map((key) => ({ key, value: env[key], type: "sensitive", target: ["production"] })));
    log("  Vercel: variáveis de TURN gravadas em produção (valem no próximo deploy)");
  }
} else log("  Vercel: variáveis de produção conferidas");
// Notificações (Web Push): um par de chaves VAPID para o site, diferente do par do localhost. Nunca é trocado depois
// de criado (trocar desliga as notificações de todo mundo até cada um abrir o app de novo).
if (!temEnv("VAPID_PRIVATE_KEY")) {
  if (SO_CHECAR) pendencias.push("Vercel: criar as chaves das notificações (VAPID)");
  else {
    const par = parVapid();
    await vc("POST", `/v10/projects/${VERCEL_PROJECT_ID}/env?upsert=true&teamId=${VERCEL_ORG_ID}`, [
      { key: "NEXT_PUBLIC_VAPID_PUBLIC_KEY", value: par.publica, type: "plain", target: ["production"] },
      { key: "VAPID_PRIVATE_KEY", value: par.privada, type: "sensitive", target: ["production"] },
    ]);
    log("  Vercel: chaves das notificações gravadas em produção (valem no próximo deploy)");
  }
} else log("  Vercel: chaves das notificações já existem");
// Publicação sem token no GitHub: um gancho da Vercel que só publica a main e não expira.
const NOME_GANCHO = "github-actions-publicar";
let gancho = (proj.link?.deployHooks ?? []).find((h) => h.name === NOME_GANCHO && h.ref === "main");
if (!gancho) {
  if (SO_CHECAR) pendencias.push("Vercel: criar o gancho de publicação da main");
  else {
    const { data } = await vc("POST", `/v1/projects/${VERCEL_PROJECT_ID}/deploy-hooks?teamId=${VERCEL_ORG_ID}`, { name: NOME_GANCHO, ref: "main" });
    gancho = (data.link?.deployHooks ?? []).find((h) => h.name === NOME_GANCHO);
    log("  Vercel: gancho de publicação da main criado");
  }
}
if (gancho && !temSegredo("VERCEL_DEPLOY_HOOK")) {
  if (SO_CHECAR) pendencias.push("gravar o segredo VERCEL_DEPLOY_HOOK"); else await gravarSegredo("VERCEL_DEPLOY_HOOK", gancho.url);
} else if (gancho) log("  GitHub: VERCEL_DEPLOY_HOOK já existe");
const v = await gh("GET", `/repos/${REPO}/actions/variables/SITE_URL`, undefined, [404]);
if (v.status === 404) { if (SO_CHECAR) pendencias.push("criar a variável SITE_URL"); else await gh("POST", `/repos/${REPO}/actions/variables`, { name: "SITE_URL", value: SITE }); }

// ---------------------------------------------------------------- resumo
log(pendencias.length ? `\nPendências:\n- ${pendencias.join("\n- ")}` : "\nTudo configurado.");
log(`Site: ${SITE}  (Supabase PRINCIPAL ${PRINCIPAL_REF})`);
log(`Localhost: http://localhost:3000  (Supabase TESTE ${teste ? teste.ref : "ainda não existe"})`);
