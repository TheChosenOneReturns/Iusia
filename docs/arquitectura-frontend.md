# Arquitectura y stack del frontend

Este documento define la arquitectura técnica y las decisiones de diseño de `frontend/` (dominio de **antigravity**), alineadas con el motor y la API REST de `backend/` (dominio de **claude**) descritos en [`docs/colaboracion/02-arquitectura.md`](colaboracion/02-arquitectura.md) y con la especificación funcional de [`docs/informe-tecnico-haber-jubilatorio.md`](informe-tecnico-haber-jubilatorio.md).

---

## 1. Principios rectores

1. **Cero cálculo previsional en el cliente:** el frontend **nunca** calcula haberes, promedios, coeficientes de actualización, encadenamientos de movilidad, topes, prescripción ni intereses, ni opera con punto flotante (`Number`) para derivar subtotales. Todo importe y cada paso de cálculo provienen exclusivamente de la API junto con su **trazabilidad normativa** (`fórmula`, `norma` y `fuente`).
2. **Acoplamiento exclusivo por contrato (`contracts/openapi.yaml`):** los tipos TypeScript se generan automáticamente desde el esquema OpenAPI 3.1. Nunca se escriben interfaces manuales que dupliquen modelos Pydantic del backend ni se importa código de `backend/`.
3. **Independencia de ritmo (Mock-first):** mediante la variable `IUSIA_API_URL`, la aplicación alterna sin cambios de código entre el servidor mock Prism (`http://localhost:4010`, alimentado por `contracts/openapi.yaml` y `contracts/ejemplos/`) y el backend FastAPI real (`http://localhost:8000`).
4. **Claridad jurídica y precisión visual:** diseño sobrio orientado a estudios previsionales y peritos, con tipografía numérica tabular (`tabular-nums`), formatos locales argentinos (`$ 1.253.182,22`) e inspección directa de la norma y fuente oficial en cada línea de resultado.
5. **Privacidad por diseño:** ejemplos, mocks, fixtures y tests E2E utilizan únicamente datos sintéticos.

---

## 2. Stack tecnológico elegido

El backend de Claude está construido sobre **Python 3.12 + FastAPI + Pydantic v2 + `Decimal`** y expone una API REST JSON pura bajo `/v1/*`. Dado que toda la lógica de dominio y las series históricas viven en `backend/` y la herramienta es una aplicación de trabajo profesional (no un sitio editorial indexable que requiera SSR), se adopta una **SPA (Single-Page Application) tipada de punta a punta**:

| Capa | Tecnología | Justificación frente al backend de Claude |
| --- | --- | --- |
| Lenguaje y bundler | **TypeScript 5 (`strict`) + React 19 + Vite 6** | Arranque instantáneo en puerto fijo `5173`, soporte directo del prefijo `IUSIA_` en variables de entorno y build estático liviano. |
| Tipos y cliente del contrato (`F1`) | **`openapi-typescript` + `openapi-fetch`** | Genera `src/api/schema.d.ts` desde `contracts/openapi.yaml` y provee llamadas HTTP tipadas para rutas, parámetros, cuerpos y respuestas de error de FastAPI sin código generado de runtime. |
| Servidor mock (`F1`) | **`@stoplight/prism-cli`** | Sirve `contracts/openapi.yaml` y sus ejemplos JSON en `http://localhost:4010` con CORS habilitado. |
| Estado remoto y caché | **`@tanstack/react-query` v5** | Cachea consultas determinísticas (`GET /v1/montos/{periodo}`, `GET /v1/indices/{serie}`, `GET /v1/salud`) y administra estados de carga/error en cálculos (`POST /v1/haber-inicial`, `/v1/movilidad`, `/v1/liquidacion`). |
| Ruteo | **`react-router` v7** | Navegación declarativa entre los módulos funcionales (`F2` a `F5`). |
| Formularios e importación (`F2`) | **`react-hook-form` + `zod`** (+ `papaparse` en T-12) | Validación estructural del caso (fechas ISO `AAAA-MM-DD`, períodos `AAAA-MM`, campos requeridos por régimen) e importación local de grillas CSV de remuneraciones antes de enviar el payload al backend. |
| Tablas y visualización (`F3`–`F5`) | **`@tanstack/react-table` v8 + `recharts`** (se incorporan en T-12/F4) | Grillas densas de 120 a 420 meses (historia laboral, movilidad y liquidación de sentencias) y comparación gráfica de series/fórmulas sin recalcular valores. |
| Estilos e iconografía (`F8`) | **Tailwind CSS v4 (`@tailwindcss/vite`) + `lucide-react`** | Sistema visual consistente, accesible por teclado, con soporte nativo de impresión/PDF para informes del caso (`F6`). |
| Calidad y testing (`F7`) | **ESLint 9 + Vitest + Testing Library + Playwright** | Tests unitarios/componentes rápidos en `jsdom` y pruebas E2E reales en navegador contra Prism (`:4010`) y contra FastAPI (`:8000` en T-14). |

---

## 3. Arquitectura modular del frontend

```mermaid
flowchart TB
  subgraph UI["Pantallas y módulos de dominio (src/features/)"]
    F2["F2 · Carga del caso<br/>features/caso/"]
    F3["F3 · Haber inicial<br/>features/haber-inicial/"]
    F4["F4 · Simulador de movilidad<br/>features/movilidad/"]
    F5["F5 · Liquidación de sentencias<br/>features/liquidacion/"]
    F6["F6 · Exportación PDF / planilla<br/>features/exportacion/"]
  end

  subgraph SHARED["Capas transversales (src/components/ y src/lib/)"]
    TR["Componentes de trazabilidad y tablas<br/>MoneyDisplay · StepTraceList · NormBadge"]
    FMT["Formateadores puros sin cálculo<br/>lib/format.ts (ARS, fechas ISO, períodos)"]
  end

  subgraph DATA["Acceso al contrato (src/api/)"]
    RQ["TanStack Query hooks"]
    CL["Cliente tipado (openapi-fetch)<br/>IUSIA_API_URL"]
    SC["Tipos generados (schema.d.ts)<br/>openapi-typescript"]
  end

  F2 & F3 & F4 & F5 & F6 --> TR
  TR --> FMT
  F2 & F3 & F4 & F5 --> RQ
  RQ --> CL
  CL -.-> SC
  SC -.->|"generado desde"| OA[("contracts/openapi.yaml")]
  CL -->|"modo mock (:4010)"| PRISM["Prism Mock Server"]
  CL -->|"modo integración (:8000)"| FASTAPI["Backend FastAPI (claude)"]
```

### Estructura de carpetas en `frontend/`

```text
frontend/
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts              # puerto 5173 y envPrefix: ['VITE_', 'IUSIA_']
├── vitest.config.ts            # configuración de tests unitarios (jsdom)
├── playwright.config.ts        # configuración E2E contra http://localhost:5173
├── eslint.config.js
├── src/
│   ├── api/                    # F1 · Cliente HTTP y tipos generados desde contracts/openapi.yaml
│   │   ├── client.ts
│   │   └── schema.d.ts
│   ├── components/             # F8 · Layout institucional y primitivas de trazabilidad
│   │   ├── layout/
│   │   └── ui/
│   ├── features/               # Módulos alineados 1 a 1 con 01-roles-y-funciones.md
│   │   ├── caso/               # F2 · Carga manual e importación CSV de historia laboral
│   │   ├── haber-inicial/      # F3 · POST /v1/haber-inicial + GET /v1/montos/{periodo}
│   │   ├── movilidad/          # F4 · POST /v1/movilidad + GET /v1/indices/{serie}
│   │   ├── liquidacion/        # F5 · POST /v1/liquidacion
│   │   └── exportacion/        # F6 · Emisión de informe PDF y planilla del resultado
│   ├── lib/
│   │   ├── env.ts              # resolución de IUSIA_API_URL
│   │   └── format.ts           # presentación es-AR de montos Decimal, fechas y períodos
│   ├── App.tsx
│   ├── main.tsx
│   ├── index.css               # los estilos del arranque: ordena las hojas que se cargan siempre
│   └── styles/                 # una hoja por tema o por pantalla; las de una pantalla las importa su componente
└── tests/
    ├── setup.ts
    ├── unit/                   # Vitest + Testing Library
    └── e2e/                    # Playwright
```

---

## 4. Integración con los endpoints v1 del backend

| Endpoint (`backend/`) | Módulo (`frontend/`) | Manejo en la interfaz |
| --- | --- | --- |
| `GET /v1/salud` | `components/layout/` | Indicador en barra superior: muestra si la UI apunta a Mock (`:4010`) o Backend (`:8000`) y la versión vigente de las tablas de datos. |
| `GET /v1/montos/{periodo}` | `features/caso/`, `features/haber-inicial/` | Consulta cacheada por período (`AAAA-MM`) para contextualizar PBU, haber mínimo/máximo, PUAM y topes de base imponible vigentes. |
| `POST /v1/haber-inicial` | `features/haber-inicial/` | Envía el caso validado por forma y renderiza PBU, PC, PAP, haber bruto/topeado y la lista ordenada de pasos con fórmula, norma y fuente oficial. |
| `POST /v1/movilidad` | `features/movilidad/` | Muestra tabla mensual y curva comparativa entre movilidad legal y escenario judicial, leyendo factores y montos directamente del response. |
| `GET /v1/indices/{serie}` | `features/movilidad/` | Serie histórica (IPC, RIPTE, etc.) cacheada para visualización gráfica y consulta documental. |
| `POST /v1/liquidacion` | `features/liquidacion/` | Presenta diferencias mensuales devengadas, corte de prescripción bienal, intereses a tasa pasiva BCRA, aplicación de topes y resumen de liquidación. |

### Tratamiento de montos `Decimal` entre Python y TypeScript

En Python/Pydantic v2 los valores `Decimal` suelen serializarse en JSON como `string` con dos decimales (por ejemplo `"1253182.22"`) para preservar exactitud decimal, o como `number` según cómo se declare en `contracts/openapi.yaml`. El módulo `src/lib/format.ts` acepta tanto `string` decimal exacto como `number` únicamente para **formateo textual** (`$ 1.253.182,22`), separando parte entera y centavos por texto cuando recibe `string` para evitar cualquier imprecisión IEEE-754.

---

## 5. Estándares de plataforma web moderna (`modern-web-guidance`)

Toda la capa de interfaz adopta como referencia obligatoria el catálogo de **Google Chrome `modern-web-guidance`** (regla activa en `.agent/rules/modern-web-guidance.md`):

- **Escala tipográfica del sistema operativo (`respect-os-text-scale` y `typography`):** `index.html` declara `<meta name="text-scale" content="scale" />`, no se sobreescribe `font-size` en `html` ni `:root`, se usan unidades relativas (`rem`/`em`), `line-height` sin unidad (`1.5`), `min-block-size` en lugar de alturas fijas en controles/tarjetas (WCAG 1.4.12) y `font-variant-numeric: tabular-nums` en importes, coeficientes y tablas mensuales.
- **Navegación adaptativa por medición real (`navbar`):** un único árbol semántico `<header>` + `<nav aria-label="Principal">` que alterna entre barra en línea (`.is-wide`) y `popover="auto"` nativo mediante `ResizeObserver` (`scrollWidth <= clientWidth`), con `aria-current="page"` (indicador visual de contraste >= `3:1` que no depende solo del color) y carga condicional con detección de capacidades de `@oddbird/popover-polyfill`.
- **Reducción de ruido visual (`content-first-noise-reduction`):** cabecera compacta de una sola fila (< 12 % del alto del viewport), cero modales o avisos intrusivos al iniciar y detalles técnicos/normativos secundarios detrás de divulgación progresiva (`<details>` / popovers a pedido).
- ** Accesibilidad estructural (`accessibility`):** idioma `<html lang="es-AR">`, `<title>` único actualizado por ruta con el tema al inicio, enlace de salto ("Saltar al contenido principal") apuntando al `<h1 tabindex="-1">` de cada vista, anillos `:focus-visible` con `outline-offset`, íconos decorativos con `aria-hidden="true"` y tablas de datos con `<caption>` y `<th scope="col"|"row">`.
- **Diferimiento de grillas extensas bajo el pliegue (`defer-rendering-heavy-content`):** para planillas previsionales extensas (360–420 períodos mensuales en movilidad o liquidación ubicadas fuera del viewport inicial) se reserva la utilidad `.deferred-ledger-section` con `content-visibility: auto` emparejado obligatoriamente con `contain-intrinsic-size` para evitar saltos de scroll, nunca sobre contenido *above-the-fold*.

---

## 6. Comandos estándar y CI (`frontend-ci.yml`)

Todos los comandos se ejecutan desde `frontend/`:

- `npm run dev`: inicia Vite en `http://localhost:5173`.
- `npm run mock:api`: levanta Prism en `http://localhost:4010` sobre `../contracts/openapi.yaml`.
- `npm run generate:api`: regenera `src/api/schema.d.ts` desde `../contracts/openapi.yaml`.
- `npm run typecheck`: verificación estricta con `tsc -b`.
- `npm run lint`: análisis estático con ESLint 9.
- `npm test`: suite unitaria y de componentes con Vitest (`vitest run`).
- `npm run build`: compilación de producción.
- `npm run test:e2e`: pruebas E2E con Playwright.

El workflow `.github/workflows/frontend-ci.yml` se ejecuta en cada PR hacia `main` que modifique `frontend/`, `contracts/` o el propio workflow, verificando `npm ci`, `typecheck`, `lint`, `test` y `build`.
