# Junto — escala para 1000 pessoas e estabilidade

> "1000 pessoas" pode ser **1000 cadastradas** (o normal: 5 a 10% online ao mesmo tempo, ou seja 50 a 100) ou **1000 conectadas ao mesmo tempo** (o pior caso). O que está abaixo cobre os dois. Os números de planos vêm da documentação oficial consultada em 28/11/2026; confira de novo antes de contratar.

## 1. O que limita o sistema (e quanto cada plano aguenta)

| Peça | Limite que importa | Plano gratuito | O que 1000 exige |
|---|---|---|---|
| **Supabase Realtime** (chat, aviso de chamada, sinalização) | Conexões simultâneas | 200 | Pro = 500; **Pro sem teto de gastos ou Team = 10.000**. Para 1000 online ao mesmo tempo: um desses dois |
| Supabase Realtime | Mensagens por segundo | 100 | Pro 500; sem teto 2.500 |
| Supabase (banco) | Pausa por inatividade e sem backup no gratuito | pausa após ~7 dias parado | **Pro** (sem pausa, com backup diário) |
| **Gemini Live** (voz traduzida) | Sessões simultâneas por projeto, por nível de uso | poucas (preview é mais restrito) | Ligar a cobrança (Tier 1) e subir de nível (Tier 2: US$ 100 pagos + 3 dias; Tier 3: US$ 1.000 + 30 dias). **Leia o limite exato do modelo de tradução em AI Studio > Rate limits** |
| Gemini (limite de gasto) | Teto por 10 min: Tier 1 US$ 10, Tier 2 US$ 50, Tier 3 US$ 200 | n/a | Acompanhar o gasto; o teto devolve erro 429 |
| **TURN** (chamada entre redes diferentes) | Dados enviados pela Cloudflare | 1.000 GB/mês grátis, depois US$ 0,05/GB | Ver conta abaixo |
| Supabase Storage (fotos de perfil) | Espaço e tráfego | 1 GB guardado, 5 GB/mês de tráfego (dividido com o resto do projeto) | Foto de ~20 KB: 1 GB ≈ 50 mil fotos. Com o cache de 1 ano no navegador, o tráfego é baixo |
| **Hospedagem** | Vercel Hobby é para uso pessoal/não comercial (confira os termos) | n/a | Vercel Pro para produção |

## 2. Contas de capacidade (premissas explícitas)

- **Voz traduzida:** a tradução fica sempre ligada, mesmo com o mesmo idioma no perfil, então toda chamada 1:1 usa **2 sessões Gemini** (cada lado traduz o que ouve). Se 5% de 1000 estão em chamada ao mesmo tempo: 50 pessoas, 25 chamadas, **50 sessões**. Se 20%: **200 sessões**. Em grupo, cada pessoa abre uma sessão por interlocutor.
- **TURN:** vídeo a ~700 kbps ≈ 5,3 MB/min por sentido. Chamada 1:1 passando pelo relay ≈ 10,5 MB/min cobrados. **1.000 GB ≈ 95 mil minutos de chamada com relay por mês.** Se 20% das chamadas precisam de relay (premissa), isso cobre ~475 mil minutos de chamada no total. Chamadas que conectam direto não consomem TURN.
- **Banco:** 1000 pessoas × 50 mensagens/dia ≈ 50 mil mensagens/dia; com índices e traduções, ordem de 1,5 GB/mês (estimativa). O plano Pro inclui 8 GB.
- **Tradução de texto:** 50 mil mensagens/dia ≈ 0,6 requisição/s em média; picos de 10x ≈ 6/s. Precisa de cobrança ligada no Gemini (o gratuito não sustenta).

## 3. O que o código já faz (nesta versão)

- **Realtime que escala:** a barra lateral assinava `messages`, `conversation_members` e `friendships` **sem filtro**, o que obriga o servidor a checar cada mensagem do sistema contra todos os conectados. Agora todas as assinaturas são filtradas por algo só seu (seu id ou suas conversas) e as recargas são agrupadas (debounce). Também saiu a assinatura de traduções por idioma (trocada por consulta a cada 2 s só enquanto há tradução pendente).
- **Rede de segurança:** se o Realtime perder um evento, a lista de conversas se corrige em até 60 s, o chat busca o que chegou ao reconectar, e a chamada recebida é encontrada por consulta a cada 15 s.
- **Limite de uso durável** (migration `0004`): conta no Postgres, vale para todas as instâncias do servidor (o limitador em memória valia só por instância). Se o banco falhar, cai no limitador local: o limitador nunca derruba o app. A `0005` aceita só os baldes que o servidor usa e janelas de até 1 dia, para o teto diário por pessoa (1.000 traduções de texto e 100 sessões de voz), que protege a cota gratuita do Gemini dividida entre todos.
- **Proteção contra abuso no banco:** no máximo 60 mensagens, 10 chamadas, 20 pedidos de amizade e 10 convites por minuto por pessoa. Script, bot ou loop com defeito não derrubam o sistema.
- **Índices** nas consultas quentes (mensagens por remetente, chamadas por destinatário/estado, amizades, convites).
- **Degradação suave:** sem Gemini, o chat mostra o original e a chamada segue com o áudio original; sem a chave de serviço, o chat traduz sem gravar; erros de tela caem numa página amigável com botão "Tentar de novo".
- **Mensagens de voz:** cada uma ocupa ~8 KB por 2 s (32 kbps), no máximo 2 MB; 100 por dia por pessoa. A transcrição gasta uma chamada ao Gemini por mensagem (teto de 200 por dia por pessoa), dividida com a cota da tradução.
- **Notificações (Web Push):** os serviços de push dos navegadores são gratuitos. Cada mensagem enviada gera um pedido a mais ao servidor (`/api/notificacoes`, até 60 por minuto por pessoa) e um envio por aparelho de quem recebe (até 10 aparelhos por pessoa). Aparelho que desligou as notificações sai da lista sozinho no primeiro aviso recusado.
- **Monitoramento:** `GET /api/health` (200 = tudo certo, 503 = banco fora). Só informa se o banco responde; não revela quais chaves estão configuradas. A ação `Saúde do site` (GitHub Actions) consulta a cada 6 h e acusa falha; basta criar a variável `SITE_URL`.

## 4. O que VOCÊ precisa fazer antes de abrir para muita gente

1. Aplicar as migrations `0002`, `0003` e `0004` (push da branch, ou colar no SQL Editor do TESTE; todas são repetíveis).
2. Supabase **Pro** (e, para 1000 online ao mesmo tempo, **sem teto de gastos** ou Team); manter o banco de produção separado do de teste.
3. Gemini: ligar cobrança, olhar os limites do modelo de tradução em AI Studio, pedir aumento se preciso, e configurar alerta de gasto no Google Cloud.
4. TURN da Cloudflare configurado (`CLOUDFLARE_TURN_KEY_ID` e `CLOUDFLARE_TURN_API_TOKEN`) e alerta de uso.
5. Vercel Pro; variáveis de ambiente da produção; domínio próprio com HTTPS.
6. Monitor externo no `/api/health` (UptimeRobot ou similar, a cada 5 min) com aviso por e-mail ou celular, e a variável `SITE_URL` para a ação de saúde.
7. Ligar proteção de bot no cadastro (Supabase Auth > Attack Protection > CAPTCHA) antes de divulgar o link.
8. Fazer o teste de carga abaixo.

## 5. Teste de carga (antes de divulgar)

Use k6 (gratuito) contra o app rodando no seu computador com `npm run publico`, ligado ao Supabase de TESTE, nunca ao de produção. Só a `main` vai para a Vercel.
1. Crie 100 contas de teste (script com a API de admin) e faça cada uma enviar 1 mensagem a cada 5 a 10 s por 10 min.
2. Meta: erros < 1%, p95 do envio < 800 ms, nenhum `too_many_connections` nos logs do Realtime.
3. Teste de chamadas à parte, com poucas pessoas reais, medindo atraso da tradução e taxa de chamadas que conectam.
4. Acompanhe: Supabase > Reports (Realtime, Database), AI Studio > uso, Cloudflare > Realtime > uso.

## 6. Se algo falhar (resumo)

| Sintoma | Causa provável | Ação |
|---|---|---|
| Ninguém entra / tudo "Reconectando…" | Projeto Supabase pausado ou fora | `/api/health` dá 503; restaurar projeto no painel |
| `too_many_connections` nos logs | Passou das conexões simultâneas | Subir plano ou o limite em Realtime Settings |
| Chamada sem tradução, "Tradução indisponível" | Cota de sessões ou gasto do Gemini (429) | Ver AI Studio; subir de nível; as chamadas seguem com áudio original |
| Chamada não conecta entre redes | TURN ausente ou sem cota | Conferir credenciais e uso na Cloudflare |
| "Muitas mensagens/chamadas" | Proteção contra abuso | Normal; some em 1 minuto |

## 7. Limites conhecidos (honestidade)

- **Conversas em grupo:** até 4 pessoas por grupo e 20 grupos criados por dia por pessoa (`criar_grupo`). Cada mensagem do grupo é traduzida uma vez por idioma diferente entre os membros (até 3 traduções), dentro do mesmo teto diário da tradução. A lista de conversas (`lista_de_conversas`) faz uma consulta só, com a última mensagem e as não lidas.
- **Grupo em malha P2P:** vai até 4 pessoas (cada um envia vídeo para cada um). Mais que isso exige um SFU (por exemplo Cloudflare Realtime ou LiveKit). É a evolução natural, não está feito.
- **Uma sessão Gemini por interlocutor** em chamada de grupo: o custo e a cota crescem com o número de pessoas na chamada.
- **Sem registro de erros centralizado** (Sentry etc.): não adicionei dependência nova. Os erros de tela vão ao console do navegador; os do servidor, aos logs da Vercel.
- **Não foi medido sob carga real:** tudo acima é projeto e teste automatizado; só o teste de carga confirma os números.
