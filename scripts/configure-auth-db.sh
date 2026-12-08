#!/bin/sh
set -eu

: "${POSTGRES_PASSWORD:?POSTGRES_PASSWORD must be set}"
export PGPASSWORD="$POSTGRES_PASSWORD"

psql \
  --host=db \
  --username=supabase_admin \
  --dbname=postgres \
  --set=ON_ERROR_STOP=1 <<SQL
ALTER ROLE supabase_auth_admin WITH PASSWORD '${POSTGRES_PASSWORD}';
SQL
