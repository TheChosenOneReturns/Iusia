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
