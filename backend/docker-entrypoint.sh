#!/bin/sh
set -e

# Synchroniser public/ vers le volume partage avec Nginx
if [ -d /var/www/html/public-skel ] && [ -d /var/www/html/public ]; then
  cp -a /var/www/html/public-skel/. /var/www/html/public/
fi

if [ "$1" = "php-fpm" ]; then
  echo "[api] Attente de PostgreSQL (${DB_HOST:-postgres}:${DB_PORT:-5432})..."
  until pg_isready -h "${DB_HOST:-postgres}" -p "${DB_PORT:-5432}" -U "${DB_USERNAME:-relais_app}" >/dev/null 2>&1; do
    sleep 1
  done

  echo "[api] Execution des migrations et du seed idempotent..."
  php artisan package:discover --ansi --no-interaction || true
  php artisan migrate --force --no-interaction
  php artisan db:seed --force --no-interaction
fi

exec "$@"
