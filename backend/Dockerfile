# Imagen del backend de Iusia: API FastAPI con el motor y las tablas oficiales de backend/data.
#
# Construir (desde la raíz del repo):  docker build -t iusia-backend backend
# Correr en producción:
#   docker run -d -p 8000:8000 -v iusia-datos:/datos \
#     -e IUSIA_CLAVE_DATOS=... -e IUSIA_URL_FRONTEND=https://... -e IUSIA_SMTP_HOST=... \
#     -e FORWARDED_ALLOW_IPS=<IP del proxy> iusia-backend
#
# Un solo proceso: la base es SQLite y el límite de intentos vive en memoria. La guía de despliegue
# está en backend/README.md («Producción»).

FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

COPY requirements.txt .
RUN pip install -r requirements.txt

COPY api ./api
COPY documentos ./documentos
COPY motor ./motor
COPY persistencia ./persistencia
COPY tablas ./tablas
COPY scripts ./scripts
COPY data ./data

# Usuario sin privilegios. El código queda de root y solo lectura; /datos es lo único escribible.
RUN useradd --system --uid 10001 --no-create-home --shell /usr/sbin/nologin iusia \
    && mkdir -p /datos \
    && chown iusia /datos
USER iusia

# FORWARDED_ALLOW_IPS: IP del proxy que termina TLS. uvicorn le cree X-Forwarded-Proto solo a ella,
# y la cookie de sesión es Secure: detrás de un proxy no declarado, la sesión no funciona.
# El commit queda en cada constancia de cálculo (B-11):
#   docker build --build-arg IUSIA_COMMIT=$(git rev-parse --short HEAD) -t iusia-backend backend
ARG IUSIA_COMMIT=""
ENV IUSIA_COMMIT=${IUSIA_COMMIT} \
    IUSIA_ENTORNO=produccion \
    IUSIA_BASE_DATOS=/datos/iusia.sqlite3 \
    FORWARDED_ALLOW_IPS=127.0.0.1 \
    PUERTO=8000

VOLUME ["/datos"]
EXPOSE 8000

# 200 también con estado «degradado»: el servicio calcula; los datos vencidos se ven en /v1/salud.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD ["python", "-c", "import os, urllib.request; urllib.request.urlopen('http://127.0.0.1:' + os.environ['PUERTO'] + '/v1/salud', timeout=4)"]

# --no-access-log: el de uvicorn registra la IP y la consulta completa; Iusia registra cada
# solicitud en JSON sin datos personales (logger iusia.acceso).
CMD ["sh", "-c", "exec uvicorn api.main:app --host 0.0.0.0 --port \"$PUERTO\" --proxy-headers --no-access-log --no-server-header --timeout-graceful-shutdown 20"]
