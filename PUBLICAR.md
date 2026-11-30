# Publicar o Junto de graça

Tudo aqui usa planos gratuitos. Qualquer passo que possa custar dinheiro precisa da aprovação do Lucas antes.

| Ambiente | Onde roda | Supabase | Branch |
|---|---|---|---|
| PRINCIPAL | site público: https://junto-omega.vercel.app | `wkyzanpxhvgbywtmjqri` ("lucas-dev-19's Project", us-east-1) | só a `main` |
| TESTE | só no seu computador: http://localhost:3000 | `junto-teste`, em São Paulo, **ainda não criado** | branch da semana e as outras |

**Só o código da `main` vai para o site.** O resto é testado no localhost.

Serviços gratuitos: Vercel Hobby para o site (projeto `junto`, time `lucas-a6f2`), Supabase Free para o banco e o login, Gemini para a tradução e Cloudflare para o TURN das chamadas. O código fica no GitHub, num repositório público.

## Como a publicação funciona

Quem publica é o workflow **Publicar** do GitHub Actions.

- **Push na branch da semana:** verifica o código e atualiza o banco TESTE, que o seu localhost usa. Não publica site.
- **Merge da branch da semana na `main`:** verifica o código e confere que ele veio da branch da semana. Depois atualiza o banco TESTE, atualiza o banco PRINCIPAL e publica o site na Vercel.

Se uma etapa falha, as seguintes não rodam. Por isso nada chega ao PRINCIPAL sem passar pelo TESTE.

A regra **main protegida** do GitHub completa isso: ninguém faz push direto na `main`, e o merge só sai com as verificações "Typecheck, testes e build" e "main só recebe a branch da semana" verdes. Não há exceção, nem para o dono do repositório.

## O que já está configurado

| Item | Situação |
|---|---|
| Vercel: projeto `junto` com as variáveis de produção do Supabase PRINCIPAL e do Gemini | pronto |
| Vercel: publicação automática pelo GitHub desligada (`vercel.json`); quem publica é o workflow | pronto |
| Supabase PRINCIPAL: cadastro sem confirmação de e-mail e login liberado para o site | pronto |
| Supabase PRINCIPAL: migration 0001 registrada; 0002 a 0004 entram pelo workflow | pronto |
| GitHub: segredos `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, `SUPABASE_DB_URL_PRINCIPAL` e variável `SITE_URL` | pronto |
| GitHub: regra "main protegida"; GitHub Pages desligado | pronto |
| Supabase TESTE (`junto-teste`) e segredo `SUPABASE_DB_URL_TESTE` | **falta**: o token do Supabase precisa de permissão de organização |
| TURN da Cloudflare | **falta**: o token da Cloudflare precisa da permissão Realtime/Calls: Edit |

Enquanto o TESTE não existir, o workflow Publicar para na etapa "Banco TESTE", e nada novo chega ao site.

## Configurar o que falta

Os tokens ficam no `.env.local` do seu computador, que nunca vai para o Git.

1. **Supabase:** em https://supabase.com/dashboard/account/tokens, crie um token com acesso à organização. Ele precisa poder ler a organização e criar projetos. Cole em `SUPABASE_ACCESS_TOKEN`.
2. **Cloudflare:** em https://dash.cloudflare.com/profile/api-tokens, crie um token com a permissão **Realtime / Calls: Edit** na sua conta e cole em `CLOUDFLARE_API_TOKEN`. Outra opção é criar a chave em *Realtime → TURN Server* e colar o ID em `CLOUDFLARE_TURN_KEY_ID` e o token em `CLOUDFLARE_TURN_API_TOKEN`.
3. Rode `npm run publicar:configurar` ou peça ao Claude. Ele:
   - confere se a organização do Supabase é gratuita e só então cria o `junto-teste`. Se não for gratuita, para e avisa;
   - desliga a confirmação de e-mail no TESTE e libera o localhost;
   - grava o segredo `SUPABASE_DB_URL_TESTE` no GitHub;
   - troca o seu `.env.local` para o TESTE, porque as chaves do PRINCIPAL não ficam no computador;
   - cria a chave de TURN e grava as variáveis dela na Vercel.

Para só conferir, sem mudar nada, use `npm run publicar:checar`.

## Testar no localhost

1. `npm run dev` e abra http://localhost:3000.
2. `npm run contas:teste` cria duas contas de teste, em português e espanhol, já amigas e com conversa aberta.
3. O banco TESTE recebe as migrations sozinho a cada push na branch da semana.

## Publicar no site

No GitHub, abra o pull request da branch da semana para a `main` e faça o merge quando as verificações ficarem verdes. O workflow Publicar faz o resto; acompanhe em *Actions → Publicar*.

## Usar com outra pessoa

1. Mande https://junto-omega.vercel.app para a outra pessoa. O microfone e a câmera só funcionam em HTTPS, e o site já usa HTTPS.
2. Cada um cria a conta em **Criar conta**, com um idioma principal diferente.
3. Um dos dois vai em **Contatos → Convidar por link → Criar link (vale 7 dias) → Copiar** e manda o link. O outro abre o link logado, e vocês viram amigos.
4. **Chat:** cada um escreve no próprio idioma e o outro recebe traduzido.
5. **Chamada:** clique em **Ligar**, permita microfone e câmera e use fones.

## Dia a dia

1. Toda segunda-feira, a nova branch da semana sai da `main`. O nome aparece com `npm run semana`.
2. Mudanças entram por pull request na branch da semana e são testadas no localhost.
3. Depois de testar, faça o pull request da branch da semana para a `main`. Isso publica o site.
4. Mudança no banco vira um arquivo novo em `supabase/migrations`, com o próximo número: `0005.sql`, `0006.sql`…

## Limites gratuitos e problemas comuns

| Situação | O que fazer |
|---|---|
| Supabase parado há 7 dias | O workflow Saúde do site gera atividade a cada 6 h. Se mesmo assim pausar, reative no painel do Supabase. |
| "O limite gratuito do serviço de tradução foi atingido" | Cota do Gemini esgotada. A cota diária volta à meia-noite do horário do Pacífico. |
| Privacidade | No nível gratuito, o Google pode usar o conteúdo enviado ao Gemini para melhorar os produtos dele. O aviso em *Ajustes* explica isso. |
| "Recuperar senha" não chega | O e-mail padrão do Supabase só atende a equipe do projeto, com limite de 2 por hora. Para liberar, configure SMTP gratuito, como Brevo ou Gmail, em *Authentication → Emails → SMTP Settings*. |
| Chamada conecta mas fica muda ou sem vídeo | Falta o TURN da Cloudflare, ou alguém não permitiu microfone e câmera. |
| Workflow Publicar vermelho | Abra o log da etapa que falhou. Se faltar segredo, rode `npm run publicar:configurar`. |
| Merge bloqueado na `main` | A regra "main protegida" exige PR da branch da semana com as verificações verdes. |
| Token da Vercel expirou | Crie outro, cole no `.env.local` e rode `npm run publicar:configurar`. |
| Vercel Hobby | É para uso pessoal e não comercial. |
