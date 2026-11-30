FROM node:24-alpine AS assets
WORKDIR /source
COPY package.json package-lock.json ./
RUN npm ci
COPY vite.config.js postcss.config.cjs ./
COPY resources resources
COPY public public
COPY svgs svgs
COPY lang lang
RUN npm run build

FROM docker.io/coollabsio/coolify:4.7.9@sha256:95c53df95dad3052e7ce5cdd72256f042497939706399084f4da772a378b1646
WORKDIR /var/www/html
COPY --chown=www-data:www-data resources/ resources/
COPY --chown=www-data:www-data public/ public/
COPY --from=assets --chown=www-data:www-data /source/public/build/ public/build/
COPY --chown=www-data:www-data runtime/app/ app/
COPY --chown=www-data:www-data runtime/config/ config/
COPY --chown=www-data:www-data runtime/nginx/openstead-api.conf /etc/nginx/openstead-api.conf
COPY --chown=www-data:www-data --chmod=755 runtime/render/70-openstead-gateway.sh /etc/entrypoint.d/
EXPOSE 10000
