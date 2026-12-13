# Junto 1.0 — "A conversa aproxima."

Plataforma web de comunicação multilíngue: chat 1:1 e em grupo (até 4 pessoas) e chamadas de voz e vídeo (1:1 ou em grupo de até 4 pessoas) com tradução automática.
Stack: Next.js 15 (App Router) · React 19 · TypeScript · Tailwind 4 · Supabase (Auth, Postgres, Realtime) · WebRTC · Google Gemini (nível gratuito do Google AI Studio).

> **Publicar de graça para testar com outra pessoa:** siga [PUBLICAR.md](PUBLICAR.md).
> **Regras do projeto** (branches, migrations, segredos): [CLAUDE.md](CLAUDE.md).

## Como rodar

Requisito: Node.js 22 ou mais novo (exigência do SDK `@google/genai`).

### 1. Criar uma chave gratuita do Gemini

1. Acesse https://aistudio.google.com/apikey e entre com sua conta Google.
2. Clique em **Create API key** (Criar chave de API) e escolha ou crie um projeto.
3. Copie a chave. Ela não precisa de cartão de crédito: projetos sem faturamento ficam no nível gratuito.
4. Os limites gratuitos (requisições por minuto e por dia) aparecem em https://aistudio.google.com/rate-limit e valem por projeto, não por chave. A cota diária reinicia à meia-noite no horário do Pacífico.

### 2. Configurar as variáveis de ambiente

1. Copie o exemplo: `cp .env.example .env.local` (no Windows: `copy .env.example .env.local`).
2. Em `.env.local`, troque `sua_chave_aqui` pela sua chave: `GEMINI_API_KEY=AIza...`.
3. Preencha também as variáveis do Supabase (URL, chave pública e `SUPABASE_SERVICE_ROLE_KEY`).
4. Nunca use o prefixo `NEXT_PUBLIC_` na chave do Gemini: ela precisa ficar só no servidor. O `.gitignore` já impede que arquivos `.env*` (exceto o `.env.example`) entrem no Git.

### 3. Instalar as dependências

```bash
npm install
```

### 4. Preparar o Supabase e executar

1. As migrations ficam em `supabase/migrations/`, com nome só de números (`0001.sql`, `0002.sql`…). Elas são aplicadas pelo GitHub Actions, primeiro no Supabase TESTE e depois no PRINCIPAL; veja [PUBLICAR.md](PUBLICAR.md). No computador, use sempre o projeto TESTE.
2. Em *Authentication → URL Configuration*, adicione `http://localhost:3000/auth/callback` aos redirects.
3. Rode `npm run dev` e abra http://localhost:3000.
4. Testes: `npm test` · Tipos: `npm run typecheck` · Build: `npm run build` · Gemini real: `npm run testar:gemini`

Se a chave não estiver configurada, o app continua funcionando: as mensagens chegam no original e as chamadas seguem como voz comum, com o aviso "Tradução indisponível".

Para testar dois usuários, rode `npm run contas:teste` (aplique antes a migration `0002` no Supabase TESTE: ela entra sozinha quando você faz push da branch, ou cole `supabase/migrations/0002.sql` no SQL Editor do projeto TESTE, que é seguro repetir; cria `teste.pt@example.com`, `teste.es@example.com` e `teste.en@example.com`, senha `Junto@2026teste`, já amigas entre si e com conversa; com as três dá para testar grupos) e use duas janelas (uma anônima). Para chamadas, use fones (evita eco) e HTTPS ou localhost (exigência do microfone e da câmera). A voz traduzida chega com 1 a 3 segundos de atraso em relação ao vídeo.

## Arquitetura

- **Página inicial e SEO:** quem abre o site sem login vê a apresentação do Junto em `/` (`src/app/apresentacao`; o middleware reescreve `/` para ela) com o botão **Começar agora** para o cadastro; quem já entrou vê as conversas. Títulos, descrição, Open Graph e dados estruturados ficam em `src/lib/site.ts`. O padrão do site é `noindex`: só a apresentação, `/privacidade` e `/termos` pedem indexação e entram no `/sitemap.xml`. A imagem de compartilhamento (1200×630) é gerada em `src/app/opengraph-image.tsx`. Google Search Console: veja `PUBLICAR.md`.
- **Texto:** o remetente grava a mensagem (a RLS garante que só membros escrevem) → chama `POST /api/translate` → o servidor lê a mensagem, descobre o idioma principal de cada destinatário e grava em `message_translations` com a service role. O original nunca é alterado. O Realtime entrega mensagem e tradução; se a tradução falhar, o destinatário vê o original e "Tentar de novo".
- **Chamadas em grupo (migration `0002`):** quem está na chamada toca em **Adicionar** e convida amigos (máx. 4 pessoas, malha P2P: cada um se conecta com cada um). O convidado recebe o aviso "te convidou para uma chamada" e entra. Com 3 ou mais pessoas os vídeos se dividem em células iguais e os botões encolhem junto; com 2 pessoas, a outra ocupa a tela e você aparece pequeno no canto. Cada pessoa é traduzida numa sessão própria do Gemini (uma por interlocutor que fale outro idioma). Sair não derruba os outros; a chamada termina quando o último sai.
- **Idioma na chamada:** o botão **Idioma** troca, no meio da chamada, o idioma em que você fala e ouve (vale só para a chamada, não muda o perfil). Os outros veem na hora e a tradução é refeita. Cada quadro mostra "Fala X · você ouve em Y" e destaca quem está falando.
- **Atraso da tradução:** blocos de áudio de 40 ms (era 100 ms) e contexto de áudio de baixa latência. Quando a voz traduzida acumula atraso, as pausas entre as falas são encurtadas; a voz nunca é acelerada, porque isso a deixaria aguda. O restante é o tempo do próprio modelo.
- **Foto de perfil (migration `0010`):** em **Perfil**, a pessoa escolhe uma foto; o navegador recorta o quadrado do centro e reduz para 256x256 em JPEG (~20 KB) antes de enviar ao Supabase Storage (bucket público `avatars`, pasta de cada um). O perfil guarda só o caminho do arquivo, nunca uma URL livre. Sem foto, ou se ela não carregar, aparece a inicial sobre a cor escolhida.
- **Aparência:** em **Ajustes**, modo Automático (segue o aparelho), Claro ou Escuro. A escolha fica no navegador e é aplicada antes de a página aparecer, sem piscar. As cores são tokens em `src/app/globals.css`, com os valores do modo escuro em `:root[data-tema="escuro"]`.
- **Mensagens:** quem enviou pode editar (aparece "editada" e a tradução é refeita) ou apagar para todos (fica "Mensagem apagada"). O botão de foto manda uma imagem (reduzida no navegador, guardada no bucket privado `fotos-chat`; o texto escrito vira legenda e é traduzido) e o botão de emoji abre uma lista de emojis. Migration `0012`.
- **Conversa (migration `0015`):** responder a uma mensagem (citação que leva até a original), reagir com emoji (👍 ❤️ 😂 😮 😢 🙏, uma reação por pessoa), "Visto" (hora de leitura gravada pelo servidor), "digitando…" pelo canal privado `conversa:<id>` e "Ouvir em voz alta" (voz do próprio aparelho, no idioma de quem ouve).
- **Mensagens de voz (migration `0017`):** o botão de microfone grava até 2 minutos (webm/opus no Chrome e Android, mp4 no iPhone, ogg no Firefox) e envia para o bucket privado `audios-chat`. O servidor transcreve com o Gemini (`/api/audio/transcrever`, mesmo modelo gratuito do texto, que também detecta o idioma falado) e a transcrição é traduzida como qualquer mensagem. Quem recebe ouve o original, lê a tradução e pode tocar em **Ouvir em (seu idioma)** para escutar a tradução na voz do próprio aparelho. Quem enviou pode corrigir a transcrição.
- **Histórico de chamadas:** aba **Chamadas** com as últimas 100 (feitas, recebidas, perdidas, recusadas e a duração) e um selo com as perdidas desde a última visita. Tocar em **Ligar** liga de novo.
- **Conversas em grupo (migration `0018`):** em **Contatos → Criar grupo**, você dá um nome e escolhe 2 ou 3 amigos (até 4 pessoas). Cada pessoa escreve e fala no próprio idioma e recebe tudo traduzido. No grupo aparecem o nome de quem enviou, "Visto por N" e quem está digitando; no menu **⋯** dá para renomear, adicionar um amigo seu (quem entra vê só as mensagens a partir da entrada) e sair. O último a sair apaga o grupo com as fotos e os áudios (`/api/grupos/sair`). **Ligar** no grupo chama todos de uma vez (a chamada em grupo de sempre, com tradução por interlocutor); quem recusa só tira o aviso, e quem não atendeu pode entrar depois pelo convite. Bloqueio entre duas pessoas não trava o grupo para os outros (quem bloqueou pode sair); a conversa 1:1 continua travada. Entrar, sair e renomear só pelas funções do banco (`criar_grupo`, `adicionar_ao_grupo`, `sair_do_grupo`, `renomear_grupo`).
- **Notificações e app instalável (migration `0016`):** em **Ajustes → Notificações e app**, a pessoa ativa os avisos neste aparelho e instala o Junto na tela inicial (no iPhone, pelo Safari: Compartilhar → Adicionar à Tela de Início, e só assim o iPhone entrega notificações). Mensagem nova (já traduzida para quem recebe), ligação, convite para chamada em grupo e chamada perdida chegam mesmo com o Junto fechado. Web Push sem dependência: cifragem RFC 8291 e assinatura VAPID em `src/lib/push.ts`; service worker em `public/sw.js`; manifesto em `src/app/manifest.ts`.
- **Chamadas:** áudio e vídeo P2P via WebRTC (câmera desligada por padrão; o botão "Vídeo" no chat já abre com a câmera ligada, e dá para ligar/desligar durante a chamada; 640x480, até ~700 kbps), com sinalização por Supabase Realtime (broadcast + presença). Escolhi WebRTC direto (1:1, sem servidor de mídia) em vez de LiveKit; LiveKit passa a valer a pena para grupos ou redes restritivas. Em produção, configure TURN em `ICE_SERVERS`.
- **Tradução de texto (Gemini):** `src/lib/translation/gemini-text.ts` usa o SDK oficial `@google/genai` com o modelo `gemini-3.5-flash-lite` (estável, gratuito e indicado pelo Google para tradução). O prompt de tradução é o mesmo de antes.
- **Tradução de voz (Gemini Live API):** cada participante abre uma sessão própria, no lado de quem ouve: entrada = áudio cru do interlocutor (PCM 16 kHz), saída = áudio traduzido para o idioma de quem ouve (PCM 24 kHz), tocado só nos seus alto-falantes. Usa o modelo dedicado `gemini-3.5-live-translate-preview` (tradução fala → fala, gratuito) e as legendas vêm da transcrição da tradução. São duas sessões independentes (uma por sentido) e o áudio traduzido nunca volta ao fluxo de entrada. Se o idioma for o mesmo, a tradução é dispensada. A tradução nunca desiste enquanto a chamada durar: quando o Google avisa que vai encerrar a sessão (a cada ~10 min), a sessão nova abre antes de a antiga fechar, sem buraco; se cair, reconecta sozinha (1 s, 2 s, 4 s… até a cada 30 s; limite de cota espera de 30 s a 5 min), tocando o áudio original com um aviso enquanto isso. Só para quando a chamada acaba.
- **Credenciais:** o navegador pede `POST /api/calls/translation-session`; o servidor (autenticado, com rate limit, só para participantes de chamada ativa) emite um token efêmero do Gemini: uso único, 1 minuto para abrir a sessão, 30 minutos de validade, com modelo e idioma de destino travados. A chave permanente (`GEMINI_API_KEY`) fica só no servidor (`src/lib/gemini/server.ts`).
- **Erros:** limite do nível gratuito, chave inválida, falha de comunicação, resposta vazia e indisponibilidade viram um código (`src/lib/translation/errors.ts`) com uma mensagem simples para o usuário, sem detalhes técnicos nem credenciais.
- **Provedores:** `src/lib/translation/` define a interface `TranslationProvider`; trocar de provedor é implementar uma classe.

## LGPD

- **Política de Privacidade** em `/privacidade` (pública). A versão em vigor é `VERSAO_PRIVACIDADE` em `src/lib/privacidade.ts`. Mudou algo relevante? Atualize o texto e a data: todo mundo aceita de novo no próximo acesso.
- **Consentimento:** no cadastro, duas caixas sem pré-marcação: política (com o aviso em destaque sobre o Gemini gratuito e os dados nos EUA) e maioridade (18+). O aceite (versão e data) fica em `profiles` e só o servidor grava (migration `0011`). Contas sem o aceite da versão atual caem em `/privacidade/aceitar` antes de abrir o app, com "Permitir" (aceite + microfone e câmera) ou "Não permitir" (sai da conta); ali também dá para apagar a conta sem aceitar.
- **Permissões do aparelho:** na primeira entrada em cada aparelho, o app pede microfone e câmera ("Permitir" / "Não permitir"). Sem permitir, o Junto sai da conta e pergunta de novo na próxima entrada.
- **Direitos do titular (Ajustes → Seus dados):** baixar os dados em JSON (`GET /api/conta/dados`), corrigir no Perfil, excluir a conta (`POST /api/conta/excluir`: apaga a foto do Storage e o usuário do Auth; o resto sai em cascata) e o canal **Falar sobre meus dados**, que grava em `privacidade_pedidos`. Os pedidos ficam no Supabase PRINCIPAL, tabela `privacidade_pedidos` (status `aberto`); a política promete resposta em até 15 dias.
- **Onde ficam os dados:** Supabase PRINCIPAL em us-east-1 e Vercel em iad1 (EUA); Gemini e Cloudflare também recebem dados, e o serviço de push do navegador entrega as notificações já cifradas (ver a política).

## Segurança

RLS em todas as tabelas; conversas só para membros; traduções só gravadas pelo servidor; bloqueio impede novas mensagens e chamadas; denúncias; validação com zod; limite por minuto e teto diário por pessoa nas rotas de tradução (1.000 traduções de texto e 400 sessões de voz por dia); o app só altera as colunas que a interface usa e chamada encerrada não volta a ficar ativa (migration `0005`); redirecionamento depois do login só para caminhos do próprio site; canal da chamada (sinalização e presença) privado, só para quem faz parte dela (migration `0006`); cabeçalhos de segurança; chamadas não são gravadas; aviso de processamento de áudio em *Ajustes*. **Não há criptografia ponta a ponta** (incompatível com tradução no servidor) e o app não afirma isso.

Proteções adicionadas em 12/12/2026 (detalhes em `SECURITY.md`):
- **Navegador:** Content-Security-Policy com nonce por pedido (só roda script do próprio site; conexões só com o Supabase do projeto e o Gemini), HSTS, sem iframe, `Cross-Origin-Opener-Policy` e permissões mínimas (`src/lib/seguranca.ts`, `src/middleware.ts`, `next.config.ts`).
- **API:** toda rota com login recusa pedido vindo de outro site (CSRF), por `Sec-Fetch-Site` e `Origin`.
- **Banco (migration `0013`):** datas, código e validade de convite definidos pelo servidor; ninguém consulta amizade ou bloqueio de terceiros; cor do avatar só `#RRGGBB`; maioridade e data do aceite só para a própria pessoa; editar recusado em conversa com bloqueio; limite de 4 pessoas por chamada sem corrida; cotas (mensagens por dia, convites, denúncias, fotos no Storage); nenhuma função do banco executável sem login, e as funções de gatilho não podem ser chamadas nem com login (migration `0014`); conexão direta com o banco só com SSL.
- **GitHub:** o código dos funcionários do Reino é testado num job sem permissão de escrita; quem integra só aplica o patch conferido. Varredura de segredos com bloqueio de push, alertas do Dependabot, CodeQL, aviso privado de falha, só ações da própria GitHub nos workflows e branches da semana protegidas contra exclusão e force push.

## O que foi testado (e como)

| Item | Como |
|---|---|
| Migração, RLS, funções, gatilhos | `tests/rls.test.ts` em Postgres real (pglite) com stub de `auth.uid()` |
| Validação, rate limit, provedor Gemini (contrato HTTP real do SDK, erros 429/400/403/404/5xx/rede/resposta vazia/bloqueio), token efêmero, conversão de áudio, legendas, máquina de estados da chamada | `tests/lib.test.ts` |
| Rotas de API (401/400/403/429/502/503, token efêmero sem vazar a chave, tradução gravada, cota esgotada) | `tests/api.test.ts` com Supabase mockado e `fetch` simulado |
| TURN (credenciais temporárias da Cloudflare) e nome da branch da semana | `tests/lib.test.ts` |
| **Gemini real**: tradução de texto, token efêmero e sessão de voz | `npm run testar:gemini` (opcional; usa a cota gratuita) |
| **Tradução de voz real**: fala em português gerada pelo Windows, traduzida para espanhol com áudio e legenda | teste manual em 09/11/2026 |
| Build, typecheck, redirecionamento sem login, cabeçalhos, ausência de segredos no bundle | `next build` + `next start` + curl |

## NÃO testado / integrações pendentes

- **Fluxo ponta a ponta com Supabase real** (cadastro, e-mail de confirmação, Realtime, publicação `supabase_realtime`): não havia projeto Supabase nem rede para isso neste ambiente.
- **Tradução com o Gemini real**: testada em 09/11/2026 com uma chave do nível gratuito. O modelo de voz transmite sem parar e não envia fim de turno, por isso as legendas fecham por frase.
- **Tradução de voz no navegador**: o modelo foi testado com fala real a partir do Node. A captura e a reprodução de áudio no navegador seguem a documentação oficial, mas ainda não foram exercitadas numa chamada entre dois navegadores. A Live API, os tokens efêmeros e o modelo `gemini-3.5-live-translate-preview` estão em *preview* no Google e podem mudar. Se o Google mudar a versão exigida, ajuste `GEMINI_LIVE_API_VERSION` (padrão `v1beta`). O SDK mostra no console um aviso antigo dizendo que tokens efêmeros só funcionam em `v1alpha`; a documentação atual diz `v1beta`.
- **Privacidade no nível gratuito**: no plano gratuito, o Google pode usar o conteúdo enviado para melhorar os próprios produtos. O aviso em *Ajustes* foi atualizado. Para dados sensíveis, ative o faturamento no projeto do Google AI Studio.
- **Chamadas WebRTC entre dois navegadores reais** e em celulares: código escrito, não exercitado. Teste em Chrome e Safari/iOS.
- Critérios de aceitação 1–8 e 10 dependem desses testes manuais; o 9 (sem credenciais expostas) foi verificado no bundle.
- Melhorias conhecidas: lista de bloqueados mostra id curto (a RLS oculta o perfil); sem notificação fora do app aberto; sem paginação além das últimas 200 mensagens.


## Testar com outras pessoas (temporário, sem publicar)

Câmera e microfone só funcionam em HTTPS (ou em `localhost`, só na sua máquina). Para convidar outras pessoas por alguns minutos, exponha o seu computador com um túnel HTTPS gratuito:

1. `npm run publico` (compila e sobe o app na porta 3000; deixe esse terminal aberto).
2. Em outro terminal: `winget install Cloudflare.cloudflared` (uma vez) e depois `cloudflared tunnel --url http://localhost:3000`.
3. O terminal mostra um endereço `https://alguma-coisa.trycloudflare.com`. Mande esse link; cada pessoa cria a conta em `/cadastro` (ou use `npm run contas:teste`).
4. Ao terminar, feche os dois terminais: o link deixa de existir.

Uso de redes diferentes (4G, outro Wi-Fi) exige servidor TURN, senão a chamada pode não conectar. Configure `CLOUDFLARE_TURN_KEY_ID` e `CLOUDFLARE_TURN_API_TOKEN` (ou `ICE_SERVERS`) no `.env.local` e reinicie. Sem `SUPABASE_SERVICE_ROLE_KEY`, o chat traduz na hora mas não guarda a tradução.

## Escala e estabilidade

Leia `ESCALABILIDADE.md` (limites dos serviços, contas de capacidade, checklist antes de abrir para muita gente). Em resumo: `GET /api/health` serve de monitor (200 ou 503), as migrations `0002` a `0006` precisam estar aplicadas; o limite de uso, os índices e a proteção contra abuso vêm na `0004`, e as correções de segurança na `0005` e na `0006`.

## Reino do Junto

Em `/reino` fica o painel do dono: uma fortaleza em pixel art onde os funcionários de IA (Morpheus, Hefesto, Sibila, Tomé e Talos) aparecem com o estado real, mais as páginas de pedidos, funcionários, Livro das Ocorrências, Tesouraria, GitHub, Vercel e configurações.

- Acesso: só os ids de usuário em `REINO_DONOS`.
- Delegar: em *Pedidos*, escolha o funcionário e descreva o trabalho. Ele lê o código, pode alterar arquivos e responde com a personalidade e as instruções dele; consumo, arquivos lidos e ocorrências ficam registrados.
- Alterações: o workflow *Funcionários* (a cada 5 min) aplica numa branch de trabalho, roda typecheck, testes e build e, se passar, integra na branch da semana.
- Prévia da cena com dados de exemplo, só fora da produção: `/dev/cena` (aceita `?estado=audiencia` e `?foco=trono`).
