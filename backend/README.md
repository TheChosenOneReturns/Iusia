# backend/: dominio de Claude

Motor de cálculo previsional y API. Implementa la lógica de [`docs/informe-tecnico-haber-jubilatorio.md`](../docs/informe-tecnico-haber-jubilatorio.md) y cumple el contrato [`contracts/openapi.yaml`](../contracts/openapi.yaml).

**Stack:** Python 3.12, FastAPI, Pydantic v2, pytest y ruff, con `Decimal` para montos.

## Estructura

| Carpeta | Contenido |
| --- | --- |
| `api/` | Capa HTTP: rutas, CORS, traducción de errores al esquema `Error` del contrato, y registro y cabeceras de seguridad (`observabilidad.py`, `registro.py`) |
| `motor/` | Librería de cálculo pura, sin HTTP: haber inicial, movilidad y liquidación de sentencias |
| `persistencia/` | SQLite de cuentas, estudios y casos guardados, cifrado AES-GCM del contenido y contraseñas con scrypt |
| `data/` | Tablas fechadas en CSV con norma y fuente; ver `data/README.md` |
| `tablas/` | Carga y validación de las tablas de `data/`, su manifiesto (`manifiesto.py`: SHA-256 de cada CSV y huella global) y sus reglas de frescura (`frescura.py`) |
| `tests/` | Tests unitarios y de contrato; `tests/contrato.py` valida respuestas contra `contracts/openapi.yaml` |

## Desarrollo local

```powershell
cd backend
py -3.12 -m venv .venv            # o la ruta a python 3.12
.venv\Scripts\python -m pip install -r requirements-dev.txt
.venv\Scripts\python -m uvicorn api.main:app --reload --port 8000
```

En bash: `python3.12 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt && .venv/bin/uvicorn api.main:app --reload --port 8000`.

Con el servidor levantado: `http://localhost:8000/v1/salud` y la documentación interactiva en `http://localhost:8000/docs`.

## Estado de los endpoints v1

| Endpoint | Estado |
| --- | --- |
| `GET /v1/salud` | Completo. `estado` es `degradado` si alguna tabla de `data/` venció según `tablas/frescura.py`: el servicio calcula, pero con datos viejos |
| `GET /v1/montos/{periodo}` | Completo, de 1995-04 al último mes cargado (`api/montos.py`): la resolución mensual desde 2024-07, con la movilidad; la de ANSES vigente de 2009-03 a 2024-06; y antes, los montos de `montos_1995_2009.csv` con las bases de su época. Cada monto trae su norma, su enlace y desde cuándo rige. La PUAM, desde 2016-07. Con el bono del mes (`bono_previsional.csv`) y el SMVM vigente (`smvm.csv`) si están cargados |
| `POST /v1/haber-inicial` | Altas desde 1995-04 (Ley 24.463): montos del mes de alta de `montos_1995_2009.csv` (criterio ANSES, con advertencia), `montos_historicos.csv` desde 2009-03 y `montos_mensuales.csv` desde 2024-07. Modo simulación (`promedio_actualizado`) para cualquiera de esas altas. Con `judicial_isbic`, también los ceses de 1997-12 a 2009-02, actualizados solo con el ISBIC. Modo mensual con historia laboral para ceses del 28/02/2009 al 27/02/2027: índice combinado de la SSSS (Disposiciones 10/2026 y 15/2026, que repiten la serie de las leyes 26.417, 27.426 y 27.609; cada alta cita la que rige para su mes) y bases imponibles desde 1994-02 (primer tope). Con `judicial_isbic`, los meses hasta 02/2009 se actualizan con el ISBIC (1988-01 a 2009-02) y desde allí con el índice oficial. Ceses fuera de ese rango responden 404 `SIN_DATOS`. Suma el suplemento del art. 125 bis (82 % del SMVM, con 30 años de aportes efectivos sin moratoria) y el bono del mes de alta, y `total_mensual`. |
| `POST /v1/movilidad` | Fórmula legal de cada período desde 1995-04 (Ley 24.463, sin ajustes hasta 2004-08 y los aumentos de 2004 a 2008). Tramos de sentencia: `badaro` entre 2002-01 y 2006-12 (índice de salarios, pauta de ANSES); `ley_27426` y `dnu_274_2024` se recalculan con IPC y RIPTE fuera de su vigencia; las fórmulas que dependen de la recaudación o de decretos (24.463, 26.417, 27.609, decretos 2020) responden 404 fuera de su vigencia Cada mes con decreto informa el bono, y con `treinta_anios_efectivos`, el suplemento; ninguno entra en la cadena. |
| `GET /v1/indices/{serie}` | `ipc` y `ripte` completos desde 2016-12; `tasa_pasiva_bcra` desde 2008-12, con el índice al último día de cada mes. `isbic` de 1988-01 a 2015-08 (solo los meses definitivos; los provisorios hasta 2016-09 no se publican). `salarios_indec` desde 2016-10 y `salarios_indec_2001` de 2001-10 a 2015-10 (T-244): el índice de salarios del INDEC, en dos series que no se unen. `remuneraciones` (T-92): el índice combinado del haber inicial, de 1970-01 al último mes de la última disposición (hoy 2027-02), sin los valores anuales de 1950 a 1969; también sirve en `POST /v1/actualizacion`. Aceptan `desde` y `hasta`. `salarios_indec`: 404 hasta cargarla |
| `POST /v1/liquidacion` | Completo: diferencias mes a mes con la movilidad legal o la de la sentencia, aguinaldo, prescripción bienal, tope del haber máximo con el umbral del 15 % e intereses a tasa pasiva del BCRA. Meses cobrados desde 2004-09 (primer haber máximo de la cadena); `fecha_liquidacion` hasta el último día cargado de la tasa, que empieza en abril 1995 |
| `POST /v1/haberes-cobrados` | Completo: arma lo cobrado mes por mes desde los recibos que se tienen, para atrás y para adelante (`motor/haberes_cobrados.py`). Controla los recibos entre sí y dice qué meses no se pueden saber |
| `POST /v1/recibo` | Completo: clasifica los renglones de un recibo de ANSES por descripción y signo (`motor/recibo.py`), arma lo cobrado del mes para la liquidación y controla contra el neto. Lo que no reconoce queda sin clasificar. No lee archivos |

| Sesión, cuentas, estudio, clientes y casos (`/v1/sesion`, `/v1/cuentas…`, `/v1/estudio…`, `/v1/clientes…`, `/v1/casos…`) | Completos (T-34): cookie `iusia_sesion` con CSRF, verificación del correo, recuperación, invitaciones, casos con `If-Match` y resultados por etapa cifrados en reposo. Permisos por caso, con reserva y accesos por persona (T-203): la regla está una sola vez, en `api/permisos.py`. Nombre, contraseña y baja de la cuenta, y unirse con una cuenta existente (T-36). La suscripción la cambia una persona con `python -m scripts.suscripcion` |

Los errores siguen el esquema `Error` del contrato: 422 `SOLICITUD_INVALIDA` (esquema o datos incoherentes) y 404 `SIN_DATOS` (faltan tablas oficiales).

Un 422 dice en `detalles` qué dato corregir, con su ruta en la solicitud (`servicios.2.hasta`). En el motor, `ErrorDeSolicitud(mensaje, campo)` pide siempre el campo: `None` solo si el rechazo depende de varios datos. El mensaje nombra los datos como lo diría un abogado, sin claves de la API. Si un cálculo trabaja con una parte de la solicitud, `dentro_de("causante")` o `ubicar(...)` completan la ruta. Los errores de formato se traducen en `api/problemas.py`. `tests/test_rechazos.py` y `tests/test_rechazos_en_el_codigo.py` lo controlan: un rechazo nuevo suma su caso en el primero.

## Verificación

```bash
ruff check .
ruff format --check .
pytest
```

Lo mismo corre en GitHub Actions (`backend-ci`) en cada PR que toca `backend/` o `contracts/`. El job `imagen` además construye la imagen de Docker, la arranca y comprueba que reproduce el ejemplo dorado de `/v1/haber-inicial`. El job `pdfa` valida con veraPDF el PDF sellado de cada ejemplo del contrato; los arma `python -m scripts.pdf_de_muestra <carpeta>`.

Los montos se redondean siempre mitad hacia arriba, como ANSES, con `motor.tipos.texto_decimal`. `tests/test_redondeo.py` falla si aparece un `quantize` sin `rounding` o un `f"{x:.2f}"`, que redondean al par según el contexto del hilo.

## Datos al día

```powershell
.venv\Scripts\python -m scripts.estado_datos              # sale con 1 si alguna tabla venció
.venv\Scripts\python -m scripts.estado_datos --json       # para un cron o un monitor
.venv\Scripts\python -m scripts.estado_datos --estricto   # los avisos también fallan
.venv\Scripts\python -m scripts.datos_del_mes            # qué cargar y la fila de cada tabla
```

El job `datos` de `backend-ci` baja las series oficiales a un PR y abre un issue con lo que se carga a mano; el detalle está en `data/README.md` («Actualización mensual»).

Las reglas están en `tablas/frescura.py`: los montos y el bono de ANSES tienen que cubrir el mes en curso; la tasa pasiva vence a los 7 días; el IPC y el RIPTE, con el rezago de publicación del INDEC y la SSS; el índice de remuneraciones y el SMVM avisan 45 días antes de quedarse sin meses. Al arrancar, el servicio registra la huella del manifiesto (`iusia.datos`): con la misma huella y el mismo commit, un cálculo se reproduce igual.

## Producción

**Para publicar Iusia entera, con https, frontend y copias: [`docs/guia-despliegue.md`](../docs/guia-despliegue.md) y `sh despliegue/publicar.sh`.** Lo que sigue es la imagen de la API sola.

La imagen está en `backend/Dockerfile`: Python 3.12 slim, usuario sin privilegios, la base en el volumen `/datos` y un healthcheck sobre `/v1/salud`.

```bash
docker build -t iusia-backend backend
docker run -d -p 8000:8000 -v iusia-datos:/datos \
  -e IUSIA_CLAVE_DATOS=... -e IUSIA_CLAVE_FIRMA=... -e IUSIA_URL_FRONTEND=https://app.ejemplo.test \
  -e IUSIA_SMTP_HOST=... -e FORWARDED_ALLOW_IPS=10.0.0.2 iusia-backend
```

- **Mismo origen:** el proxy (Caddy, nginx o el balanceador) sirve el frontend y pasa `/v1` al backend. Así la cookie `iusia_sesion` (`Secure`, `SameSite=Lax`, ruta `/v1`) no necesita CORS.
- **TLS en el proxy:** la cookie es `Secure`. uvicorn toma `X-Forwarded-Proto` solo de las IP de `FORWARDED_ALLOW_IPS`; con otra IP la sesión no funciona.
- **Un solo proceso:** la base es SQLite y el límite de intentos vive en memoria.
- **Las claves aparte:** `IUSIA_CLAVE_DATOS` e `IUSIA_CLAVE_FIRMA` van en el gestor de secretos, nunca en el volumen ni en el respaldo. Respaldo en caliente: `docker exec <contenedor> python -m scripts.respaldo /datos/respaldos/iusia.sqlite3`, y copiar ese archivo y su ficha (`.json`) fuera del servidor. `python -m scripts.respaldo --cada 60 --conservar 30` hace una por hora: deja todas las de los últimos dos días y una por día de los últimos 30.
- **La base al arrancar:** en producción se crea y se migra al arrancar. Si no se puede, el servicio no arranca.
- **El correo:** STARTTLS comprueba el certificado del servidor. `python -m scripts.probar_correo <dirección>` manda uno de prueba y, si falla, dice qué variable revisar.
- **Que las copias sirvan:** `python -m scripts.restaurar <copia>` ensaya la restauración en una carpeta temporal y sale con 1 si algo no cierra; no toca la base. Con `--definitiva` y el servicio detenido, la pone en `IUSIA_BASE_DATOS`. `python -m scripts.respaldo --controlar <carpeta> --horas 24` sale con 1 si la última copia es vieja, para un cron. Los pasos, los responsables y qué revisar después están en [`docs/plan-maestro/restauracion-e4-07.md`](../docs/plan-maestro/restauracion-e4-07.md).
- **Constancias:** `docker exec <contenedor> python -m scripts.verificar_cadena` recorre la cadena de cada estudio y sale con 1 si una constancia no cierra (orden, enlace, huella, firma o contenido). Al emitir, el servidor también guarda el manifiesto de cada huella de datos (`manifiestos_datos`): con él, comparar o reproducir constancias dice qué tablas cambiaron.
- **Datos al día:** `docker exec <contenedor> python -m scripts.estado_datos --json` en un cron diario, o mirar `estado` en `/v1/salud`. Actualizar los CSV es un commit y una imagen nueva: las tablas se leen al arrancar, así que cada PR de datos mergeado (el del job `datos` o una resolución cargada a mano) pide construir la imagen y reiniciar el contenedor. Con un mes de montos nuevo, los resultados guardados con la versión anterior pasan a desactualizados.

### Registro y cabeceras

- Una línea JSON por solicitud en `iusia.acceso`: método, plantilla de la ruta (`/v1/casos/{caso_id}`), estado, duración en ms e id. Nunca cuerpos, consultas, cookies, IP ni datos de la cuenta. El acceso propio de uvicorn va apagado (`--no-access-log`).
- `X-Request-ID`: se respeta el del proxy (8 a 64 caracteres `A-Z a-z 0-9 . _ -`) o se genera uno. Vuelve en la respuesta y CORS lo expone, para cruzar un reclamo con el registro.
- En toda respuesta: `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer` y `X-Frame-Options: DENY`; en `/v1`, además, `Content-Security-Policy: default-src 'none'`.
- `Cache-Control: no-store` en todo `/v1` salvo los datos públicos (`salud`, `montos`, `indices` y `regimenes-diferenciales`): un cálculo o un caso no queda en ninguna caché.

## Variables de entorno

| Variable | Por defecto | Uso |
| --- | --- | --- |
| `IUSIA_CORS_ORIGINS` | `http://localhost:5173`; en producción, ninguno | Orígenes permitidos, separados por coma (frontend local de antigravity). En producción el frontend sale del mismo dominio y no hace falta |
| `IUSIA_VERSION_DATOS` | Último período de `data/montos_mensuales.csv` | Fuerza el período de datos que informan `/v1/salud` y cada cálculo (`version_datos`) |
| `IUSIA_ENTORNO` | `desarrollo` (`produccion` en la imagen de Docker) | Con `produccion`, exige al arrancar `IUSIA_CLAVE_DATOS`, `IUSIA_SMTP_HOST` y un `IUSIA_URL_FRONTEND` con `https://` |
| `IUSIA_BASE_DATOS` | `backend/var/iusia.sqlite3` | Archivo SQLite de cuentas y casos (`var/` no se versiona) |
| `IUSIA_CLAVE_DATOS` | En desarrollo, `var/clave-datos.dev`, generada la primera vez | Clave AES-256 en base64 que cifra el contenido de los casos y los datos de los clientes. Sin ella no se pueden leer: guardarla aparte de la base. Para generar una: `python -c "from persistencia.cifrado import generar_clave; print(generar_clave())"`. Para cambiarla: `python -m scripts.rotar_clave`, con el servicio detenido y un respaldo hecho. Respaldo: `python -m scripts.respaldo [destino]`, en caliente; la copia sigue cifrada |
| `IUSIA_URL_FRONTEND` | El primer origen de CORS | Base de los enlaces de los correos (`/verificar`, `/recuperar`, `/invitacion`) y de la página de verificación de las constancias (`/verificacion/{codigo}`) |
| `IUSIA_CLAVE_FIRMA` | En desarrollo, `var/clave-firma.dev`, generada la primera vez | Semilla Ed25519 (32 bytes en base64url) que firma las constancias de cálculo; su clave pública sale en `/v1/constancias/clave-publica`. Obligatoria en producción. Para generar una: `python -c "from persistencia.sellos import generar_clave_firma; print(generar_clave_firma())"`. Cambiarla invalida los códigos de verificación ya impresos |
| `IUSIA_CALCULOS_SIN_CUENTA` | Ninguno: los cálculos piden la sesión | Con `1`, cualquiera puede calcular. Hace falta para usar la interfaz con las cuentas de demostración (`IUSIA_CASOS=mock`) contra este backend. En producción el servicio no arranca |
| `IUSIA_COMMIT` | Ninguno (`null`) | Commit del código que corre. Lo fija la imagen (`--build-arg IUSIA_COMMIT=…`) y queda en cada constancia y en `/v1/datos/manifiesto` |
| `IUSIA_SMTP_HOST`, `IUSIA_SMTP_PUERTO`, `IUSIA_SMTP_USUARIO`, `IUSIA_SMTP_CONTRASENA`, `IUSIA_SMTP_REMITENTE` | Sin SMTP: los correos van al registro | Envío por SMTP con STARTTLS (puerto 587 por defecto) |
| `IUSIA_GOOGLE_CLIENT_ID`, `IUSIA_GOOGLE_CLIENT_SECRET`, `IUSIA_GOOGLE_URL_RETORNO` | Sin ingreso con Google | Las tres juntas habilitan «Continuar con Google» (T-89). El secreto va en el gestor de secretos, como `IUSIA_CLAVE_DATOS`. En producción, la URI de retorno con `https://`. Cómo crear el cliente: `docs/guia-ingreso-google.md` |
| `IUSIA_GOOGLE_URL_AUTORIZACION`, `IUSIA_GOOGLE_URL_TOKENS` | Los de Google | Solo para el Google falso de desarrollo (`python -m scripts.google_falso`); en producción tienen que ser `https://` |
| `FORWARDED_ALLOW_IPS` | `127.0.0.1` | IP del proxy en las que uvicorn confía para `X-Forwarded-Proto` y `X-Forwarded-For` |
| `PUERTO` | `8000` | Puerto del contenedor |
