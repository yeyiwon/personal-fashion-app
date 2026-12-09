#!/bin/sh
# First start: create the cluster, the bello role and database (password from a secret file).
# Later starts: just run. The data directory is a volume, so recreating the container keeps the data.
set -eu
if [ ! -s "$PGDATA/PG_VERSION" ]; then
  pw=$(cat "${POSTGRES_PASSWORD_FILE:?POSTGRES_PASSWORD_FILE is required}")
  initdb -D "$PGDATA" -U postgres --auth-local=peer --auth-host=scram-sha-256 --encoding=UTF8 --locale=C.UTF-8 >/dev/null
  echo "listen_addresses = '*'" >> "$PGDATA/postgresql.conf"
  echo "host all all 0.0.0.0/0 scram-sha-256" >> "$PGDATA/pg_hba.conf"
  pg_ctl -D "$PGDATA" -o "-c listen_addresses=''" -w start >/dev/null
  psql -v ON_ERROR_STOP=1 -U postgres -d postgres -q <<SQL
CREATE ROLE bello LOGIN PASSWORD '$pw';
CREATE DATABASE bello OWNER bello;
SQL
  pg_ctl -D "$PGDATA" -m fast -w stop >/dev/null
  echo "db: initialised"
fi
exec postgres -D "$PGDATA"
