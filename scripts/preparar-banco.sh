#!/usr/bin/env bash
# Prepara o banco local desta instância: cria o schema, um usuário dedicado à
# aplicação, roda as migrations e semeia a loja com o catálogo de prisma/catalogo.ts.
#
# No Windows, prefira scripts/preparar-banco.ps1 — ele acha o mysql.exe sozinho
# e não exige o cliente MySQL no PATH.
#
#   bash scripts/preparar-banco.sh <senha-do-root-mysql>
#
# A senha só é usada para criar o banco e o usuário; ela não é gravada em lugar
# nenhum. O backend passa a se conectar como `loja_app`, com acesso restrito ao
# schema desta loja — nunca como root.
set -euo pipefail

SENHA_ROOT="${1:-}"
if [ -z "$SENHA_ROOT" ]; then
  echo "Uso: bash scripts/preparar-banco.sh <senha-do-root-mysql>" >&2
  exit 1
fi

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

NOME_BANCO="${NOME_BANCO:-loja_dev}"
USUARIO_APP="${USUARIO_APP:-loja_app}"
# Senha do usuário da aplicação: aleatória a cada execução, gravada só no .env.
SENHA_APP="${SENHA_APP:-$(node -e "console.log(require('crypto').randomBytes(18).toString('base64url'))")}"

MYSQL_BIN="${MYSQL_BIN:-/c/Program Files/MySQL/MySQL Server 8.0/bin/mysql.exe}"
if [ ! -f "$MYSQL_BIN" ]; then
  MYSQL_BIN="$(command -v mysql || true)"
fi
if [ -z "$MYSQL_BIN" ] || [ ! -f "$MYSQL_BIN" ]; then
  echo "mysql.exe não encontrado. Informe o caminho em MYSQL_BIN=..." >&2
  exit 1
fi

echo "==> Criando banco '$NOME_BANCO' e usuário '$USUARIO_APP'"
"$MYSQL_BIN" -u root "-p${SENHA_ROOT}" <<SQL
CREATE DATABASE IF NOT EXISTS \`${NOME_BANCO}\`
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS '${USUARIO_APP}'@'localhost' IDENTIFIED BY '${SENHA_APP}';
ALTER USER '${USUARIO_APP}'@'localhost' IDENTIFIED BY '${SENHA_APP}';
GRANT ALL PRIVILEGES ON \`${NOME_BANCO}\`.* TO '${USUARIO_APP}'@'localhost';
FLUSH PRIVILEGES;
SQL

echo "==> Gravando DATABASE_URL em backend/.env"
URL="mysql://${USUARIO_APP}:${SENHA_APP}@localhost:3306/${NOME_BANCO}"
node - "$RAIZ" "$URL" <<'JS'
const { readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const [, , raiz, url] = process.argv;
const caminho = join(raiz, 'backend', '.env');
const linhas = readFileSync(caminho, 'utf8').split('\n');

const chave = 'DATABASE_URL';
const nova = `${chave}="${url}"`;
const indice = linhas.findIndex((l) => l.startsWith(`${chave}=`));

if (indice >= 0) linhas[indice] = nova;
else linhas.push(nova);

writeFileSync(caminho, linhas.join('\n'), 'utf8');
console.info(`${chave} apontando para ${url.replace(/:[^:@]+@/, ':***@')}`);
JS

echo "==> Aplicando migrations"
(cd "$RAIZ/backend" && npx prisma migrate deploy)

echo "==> Semeando loja, catálogo e banners"
(cd "$RAIZ/backend" && \
  NOME_LOJA="${NOME_LOJA:-Visil Store}" \
  ADMIN_EMAIL="${ADMIN_EMAIL:-admin@loja.local}" \
  ADMIN_SENHA="${ADMIN_SENHA:-admin12345}" \
  npx tsx prisma/seed.ts)

echo ""
echo "Pronto. Reinicie o backend para ele reconectar com o novo DATABASE_URL."
echo "Painel: http://localhost:5173/admin/login"
echo "  usuário: ${ADMIN_EMAIL:-admin@loja.local}"
echo "  senha:   ${ADMIN_SENHA:-admin12345}"
