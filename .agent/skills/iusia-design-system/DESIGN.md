# DESIGN.md — Sistema de Diseño de Iusia (v2 · Editorial Forense)

> **Propósito:** Iusia es una herramienta técnica de cálculo previsional argentino con tablas mensuales extensas, comparativas de criterios, fórmulas legales y trazabilidad normativa. Este sistema de diseño existe para una sola misión: **que ningún profesional se pierda frente a la densidad de datos**, ofreciendo claridad inmediata en 3 segundos, escaneo preciso en 30 segundos y auditoría completa cuando hace falta.

---

## 1. Filosofía visual: "Editorial Forense"

Iusia no es un SaaS genérico de tarjetas blancas con degradados violetas ni una planilla gris sin jerarquía. Su estética se inspira en el **expediente jurídico contemporáneo** y los **terminales financieros editoriales**:

- **Calma sobre el lienzo, precisión sobre los números.** El fondo papel pergamino descansa la vista durante jornadas largas; los datos críticos, alertas y totales destacan por contraste tonal y peso tipográfico deliberado, nunca por ruido decorativo.
- **Un solo protagonista por bloque.** Si todas las columnas están en negrita y todas las tarjetas tienen el mismo borde blanco, nada destaca. Cada pantalla jerarquiza qué es veredicto, qué es contexto y qué es auditoría.
- **Diferenciación inmediata entre Criterio Oficial y Criterio Judicial.** Lo oficial/legal habla en **Verde Bosque**; lo judicial/sentencia (ISBIC, tramos de fallo) habla en **Índigo Pizarra**. El ojo distingue ambos mundos sin leer una sola etiqueta.
- **Invariante del dominio:** el frontend **jamás calcula montos, totales, coeficientes ni porcentajes**. Toda cifra proviene de `backend/` vía `contracts/openapi.yaml`. El diseño organiza, filtra visualmente y enfatiza lo que devuelve el motor, sin alterar jamás su precisión decimal.

---

## 2. Arquitectura Anti-Pérdida: Regla "3 · 30 · 300 segundos"

Toda pantalla de resultados (`Haber inicial`, `Retiro por invalidez`, `Pensión`, `Movilidad`, `Liquidación de sentencias`) debe estructurarse estrictamente en **3 capas progresivas**. Prohibido apilar bloques del mismo peso visual sin orden de lectura.

```text
┌────────────────────────────────────────────────────────────────────────────┐
│ CAPA 1 · VEREDICTO (3 segundos)                                            │
│  • 1 cifra protagonista (Haber inicial / Total liquidación)                │
│  • 2–3 KPIs de respaldo (Capital vs Intereses / Oficial vs Judicial)       │
│  • Chips de estado clave (Tope, Prescripción, Vigencia de datos)           │
│  • Barra de acciones (Exportar XLSX · Imprimir A4 · Editar caso)           │
├────────────────────────────────────────────────────────────────────────────┤
│ NAVEGACIÓN DE SECCIÓN STICKY (anclas o pestañas)                           │
│  [ Resumen ]   [ Comparativa ]   [ Detalle mensual (N) ]   [ Trazabilidad ]│
├────────────────────────────────────────────────────────────────────────────┤
│ CAPA 2 · ANÁLISIS Y TABLAS INTELIGENTES (30 segundos)                      │
│  • Alertas jurídicas urgentes arriba de todo (Rapisarda, criterios, demo)  │
│  • Gráficos limpios y tablas escaneables con filtros de vista y sticky     │
├────────────────────────────────────────────────────────────────────────────┤
│ CAPA 3 · AUDITORÍA Y TRAZABILIDAD (300 segundos)                           │
│  • Timeline/acordeón paso a paso con "Expandir / Contraer todo"            │
│  • Fórmulas monoespaciadas, normas y enlaces oficiales verificables        │
└────────────────────────────────────────────────────────────────────────────┘
```

### Reglas de orientación espacial permanente

1. **Rail izquierdo agrupado por etapa del flujo profesional** (en lugar de una lista plana de 6 ítems iguales):
   - **Caso**: `Carga del caso`
   - **Cálculo inicial**: `Haber inicial` · `Retiro por invalidez` · `Pensión por fallecimiento`
   - **Reajuste y cobro**: `Movilidad` · `Liquidación de sentencias`
2. **Topbar contextual (`.app-topbar`)**:
   - A la izquierda: **miga de pan corta** (`Reajuste / Liquidación de sentencias`) + pill sutil con el **caso activo en memoria** si existe (ej. `Alta 08/2015 · ISBIC`) para que el profesional siempre sepa qué expediente está mirando.
   - A la derecha: indicador de estado del servidor (`FastAPI` en esmeralda / `Mock Prism` en ámbar).
3. **Salto rápido en pantallas largas**: cuando una vista supera 2 secciones densas (ej. `Haber inicial` o `Liquidación`), incluir una **barra de anclas pegajosa** debajo del veredicto con contadores (`Advertencias (2)`, `Detalle mensual (48)`, `Trazabilidad (11)`).

---

## 3. Sistema de Color y Elevación Tonal (WCAG AA/AAA)

Nunca usar blanco plano `#ffffff` como fondo de pantalla. La jerarquía se construye con **4 niveles de superficie** y **6 tonos semánticos** con contraste verificado (≥ 4.5:1 en texto normal):

### 3.1 Superficies (4 niveles)

| Nivel | Token CSS | Valor | Uso exacto |
| --- | --- | --- | --- |
| **0 · Lienzo** | `--surface-canvas` | `#F4F2EB` | Fondo general del `body` (pergamino cálido, baja fatiga visual) |
| **1 · Papel** | `--surface-paper` | `#FFFFFF` | Contenedores principales (`.surface`), tablas y formularios |
| **2 · Técnica / Hundida** | `--surface-recessed` | `#EEF2EC` | Encabezados `sticky` de tablas, toolbars de filtros, fórmulas y bloques secundarios |
| **3 · Veredicto / Tinta** | `--surface-ink` | `#0F2920` | Rail de navegación y cabecera de veredicto principal (`.result-primary`) |

### 3.2 Escala neutral bosque (`@theme` Tailwind v4)

| Token | Valor | Rol tipográfico / estructural |
| --- | --- | --- |
| `--color-slate-50` | `#F7F9F6` | Cebra ultra sutil en tablas y columna Total destacada |
| `--color-slate-100` | `#EEF2EC` | Superficies hundidas, pills neutras |
| `--color-slate-200` | `#DFE6DD` | Divisores internos de fila en tablas |
| `--color-slate-300` | `#C7D3C9` | Bordes de encabezados y separadores de sección |
| `--color-slate-500` | `#6F8277` | Íconos auxiliares y bordes de input en reposo |
| `--color-slate-600` | `#52665C` | Metadata, sublabels, texto atenuado accesible (≥ 5.4:1) |
| `--color-slate-700` | `#3E5248` | Valores secundarios en tabla, fórmulas, encabezados de columna |
| `--color-slate-800` | `#283D34` | Subtítulos y etiquetas de campo |
| `--color-slate-900` | `#192F26` | Valores primarios y títulos de tarjeta |
| `--color-slate-950` | `#12231C` | Texto principal del `body` y cifras totales en tabla |

### 3.3 Semántica jurídica y de datos

| Significado | Texto | Fondo suave | Borde / Acento | Cuándo usar |
| --- | --- | --- | --- | --- |
| **Oficial / Marca** (`teal`) | `#103428` | `#EAF3EC` | `#255B48` | Criterio oficial ANSES, acciones primarias, `NormBadge`, foco `#247455` |
| **Judicial / Sentencia** (`judicial`) | `#1D3F66` | `#EDF3FA` | `#3A6A9E` | Criterio `judicial_isbic`, escenario de sentencia en Movilidad y comparativas |
| **Positivo / Vigente** (`positive`) | `#16533C` | `#EAF5EF` | `#2D825F` | Requisito cumplido, período vigente, brecha favorable, backend real activo |
| **Advertencia / Tope** (`warning`) | `#7A4109` | `#FDF5E6` | `#D99B38` | Tope aplicado, umbral de *Rapisarda*, advertencias jurídicas, modo Mock |
| **Error / Incumplido** (`danger`) | `#8C1D35` | `#FDF0F2` | `#C8435D` | Error de validación (`aria-invalid`), requisito no cumplido, rechazo 422/404 |
| **Prescripto / Inactivo** (`prescribed`) | `#586960` | `#F2F4F0` | `#CDD6CE` | Meses prescriptos en liquidación (legibles pero visualmente relegados) |

> **Acento sobre `--surface-ink` (`#0F2920`):** Salvia luminosa `#CBE0AE` para marca, borde activo del rail (`aria-current="page"`) y `:focus-visible` sobre fondos oscuros.

---

## 4. Tipografía de Autor y Escala Numérica

Evolución recomendada desde `Georgia + system-ui` hacia una tríada editorial-financiera (cargar vía `@fontsource` local o Google Fonts con `font-display: swap` y fallbacks equivalentes para funcionar offline y al imprimir):

| Rol | Familia | Peso y ajustes | Uso |
| --- | --- | --- | --- |
| **Display (`--font-display`)** | `'Newsreader', Georgia, "Times New Roman", serif` | `400`–`500`, `letter-spacing: -0.025em`, `line-height: 1.1`, `text-wrap: balance` | Marca, `h1` de pantalla y cifra protagonista `.result-total` |
| **UI y Tablas (`--font-sans`)** | `'IBM Plex Sans', system-ui, -apple-system, "Segoe UI", sans-serif` | `400` / `500` / `600` / `700`, `line-height: 1.5` (sin unidad) | Controles, etiquetas, texto de lectura y celdas de tabla |
| **Fórmulas y Coeficientes (`--font-mono`)** | `'IBM Plex Mono', ui-monospace, SFMono-Regular, monospace` | `400` / `500`, `font-size: 0.8125rem` | Fórmulas normativas, coeficientes de 6 decimales (`1,031071`), períodos `AAAA-MM` |

### Reglas tipográficas innegociables

- **Escalado dinámico (`<meta name="text-scale" content="scale" />`)**: **nunca** fijar `font-size` en `html` o `:root`. Usar siempre `rem`/`em` y `min-block-size` en lugar de alturas rígidas en `px`.
- **Números tabulares obligatorios**: todo monto, porcentaje, coeficiente, año o período lleva `.tabular-amount` (`font-variant-numeric: tabular-nums`) y alineación a la derecha (`text-end`) dentro de tablas.
- **Medida de lectura**: párrafos explicativos y advertencias limitados a `.prose-measure` (`max-inline-size: 65ch; text-wrap: pretty;`).
- **Cero abuso de MAYÚSCULAS**: evitar eyebrows en `ALL-CAPS` repetidos sobre cada tarjeta; reservar el estilo compacto solo para encabezados técnicos de tabla o micro-etiquetas de grupo en el rail.

---

## 5. Sistema de Tablas de Grado Financiero-Jurídico (Pieza Central)

Las tablas son el corazón de Iusia (`Liquidación de sentencias`, `Movilidad`, `Comparación de criterios`, `Componentes PBU/PC/PAP`, `Remuneraciones CSV`). Toda tabla de más de 5 filas o más de 4 columnas debe implementar este patrón completo:

### 5.1 Anatomía obligatoria de tabla densa

1. **Barra de control superior (fuera del scroll horizontal)**:
   - Título + contador de filas visibles (`48 meses · 36 vigentes · 12 prescriptos`).
   - **Filtros rápidos de vista** (píldoras segmentadas que solo filtran la presentación, nunca recalculan):
     - En *Liquidación*: `Todos` · `Solo vigentes` · `Con tope` · `Prescriptos`
     - En *Movilidad*: `Todos` · `Solo meses con ajuste`
   - **Filtro rápido por período** (`AAAA` o `AAAA-MM`) cuando hay más de 24 filas.
   - **Selector de densidad**: `Cómoda` (padding vertical `0.625rem`, por defecto) / `Compacta` (padding `0.375rem`, ideal para peritos auditando 100+ meses).
2. **Anclaje espacial (`sticky`)**:
   - `<thead>` pegajoso (`position: sticky; top: 0; z-index: 2; background: var(--surface-recessed);`) dentro de contenedores con altura máxima controlada en escritorio (`max-block-size: 70vh`) o scroll de página limpio.
   - **Primera columna (`Período` / `Concepto`) pegajosa** a la izquierda (`position: sticky; inset-inline-start: 0; z-index: 1;`) con separador derecho sutil al desplazarse horizontalmente, para que el usuario **jamás pierda qué mes está leyendo** en pantallas de 1024px o móvil.
3. **Jerarquía de peso tipográfico por columna (regla anti-ruido)**:
   - **Columna ancla (`Período`)**: `font-medium tabular-amount text-slate-900`.
   - **Columnas de base / referencia** (`Percibido`, `Reajustado`, `Coeficiente`): `font-normal text-slate-700` (NO usar `font-semibold` en todas las columnas!).
   - **Columnas de resultado intermedio** (`Diferencia`, `Intereses`, `Movilidad %`): `font-medium text-slate-900`.
   - **Columna protagonista** (`Total`, `Haber`): `font-semibold text-slate-950` con fondo de columna muy sutil (`#F7F9F6`).
4. **Lectura visual de estados por fila**:
   - **Hover de fila completa**: fondo `#EFF5EE` (`transition: background-color 120ms ease`) para seguir una línea horizontal sin perderse entre 8 columnas.
   - **Cebra sutil**: filas pares `#FAFBF8` (o divisores limpios `#E3E9E1`).
   - **Filas prescriptas**: fondo `#F4F5F2`, texto en `--tone-prescribed` (`#586960`) y pill discreta `Prescripto` (con ícono `Clock` o `Ban` de 13px).
   - **Fila con tope aplicado**: pill ámbar `Tope aplicado` (ícono `AlertTriangle` de 13px) + acento de borde izquierdo de `3px` en `#D99B38`.
   - **Hito visual de corte de prescripción**: en Liquidación, insertar una **fila divisoria semántica** (o borde superior acentuado de `2px solid #255B48`) justo donde empieza `prescripcion.periodo_desde` con etiqueta `"Inicio de período vigente (corte de prescripción)"`.
   - **Comparativa Legal vs Judicial (Movilidad)**: en lugar de mezclar dos filas idénticas visualmente, agrupar cada mes o marcar las filas de sentencia con borde izquierdo índigo (`3px solid #3A6A9E`) y pill azul `Sentencia` frente a pill verde `Legal`.
5. **Pie de totales (`<tfoot>`)**:
   - Cuando el motor devuelve totales (`totales.capital`, `totales.intereses`, `totales.total`), mostrarlos en un `<tfoot>` fijado al fondo de la tabla con borde superior `2px solid var(--color-slate-300)` y fondo `--surface-recessed`, usando **exclusivamente** los valores de la API.
6. **Accesibilidad de tabla**:
   - `<caption>` siempre presente, `<th scope="col">` y `<th scope="row">`, contenedor desplazable con `role="region" aria-label="..." tabIndex={0}` y pista visual de scroll horizontal cuando el contenido desborda.

---

## 6. Trazabilidad Normativa Progresiva (Capa 3)

La trazabilidad es el diferencial jurídico de Iusia, pero 15 tarjetas abiertas a la vez saturan la vista. El nuevo patrón:

- **Encabezado de sección** con resumen (`11 pasos normativos`) + botón toggle **`Expandir todos` / `Contraer todos`**.
- **Por defecto en pantalla**: los primeros **3 pasos clave** o todos en formato **fila compacta desplegable (`<details>`)** mostrando de un vistazo:
  1. Número de paso en círculo tabular (`01`).
  2. Nombre del paso (`Promedio de remuneraciones actualizado`).
  3. Valor formateado a la derecha (`$ 1.245.320,18`).
  4. `NormBadge` compacto (`Ley 24.241 art. 24 · Disp. SSSS 10/2026`).
- **Al desplegar (`open`)**: revela la caja hundida (`--surface-recessed`) con la **fórmula en `IBM Plex Mono`** y el enlace HTTPS verificado a la norma oficial.
- **Al imprimir (`@media print`)**: todos los pasos se muestran desplegados y con `break-inside: avoid` para que el expediente impreso sea 100% auditable.

---

## 7. Formularios, Wizards y Estados Completos

### 7.1 Carga del caso sin abrumar

- **Layout asimétrico equilibrado** (`minmax(0, 1.85fr) minmax(19rem, 1fr)` en `>= 76rem`): wizard a la izquierda + panel lateral `sticky` a la derecha que alterna o apila cleanly:
  1. **Resumen vivo del borrador** (afiliado, régimen, cantidad de servicios/remuneraciones cargados) para no olvidar qué ya se ingresó en pasos anteriores.
  2. **Montos oficiales vigentes** (`PublishedAmounts`) colapsable o compacto debajo.
- **Selector de prestación unificado**: reemplazar enlaces sueltos por tarjetas/tabs de selección claros en el encabezado de carga (`Jubilación ordinaria / Regímenes especiales` · `Retiro por invalidez` · `Pensión por fallecimiento`).
- **Controles de entrada**: altura mínima táctil `2.75rem` (44px), etiquetas siempre visibles encima del campo (nunca solo placeholder), texto de ayuda conciso debajo y error inline con ícono `AlertCircle` inmediatamente debajo del campo inválido (`aria-invalid="true"`, `aria-describedby`).

### 7.2 Estados obligatorios en toda pantalla

| Estado | Patrón visual obligatorio |
| --- | --- |
| **`default` / `hover` / `active`** | Transición suave de borde/fondo (`150ms`), `cursor: pointer` en todo elemento accionable. |
| **`focus-visible`** | `outline: 2px solid #247455; outline-offset: 3px;` (y `#CBE0AE` sobre `--surface-ink`). Nunca eliminar el foco. |
| **`loading`** | Skeletons en tono `--color-slate-100` con pulso suave (`prefers-reduced-motion` estático) que conservan la altura exacta del veredicto y tabla (CLS `< 0.1`). |
| **`empty`** | Ilustración lineal mínima o ícono `lucide-react` en contenedor salvia + título claro de qué falta + **1 botón primario** directo a la acción (ej. *"Cargar un caso para calcular el haber inicial"*). |
| **`error`** | Banner en `--tone-danger` (`#FDF0F2` / borde `#C8435D`) que **preserva siempre el formulario**, explica la causa devuelta por el motor (`SIN_DATOS` / `SOLICITUD_INVALIDA`) y ofrece una salida concreta (ej. cambiar a modo simulación o revisar período). |
| **`warning` jurídica** | Banner en `--tone-warning` (`#FDF5E6` / borde izquierdo `4px solid #D99B38`) con ícono `AlertTriangle`, agrupando advertencias del motor (ej. *Rapisarda*, criterio ANSES 1995-2009, topes pendientes) justo entre el veredicto y las tablas. |

---

## 8. Íconos, Assets y Motion

- **Íconos**: exclusivamente **`lucide-react`** (`strokeWidth={1.75}` en navegación y títulos, `1.9` en badges pequeños de `13–15px`). **Cero emojis** en toda la interfaz, mensajes, botones o tablas.
- **Imágenes y gráficos**:
  - Gráficos (`MobilityChart`): paleta coherente — línea sólida `#184838` para **Criterio legal**, línea `#274C77` (con patrón/marcador distinto para daltonismo) para **Sentencia**, grilla horizontal `#E2E8E0`, tooltip legible con montos tabulares.
  - Activos fotográficos locales en `.webp` optimizado (`archivo-previsional.webp`), ocultados en `@media (forced-colors: active)`.
- **Política de animaciones**:
  - **CSS puro por defecto** (`150–220ms`, `cubic-bezier(0.22, 1, 0.36, 1)`) solo en `opacity`, `transform`, `background-color` y `border-color`.
  - No agregar Framer Motion ni GSAP en Iusia salvo que una vista específica requiera transiciones complejas justificadas.
  - Respetar siempre `@media (prefers-reduced-motion: reduce)` desactivando desplazamientos y pulsos de skeleton.

---

## 9. Radios, Bordes y Sombras

| Elemento | Radio | Borde | Sombra |
| --- | --- | --- | --- |
| Tarjeta principal (`.surface`) | `0.875rem` (14px) | `1px solid #D8DFD5` | `0 1px 2px rgb(15 41 32 / 0.04), 0 8px 24px rgb(15 41 32 / 0.035)` |
| Cabecera / Héroe (`.case-hero`, `.result-primary`) | `1rem` (16px) | `1px solid #244437` | Ninguna extra (el contraste tonal hace el trabajo) |
| Contenedor de tabla interna | `0.625rem` (10px) | `1px solid #DFE6DD` | Ninguna (superficie plana y nítida) |
| Inputs, botones, tabs | `0.5rem` (8px) | `1px solid #7E9284` (input) | `0 1px 2px rgb(15 41 32 / 0.04)` en inputs |
| Pills / Badges de estado | `9999px` o `0.375rem` | `1px solid` del tono al 30% | Ninguna |

---

## 10. Impresión A4 y Accesibilidad Estricta

- **Papel (`@media print`)**:
  - `@page { size: A4; margin: 12mm; }` y `@page iusia-wide { size: A4 landscape; margin: 10mm; }` para liquidaciones de 8 columnas.
  - Ocultar rail, topbar, barra de filtros de tabla y botones con `.no-print`.
  - Desactivar `position: sticky` y `max-block-size` en tablas para imprimir el 100% de las filas sin recortes; repetir `thead` en cada página (`display: table-header-group`).
  - Expandir automáticamente toda trazabilidad colapsada y asegurar contraste tinta negra sobre papel blanco en `.result-primary`.
- **Alto contraste (`@media (forced-colors: active)`)**: bordes y estados activos con `Highlight` y `CanvasText`.

---

## 11. Hoja de Ruta de Remodelación (en `frontend/`)

Para aplicar este `DESIGN.md` sin romper tests ni contratos, la remodelación se ejecuta en 4 etapas verificables visualmente (desktop `1440px` + móvil `390px`):

1. **Etapa 1 — Fundaciones y Shell**: actualizar tokens CSS en `frontend/src/index.css` (superficies de 4 niveles, tonos semánticos + índigo judicial, tipografía `Newsreader` + `IBM Plex Sans` + `IBM Plex Mono`), agrupar el rail en `AppShell.tsx` por etapa de trabajo y enriquecer el topbar contextual.
2. **Etapa 2 — Sistema de Tablas Inteligentes**: crear componentes reutilizables (`DataTableToolbar`, `StatusPill`, tabla con `thead` + primera columna `sticky`, jerarquía de peso por columna, filtros de vista, densidad `Cómoda/Compacta` y `<tfoot>`) y aplicarlos a `LiquidationResults.tsx` y `MobilityResults.tsx`.
3. **Etapa 3 — Arquitectura 3–30–300 y Trazabilidad Progresiva**: refactorizar `HaberInicialPage.tsx`, `RetiroPage.tsx`, `PensionResult.tsx` y `StepTraceList` con barra de anclas pegajosa, KPIs de veredicto diferenciados (Oficial vs Judicial) y acordeón de trazabilidad con expandir/contraer todo.
4. **Etapa 4 — Carga del Caso y Auditoría Visual Final**: refinar `CasoPage.tsx` / `CaseWizard.tsx` (selector unificado de prestación + resumen lateral sticky del borrador), probar estados `loading`/`empty`/`error` e impresión A4 en navegador real.
