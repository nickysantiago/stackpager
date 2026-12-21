#!/usr/bin/env bash
# Starts the real compose.yaml under another name, and checks who can reach what.
# The database is made the way it was before the collector had its own schema and
# logins, so this also checks that an existing one keeps its data.
set -euo pipefail
cd "$(dirname "$0")/../.."

# Any free ports, so the app itself can stay up.
export STACKPAGER_BIND=127.0.0.1 STACKPAGER_PORT=0 STACKPAGER_API_PORT=0
compose() { docker compose -p stackpager-containers -f compose.yaml "$@"; }
passwords() {
  export STACKPAGER_DB_PASSWORD=$1 STACKPAGER_COLLECTOR_PASSWORD=$2 STACKPAGER_COLLECTOR_READER_PASSWORD=$3
}

failed=0
check() { # what it should do, and a command that succeeds if it does
  if "${@:2}"; then echo "ok    $1"; else echo "FAIL  $1" && failed=1; fi
}
# Shows a command's output only if it goes wrong.
quietly() {
  local output
  output=$("$@" 2>&1) || { echo "$output" && return 1; }
}

opens() { # from a container, to an address and port
  compose exec -T "$1" timeout 3 bash -c "</dev/tcp/$2/$3" 2>/dev/null
}
cannot_open() { # by name, and by each of its addresses
  local address addresses
  addresses=$(docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}' "$(compose ps -q "$2")")
  [ -n "$addresses" ] || return 1
  for address in "$2" $addresses; do
    if opens "$1" "$address" "$3"; then return 1; fi
  done
}
offline() { ! opens "$1" github.com 443 && ! opens "$1" 1.1.1.1 443; }

# Not over 127.0.0.1, because PostgreSQL asks for no password there.
query() { # login, password, SQL
  compose exec -T -e PGPASSWORD="$2" database psql -qAt -h database -d stackpager -U "$1" -c "$3" 2>&1
}
refused() { # what the error says, then the same as query
  local output
  if output=$(query "${@:2}"); then return 1; fi
  [[ $output == *"$1"* ]]
}

administrator() { compose exec -T database psql -qAt -v ON_ERROR_STOP=1 -U stackpager "$@"; }
contents() { # every row in a schema's tables
  local table
  for table in advisories alert_tools alerts data_version epss exploited migrations release_lines sources; do
    administrator -c "select '$table', count(*), md5(string_agg(row::text, '|' order by row::text)) from $1.$table as row"
  done
}
api_has_alert() {
  local address answer
  address=$(compose port api 4000)
  for _ in {1..60}; do
    answer=$(curl -sf "http://$address/alerts" || true)
    if [[ $answer == *cve-2026-1* ]]; then return 0; fi
    sleep 0.5
  done
  return 1
}

cleanup() { compose down -v --rmi local --remove-orphans >/dev/null 2>&1; }
trap cleanup EXIT
passwords stackpager unused unused
cleanup

echo "Building"
quietly compose build

echo "Making a database with the old layout"
quietly compose up -d --wait database
{
  echo "create table migrations (name text primary key, applied_at timestamptz not null default now());"
  for file in 001_collector.sql 002_data_version.sql; do
    cat "collector/migrations/$file"
    echo "insert into migrations (name) values ('$file');"
  done
  cat tests/containers/old-data.sql
} | administrator
before=$(contents public)

echo "Starting everything on it, with new passwords"
passwords admin-1 collector-1 reader-1
quietly compose run --rm database-setup
check "the tables move with all their data" [ "$before" = "$(contents collector)" ]
check "nothing stays behind" [ "$(administrator -c "select count(*) from pg_tables where schemaname = 'public'")" = 0 ]
quietly compose up -d
check "the API has the old alerts" api_has_alert

check "frontend reaches api" opens frontend api 4000
check "frontend can't reach collector-api" cannot_open frontend collector-api 4001
check "frontend can't reach database" cannot_open frontend database 5432
check "api reaches collector-api" opens api collector-api 4001
check "api can't reach database" cannot_open api database 5432
check "collector-api reaches database" opens collector-api database 5432
check "collector-api can't reach the internet" offline collector-api
check "collector reaches database" opens collector database 5432
check "collector reaches the internet" opens collector github.com 443
check "collector can't reach collector-api" cannot_open collector collector-api 4001
check "database can't reach the internet" offline database

check "the old password no longer works" refused "password authentication failed" stackpager stackpager "select 1"
check "collector can add tables" quietly query collector collector-1 "create table later (id int)"
check "collector isn't an administrator" refused "permission denied" collector collector-1 "create role other"
check "collector can't use the default schema" refused "permission denied" collector collector-1 "create table public.other ()"
check "collector_reader can read" quietly query collector_reader reader-1 "select * from alerts"
check "collector_reader can read tables added later" quietly query collector_reader reader-1 "select * from later"
for sql in "delete from alerts" "insert into later values (1)" "create table other ()"; do
  check "collector_reader can't $sql" refused "permission denied" collector_reader reader-1 "$sql"
done
check "collector_reader can't drop table later" refused "must be owner" collector_reader reader-1 "drop table later"

echo "Starting again with other passwords"
passwords admin-2 collector-2 reader-2
quietly compose up -d
check "the API still has the alerts" api_has_alert
for login in stackpager:admin collector:collector collector_reader:reader; do
  check "${login%:*} has the new password" quietly query "${login%:*}" "${login#*:}-2" "select 1"
  check "${login%:*} no longer has the old one" refused "password authentication failed" "${login%:*}" "${login#*:}-1" "select 1"
done

unset STACKPAGER_DB_PASSWORD STACKPAGER_COLLECTOR_PASSWORD STACKPAGER_COLLECTOR_READER_PASSWORD
without_passwords=$(compose --env-file /dev/null config 2>&1 || true)
check "without passwords, it says where to look" [ "${without_passwords/README.md/}" != "$without_passwords" ]
passwords unused unused unused # so that cleaning up works

[ $failed = 0 ] && echo "All good" || exit 1
