# Segurança do Junto

## Como avisar sobre uma falha

Achou uma falha de segurança? **Não abra uma issue pública.** Use o aviso privado do GitHub:
aba **Security → Report a vulnerability** deste repositório. Só o dono do projeto vê o relato.

Inclua o passo a passo para reproduzir e o que dá para fazer com a falha. Não acesse, altere nem apague dados de
outras pessoas para provar a falha: use as suas próprias contas de teste.

## O que já protege o Junto

- **Login e permissões no banco:** toda tabela tem RLS (Row Level Security). Cada pessoa só lê as próprias conversas,
  mensagens, chamadas e dados; o que o navegador não deve escolher (datas, códigos de convite, estado das mensagens)
  é definido pelo banco. Os testes em `tests/rls.test.ts` aplicam todas as migrations e tentam burlar cada regra.
- **Segredos:** as chaves do Gemini, do Supabase (serviço) e do TURN ficam só no servidor. A voz usa token efêmero
  do Gemini (uso único, curta duração, idioma travado).
- **Navegador:** Content-Security-Policy com nonce, HSTS, proteção contra iframe e contra pedidos de outros sites (CSRF).
- **Limites de uso:** por minuto e por dia, para proteger a cota gratuita e evitar abuso.
- **Repositório público:** varredura de segredos com bloqueio de push, alertas de dependências vulneráveis e
  análise de código (CodeQL). A `main` é protegida e só recebe a branch da semana, com verificações verdes.

## Limites conhecidos

- As mensagens de texto não têm criptografia de ponta a ponta: elas passam pelo tradutor.
- O cadastro não exige confirmar o e-mail (ainda não há servidor de e-mail próprio).
