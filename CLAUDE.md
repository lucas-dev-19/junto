# Junto — regras do projeto

Chat 1:1 e chamadas de voz e vídeo (1:1 ou grupo de até 4) com tradução automática (o vídeo vai direto por WebRTC em malha; só o áudio é traduzido, uma sessão Gemini por interlocutor).
Next.js 15 (App Router) · React 19 · TypeScript · Tailwind 4 · Supabase · WebRTC · Google Gemini.
Toda a interface é em português do Brasil. O projeto deve continuar 100% gratuito.

## 1. Branches (obrigatório)

- `main` é a produção: Supabase PRINCIPAL e o site público na Vercel. **Só o código da `main` vai para o site.**
- Todas as outras branches são testadas só no localhost (`npm run dev`), com o Supabase TESTE.
- **Nunca** faça commit, push ou merge direto na `main`.
- A branch da semana se chama `s<N>_<mês>`. Veja o nome com `npm run semana`.
  - A semana vai de segunda a domingo e pertence ao mês da sua segunda-feira.
  - `N` é qual segunda-feira do mês começa a semana: a 1ª segunda é `s1`, a 2ª é `s2`, e assim por diante.
  - O mês vai em minúsculas e sem acento: `marco`, não `março`.
  - Exemplos: semana de 09/11/2026 é `s2_novembro`; semana de 30/11/2026 é `s5_novembro`.
- Fluxo de toda mudança:
  1. Se a branch da semana ainda não existe, crie a partir da `main` e envie para o GitHub.
  2. Crie a sua branch a partir da branch da semana, com nome curto e sem acento, por exemplo `ajuste-chat`.
  3. Abra pull request da sua branch para a branch da semana.
  4. Teste no localhost (`npm run dev`), que usa o Supabase TESTE.
  5. Só então abra pull request da branch da semana para a `main`.
- Não use a branch da semana como prefixo com barra, como `s2_novembro/ajuste`. O Git não aceita isso enquanto `s2_novembro` existir.
- O workflow "Regras de branch" reprova pull request para a `main` que não venha da branch da semana.
- O repositório é privado no plano gratuito, então o GitHub não bloqueia push direto na `main`. Respeitar o fluxo é obrigação nossa.

## 2. Supabase: dois projetos

| Projeto | Usado por |
|---|---|
| TESTE | só o localhost: `.env.local` no computador, para a branch da semana e as outras branches |
| PRINCIPAL | só o site público, publicado a partir da `main` |

- Tudo chega ao PRINCIPAL depois de passar pelo TESTE.
- Quem publica é o workflow **Publicar** (`.github/workflows/publicar.yml`). Não publique pela Vercel nem pelo painel.
  - Push na branch da semana: verifica e migra o banco TESTE. Não publica site.
  - Push na `main`: verifica e confere que veio de PR da branch da semana. Depois migra o TESTE, migra o PRINCIPAL e publica o site.
  - A Vercel não publica sozinha a partir do GitHub (`vercel.json` desliga isso). Só o workflow publica.
- A configuração inicial (Supabase, Vercel e segredos do GitHub) é feita por `npm run publicar:configurar`. Ele lê `SUPABASE_ACCESS_TOKEN` e `VERCEL_TOKEN` do `.env.local`. Detalhes em `PUBLICAR.md`.
- Nunca coloque chaves do PRINCIPAL no `.env.local`.
- Nunca rode SQL manualmente no PRINCIPAL. Toda mudança de banco é uma migration.

## 3. Migrations

- Ficam em `supabase/migrations/`, com nome **só de números**, 4 dígitos e em sequência: `0001.sql`, `0002.sql`, `0003.sql`.
- Confira os nomes com `npm run migrations:verificar`.
- Nunca edite uma migration que já foi para o GitHub. O script guarda o checksum e falha se o arquivo mudar. Crie a próxima.
- Não use `BEGIN`/`COMMIT` dentro do arquivo: `scripts/migrar.sh` já roda cada migration numa transação.
- Toda tabela nova precisa de RLS ligado e de policies. Se o app escuta mudanças em tempo real, adicione a tabela à publicação `supabase_realtime`.
- `tests/rls.test.ts` aplica todas as migrations num Postgres local (pglite). Adicione testes de RLS para tabelas novas.

## 4. Segredos

- `GEMINI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `CLOUDFLARE_TURN_KEY_ID` e `CLOUDFLARE_TURN_API_TOKEN` são só do servidor.
- Nunca use o prefixo `NEXT_PUBLIC_` em segredo. Esse prefixo envia o valor para o navegador.
- Nunca faça commit de `.env`, `.env.local` ou de qualquer `.env.*`; só `.env.example` entra no Git.
- Nunca mostre o valor de uma chave em log, teste, commit ou resposta.
- Código que lê segredo fica em rotas de API ou em `src/lib/gemini/server.ts` e `src/lib/ice.ts`. Esses arquivos nunca são importados por componente `"use client"`.

## 5. Inteligência artificial (Google Gemini)

- Use só o SDK oficial `@google/genai`. Não reintroduza a OpenAI nem outro provedor pago.
- Modelos padrão, todos do nível gratuito:
  - texto: `gemini-3.5-flash-lite`;
  - voz: `gemini-3.5-live-translate-preview`, com token efêmero emitido pelo servidor.
- A Live API e os tokens efêmeros usam `v1beta`. O aviso do SDK pedindo `v1alpha` está desatualizado.
- Não defina `temperature` nos modelos Gemini 3: o Google recomenda o padrão.
- Erros viram um `TranslationErrorReason` e uma mensagem simples de `src/lib/translation/errors.ts`. Nunca mostre detalhe técnico ao usuário.
- O modelo de voz transmite sem parar e não envia fim de turno. As legendas fecham por frase.
- Para conferir a chave e os modelos reais, use `npm run testar:gemini`. Ele gasta um pouco da cota gratuita.

## 6. Antes de abrir pull request

- `npm run typecheck`, `npm test` e `npm run build` precisam passar. O GitHub Actions roda tudo de novo.
- Faça mudanças pequenas e focadas. Não recrie o projeto, não mude o design sem necessidade e não remova funcionalidades.
- Não instale dependência sem necessidade.
- Atualize `README.md` ou `PUBLICAR.md` quando mudar a configuração ou o processo de publicação.

## 7. Custo zero

- Serviços usados, todos no plano gratuito:
  - Vercel Hobby;
  - Supabase Free, com 2 projetos;
  - Gemini, nível gratuito;
  - TURN da Cloudflare, 1.000 GB por mês;
  - GitHub Actions, 2.000 minutos por mês em repositório privado.
- Não adicione serviço, plano ou add-on pago sem pedir ao Lucas.
- O Supabase Free pausa projetos parados há 7 dias. Para reativar, use o painel do Supabase.

## Comandos

| Comando | O que faz |
|---|---|
| `npm run dev` | app local em http://localhost:3000 usando o Supabase TESTE |
| `npm run typecheck` / `npm test` / `npm run build` | verificações obrigatórias |
| `npm run semana` | mostra o nome da branch da semana |
| `npm run migrations:verificar` | confere os nomes das migrations |
| `npm run contas:teste` | cria/repara duas contas de teste (português e espanhol), já amigas e com conversa aberta, no Supabase TESTE |
| `npm run testar:gemini` | testa o Gemini real com a chave do `.env.local` |
| `npm run publicar:checar` / `npm run publicar:configurar` | confere os tokens / faz a configuração inicial da publicação |
