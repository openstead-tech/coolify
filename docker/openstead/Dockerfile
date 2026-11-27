FROM docker.io/coollabsio/coolify:4.7.9@sha256:95c53df95dad3052e7ce5cdd72256f042497939706399084f4da772a378b1646
WORKDIR /var/www/html
COPY --chown=www-data:www-data app/Openstead/ app/Openstead/
COPY --chown=www-data:www-data app/Http/Kernel.php app/Http/Kernel.php
COPY --chown=www-data:www-data app/Http/Middleware/EncryptCookies.php app/Http/Middleware/EncryptCookies.php
COPY --chown=www-data:www-data config/openstead.php config/openstead.php
COPY --chown=www-data:www-data routes/web.php routes/openstead.php routes/
COPY --chown=www-data:www-data resources/views/layouts/base.blade.php resources/views/layouts/base.blade.php
COPY --chown=www-data:www-data resources/views/openstead/ resources/views/openstead/

COPY docker/openstead/uploads.ini /usr/local/etc/php/conf.d/zzzz-openstead-uploads.ini
