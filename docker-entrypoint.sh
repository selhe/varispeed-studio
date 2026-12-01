#!/bin/sh
set -e

# Listen on Render's port
: "${PORT:=10000}"
sed -i "s/^Listen 80\$/Listen ${PORT}/" /etc/apache2/ports.conf
sed -i "s/<VirtualHost \*:80>/<VirtualHost *:${PORT}>/" /etc/apache2/sites-available/000-default.conf

# Create tables + seed data (safe to rerun); retry while the DB starts
if [ -n "$DATABASE_URL" ]; then
  i=0
  until psql "$DATABASE_URL" -q -1 -v ON_ERROR_STOP=1 -f /app/schema.sql -f /app/seed.sql; do
    i=$((i + 1))
    if [ "$i" -ge 15 ]; then echo "ERROR: could not apply schema.sql/seed.sql" >&2; exit 1; fi
    echo "Schema not applied (attempt $i); retrying in 3s..." >&2
    sleep 3
  done
else
  echo "WARNING: DATABASE_URL is not set" >&2
fi

exec "$@"
