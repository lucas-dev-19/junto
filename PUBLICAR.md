# Publicar o Junto de graça

Tudo aqui usa planos gratuitos. Qualquer passo que possa custar dinheiro precisa da aprovação do Lucas antes.

| Ambiente | Onde roda | Supabase | Branch |
|---|---|---|---|
| PRINCIPAL | site público: https://junto-omega.vercel.app | `wkyzanpxhvgbywtmjqri` ("lucas-dev-19's Project", us-east-1) | só a `main` |
| TESTE | só no seu computador: http://localhost:3000 | `cjmojhdgyzpxpwkmlpnk` ("Junto-Teste", us-west-2) | branch da semana e as outras |

**Só o código da `main` vai para o site.** O resto é testado no localhost.

Serviços gratuitos: Vercel Hobby para o site (projeto `junto`, time `lucas-a6f2`), Supabase Free para o banco e o login, Gemini para a tradução e Cloudflare para o TURN das chamadas. O código fica no GitHub, num repositório público.

## Como a publicação funciona

Quem publica é o workflow **Publicar** do GitHub Actions.

- **Push na branch da semana:** verifica o código e atualiza o banco TESTE, que o seu localhost usa. Não publica site.
- **Merge da branch da semana na `main`:** verifica o código e confere que ele veio da branch da semana. Depois atualiza o banco TESTE e o banco PRINCIPAL. Por fim, chama o gancho de publicação da Vercel e espera a versão nova entrar no ar.

A publicação não depende de token: o gancho `VERCEL_DEPLOY_HOOK` só sabe publicar a `main` e não expira. A Vercel faz o build com as variáveis de produção que ela já guarda.

Se uma etapa falha, as seguintes não rodam. Por isso nada chega ao PRINCIPAL sem passar pelo TESTE.

A regra **main protegida** do GitHub completa isso: ninguém faz push direto na `main`, e o merge só sai com as verificações "Typecheck, testes e build" e "main só recebe a branch da semana" verdes. Não há exceção, nem para o dono do repositório.

## O que já está configurado

| Item | Situação |
|---|---|
| Vercel: projeto `junto` com as variáveis de produção do Supabase PRINCIPAL e do Gemini | pronto |
| Vercel: publicação automática pelo GitHub desligada (`vercel.json`); quem publica é o workflow | pronto |
| Supabase PRINCIPAL: cadastro sem confirmação de e-mail e login liberado para o site | pronto |
| Supabase PRINCIPAL: migrations aplicadas pelo workflow a cada publicação | pronto |
| GitHub: segredos `SUPABASE_DB_URL_PRINCIPAL`, `SUPABASE_DB_URL_TESTE` e `VERCEL_DEPLOY_HOOK`, e variável `SITE_URL` | pronto |
| GitHub: regra "main protegida"; GitHub Pages desligado | pronto |
| Supabase TESTE: cadastro sem confirmação de e-mail, login liberado para o localhost, segredo `SUPABASE_DB_URL_TESTE` e `.env.local` apontando para ele | pronto |
| TURN da Cloudflare: chave `junto` criada e variáveis gravadas na produção da Vercel | pronto |
| Notificações (Web Push): chaves VAPID do site na produção da Vercel (`NEXT_PUBLIC_VAPID_PUBLIC_KEY` e `VAPID_PRIVATE_KEY`) e outro par, só do localhost, no `.env.local` | pronto |

Os dois projetos Supabase ficam na organização **Junto**, no plano Free.

## Dar acesso total ao Claude

Cada token fica no `.env.local` do seu computador, que nunca vai para o Git. O arquivo já tem uma linha marcada com `>>> TROCAR` para cada um.

**GitHub e Gemini:** não precisa fazer nada. O Claude já tem acesso total ao repositório, e a chave do Gemini funciona.

### 1. Supabase

1. Entre em https://supabase.com/dashboard/account/tokens com a conta dona do projeto. Para criar projetos, ela precisa ser **Owner** ou **Administrator** da organização.
2. Clique no botão para gerar um token novo.
3. Dê o nome `claude-junto`.
4. Escolha a opção de **acesso total da conta**. Ela aparece com o selo **Legacy**, porque os tokens novos saem limitados por padrão.
   - Se preferir escolher as permissões uma por uma, marque **Read and write** em: Organizations, Projects, Database, Database config, Auth config, API keys, API key secrets e Project settings.
5. Escolha a validade mais longa que aparecer.
6. Gere o token e copie. Ele só aparece uma vez.
7. Cole no `.env.local`, na linha `SUPABASE_ACCESS_TOKEN=`, no lugar do valor antigo.

### 2. Vercel

1. Entre em https://vercel.com/account/tokens.
2. Dê o nome `claude-junto`.
3. Em **Scope**, escolha **Full Account**. O token atual foi criado com escopo de um projeto só; por isso ele não enxerga a sua conta.
4. Escolha a validade mais longa que aparecer e clique em **Create**.
5. Copie o token. Ele só aparece uma vez.
6. Cole no `.env.local`, na linha `VERCEL_TOKEN=`.
7. Esse token é só do Claude, no seu computador. A publicação pelo GitHub não usa token da Vercel.

### 3. Cloudflare

1. Entre em https://dash.cloudflare.com/profile/api-tokens e clique em **Create Token**.
2. Escolha criar um token personalizado, começando do zero, e não um modelo pronto.
3. Dê o nome `claude-junto-turn`.
4. Em **Permissions**, escolha **Account**, depois **Realtime Admin**, depois **Edit**. Se não aparecer, procure por **Calls** e escolha **Edit**.
5. Em **Account Resources**, escolha **Include** e a sua conta.
6. Deixe o resto como está, clique em **Continue to summary** e depois em **Create Token**.
7. Copie o token. Ele só aparece uma vez.
8. Cole no `.env.local`, na linha `CLOUDFLARE_API_TOKEN=`.

Não use a **Global API Key** da Cloudflare: ela dá controle total da conta, inclusive de cobrança, e o projeto só precisa do TURN.

### 4. Avisar o Claude

Salve o `.env.local` e avise o Claude. Ele confere cada token e roda `npm run publicar:configurar`, que:

- confere o acesso aos dois projetos Supabase;
- desliga a confirmação de e-mail no TESTE e libera o localhost;
- grava o segredo `SUPABASE_DB_URL_TESTE` no GitHub;
- troca o seu `.env.local` para o TESTE, porque as chaves do PRINCIPAL não ficam no computador;
- cria a chave de TURN e grava as variáveis dela na Vercel;
- cria as chaves das notificações (VAPID): um par no `.env.local` e outro, diferente, na produção da Vercel. Depois de criado, o par do site não é trocado: trocar desligaria as notificações de todo mundo até cada um abrir o Junto de novo.

Depois que tudo funcionar, apague os tokens antigos do Supabase e da Cloudflare nos mesmos painéis em que criou os novos.

Para só conferir, sem mudar nada, use `npm run publicar:checar`.

## E-mail (recuperar senha)

- `npm run email:configurar` corrige o endereço do site no PRINCIPAL e, com o SMTP ligado, deixa os e-mails do login em português nos dois Supabase, com o assunto **Senha Junto** no e-mail de senha. O Supabase grátis não deixa mudar assunto nem texto sem SMTP próprio.
- O envio padrão do Supabase só entrega para membros da organização no Supabase e no máximo 2 por hora. Para qualquer pessoa receber o e-mail, o projeto precisa de um servidor de envio (SMTP) próprio. A opção grátis recomendada é a **Brevo**: 300 e-mails por dia, sem cartão e sem domínio próprio.
- Para ligar:
  1. Crie a conta grátis em brevo.com com o e-mail que vai aparecer como remetente e confirme o e-mail.
  2. Em **SMTP & API → SMTP**, gere uma chave SMTP.
  3. Ponha no `.env.local`: `SMTP_HOST=smtp-relay.brevo.com`, `SMTP_PORTA=587`, `SMTP_USUARIO` (o login SMTP que a Brevo mostra), `SMTP_SENHA` (a chave SMTP) e `SMTP_REMETENTE` (o e-mail confirmado).
  4. Rode `npm run email:configurar`. Ele grava o SMTP nos dois Supabase e sobe o limite para 60 e-mails por hora.

## Google Search Console (aparecer no Google)

O site já está pronto para o Google: página inicial pública com título e descrição, `/robots.txt`, `/sitemap.xml` (só a apresentação, a Política de Privacidade e os Termos), imagem de compartilhamento e `noindex` em login, cadastro e no app. Falta só o dono do site provar ao Google que o site é dele:

1. Entre em https://search.google.com/search-console com a conta Google que vai cuidar do site e toque em **Adicionar propriedade**.
2. Escolha **Prefixo do URL** e digite `https://junto-omega.vercel.app` (ou o domínio novo, se mudar). O tipo **Domínio** não serve para endereço `.vercel.app`.
3. Em **Outros métodos de verificação**, escolha **Tag HTML**. O Google mostra algo como `<meta name="google-site-verification" content="CÓDIGO" />`. Copie só o **CÓDIGO** (não é segredo, mas não precisa ir para o Git).
4. Grave o código na Vercel, projeto `junto`, ambiente **Production**, como a variável `GOOGLE_SITE_VERIFICATION`. O Claude faz isso pela API se você mandar o código no chat. O código não fica no repositório: `src/lib/site.ts` lê a variável e o layout gera a tag sozinho.
5. Publique (a variável só entra numa versão nova do site) e toque em **Verificar** no Search Console.
6. Em **Sitemaps**, envie `sitemap.xml`. Em **Inspeção de URL**, peça a indexação de `/`.
7. O Google leva de alguns dias a algumas semanas para mostrar o site na busca.

Mudou de domínio? Grave `SITE_URL` na Vercel com o endereço novo (sem barra no fim): canonical, sitemap, robots e Open Graph passam a usar ele.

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

1. A semana vai de quarta a terça. O nome da branch aparece com `npm run semana`.
2. Mudanças entram por pull request na branch da semana e são testadas no localhost.
3. Toda quarta é dia de consolidação: o pull request da branch da semana para a `main` é aberto com um resumo e espera a sua aprovação. O merge publica o site.
4. Depois do merge, a branch da nova semana sai da `main` atualizada. Se você adiar, o trabalho continua na branch anterior.
5. Mudança no banco vira um arquivo novo em `supabase/migrations`, com o próximo número: `0006.sql`, `0007.sql`…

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
| Etapa "Site PRINCIPAL" vermelha | A Vercel não pôs a versão nova no ar em 15 minutos. Veja o build no painel da Vercel. Se o gancho sumiu, `npm run publicar:configurar` cria outro. |
| Vercel Hobby | É para uso pessoal e não comercial. |
