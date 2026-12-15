#!/bin/sh
set -eu

: "${POSTGRES_PASSWORD:?POSTGRES_PASSWORD must be set}"
export PGPASSWORD="$POSTGRES_PASSWORD"
export AUTH_DB_PASSWORD="${AUTH_DB_PASSWORD:-$POSTGRES_PASSWORD}"

psql \
  --host=db \
  --username=supabase_admin \
  --dbname=postgres \
  --set=ON_ERROR_STOP=1 <<'SQL'
\getenv auth_password AUTH_DB_PASSWORD
ALTER ROLE supabase_auth_admin WITH PASSWORD :'auth_password';
\getenv rest_password POSTGREST_DB_PASSWORD
\if :{?rest_password}
ALTER ROLE authenticator WITH PASSWORD :'rest_password';
\endif
SQL
