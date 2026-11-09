# Publicar o Junto de graça

Tudo aqui usa planos gratuitos e nenhum passo pede cartão de crédito.

| Peça | Serviço gratuito | TESTE | PRINCIPAL |
|---|---|---|---|
| Código | GitHub, repositório privado | branch da semana, ex.: `s2_novembro` | `main` |
| Site | Vercel Hobby | deploy de *Preview* | deploy de *Production* |
| Banco e login | Supabase Free | projeto que já existe (`wkyzanpxhvgbywtmjqri`) | projeto novo `junto-principal` |
| Tradução | Gemini, nível gratuito | mesma chave | mesma chave |
| Chamadas fora da rede de casa | TURN da Cloudflare | mesma chave | mesma chave |

Fluxo: sua branch → branch da semana (TESTE) → `main` (PRINCIPAL). As regras estão em `CLAUDE.md`.

Faça primeiro a **Parte 1**: com ela você já consegue testar com outra pessoa. A **Parte 2** coloca o PRINCIPAL no ar.

---

## Parte 1: ambiente de TESTE

### 1. Supabase TESTE

Abra o projeto que já existe em https://supabase.com/dashboard.

1. **Chaves:** em *Project Settings → API Keys*, anote a chave **publishable** (`sb_publishable_...`) e a **secret** (`sb_secret_...`). A secret vai em `SUPABASE_SERVICE_ROLE_KEY` no `.env.local` e na Vercel. Ela grava as traduções.
2. **Senha do banco:** se não lembra, gere outra em *Project Settings → Database → Reset database password*. Use só letras e números para não precisar escapar caracteres na URL.
3. **String de conexão:** clique em **Connect**, no topo do projeto, e escolha **Session pooler**. Copie a URL, que tem este formato:
   `postgresql://postgres.wkyzanpxhvgbywtmjqri:SENHA@aws-?-REGIAO.pooler.supabase.com:5432/postgres`
   Troque `[YOUR-PASSWORD]` pela senha. Não use a "Direct connection": ela é só IPv6 e o GitHub Actions não consegue acessá-la.
4. **Login sem e-mail de confirmação:** em *Authentication → Sign In / Providers → Email*, desligue **Confirm email** e salve. No plano gratuito, o e-mail padrão do Supabase só é entregue para membros da sua equipe no Supabase. Sem isso, a outra pessoa não consegue criar conta.
5. **Endereços permitidos:** em *Authentication → URL Configuration → Redirect URLs*, adicione os dois endereços abaixo. Troque `SEU-SLUG` pelo final das URLs da Vercel, que aparece no passo 4, por exemplo `lucas-dev-19s-projects`.
   - `http://localhost:3000/**`
   - `https://*-SEU-SLUG.vercel.app/**`

### 2. GitHub: criar o banco do TESTE

O repositório é https://github.com/lucas-dev-19/junto.

1. Vá em *Settings → Secrets and variables → Actions → New repository secret*.
2. No nome, coloque `SUPABASE_DB_URL_TESTE`. No valor, cole a URL do Session pooler do passo 1.3.
3. Vá em *Actions → Banco de dados → Run workflow*, escolha a branch `s2_novembro` e clique em **Run workflow**.
4. Em cerca de 1 minuto, o passo "1. Migrar Supabase TESTE" fica verde. As tabelas do Junto aparecem em *Table Editor* no Supabase.

### 3. TURN gratuito da Cloudflare (recomendado)

Sem TURN, a chamada pode não conectar quando alguém está no 4G ou numa rede de empresa.

1. Crie uma conta gratuita em https://dash.cloudflare.com.
2. Abra **Realtime**, que antes se chamava *Calls*, depois **TURN Server**, e crie uma chave chamada `junto`.
3. Anote o **Turn Token ID** e o **API Token**. Eles vão em `CLOUDFLARE_TURN_KEY_ID` e `CLOUDFLARE_TURN_API_TOKEN`.
4. São 1.000 GB grátis por mês. Uma chamada só de áudio gasta cerca de 30 a 50 MB por hora.

Se a Cloudflare pedir cartão, pule este passo. A chamada funciona sem TURN na maioria das redes domésticas.

### 4. Vercel

1. Crie a conta em https://vercel.com/signup com **Continue with GitHub**, usando a conta `lucas-dev-19`. Escolha o plano **Hobby**, que é gratuito.
2. Clique em **Add New → Project** e importe `lucas-dev-19/junto`. Se o repositório não aparecer, clique para ajustar as permissões do app da Vercel no GitHub e libere o repositório `junto`.
3. Clique em **Deploy**. O deploy da `main` vai falhar, e isso é esperado: a `main` ainda só tem documentação. O app entra nela no merge da Parte 2.
4. Em *Settings → Environment Variables*, crie as variáveis abaixo marcando **só Preview**. Os valores são os do Supabase TESTE.

   | Nome | Valor |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | `https://wkyzanpxhvgbywtmjqri.supabase.co` |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | chave publishable do TESTE |
   | `SUPABASE_SERVICE_ROLE_KEY` | chave secret do TESTE (marque *Sensitive*) |
   | `GEMINI_API_KEY` | sua chave do Gemini (marque *Sensitive*) |
   | `CLOUDFLARE_TURN_KEY_ID` | do passo 3, se fez |
   | `CLOUDFLARE_TURN_API_TOKEN` | do passo 3, se fez (marque *Sensitive*) |

5. Em *Settings → Deployment Protection*, desative **Vercel Authentication** para os previews. Sem isso, a outra pessoa precisa de login na Vercel para abrir o site de teste.
6. Gere o deploy de teste. No seu computador, dentro da pasta do projeto, rode:
   ```bash
   git checkout s2_novembro
   git commit --allow-empty -m "Publicar teste"
   git push
   ```
   Em *Deployments*, a Vercel monta a branch `s2_novembro` em 2 a 3 minutos. A URL fixa da branch tem o formato `junto-git-…-SEU-SLUG.vercel.app`. Use o final dela para completar o passo 1.5.

### 5. Testar com outra pessoa

1. Mande a URL do preview para a outra pessoa. As duas precisam abrir em HTTPS: o microfone só funciona assim.
2. Cada um cria a conta em **Criar conta**, escolhendo o idioma principal. Use idiomas diferentes, por exemplo português e espanhol.
3. Um dos dois vai em **Contatos → Convidar por link → Criar link (vale 7 dias) → Copiar** e manda o link. O outro abre o link logado, e vocês viram amigos.
4. **Chat:** cada um escreve no próprio idioma e o outro recebe traduzido. Dá para tocar em "Ver original".
5. **Chamada:** clique em **Ligar**, permita o microfone e use fones para evitar eco. A tradução de voz e as legendas começam sozinhas.

---

## Parte 2: PRINCIPAL (produção)

1. **Supabase:** crie um projeto novo chamado `junto-principal`. O plano Free aceita 2 projetos ativos; a região São Paulo é a mais próxima. Guarde a senha do banco, só com letras e números.
2. No PRINCIPAL, repita os passos 1.1 a 1.4. No passo 1.5, use:
   - **Site URL:** o domínio de produção da Vercel, por exemplo `https://junto-SEU-SLUG.vercel.app`;
   - **Redirect URLs:** `https://junto-SEU-SLUG.vercel.app/**`.
3. **GitHub:** crie o segredo `SUPABASE_DB_URL_PRINCIPAL` com a URL do Session pooler do PRINCIPAL.
4. **Vercel:** crie as mesmas variáveis do passo 4.4, agora marcando **só Production**, com os valores do PRINCIPAL. `GEMINI_API_KEY` e as da Cloudflare podem ser as mesmas.
5. **Publicar:** no GitHub, abra o pull request **s2_novembro → main**, que já está criado, e clique em **Merge**. Em seguida, automaticamente:
   - o workflow "Banco de dados" aplica as migrations no TESTE e depois no PRINCIPAL;
   - a Vercel publica a `main` no domínio de produção.

---

## Dia a dia

1. Toda segunda-feira, a nova branch da semana sai da `main`. O nome aparece com `npm run semana`.
2. Mudanças entram por pull request na branch da semana. A Vercel publica um preview usando o Supabase TESTE.
3. Depois de testar, faça o pull request da branch da semana para a `main`.
4. Mudança no banco vira um arquivo novo em `supabase/migrations`, com o próximo número: `0002.sql`, `0003.sql`…

## Limites gratuitos e problemas comuns

| Situação | O que fazer |
|---|---|
| Supabase parado há 7 dias | O projeto é pausado. Reative no painel do Supabase com *Restore*. |
| "O limite gratuito do serviço de tradução foi atingido" | Cota do Gemini esgotada. Os limites ficam em https://aistudio.google.com/rate-limit; a cota diária volta à meia-noite do horário do Pacífico. |
| Privacidade | No nível gratuito, o Google pode usar o conteúdo enviado ao Gemini para melhorar os produtos dele. O aviso em *Ajustes* explica isso. |
| "Recuperar senha" não chega | O e-mail padrão do Supabase só atende a sua equipe, com limite de 2 por hora. Para liberar, configure SMTP gratuito, como Brevo ou Gmail, em *Authentication → Emails → SMTP Settings*. |
| Chamada conecta mas fica muda | Confira se a Cloudflare está configurada (passo 3) e se as duas pessoas permitiram o microfone. |
| Workflow "Banco de dados" vermelho | Abra o log. Se pedir o segredo, cadastre-o. Se disser que o commit não veio da branch da semana, alguém mexeu direto na `main`. |
| Testar só a chave do Gemini | `npm run testar:gemini` no seu computador. |
| Vercel Hobby | É para uso pessoal e não comercial, o que serve para teste. |
