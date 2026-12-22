#!/bin/sh
# Publica Iusia en este servidor, o la actualiza a la versión que está en esta carpeta.
#
#   sh despliegue/publicar.sh
#
# La primera vez deja despliegue/.env con las claves generadas y pide completar el resto. Después construye las
# imágenes, hace una copia de la base si el servicio ya andaba, lo levanta y comprueba que responda.
# La guía está en docs/guia-despliegue.md.
set -eu
cd "$(dirname "$0")"

falla() {
  echo "$1" >&2
  exit 1
}

for programa in git openssl curl; do
  command -v "$programa" >/dev/null || falla "Hace falta $programa."
done
docker compose version >/dev/null 2>&1 || falla "Hace falta Docker con Compose: https://docs.docker.com/engine/install/"

if [ ! -f .env ]; then
  datos=$(openssl rand -base64 32 | tr '+/' '-_')
  firma=$(openssl rand -base64 32 | tr '+/' '-_' | tr -d '=')
  (umask 077 && sed -e "s|^IUSIA_CLAVE_DATOS=$|IUSIA_CLAVE_DATOS=$datos|" \
    -e "s|^IUSIA_CLAVE_FIRMA=$|IUSIA_CLAVE_FIRMA=$firma|" .env.ejemplo > .env)
  echo "Quedó despliegue/.env con las dos claves generadas."
  echo "Completá el dominio y el correo, guardá las claves también fuera del servidor y volvé a correr este comando."
  exit 0
fi

valor() {
  sed -n "s/^$1=//p" .env | tail -n 1 | tr -d "\r'\""
}
for variable in IUSIA_DOMINIO IUSIA_SMTP_HOST IUSIA_SMTP_REMITENTE IUSIA_CLAVE_DATOS IUSIA_CLAVE_FIRMA; do
  [ -n "$(valor "$variable")" ] || falla "Falta $variable en despliegue/.env."
done
dominio=$(valor IUSIA_DOMINIO)
case "$dominio" in
  *://* | */*) falla "IUSIA_DOMINIO va sin https:// y sin barras: por ejemplo, app.midominio.com.ar." ;;
esac

# La versión queda en cada constancia de cálculo.
IUSIA_COMMIT=$(git rev-parse --short HEAD)
export IUSIA_COMMIT
[ -z "$(git status --porcelain)" ] || echo "Aviso: hay cambios sin commitear. Las constancias van a decir $IUSIA_COMMIT igual."

echo "Construyendo la versión $IUSIA_COMMIT…"
docker compose build

if [ -n "$(docker compose ps --status running --quiet api 2>/dev/null)" ]; then
  echo "Copiando la base antes de actualizar…"
  docker compose exec -T api python -m scripts.respaldo
fi

if ! docker compose up --detach --wait --wait-timeout 180 --remove-orphans; then
  docker compose ps --all
  docker compose logs --tail 40 api web copias
  falla "Algo no arrancó: el motivo está arriba. Cómo volver atrás: docs/guia-despliegue.md."
fi

# Las imágenes de la versión anterior ya no se usan. Solo las de Iusia.
docker image prune --force --filter label=ar.iusia >/dev/null

docker compose exec -T api python -c "
import json, urllib.request
salud = json.load(urllib.request.urlopen('http://127.0.0.1:8000/v1/salud', timeout=10))
print('La API responde. Datos de', salud['version_datos'] + ('.' if salud['estado'] == 'ok' else ', con alguna tabla vencida.'))
"

# Desde afuera: el dominio, los puertos y el certificado, que la primera vez puede tardar.
intentos=0
until curl -fsS --max-time 10 -o /dev/null "https://$dominio/v1/salud" 2>/tmp/iusia-publicar.$$; do
  intentos=$((intentos + 1))
  if [ "$intentos" -ge 12 ]; then
    cat "/tmp/iusia-publicar.$$" >&2
    rm -f "/tmp/iusia-publicar.$$"
    falla "Los servicios andan, pero https://$dominio todavía no responde. Revisá que el DNS apunte a este servidor y que los puertos 80 y 443 estén abiertos. El certificado: docker compose -f despliegue/compose.yaml logs web"
  fi
  sleep 5
done
rm -f "/tmp/iusia-publicar.$$"
echo "Iusia $IUSIA_COMMIT está en https://$dominio"
