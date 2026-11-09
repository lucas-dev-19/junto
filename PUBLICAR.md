# Publicar o Junto de graça

Tudo aqui usa planos gratuitos e nenhum passo pede cartão de crédito.

| Ambiente | Onde roda | Banco e login | Branch |
|---|---|---|---|
| TESTE | só no seu computador: http://localhost:3000 | Supabase `wkyzanpxhvgbywtmjqri` | branch da semana e as outras |
| PRINCIPAL | site público: https://junto-lucasdev19.vercel.app | Supabase `junto-principal` | só a `main` |

**Só o código da `main` vai para o site.** O resto é testado no localhost.

Serviços gratuitos: Vercel Hobby para o site, Supabase Free para o banco e o login, Gemini para a tradução e Cloudflare para o TURN das chamadas. O código fica no GitHub, num repositório privado.

## Como a publicação funciona

Quem publica é o workflow **Publicar** do GitHub Actions. Ninguém precisa clicar em painel.

- **Push na branch da semana:** verifica o código e atualiza o banco TESTE, que o seu localhost usa. Não publica site.
- **Merge da branch da semana na `main`:** verifica o código e confere que ele veio da branch da semana. Depois atualiza o banco TESTE, atualiza o banco PRINCIPAL e publica o site.

Se uma etapa falha, as seguintes não rodam. Por isso nada chega ao PRINCIPAL sem passar pelo TESTE.

## Configuração inicial (uma vez só)

Você só precisa criar dois tokens. O resto é automático.

1. **Token do Supabase:** abra https://supabase.com/dashboard/account/tokens, clique em **Generate new token**, dê o nome `junto` e copie.
2. **Token da Vercel:**
   1. Crie a conta em https://vercel.com/signup com **Continue with GitHub**, usando a conta `lucas-dev-19`, no plano **Hobby**, que é gratuito.
   2. Abra https://vercel.com/account/tokens e crie um token chamado `junto-github`, no escopo da sua conta.
   3. Escolha a validade mais longa que aparecer e copie o token.
3. Cole os dois no `.env.local`, nas linhas que já estão lá. Não mande os tokens pelo chat.
   ```
   SUPABASE_ACCESS_TOKEN=cole_aqui
   VERCEL_TOKEN=cole_aqui
   ```
4. Rode `npm run publicar:configurar` ou peça ao Claude. O comando faz o seguinte, sem mostrar nenhum segredo:
   - cria o projeto Supabase `junto-principal` em São Paulo, se ele ainda não existir;
   - desliga a confirmação de e-mail nos dois projetos, porque o e-mail grátis do Supabase só chega para a sua equipe;
   - libera o localhost no login do TESTE e o endereço do site no login do PRINCIPAL;
   - cria o projeto na Vercel e grava as variáveis do site, que usa o Supabase PRINCIPAL;
   - gera senhas novas para os bancos e grava no GitHub os segredos que o workflow usa;
   - preenche a chave secret do Supabase TESTE no seu `.env.local`.

   Para só conferir os tokens, sem mudar nada, use `npm run publicar:checar`.

### TURN gratuito da Cloudflare (opcional, recomendado)

Sem TURN, a chamada pode não conectar quando alguém está no 4G ou numa rede de empresa.

1. Crie uma conta gratuita em https://dash.cloudflare.com.
2. Abra **Realtime**, depois **TURN Server**, e crie uma chave chamada `junto`.
3. Cole o Turn Token ID em `CLOUDFLARE_TURN_KEY_ID` e o API Token em `CLOUDFLARE_TURN_API_TOKEN`, no `.env.local`.
4. Rode `npm run publicar:configurar` de novo.

São 1.000 GB grátis por mês. Uma chamada só de áudio gasta cerca de 30 a 50 MB por hora.

## Testar no localhost

1. `npm run dev` e abra http://localhost:3000.
2. Para simular duas pessoas, use duas janelas, uma delas anônima, com dois e-mails e idiomas diferentes.
3. O banco TESTE recebe as migrations sozinho a cada push na branch da semana.

## Publicar no site

No GitHub, abra o pull request da branch da semana para a `main` e clique em **Merge**. O workflow Publicar faz o resto. Acompanhe em *Actions → Publicar*. Em poucos minutos o site é atualizado.

## Usar com outra pessoa

1. Mande o endereço do site para a outra pessoa. O microfone só funciona em HTTPS, e o site já usa HTTPS.
2. Cada um cria a conta em **Criar conta**, com um idioma principal diferente, por exemplo português e espanhol.
3. Um dos dois vai em **Contatos → Convidar por link → Criar link (vale 7 dias) → Copiar** e manda o link. O outro abre o link logado, e vocês viram amigos.
4. **Chat:** cada um escreve no próprio idioma e o outro recebe traduzido.
5. **Chamada:** clique em **Ligar**, permita o microfone e use fones.

## Dia a dia

1. Toda segunda-feira, a nova branch da semana sai da `main`. O nome aparece com `npm run semana`.
2. Mudanças entram por pull request na branch da semana e são testadas no localhost.
3. Depois de testar, faça o pull request da branch da semana para a `main`. Isso publica o site.
4. Mudança no banco vira um arquivo novo em `supabase/migrations`, com o próximo número: `0002.sql`, `0003.sql`…

## Limites gratuitos e problemas comuns

| Situação | O que fazer |
|---|---|
| Supabase parado há 7 dias | O projeto é pausado. Reative no painel do Supabase com *Restore*. |
| "O limite gratuito do serviço de tradução foi atingido" | Cota do Gemini esgotada. Os limites ficam em https://aistudio.google.com/rate-limit; a cota diária volta à meia-noite do horário do Pacífico. |
| Privacidade | No nível gratuito, o Google pode usar o conteúdo enviado ao Gemini para melhorar os produtos dele. O aviso em *Ajustes* explica isso. |
| "Recuperar senha" não chega | O e-mail padrão do Supabase só atende a sua equipe, com limite de 2 por hora. Para liberar, configure SMTP gratuito, como Brevo ou Gmail, em *Authentication → Emails → SMTP Settings*. |
| Chamada conecta mas fica muda | Configure o TURN da Cloudflare e confira se as duas pessoas permitiram o microfone. |
| Workflow Publicar vermelho | Abra o log da etapa que falhou. Se faltar segredo, rode `npm run publicar:configurar`. Se disser que o commit não veio da branch da semana, alguém mexeu direto na `main`. |
| Token da Vercel expirou | Crie outro, cole no `.env.local` e rode `npm run publicar:configurar`. |
| Testar só a chave do Gemini | `npm run testar:gemini`. |
| Vercel Hobby | É para uso pessoal e não comercial. |
