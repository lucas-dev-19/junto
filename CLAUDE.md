# Junto — regras do projeto

Chat 1:1 e em grupo (até 4 pessoas) e chamadas de voz e vídeo (1:1 ou grupo de até 4) com tradução automática. O vídeo vai direto por WebRTC em malha; só o áudio é traduzido, com uma sessão Gemini por interlocutor.
Next.js 15 (App Router) · React 19 · TypeScript · Tailwind 4 · Supabase · WebRTC · Google Gemini.
Toda a interface e toda a comunicação com o Lucas são em português do Brasil. O projeto deve continuar 100% gratuito.

## 0. Antes de qualquer mudança

1. Rode `git status` e `git branch --show-current`. Não comece com alterações pendentes de outra tarefa.
2. Confira a branch da semana com `npm run semana`. Se ela não existir no GitHub e a semana anterior já foi consolidada na `main`, crie a nova a partir da `main` atualizada. Se a anterior ainda não foi para a `main`, continue nela e avise o Lucas.
3. Crie a branch de trabalho a partir da branch da semana.
4. Ao terminar: `npm run typecheck`, `npm test` e `npm run build` passando, commit, push e pull request para a branch da semana.

## 1. Ambientes

| Ambiente | Onde roda | Supabase | Branches |
|---|---|---|---|
| TESTE | só no localhost (`npm run dev`) | `cjmojhdgyzpxpwkmlpnk` ("Junto-Teste") | branch da semana e branches de trabalho |
| PRINCIPAL | site público: https://junto-omega.vercel.app | `wkyzanpxhvgbywtmjqri` | só a `main` |

- **Só o código da `main` vai para o site.** Todo o resto é testado no localhost.
- Nunca coloque chaves do PRINCIPAL no `.env.local`.

## 2. Branches e pull requests

- A branch da semana se chama `s<N>_<mês>`:
  - a semana vai de quarta a terça e pertence ao mês da sua quarta-feira;
  - `N` é qual quarta-feira do mês começa a semana: a 1ª quarta é `s1`, a 2ª é `s2`, e assim por diante;
  - o mês vai em minúsculas e sem acento: `marco`, não `março`;
  - exemplos: semana de 02/12/2026 é `s1_dezembro`; semana de 30/12/2026 é `s5_dezembro`;
  - até 01/12/2026 a semana começava na segunda; a `s5_novembro` é a última nesse formato.
- Toda quarta é dia de consolidação da semana que termina:
  1. conferir os commits, o diff e as verificações da branch da semana;
  2. abrir o pull request dela para a `main` com um resumo do que muda;
  3. pedir a aprovação do Lucas, que decide se publica, adia ou recusa;
  4. depois do merge, criar a branch da nova semana a partir da `main` atualizada.
  Se o Lucas adiar ou recusar, o trabalho continua na branch anterior.
- Fluxo obrigatório de toda mudança:
  1. branch de trabalho, criada a partir da branch da semana, com nome curto e sem acento, por exemplo `ajuste-chat`;
  2. pull request da branch de trabalho para a branch da semana;
  3. teste no localhost;
  4. pull request da branch da semana para a `main`. Esse é o único caminho até o site.
- Não use a branch da semana como prefixo com barra, como `s2_novembro/ajuste`. O Git não aceita isso enquanto `s2_novembro` existir.
- **Nunca** faça commit, push ou merge direto na `main`.
- **Nunca** faça merge de pull request com verificação vermelha. "Regras de branch" vermelho significa que o PR está indo para o lugar errado: feche e abra de novo para a branch da semana.
- O repositório é público, por decisão do Lucas em 30/11/2026. A regra **main protegida** do GitHub bloqueia push direto, apagar a `main` e merge sem as verificações "Typecheck, testes e build" e "main só recebe a branch da semana" verdes. Ninguém tem exceção.
- A regra **branches da semana protegidas** (`s?_*`) impede apagar ou reescrever (force push) as branches da semana.
- Depois do merge na branch da semana, a branch de trabalho pode ser apagada. As branches da semana ficam como histórico.
- Commits e pull requests em português, com título curto que diga o que muda. Um assunto por commit.

## 3. O que o Claude pode fazer sozinho e o que precisa pedir

**Dinheiro: qualquer coisa que possa gerar cobrança precisa da aprovação do Lucas antes.** Isso inclui:

- criar projeto, recurso ou serviço em conta ou plano pago;
- mudar plano, ligar add-on, comprar domínio ou cadastrar cartão;
- qualquer ação que faça um serviço passar do limite gratuito.

Na dúvida se algo custa, pergunte antes de fazer.

**Automação: o Lucas pediu em 30/11/2026 que tudo seja automatizado.** Ele não deve precisar criar token nem clicar em painel para usar a versão nova. O Claude cuida sozinho das credenciais de automação e dos ajustes de configuração. Publicar no site continua precisando do ok do Lucas.

| Pode fazer sem perguntar | Precisa da confirmação do Lucas |
|---|---|
| Ler código, configurações, logs, segredos cadastrados (só os nomes) e o estado de qualquer serviço | Qualquer coisa que possa custar dinheiro (veja acima) |
| Criar branches, commits, pushes e pull requests para a branch da semana | Merge na `main`, ou seja, publicar no site |
| Fazer merge de branch de trabalho na branch da semana, com verificações verdes | Qualquer mudança no Supabase PRINCIPAL fora do workflow Publicar |
| Rodar testes, build e o app no localhost | Apagar projeto, banco, dados, branch da semana ou repositório |
| Mudar configurações do Supabase TESTE e aplicar migrations nele | Mudar a visibilidade do repositório |
| Criar e trocar credenciais de automação, como ganchos, segredos do GitHub e chaves de serviço, e gravar variáveis na Vercel | |

- Nunca mostre o valor de um token ou chave: nem em resposta, log, commit, teste ou descrição de PR.
- Se algo parecer errado no estado dos serviços, por exemplo um merge fora do fluxo ou um site fora do ar, avise antes de corrigir.

## 4. Acessos do Claude

| Serviço | Como o Claude acessa | Credencial | Permissão necessária |
|---|---|---|---|
| Git e GitHub | git e API REST do GitHub | login `lucas-dev-19` no Gerenciador de Credenciais do Windows | escopos `repo` e `workflow` |
| Vercel (projeto `junto`, time `lucas-a6f2`) | API REST e `npx vercel` | `VERCEL_TOKEN` no `.env.local` | Scope **Full Account** |
| Supabase | API de gestão (`api.supabase.com`) | `SUPABASE_ACCESS_TOKEN` no `.env.local` | acesso total da conta, ou Read and write em Organizations, Projects, Database, Database config, Auth config, API keys e API key secrets |
| Google Gemini | SDK `@google/genai` | `GEMINI_API_KEY` no `.env.local` | chave do Google AI Studio |
| Cloudflare: conta | API da Cloudflare, para criar a chave de TURN | `CLOUDFLARE_API_TOKEN` no `.env.local` | Account > **Realtime Admin** > Edit; nunca a Global API Key |
| Cloudflare: TURN | API do Cloudflare Realtime | `CLOUDFLARE_TURN_KEY_ID` e `CLOUDFLARE_TURN_API_TOKEN` no `.env.local` | criados pelo Claude |

- Passo a passo para criar cada token: `PUBLICAR.md`, seção "Dar acesso total ao Claude".
- O GitHub Actions não usa token da Vercel. Ele publica pelo gancho `VERCEL_DEPLOY_HOOK`, que só publica a `main` e não expira.
- `gh`, Vercel CLI, Supabase CLI e `psql` não estão instalados. Use as APIs REST ou `npx`.
- Os tokens do `.env.local` são do Lucas. Use para a tarefa pedida e nada além.

## 5. Publicação e workflows (GitHub Actions)

| Workflow | Quando roda | O que faz |
|---|---|---|
| Verificações | todo pull request e push na branch da semana | migrations, typecheck, testes e build |
| Regras de branch | todo pull request | reprova PR para a `main` que não venha da branch da semana |
| Publicar | push na branch da semana e na `main` | branch da semana: migra o TESTE. `main`: confere a origem, migra o TESTE, migra o PRINCIPAL, chama o gancho da Vercel e espera a versão nova entrar no ar |
| Funcionários | a cada 5 min e manual | pega as alterações de código feitas pelos funcionários do Reino, roda typecheck, testes e build numa branch de trabalho e, se passar, abre o PR e integra na branch da semana. Nunca toca na `main` |
| Saúde do site | a cada 6 h | consulta `/api/health` em `SITE_URL` e gera atividade no Supabase |

- Quem publica o site é só o workflow **Publicar**. Não publique pela Vercel nem pelo painel, nem com "Redeploy"; `vercel.json` desliga a publicação automática pelo GitHub.
- O GitHub Pages fica desligado: ele não roda o app, só exporia os arquivos do repositório.
- Workflows só usam ações da própria GitHub (`actions/*`). O repositório bloqueia as outras, e `tests/seguranca.test.ts` confere.
- Conexão direta com o banco (`psql`) sempre com `PGSSLMODE=require`. O TESTE recusa conexão sem SSL.
- Tudo chega ao PRINCIPAL depois de passar pelo TESTE. Se uma etapa do Publicar falha, as seguintes não rodam.
- A configuração da publicação é feita por `npm run publicar:configurar`. Ele confere os dois Supabase, grava as variáveis na Vercel, cria o gancho de publicação e grava os segredos no GitHub. Detalhes em `PUBLICAR.md`.
- Segredos do GitHub usados pelo Publicar: `SUPABASE_DB_URL_TESTE`, `SUPABASE_DB_URL_PRINCIPAL` e `VERCEL_DEPLOY_HOOK`. Variável usada pelo Publicar e pelo Saúde do site: `SITE_URL`.

## 6. Banco de dados e migrations

- Ficam em `supabase/migrations/`, com nome **só de números**, 4 dígitos e em sequência: `0001.sql`, `0002.sql`, `0003.sql`.
- Confira os nomes com `npm run migrations:verificar`.
- Nunca edite uma migration que já foi para o GitHub. O script guarda o checksum e falha se o arquivo mudar. Crie a próxima.
- Não use `BEGIN`/`COMMIT` dentro do arquivo: `scripts/migrar.sh` já roda cada migration numa transação.
- Toda tabela nova precisa de RLS ligado e de policies. Se o app escuta mudanças em tempo real, adicione a tabela à publicação `supabase_realtime`.
- `tests/rls.test.ts` aplica todas as migrations num Postgres local (pglite). Adicione testes de RLS para tabelas novas.
- Nunca rode SQL manualmente no PRINCIPAL. No TESTE, prefira o workflow; SQL manual só para investigar, nunca para mudar estrutura.

## 7. Segredos

- `GEMINI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `CLOUDFLARE_TURN_KEY_ID`, `CLOUDFLARE_TURN_API_TOKEN` e `VAPID_PRIVATE_KEY` são só do servidor. `NEXT_PUBLIC_VAPID_PUBLIC_KEY` é pública de propósito (o navegador a entrega ao serviço de push). `SUPABASE_ACCESS_TOKEN`, `VERCEL_TOKEN` e `CLOUDFLARE_API_TOKEN` são só do computador do Lucas e dos segredos do GitHub.
- O repositório é público: nada secreto pode entrar em código, teste, documentação, issue ou descrição de PR.
- Nunca use o prefixo `NEXT_PUBLIC_` em segredo. Esse prefixo envia o valor para o navegador.
- Nunca faça commit de `.env`, `.env.local` ou de qualquer `.env.*`; só `.env.example` entra no Git.
- Content-Security-Policy com nonce, gerada no middleware (`src/lib/seguranca.ts`). Origem externa nova no navegador (outro serviço, CDN, imagem de fora) só funciona se entrar em `politicaDeSeguranca`, com o motivo no comentário. Script inline novo precisa do nonce (`headers().get(HEADER_NONCE)`). Nunca use `'unsafe-inline'` ou `'unsafe-eval'` em `script-src` de produção, nem ponha a CSP no `next.config.ts`.
- Toda rota de API com login começa com `pedidoDoProprioSite(req.headers)` (CSRF). O teste `tests/seguranca.test.ts` confere.
- Banco: toda função nova numa migration leva `revoke execute on function ... from public, anon` e `grant execute ... to authenticated` (função de gatilho: revoke também de `authenticated`, ela dispara mesmo sem a permissão; 0014) (o teste "nenhuma função do banco roda para visitante sem login" reprova se faltar). Função SECURITY DEFINER sempre com `set search_path` e usando `auth.uid()`, nunca um id que venha do navegador. Data, código ou estado que o navegador não deve escolher é definido por trigger (`forcar_campos_do_servidor`, 0013).
- O GitHub procura segredos em todo push e bloqueia o push que tiver um (secret scanning com push protection), avisa de dependência com falha (Dependabot) e analisa o código (CodeQL). Falha de segurança é avisada em particular pelo GitHub (`SECURITY.md`).
- Workflow Funcionários: o código dos funcionários só roda no job sem permissão de escrita; o job que escreve não roda nada do repositório. Não junte os dois.
- Código que lê segredo fica em rotas de API ou em `src/lib/gemini/server.ts`, `src/lib/ice.ts` e `src/lib/push.ts`. Esses arquivos nunca são importados por componente `"use client"` (`tests/seguranca.test.ts` confere).
- Notificações (0016): o navegador só diz o que aconteceu (`/api/notificacoes`); o servidor confere no banco, com o login de quem pediu, que foi a própria pessoa e que é recente, e monta o aviso. O aviso vai cifrado (RFC 8291) e só para os serviços de push conhecidos (Google, Mozilla, Apple, Microsoft), a mesma lista no banco e em `src/lib/push.ts`. O service worker (`public/sw.js`) não guarda nada em cache. O par VAPID do site nunca é trocado.

## 8. Inteligência artificial (Google Gemini)

- Use só o SDK oficial `@google/genai`. Não reintroduza a OpenAI nem outro provedor pago.
- Modelos padrão, todos do nível gratuito:
  - texto: `gemini-3.5-flash-lite`;
  - voz: `gemini-3.5-live-translate-preview`, com token efêmero emitido pelo servidor.
- A Live API e os tokens efêmeros usam `v1beta`. O aviso do SDK pedindo `v1alpha` está desatualizado.
- Não defina `temperature` nos modelos Gemini 3: o Google recomenda o padrão.
- Erros viram um `TranslationErrorReason` e uma mensagem simples de `src/lib/translation/errors.ts`. Nunca mostre detalhe técnico ao usuário.
- O modelo de voz transmite sem parar e não envia fim de turno. As legendas fecham por frase.
- Nunca acelere a voz traduzida (`playbackRate`): isso deixa a voz aguda e estraga o timbre parecido com o de quem falou, que o próprio modelo tenta manter. Para o atraso não crescer, corte pausas (`trimSilence`).
- Clonar a voz de verdade (voz replicada do Google) exige projeto pago no Gemini: só com a aprovação do Lucas (regra do dinheiro).
- A tradução de voz fica sempre ligada, mesmo quando o perfil das duas pessoas tem o mesmo idioma: o cadastro vem com Português marcado e o perfil pode estar errado. O modelo detecta o idioma falado; se já for o de quem ouve, não gera voz (`echoTargetLanguage: false`) e a voz original toca sem atraso. O original só fica mudo enquanto a voz traduzida toca (`onDublagem`). Não volte a condicionar a tradução ao idioma do perfil.
- A tradução de voz nunca desiste enquanto a chamada durar (`src/lib/realtime-translation.ts`): renova a sessão no `goAway` antes de a antiga cair e reconecta com espera crescente (`esperaReconexao`). Não volte a pôr limite de tentativas. Só a chamada encerrada (403) para a tradução.
- Para conferir a chave e os modelos reais, use `npm run testar:gemini`. Ele gasta um pouco da cota gratuita.

## 9. Código e qualidade

- Faça mudanças pequenas e focadas. Não recrie o projeto, não mude o design sem necessidade e não remova funcionalidades.
- Cores (escolhidas pelo Claude a pedido do Lucas em 13/12/2026): esmeralda com menta, sobre fundo branco levemente esverdeado. O Lucas não quer roxo, rosa, azul, amarelo nem laranja em lugar nenhum do app (inclusive avatares, ícone, imagem de compartilhamento e e-mail): só verde e neutros; um teste reprova o anil e o coral antigos. Tokens em `src/app/globals.css` (`marca`, `acento`, `fundo`, `cartao`, `tinta`, `realce`, `noite`). `perigo` é a única cor fora da dupla e serve só para erro e ação destrutiva. A menta (`acento`) nunca vira cor de texto sobre fundo claro (contraste baixo). Um teste reprova os nomes antigos `marinho` e `salvia`.
- Modo escuro: todo token de cor tem valor em `:root[data-tema="escuro"]`, e um teste confere isso. Não use `bg-white` nem cor fixa em hexadecimal para superfícies: use `bg-cartao`. Texto e link na cor da marca usam `text-realce`. Fundo que é sempre escuro (chamada) e texto sobre a menta usam `noite`.
- Clareza: todo botão de ícone tem nome visível ou `aria-label`; na chamada, os controles ficam numa barra embaixo do vídeo, com o nome sob cada ícone e "Desligar" por último, em vermelho. As abas têm ícone e nome. Nada de `prompt()` ou valores em inglês para a pessoa escolher.
- Permissões: na primeira entrada em cada aparelho (e sempre que o navegador bloquear o microfone), `PortaoDePermissoes` cobre o app com "Permitir" / "Não permitir". "Não permitir" sai da conta (o navegador não deixa um site fechar a aba) e pergunta de novo na próxima entrada. A tela de aceite da política usa o mesmo pedido (`PedidoDePermissoes`).
- LGPD: todo dado pessoal novo, provedor novo ou uso novo de dados precisa entrar em `src/app/privacidade/page.tsx`, na exportação (`/api/conta/dados`) e na exclusão da conta (tabela nova com `on delete cascade` para `profiles`; arquivo novo no Storage apagado em `/api/conta/excluir`). Mudança relevante na política: troque `VERSAO_PRIVACIDADE`. Nunca pré-marque caixa de consentimento.
- Páginas e layouts do app pegam o usuário com `idDoUsuario()` (`src/lib/supabase/usuario.ts`), que lê o id já verificado pelo middleware. Não chame `auth.getUser()` neles: cada chamada é uma ida a mais ao Supabase e deixa a navegação lenta. Rotas de API continuam com `auth.getUser()`.
- Celular: uma coluna só. A lista de conversas aparece só em `/`; as outras telas ocupam a tela toda, e as abas ficam embaixo.
- Foto de perfil: o banco guarda só o caminho (`<id>/<nome>.jpg`) no bucket `avatars`, nunca uma URL livre.
- Mensagens (0012): só quem enviou edita ou apaga. Apagar é para todos e limpa texto e foto (fica "Mensagem apagada"); editar marca `edited_at` e apaga as traduções antigas. Fotos do chat ficam no bucket **privado** `fotos-chat`, na pasta de quem enviou (`<id>/<nome>.jpg`), reduzidas no navegador para no máximo 1600 px; a tela abre por link temporário (`createSignedUrls`). Mensagem apagada ou só com foto não vai para o tradutor.
- Mensagens de voz (0017): áudio no bucket **privado** `audios-chat` (`<id>/<nome>.webm|m4a|ogg`, até 2 MB, 120 s e 100 por dia), aberto por link temporário. O servidor transcreve (`/api/audio/transcrever`, uma vez por mensagem, teto `LIMITE_DIARIO.mensagensDeVoz`) e grava o texto e o idioma falado com a chave de serviço; a tradução segue o caminho do texto. O áudio não pode ser trocado; apagar a mensagem apaga o arquivo.
- Grupos (0018): até 4 pessoas, criados só com amigos de quem cria. Criar, adicionar, sair e renomear só pelas funções do banco (`criar_grupo`, `adicionar_ao_grupo`, `sair_do_grupo`, `renomear_grupo`); `conversations` e `conversation_members` não aceitam insert, update ou delete do navegador. Quem entra vê só o que veio depois de `joined_at` (`pode_ver_mensagem`, também em traduções, reações, fotos e áudios). Bloqueio não trava o grupo (`conversation_has_blocked_pair` é falso no grupo); a conversa 1:1 continua travada e `start_conversation` acha só a 1:1. O último a sair apaga o grupo, e `/api/grupos/sair` apaga os arquivos. A lista de conversas é `lista_de_conversas()`; `conversation_overview()` ficou só para a versão anterior do site durante a publicação.
- Página inicial e SEO: sem login, `/` mostra a apresentação (`src/app/apresentacao`, por rewrite no middleware); com login, as conversas. O padrão do site é `noindex` (layout raiz). Só a apresentação, `/privacidade` e `/termos` pedem indexação; página pública nova entra em `PAGINAS_INDEXAVEIS` (`src/lib/site.ts`), no `PUBLIC` do middleware e no teste `tests/site.test.ts`. A apresentação, os termos e os dados estruturados só dizem o que o Junto faz de verdade: nada de nota, depoimento, empresa, endereço ou contato inventado. O código do Google Search Console fica na variável `GOOGLE_SITE_VERIFICATION` da Vercel, nunca no código.
- Não instale dependência sem necessidade.
- Atualize a documentação quando mudar o comportamento:
  - `README.md` para visão geral e como rodar;
  - `PUBLICAR.md` para publicação e configuração;
  - `ESCALABILIDADE.md` para limites e capacidade;
  - este arquivo para regras.

## 10. Custo zero

- Serviços usados, todos no plano gratuito:
  - Vercel Hobby;
  - Supabase Free, com 2 projetos;
  - Gemini, nível gratuito;
  - TURN da Cloudflare, 1.000 GB por mês;
  - GitHub Actions: ilimitado, porque o repositório é público.
- Não adicione serviço, plano ou add-on pago sem pedir ao Lucas. Veja a regra do dinheiro na seção 3.
- O Supabase Free pausa projetos parados há 7 dias. O workflow Saúde do site ajuda a evitar isso; para reativar, use o painel do Supabase.

## 11. Reino do Junto (/reino)

- Painel do dono para comandar os funcionários de IA. Plano aprovado em 30/11/2026; esta é a versão 1.
- Só entra quem tem o id de usuário em `REINO_DONOS`, variável só do servidor. Para qualquer outra pessoa, `/reino` responde 404. Use id, nunca e-mail: o cadastro não exige confirmar e-mail.
- As tabelas `reino_*` ficam fechadas para o navegador: RLS ligado e sem policies. Só o servidor, depois de conferir o dono, lê e grava com a chave de serviço.
- O Livro das Ocorrências (`reino_ocorrencias`) não aceita alteração nem exclusão. Registre só eventos reais e nunca segredos.
- A cena mostra só estados que vêm do banco. Dados de exemplo só existem na prévia `/dev/cena`, que não existe em produção.
- Os funcionários leem e alteram todo o código (ferramentas em `src/lib/reino/motor.ts`), menos `.github/` e arquivos `.env*`. As alterações ficam em `reino_alteracoes` e o workflow Funcionários aplica, testa e integra na branch da semana. O site só muda na consolidação.
- Pedidos delegados rodam no Gemini gratuito, com teto diário (`LIMITE_DIARIO_PEDIDOS`) para não esgotar a cota da tradução.

## Comandos

| Comando | O que faz |
|---|---|
| `npm run dev` | app local em http://localhost:3000 usando o Supabase TESTE |
| `npm run publico` | build de produção e servidor local na porta 3000 |
| `npm run typecheck` / `npm test` / `npm run build` | verificações obrigatórias |
| `npm run semana` | mostra o nome da branch da semana |
| `npm run migrations:verificar` | confere os nomes das migrations |
| `npm run contas:teste` | cria ou repara três contas de teste, em português, espanhol e inglês, já amigas entre si e com conversa aberta, no Supabase TESTE |
| `npm run testar:gemini` | testa o Gemini real com a chave do `.env.local` |
| `npm run email:configurar` | assunto e texto dos e-mails do login ("Senha Junto") nos dois Supabase e, se houver `SMTP_*` no `.env.local`, o servidor de envio |
| `npm run publicar:checar` / `npm run publicar:configurar` | confere os tokens / faz a configuração inicial da publicação |
