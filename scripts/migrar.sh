#!/usr/bin/env bash
# Aplica as migrations de supabase/migrations em ordem, cada uma uma única vez.
#
#   bash scripts/migrar.sh --verificar          só confere os nomes (não precisa de banco)
#   DATABASE_URL=... bash scripts/migrar.sh     aplica no banco indicado
#
# DATABASE_URL = string do "Session pooler" do Supabase (botão Connect do projeto).
# O registro do que já foi aplicado fica em migracoes.aplicadas (schema fora da API pública).
set -euo pipefail
cd "$(dirname "$0")/.."
DIR=supabase/migrations

shopt -s nullglob
arquivos=("$DIR"/*.sql)
if [ ${#arquivos[@]} -eq 0 ]; then echo "Nenhuma migration em $DIR"; exit 1; fi

# Regra do projeto: nomes só com números, 4 dígitos, em sequência (0001.sql, 0002.sql, ...).
anterior=0
for f in "${arquivos[@]}"; do
  nome=$(basename "$f")
  if ! [[ "$nome" =~ ^[0-9]{4}\.sql$ ]]; then
    echo "::error file=$f::Nome inválido: '$nome'. Use só números com 4 dígitos, por exemplo 0002.sql"
    exit 1
  fi
  numero=$((10#${nome%.sql}))
  esperado=$((anterior + 1))
  if [ "$numero" -ne "$esperado" ]; then
    echo "::error file=$f::Sequência quebrada: o próximo arquivo deveria ser $(printf %04d "$esperado").sql"
    exit 1
  fi
  anterior=$numero
done
echo "Nomes OK: ${#arquivos[@]} migration(s)."
if [ "${1:-}" = "--verificar" ]; then exit 0; fi

: "${DATABASE_URL:?Defina DATABASE_URL com a string do Session pooler do Supabase}"
command -v psql >/dev/null || { echo "psql não encontrado"; exit 1; }
# Conexão com o banco sempre criptografada: sem SSL, o psql recusa em vez de seguir em texto puro.
export PGSSLMODE="${PGSSLMODE:-require}"
PSQL=(psql "$DATABASE_URL" -X -q -v ON_ERROR_STOP=1)

"${PSQL[@]}" -c "create schema if not exists migracoes;
  create table if not exists migracoes.aplicadas (
    versao text primary key,
    checksum text not null,
    aplicada_em timestamptz not null default now()
  );"

for f in "${arquivos[@]}"; do
  versao=$(basename "$f" .sql)
  soma=$(sha256sum "$f" | cut -d' ' -f1)
  registrada=$("${PSQL[@]}" -tA -c "select checksum from migracoes.aplicadas where versao = '$versao'")
  if [ -n "$registrada" ]; then
    if [ "$registrada" != "$soma" ]; then
      echo "::error file=$f::A migration $versao já foi aplicada e depois foi alterada. Não edite migrations aplicadas: crie a próxima."
      exit 1
    fi
    echo "= $versao já aplicada"
    continue
  fi
  echo "+ aplicando $versao"
  # Arquivo e registro na mesma transação: ou aplica tudo, ou nada.
  "${PSQL[@]}" --single-transaction -f "$f" \
    -c "insert into migracoes.aplicadas (versao, checksum) values ('$versao', '$soma')"
  echo "  $versao aplicada"
done
echo "Banco atualizado."
