# syntax=docker/dockerfile:1
FROM php:8.4-fpm-alpine

RUN apk add --no-cache \
    git unzip curl postgresql-client \
    libpng-dev libjpeg-turbo-dev libwebp-dev freetype-dev postgresql-dev oniguruma-dev \
    && docker-php-ext-configure gd --with-freetype --with-jpeg --with-webp \
    && docker-php-ext-install -j"$(nproc)" pdo pdo_pgsql gd pcntl bcmath mbstring \
    && apk add --no-cache --virtual .build-deps $PHPIZE_DEPS \
    && pecl install redis \
    && docker-php-ext-enable redis \
    && apk del .build-deps

COPY --from=composer:2.8 /usr/bin/composer /usr/bin/composer

COPY docker/php.ini /usr/local/etc/php/conf.d/zz-relais.ini
COPY docker/php-fpm-pool.conf /usr/local/etc/php-fpm.d/zz-relais.conf

RUN addgroup -g 10001 -S appgroup && adduser -u 10001 -S appuser -G appgroup \
    && mkdir -p /var/www/html \
    && chown -R 10001:10001 /var/www/html

WORKDIR /var/www/html
USER 10001:10001

COPY --chown=10001:10001 composer.json composer.lock ./
RUN --mount=type=cache,target=/tmp/composer-cache,uid=10001,gid=10001 \
    COMPOSER_CACHE_DIR=/tmp/composer-cache \
    composer install --no-dev --no-interaction --prefer-dist --no-scripts

COPY --chown=10001:10001 . .

RUN cp -a public public-skel \
    && composer dump-autoload --optimize --no-scripts \
    && mkdir -p storage/framework/cache storage/framework/sessions storage/framework/views storage/logs storage/app/private bootstrap/cache \
    && sed -i 's/\r$//' /var/www/html/docker-entrypoint.sh \
    && chmod +x /var/www/html/docker-entrypoint.sh

EXPOSE 9000
ENTRYPOINT ["/var/www/html/docker-entrypoint.sh"]
CMD ["php-fpm"]
