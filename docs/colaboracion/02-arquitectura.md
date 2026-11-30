# 02 · Arquitectura e infraestructura

Iusia son tres piezas unidas por un contrato: el frontend (antigravity), el backend con su motor de cálculo (claude) y las tablas de datos versionadas (claude). El contrato OpenAPI de `contracts/` es el único punto de acoplamiento: si las dos partes lo cumplen, encajan.

## Sistema

```mermaid
flowchart LR
  U["Usuario<br/>abogado o estudio previsional"] --> FE
  subgraph FED["frontend/ · antigravity"]
    FE["Aplicación web"]
    CL["Cliente generado<br/>desde el contrato"]
    FE --> CL
  end
  subgraph CTD["contracts/ · compartido"]
    OA["openapi.yaml"]
    EJ["ejemplos/*.json"]
  end
  subgraph BED["backend/ · claude"]
    API["API REST"]
    MOT["Motor de cálculo<br/>B2 a B5"]
    DAT[("Tablas fechadas<br/>backend/data/")]
    UPD["Actualizador mensual<br/>B7"]
    API --> MOT
    MOT --> DAT
    UPD --> DAT
  end
  CL -->|"HTTP + JSON"| API
  CL -.->|"cumple"| OA
  API -.->|"cumple"| OA
  SRC["Fuentes oficiales<br/>INDEC, SSS, Boletín Oficial, BCRA"] --> UPD
```

Decisiones que sostienen la separación:

- **El motor es una librería pura**, sin HTTP ni base de datos: recibe el caso y las tablas, y devuelve el resultado con cada paso detallado. La API solo traduce. Así se testea con los casos del informe técnico.
- **Las tablas son archivos versionados** (CSV) con columnas de norma y fuente. Cada actualización mensual es un PR, de modo que queda registrado qué valor se usó y desde cuándo.
- **Cada respuesta trae su trazabilidad**: la lista de pasos con fórmula, norma y fuente. La interfaz la muestra tal cual, sin recalcular.

## Endpoints previstos (contrato v1)

El detalle de los esquemas lo fija la tarea T-01 del [plan de arranque](04-plan-de-arranque.md).

| Método y ruta | Uso | Pantalla que lo consume |
| --- | --- | --- |
| `POST /v1/haber-inicial` | Calcula el primer haber | F3 |
| `POST /v1/movilidad` | Reajusta un haber entre dos meses, con la fórmula legal o la de una sentencia | F4 |
| `POST /v1/liquidacion` | Liquida una sentencia: diferencias, prescripción, intereses y tope | F5 |
| `GET /v1/montos/{periodo}` | Haber mínimo y máximo, PBU, PUAM, bases imponibles y movilidad del mes | F2, F3 |
| `GET /v1/indices/{serie}` | Serie de un índice (IPC, RIPTE, etc.) para gráficos | F4 |
| `GET /v1/salud` | Estado del servicio y versión de los datos | Monitoreo |

## Estructura del repositorio

```text
Iusia/
├── AGENTS.md               reglas (humano)
├── MEMORY.md               memoria compartida (cada agente en su sección)
├── CLAUDE.md               puntero de claude
├── .agent/rules/           puntero de antigravity
├── contracts/              compartido: openapi.yaml y ejemplos/
├── backend/                claude
│   ├── motor/              librería de cálculo pura
│   ├── api/                capa HTTP
│   ├── data/               tablas fechadas (CSV con norma y fuente)
│   ├── scripts/            actualizador mensual
│   └── tests/              unitarios, casos dorados y contrato
├── frontend/               antigravity
│   ├── src/
│   └── tests/              componentes y E2E
├── docs/                   compartido: informe técnico y colaboracion/
├── scripts/                guardas compartidas
├── .githooks/              hooks locales
└── .github/
    ├── ISSUE_TEMPLATE/     plantillas de tarea y de pedido
    └── workflows/          agent-guard (humano), backend-ci y contracts-ci (claude), frontend-ci (antigravity)
```

## Stack

| Pieza | Elección | Decide | Motivo |
| --- | --- | --- | --- |
| Backend | Python 3.12, FastAPI, Pydantic v2, pytest, ruff | claude | Aritmética decimal exacta, OpenAPI nativo, tests simples |
| Montos | `Decimal`, sin redondear los pasos intermedios; la regla de redondeo final se documenta en `MEMORY.md` | claude | Evita errores de punto flotante en cadenas de coeficientes |
| Contrato | OpenAPI 3.1 con ejemplos JSON | claude redacta, antigravity revisa | Genera tipos para el frontend y tests para el backend |
| Mock del contrato | Prism (`@stoplight/prism-cli`) sobre `contracts/openapi.yaml` | antigravity | El frontend avanza sin esperar al backend |
| Frontend | Lo elige antigravity en T-10. Sugerencia: TypeScript, React y Vite, tipos con `openapi-typescript`, E2E con Playwright | antigravity | Se anota en `MEMORY.md` |

## Entornos de desarrollo

Las dos PCs solo se sincronizan a través de GitHub. Cada una corre lo que necesita en puertos fijos.

```mermaid
flowchart TB
  GH[("GitHub<br/>TheChosenOneReturns/Iusia")]
  subgraph PC1["PC 1 · claude"]
    B1["backend en desarrollo<br/>puerto 8000"]
    T1["pytest y tests de contrato"]
  end
  subgraph PC2["PC 2 · antigravity"]
    F2["frontend en desarrollo<br/>puerto 5173"]
    P2["mock Prism<br/>puerto 4010"]
    B2["backend de main, solo lectura<br/>puerto 8000"]
    E2["E2E en navegador"]
    F2 -->|"modo mock"| P2
    F2 -->|"modo integración"| B2
    E2 --> F2
  end
  PC1 <-->|"ramas claude/*"| GH
  PC2 <-->|"ramas antigravity/*"| GH
```

- La variable `IUSIA_API_URL` elige entre el mock (`http://localhost:4010`) y el backend (`http://localhost:8000`).
- antigravity puede ejecutar el backend de `main` para las pruebas E2E, pero no lo modifica. Si encuentra un error, abre un pedido para claude.
- Al cerrar una sesión no queda nada sin pushear: la otra PC solo ve lo que está en GitHub.

## Integración continua

Cada workflow filtra por carpeta: un cambio en el frontend nunca dispara los jobs del backend, y al revés. Así un dominio en rojo no bloquea al otro.

```mermaid
flowchart LR
  PR["Pull request hacia main"] --> AG["agent-guard<br/>corre siempre"]
  PR --> QB{"¿cambió backend/<br/>o contracts/?"}
  PR --> QF{"¿cambió frontend/<br/>o contracts/?"}
  PR --> QK{"¿cambió contracts/?"}
  QB -->|"sí"| BCI["backend-ci<br/>ruff, pytest y tests de contrato"]
  QF -->|"sí"| FCI["frontend-ci<br/>lint, tests y build"]
  QK -->|"sí"| KCI["contracts-ci<br/>valida OpenAPI y ejemplos"]
  AG --> OK{"¿todo en verde?"}
  BCI --> OK
  FCI --> OK
  KCI --> OK
  OK -->|"sí"| H["El humano revisa y mergea"]
  OK -->|"no"| FIX["El dueño del dominio corrige en su rama"]
```

| Workflow | Lo crea | Cuándo corre |
| --- | --- | --- |
| `agent-guard.yml` | humano (ya existe) | Todo PR hacia `main` |
| `backend-ci.yml` | claude en T-02 | Cambios en `backend/` o `contracts/` |
| `contracts-ci.yml` | claude en T-01 | Cambios en `contracts/` |
| `frontend-ci.yml` | antigravity en T-10 | Cambios en `frontend/` o `contracts/` |

Si se protege `main`, conviene marcar como obligatorio solo `agent-guard`: los demás se saltean cuando su carpeta no cambia y un check obligatorio salteado bloquearía el merge.

## Actualización mensual de datos

Los índices nuevos entran por el backend; la interfaz los toma de la API sin cambios de código.

```mermaid
sequenceDiagram
  participant SRC as Fuentes oficiales
  participant C as claude
  participant GH as GitHub
  participant H as Humano
  participant A as antigravity
  SRC->>C: INDEC publica el IPC y ANSES su resolución mensual
  C->>C: El actualizador agrega las filas con norma y fuente
  C->>GH: PR claude/datos-AAAA-MM (solo backend/data/)
  GH->>H: agent-guard y backend-ci en verde
  H->>GH: Merge
  Note over A: Nada que hacer: la interfaz lee los montos nuevos desde la API
```
