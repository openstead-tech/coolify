#!/bin/sh
set -eu

: "${OPENSTEAD_RENDER_API:?Set the private Render Django host and port}"
: "${OPENSTEAD_PUBLIC_ORIGIN:?Set the exact HTTPS preview origin}"

case "${OPENSTEAD_PREVIEW_ONLY:-}" in
    true) ;;
    *) echo 'Enable the Openstead invitation gate before starting the hosted preview.' >&2; exit 1 ;;
esac

preview_host=${OPENSTEAD_PUBLIC_ORIGIN#https://}
printf '%s\n' "$preview_host" | grep -Eq '^v3[.]dashboard[.]openstead[.]tech$' || {
    echo 'Set OPENSTEAD_PUBLIC_ORIGIN to https://v3.dashboard.openstead.tech.' >&2
    exit 1
}
fallback_host=${OPENSTEAD_PREVIEW_FALLBACK_HOST:-}
case "$fallback_host" in
    ''|openstead-v3-web.onrender.com) ;;
    *) echo 'Invalid Render preview hostname.' >&2; exit 1 ;;
esac
printf '%s\n' "$OPENSTEAD_RENDER_API" | grep -Eq '^[a-z0-9-]+(:[0-9]{1,5})$' || {
    echo 'Use the private Render service hostname and port for OPENSTEAD_RENDER_API.' >&2
    exit 1
}
[ "${OPENSTEAD_AUTH_API:-}" = "http://$OPENSTEAD_RENDER_API" ] || {
    echo 'Use the same private Django service for the shell and the gateway.' >&2
    exit 1
}

# Render terminates public TLS. Native Laravel routes can only be reached
# through the local allowlisted gateway.
sed -i 's/^listen 8080 default_server;/listen 127.0.0.1:8080 default_server;/; /^listen \[::\]:8080 default_server;/d' /etc/nginx/site-opts.d/http.conf
sed 's/proxy_set_header X-Forwarded-Proto \$scheme;/proxy_set_header X-Forwarded-Proto https;\n    proxy_set_header X-Forwarded-Host \$host;/' \
    /etc/nginx/openstead-api.conf > /etc/nginx/conf.d/openstead-api.inc
cat > /etc/nginx/conf.d/openstead-preview.conf <<CONFIG
upstream openstead_api { server $OPENSTEAD_RENDER_API; }
upstream openstead_shell { server 127.0.0.1:8080; }
server {
    listen 10000 default_server;
    location = /healthz {
        proxy_pass http://openstead_shell/healthcheck;
    }
    location / { return 404; }
}
server {
    listen 10000;
    server_name $preview_host $fallback_host;
    location = /healthz {
        proxy_pass http://openstead_shell/healthcheck;
    }
    include /etc/nginx/conf.d/openstead-api.inc;
}
CONFIG
