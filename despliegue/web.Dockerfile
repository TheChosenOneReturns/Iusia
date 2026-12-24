# La presentación, el frontend construido y Caddy, que los sirve y pasa /v1 a la API con https automático.
# Lo arma compose.yaml, con la raíz del repositorio como contexto.

FROM node:22-slim AS construir
WORKDIR /iusia/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY contracts/ejemplos /iusia/contracts/ejemplos
COPY frontend ./
COPY despliegue/csp.mjs /iusia/despliegue/csp.mjs
# La API está en el mismo dominio, y las cuentas y los casos son los de verdad.
ENV IUSIA_API_URL=/ IUSIA_CASOS=api
RUN npm run build && node /iusia/despliegue/csp.mjs dist/index.html > /iusia/csp.caddy

FROM node:22-slim AS presentar
WORKDIR /iusia/sitio
COPY sitio/package.json sitio/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY sitio ./
COPY despliegue/csp.mjs /iusia/despliegue/csp.mjs
# Las direcciones se fijan al construir: la presentación y la aplicación están en el mismo dominio.
ARG IUSIA_DOMINIO=localhost
ENV ASTRO_TELEMETRY_DISABLED=1 PUBLIC_URL_SITIO=https://$IUSIA_DOMINIO PUBLIC_URL_APP=https://$IUSIA_DOMINIO
RUN npm run build && npm run revisar && node /iusia/despliegue/csp.mjs dist > /iusia/csp-sitio.caddy

FROM caddy:2-alpine
COPY despliegue/Caddyfile /etc/caddy/Caddyfile
COPY --from=construir /iusia/csp.caddy /etc/caddy/csp.caddy
COPY --from=construir /iusia/frontend/dist /srv/version
COPY --from=presentar /iusia/csp-sitio.caddy /etc/caddy/csp-sitio.caddy
COPY --from=presentar /iusia/sitio/dist /srv/sitio
# /srv/assets es un volumen: guarda también los archivos de las versiones anteriores, así una pestaña
# abierta antes de actualizar puede seguir trabajando. Los que nadie renueva se borran a los 30 días.
RUN mkdir -p /srv/assets && caddy validate --config /etc/caddy/Caddyfile
CMD ["sh", "-c", "cp -r /srv/version/assets/. /srv/assets/ && find /srv/assets -type f -mtime +30 -delete && exec caddy run --config /etc/caddy/Caddyfile"]
