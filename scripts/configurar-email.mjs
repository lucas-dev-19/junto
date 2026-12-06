#!/usr/bin/env node
// E-mails do login (recuperar senha, confirmar e-mail) nos dois Supabase: assunto e texto em português e, se houver
// credenciais SMTP no .env.local, o servidor de envio próprio.
//
//   npm run email:configurar            aplica no PRINCIPAL (site) e no TESTE
//   npm run email:configurar -- --checar   só mostra o que está diferente
//
// Por que SMTP: o envio padrão do Supabase só entrega para membros da organização no Supabase e no máximo 2 por hora.
// Para qualquer pessoa receber o e-mail de senha, o projeto precisa de um SMTP próprio (ver PUBLICAR.md, "E-mail").
// Variáveis opcionais no .env.local: SMTP_HOST, SMTP_PORTA, SMTP_USUARIO, SMTP_SENHA, SMTP_REMETENTE (e-mail), SMTP_NOME.
// Nenhum valor secreto é impresso.
import { readFileSync, existsSync } from "node:fs";

const PRINCIPAL_REF = "wkyzanpxhvgbywtmjqri";
const TESTE_REF = "cjmojhdgyzpxpwkmlpnk";
const SITE = "https://junto-omega.vercel.app";
const SO_CHECAR = process.argv.includes("--checar");

const env = existsSync(".env.local")
  ? Object.fromEntries(readFileSync(".env.local", "utf8").split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]))
  : {};
const token = process.env.SUPABASE_ACCESS_TOKEN || env.SUPABASE_ACCESS_TOKEN;
if (!token) { console.error("Falta SUPABASE_ACCESS_TOKEN no .env.local."); process.exit(1); }

const botao = (href, texto) => `<p style="margin:24px 0"><a href="${href}" style="background:#5B4FE0;color:#ffffff;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:700;display:inline-block">${texto}</a></p>`;
const corpo = (titulo, miolo) => `<div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#1D1B33;background:#F6F5FB;border-radius:16px">
<p style="font-size:22px;font-weight:800;color:#5B4FE0;margin:0 0 16px">junto</p>
<h2 style="margin:0 0 12px;font-size:20px">${titulo}</h2>
${miolo}
<p style="font-size:12px;color:#5F5C78;margin-top:24px">Você recebeu este e-mail porque alguém usou este endereço no Junto (${SITE.replace("https://", "")}).</p>
</div>`;

/** Textos em português. O e-mail de senha tem o assunto "Senha Junto", como o Lucas pediu em 03/12/2026. */
const TEXTOS = {
  mailer_subjects_recovery: "Senha Junto",
  mailer_templates_recovery_content: corpo("Crie uma nova senha",
    `<p>Recebemos um pedido para trocar a senha da sua conta no Junto.</p>${botao("{{ .ConfirmationURL }}", "Criar nova senha")}<p>O link vale por 1 hora. Se não foi você, ignore este e-mail: sua senha continua a mesma.</p>`),
  mailer_subjects_confirmation: "Confirme seu e-mail no Junto",
  mailer_templates_confirmation_content: corpo("Confirme seu e-mail",
    `<p>Falta só confirmar o seu e-mail para começar a conversar no Junto.</p>${botao("{{ .ConfirmationURL }}", "Confirmar e-mail")}`),
  mailer_subjects_magic_link: "Seu link de acesso ao Junto",
  mailer_templates_magic_link_content: corpo("Entrar no Junto",
    `<p>Use o botão abaixo para entrar na sua conta.</p>${botao("{{ .ConfirmationURL }}", "Entrar")}<p>Se não foi você, ignore este e-mail.</p>`),
  mailer_subjects_email_change: "Confirme seu novo e-mail no Junto",
  mailer_templates_email_change_content: corpo("Confirme seu novo e-mail",
    `<p>Confirme a troca do e-mail da sua conta no Junto para {{ .NewEmail }}.</p>${botao("{{ .ConfirmationURL }}", "Confirmar novo e-mail")}`),
};

function smtp() {
  const v = (k) => process.env[k] || env[k];
  const faltam = ["SMTP_HOST", "SMTP_USUARIO", "SMTP_SENHA", "SMTP_REMETENTE"].filter((k) => !v(k));
  if (faltam.length) return { config: null, faltam };
  return {
    config: {
      smtp_host: v("SMTP_HOST"), smtp_port: String(v("SMTP_PORTA") || "587"), smtp_user: v("SMTP_USUARIO"), smtp_pass: v("SMTP_SENHA"),
      smtp_admin_email: v("SMTP_REMETENTE"), smtp_sender_name: v("SMTP_NOME") || "Junto",
      smtp_max_frequency: 30, // segundos entre e-mails para o mesmo endereço
      rate_limit_email_sent: 60, // e-mails por hora no projeto (o plano grátis da Brevo dá 300 por dia)
    },
    faltam: [],
  };
}

async function sb(method, path, body) {
  const r = await fetch(`https://api.supabase.com${path}`, { method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  if (!r.ok) throw new Error(`${method} ${path}: HTTP ${r.status} ${(await r.text()).slice(0, 200)}`);
  return r.status === 204 ? null : r.json();
}

async function configurar(ref, nome, extra) {
  const atual = await sb("GET", `/v1/projects/${ref}/config/auth`);
  const { config: s } = smtp();
  // O Supabase grátis só aceita mudar assunto e texto dos e-mails com SMTP próprio ligado (ou já gravado antes).
  const podeTextos = !!s || !!atual.smtp_host;
  const desejado = { ...(podeTextos ? TEXTOS : {}), ...extra, ...(s ?? {}) };
  const diferentes = Object.keys(desejado).filter((k) => k !== "smtp_pass" && String(atual[k] ?? "") !== String(desejado[k]));
  if (s && !atual.smtp_pass) diferentes.push("smtp_pass");
  if (!podeTextos) console.log(`  ${nome}: assunto "Senha Junto" e textos em português ficam para quando o SMTP próprio for ligado (regra do Supabase grátis)`);
  if (!diferentes.length) return console.log(`  ${nome}: e-mails já configurados${atual.smtp_host ? " (com SMTP próprio)" : ""}`);
  console.log(`  ${nome}: ${SO_CHECAR ? "diferente" : "ajustando"}: ${diferentes.join(", ")}`);
  if (!SO_CHECAR) await sb("PATCH", `/v1/projects/${ref}/config/auth`, desejado);
}

console.log("E-mails do login");
await configurar(PRINCIPAL_REF, "PRINCIPAL (site)", { site_url: SITE });
await configurar(TESTE_REF, "TESTE (localhost)", {});
const { config, faltam } = smtp();
if (config) console.log(`  SMTP próprio: ${config.smtp_host}, remetente ${config.smtp_sender_name}`);
else console.log(`  SMTP próprio: não configurado (faltam ${faltam.join(", ")} no .env.local).\n  Sem ele, o Supabase só entrega e-mail para membros da organização, no máximo 2 por hora. Veja PUBLICAR.md, "E-mail".`);
