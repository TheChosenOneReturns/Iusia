# backend/: dominio de Claude

Motor de cálculo previsional y API. Implementa la lógica de [`docs/informe-tecnico-haber-jubilatorio.md`](../docs/informe-tecnico-haber-jubilatorio.md) y cumple el contrato [`contracts/openapi.yaml`](../contracts/openapi.yaml).

**Stack:** Python 3.12, FastAPI, Pydantic v2, pytest y ruff, con `Decimal` para montos.

## Estructura

| Carpeta | Contenido |
| --- | --- |
| `api/` | Capa HTTP: rutas, CORS y traducción de errores al esquema `Error` del contrato |
| `motor/` | Librería de cálculo pura, sin HTTP (T-04 y T-05) |
| `data/` | Tablas fechadas en CSV con norma y fuente; ver `data/README.md` |
| `tablas/` | Carga y validación de las tablas de `data/` |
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
| `GET /v1/salud` | Completo |
| `GET /v1/montos/{periodo}` | Completo, de 2024-07 al último mes cargado |
| `POST /v1/haber-inicial` | Modo simulación (`promedio_actualizado`). Con historia laboral responde 404 `SIN_DATOS` hasta cargar los coeficientes de la SSSS |
| `POST /v1/movilidad` | Fórmula legal de cada período desde 2009-01 (Ley 26.417 en adelante). Tramos de sentencia: `ley_27426` y `dnu_274_2024` se recalculan con IPC y RIPTE fuera de su vigencia; las fórmulas que dependen de la recaudación (26.417, 27.609, decretos 2020) responden 404 fuera de su vigencia |
| `GET /v1/indices/{serie}` | `ipc` y `ripte` completos desde 2016-12, con `desde` y `hasta`; `salarios_indec`, `isbic` y `tasa_pasiva_bcra`: 404 hasta cargarlas |
| `POST /v1/liquidacion` | Valida la solicitud y responde 404 `SIN_DATOS` hasta tener T-05 y la tasa pasiva del BCRA |

Los errores siguen el esquema `Error` del contrato: 422 `SOLICITUD_INVALIDA` (esquema o datos incoherentes) y 404 `SIN_DATOS` (faltan tablas oficiales).

## Verificación

```bash
ruff check .
ruff format --check .
pytest
```

Lo mismo corre en GitHub Actions (`backend-ci`) en cada PR que toca `backend/` o `contracts/`.

## Variables de entorno

| Variable | Por defecto | Uso |
| --- | --- | --- |
| `IUSIA_CORS_ORIGINS` | `http://localhost:5173` | Orígenes permitidos, separados por coma (frontend local de antigravity) |
| `IUSIA_VERSION_DATOS` | Último período de `data/montos_mensuales.csv` | Fuerza el período de datos que informa `/v1/salud` |
