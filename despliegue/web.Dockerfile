# El frontend construido y Caddy, que lo sirve y pasa /v1 a la API con https automático.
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

FROM caddy:2-alpine
COPY despliegue/Caddyfile /etc/caddy/Caddyfile
COPY --from=construir /iusia/csp.caddy /etc/caddy/csp.caddy
COPY --from=construir /iusia/frontend/dist /srv/version
# /srv/assets es un volumen: guarda también los archivos de las versiones anteriores, así una pestaña
# abierta antes de actualizar puede seguir trabajando. Los que nadie renueva se borran a los 30 días.
RUN mkdir -p /srv/assets && caddy validate --config /etc/caddy/Caddyfile
CMD ["sh", "-c", "cp -r /srv/version/assets/. /srv/assets/ && find /srv/assets -type f -mtime +30 -delete && exec caddy run --config /etc/caddy/Caddyfile"]
