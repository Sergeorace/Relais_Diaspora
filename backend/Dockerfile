FROM php:8.4-fpm-alpine

RUN apk add --no-cache \
    git unzip curl libpng-dev libjpeg-turbo-dev libwebp-dev freetype-dev libpq-dev oniguruma-dev

RUN docker-php-ext-configure gd --with-freetype --with-jpeg --with-webp \
    && docker-php-ext-install -j$(nproc) pdo pdo_pgsql gd pcntl bcmath mbstring

RUN apk add --no-cache --virtual .build-deps $PHPIZE_DEPS \
    && pecl install redis \
    && docker-php-ext-enable redis \
    && apk del .build-deps

COPY --from=composer:2.8 /usr/bin/composer /usr/bin/composer

RUN addgroup -g 10001 -S appgroup && adduser -u 10001 -S appuser -G appgroup

WORKDIR /var/www/html
COPY --chown=10001:10001 . .

RUN mkdir -p storage/framework/cache storage/framework/sessions storage/framework/views storage/logs storage/app/private bootstrap/cache \
    && rm -f bootstrap/cache/*.php \
    && composer install --no-dev --no-interaction --optimize-autoloader \
    && chown -R 10001:10001 /var/www/html

USER 10001:10001
EXPOSE 9000
CMD ["php-fpm"]
