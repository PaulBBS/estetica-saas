#!/usr/bin/env bash
# Roda os testes do banco num Postgres limpo.
# Uso: DATABASE_URL=postgres://usuario:senha@host:5432/postgres scripts/test-db.sh
set -euo pipefail

: "${DATABASE_URL:?Defina DATABASE_URL apontando para um Postgres de teste (nunca o de produção).}"
raiz="$(cd "$(dirname "$0")/.." && pwd)"
banco="estetica_teste"

psql "$DATABASE_URL" -qX -v ON_ERROR_STOP=1 -c "drop database if exists $banco" -c "create database $banco encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0"
url_teste="${DATABASE_URL%/*}/$banco"

rodar() { psql "$url_teste" -qX -v ON_ERROR_STOP=1 -f "$1"; }

rodar "$raiz/tests/sql/00_supabase_shim.sql"
for m in "$raiz"/supabase/migrations/*.sql; do rodar "$m"; done
rodar "$raiz/supabase/seed.sql"
for t in "$raiz"/tests/sql/[1-9]*.sql; do rodar "$t"; done
