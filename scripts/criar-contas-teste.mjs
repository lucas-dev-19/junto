// Cria (ou repara) três contas de teste já amigas entre si e com conversa aberta: português, espanhol e inglês.
// Com três amigos dá para testar grupos (Contatos → Criar grupo) e chamadas em grupo.
// Uso: npm run contas:teste        (lê .env.local; usa SÓ o projeto Supabase de TESTE)
// Pode rodar quantas vezes quiser: se a conta já existe, só ajusta a senha, o idioma e a amizade.
import { readFileSync, existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const SENHA = "Junto@2026teste";
const CONTAS = [
  { email: "teste.pt@example.com", username: "teste_pt", display_name: "Lucas (PT)", primary_language: "pt" },
  { email: "teste.es@example.com", username: "teste_es", display_name: "María (ES)", primary_language: "es" },
  { email: "teste.en@example.com", username: "teste_en", display_name: "John (EN)", primary_language: "en" },
];

function lerEnv(caminho = ".env.local") {
  if (!existsSync(caminho)) return {};
  const env = {};
  for (const linha of readFileSync(caminho, "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(linha);
    if (m && !linha.trim().startsWith("#")) env[m[1]] = m[2].replace(/^(["'])(.*)\1$/, "$2");
  }
  return env;
}

const env = { ...lerEnv(), ...Object.fromEntries(Object.entries(process.env).filter(([k]) => k.startsWith("NEXT_PUBLIC_SUPABASE") || k === "SUPABASE_SERVICE_ROLE_KEY")) };
const url = env.NEXT_PUBLIC_SUPABASE_URL, anon = env.NEXT_PUBLIC_SUPABASE_ANON_KEY, service = env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !anon || url.includes("SEU-PROJETO")) {
  console.error("✗ .env.local não encontrado ou sem NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY.\n  Rode este comando dentro da pasta do projeto, onde está o seu .env.local.");
  process.exit(1);
}

const opts = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const novoCliente = (chave = anon) => createClient(url, chave, opts);
const falhar = (msg) => { console.error(`\n✗ ${msg}`); process.exit(1); };

async function projetoNoAr() {
  try {
    const r = await fetch(`${url}/auth/v1/health`, { headers: { apikey: anon }, signal: AbortSignal.timeout(10_000) });
    if (r.status >= 500) return false;
    return true;
  } catch { return false; }
}

/** Garante a conta e devolve { id, client } já autenticado como ela. */
async function garantirConta(c) {
  const meta = { username: c.username, display_name: c.display_name, primary_language: c.primary_language };

  if (service) {
    // Com a chave de serviço: conta já confirmada, e a senha é sempre restaurada.
    const admin = novoCliente(service);
    const criado = await admin.auth.admin.createUser({ email: c.email, password: SENHA, email_confirm: true, user_metadata: meta });
    if (criado.error) {
      if (!/already|registered|exists/i.test(criado.error.message)) falhar(`Não consegui criar ${c.email}: ${criado.error.message}`);
      const lista = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
      const u = lista.data?.users?.find((x) => x.email === c.email);
      if (!u) falhar(`${c.email} já existe, mas não consegui localizar a conta.`);
      const up = await admin.auth.admin.updateUserById(u.id, { password: SENHA, email_confirm: true, user_metadata: meta });
      if (up.error) falhar(`Não consegui ajustar ${c.email}: ${up.error.message}`);
    }
  } else {
    // Sem a chave de serviço: cadastro normal. Precisa de "Confirm email" desligado no Supabase de TESTE.
    const tmp = novoCliente();
    const su = await tmp.auth.signUp({ email: c.email, password: SENHA, options: { data: meta } });
    if (su.error && !/already|registered/i.test(su.error.message)) falhar(`Não consegui criar ${c.email}: ${su.error.message}`);
  }

  const client = novoCliente();
  const login = await client.auth.signInWithPassword({ email: c.email, password: SENHA });
  if (login.error || !login.data.user) {
    const confirmar = /confirm/i.test(login.error?.message ?? "");
    falhar(confirmar
      ? `${c.email} existe, mas o e-mail não está confirmado.\n  Solução: no painel do Supabase (projeto TESTE) vá em Authentication > Sign In / Providers > Email, desligue "Confirm email" e rode de novo.\n  (Ou ponha a SUPABASE_SERVICE_ROLE_KEY no .env.local e rode de novo.)`
      : `Não consegui entrar com ${c.email}: ${login.error?.message ?? "erro desconhecido"}.\n  Se a conta foi criada com outra senha, apague-a em Authentication > Users e rode de novo.`);
  }
  const id = login.data.user.id;

  // Perfil: garante idioma e nome certos (caso a conta já existisse com outros dados).
  const { data: perfil, error: pe } = await client.from("profiles").select("primary_language, display_name").eq("id", id).maybeSingle();
  if (pe) falhar(`Não consegui ler o perfil de ${c.email}: ${pe.message}. O banco TESTE já recebeu a migration 0001?`);
  if (!perfil) falhar(`${c.email} entrou, mas não tem perfil. Rode as migrations no projeto TESTE (supabase/migrations/0001.sql).`);
  if (perfil.primary_language !== c.primary_language || perfil.display_name !== c.display_name) {
    const up = await client.from("profiles").update({ primary_language: c.primary_language, display_name: c.display_name }).eq("id", id);
    if (up.error) falhar(`Não consegui ajustar o perfil de ${c.email}: ${up.error.message}`);
  }
  // Contas fictícias, só no TESTE: aceitam a versão atual da Política de Privacidade para não parar na tela de aceite.
  const versao = /VERSAO_PRIVACIDADE = "([0-9-]+)"/.exec(readFileSync(new URL("../src/lib/privacidade.ts", import.meta.url), "utf8"))?.[1];
  if (!versao) falhar("Não achei VERSAO_PRIVACIDADE em src/lib/privacidade.ts.");
  {
    const ac = await client.rpc("aceitar_privacidade", { p_versao: versao });
    if (ac.error) falhar(`Não consegui registrar o aceite da política para ${c.email}: ${ac.error.message}. O TESTE já recebeu a migration 0011?`);
  }
  return { ...c, id, client };
}

async function amizadeEConversa(a, b) {
  const { data: existentes, error } = await a.client.from("friendships").select("id, requester_id, addressee_id, status").or(`and(requester_id.eq.${a.id},addressee_id.eq.${b.id}),and(requester_id.eq.${b.id},addressee_id.eq.${a.id})`);
  if (error) falhar(`Não consegui consultar amizades: ${error.message}`);
  let f = existentes?.[0];
  if (!f) {
    const ins = await a.client.from("friendships").insert({ requester_id: a.id, addressee_id: b.id }).select("id, requester_id, addressee_id, status").single();
    if (ins.error) falhar(`Não consegui criar a amizade: ${ins.error.message}`);
    f = ins.data;
  }
  if (f.status !== "accepted") {
    // Só quem recebeu o pedido pode aceitar.
    const quemAceita = f.addressee_id === a.id ? a : b;
    const up = await quemAceita.client.from("friendships").update({ status: "accepted" }).eq("id", f.id).eq("status", "pending").select("status");
    if (up.error || !up.data?.length) {
      const del = await quemAceita.client.from("friendships").delete().eq("id", f.id);
      if (del.error) falhar(`A amizade está "${f.status}" e não consegui refazê-la. Apague a linha em Table Editor > friendships e rode de novo.`);
      return amizadeEConversa(a, b);
    }
  }
  const conv = await a.client.rpc("start_conversation", { other: b.id });
  if (conv.error) falhar(`Não consegui abrir a conversa: ${conv.error.message}`);
  return conv.data;
}

console.log(`Supabase de teste: ${new URL(url).host}`);
if (!(await projetoNoAr())) {
  falhar("O Supabase não respondeu. Se o projeto está pausado (plano gratuito pausa após 7 dias parado), abra https://supabase.com/dashboard,\n  clique em \"Restore project\" no projeto TESTE, espere uns minutos e rode de novo.");
}
console.log(service ? "Modo: chave de serviço (contas já confirmadas)" : "Modo: cadastro normal (precisa de \"Confirm email\" desligado)");

const [a, b, c] = [await garantirConta(CONTAS[0]), await garantirConta(CONTAS[1]), await garantirConta(CONTAS[2])];
await amizadeEConversa(a, b);
await amizadeEConversa(a, c);
await amizadeEConversa(b, c);

console.log(`
✔ Pronto. Três contas de teste, já amigas entre si e com conversa aberta:

  Português   e-mail: ${a.email}   senha: ${SENHA}   (${a.display_name})
  Espanhol    e-mail: ${b.email}   senha: ${SENHA}   (${b.display_name})
  Inglês      e-mail: ${c.email}   senha: ${SENHA}   (${c.display_name})

Como testar a chamada de vídeo com tradução:
  1. npm run dev  e abra http://localhost:3000
  2. Janela normal: entre com a conta em português. Janela anônima: entre com a conta em espanhol.
  3. Numa das janelas abra a conversa e clique em "Vídeo". Na outra, clique em "Atender".
  4. Use fones. Fale em português: a outra janela ouve em espanhol (e vice-versa).

Como testar um grupo: com a conta em português, vá em Contatos → Criar grupo, marque María e John
e abra uma terceira janela (outro navegador ou perfil) com a conta em inglês.`);
process.exit(0);
