# DESIGN.md: sistema de diseño de Iusia (v3 · Editorial Forense, día y noche)

> **Fuente de verdad visual y de experiencia de `frontend/`.** La leen Antigravity, Claude y cualquier herramienta de diseño antes de tocar una pantalla. Reemplaza a la v2 (queda en el historial de git) y conserva su identidad: papel, tinta, verde bosque para lo oficial e índigo para lo judicial.
>
> **Qué suma la v3:** producto y usuarios, flujo completo con inicio de sesión futuro, tema oscuro de primera clase, sistema de motion con assets propios, tablas para móvil y escritorio, navegación responsive y el flujo de herramientas y plugins.

---

## 0. Cómo usar este documento

| Si vas a… | Leé |
| --- | --- |
| Diseñar o cambiar una pantalla | §1 a §4, y después la sección del componente |
| Tocar una tabla | §8 completo (es la pieza central) |
| Agregar una animación | §9: cada animación tiene que estar en el catálogo o justificar su función |
| Trabajar en móvil | §7 y §8.6 |
| Implementar el inicio de sesión | §3.4 y §11 |
| Elegir una herramienta o dependencia | §15 |

Las cifras de este documento (colores, duraciones, tamaños) son tokens: se implementan como variables CSS en `frontend/src/index.css` y no se escriben a mano en los componentes.

---

## 1. Producto y usuarios

### 1.1 Quién usa Iusia

**Profesional individual del derecho previsional argentino:** abogado previsionalista o perito contable. Cada cuenta es de una sola persona, tiene sus propios casos y no comparte con otros usuarios. No hay roles ni equipos.

| Situación | Dispositivo | Qué hace |
| --- | --- | --- |
| En el estudio, armando un caso | Escritorio (1280 px o más), mouse y teclado | Carga servicios y remuneraciones (a mano o por CSV), calcula, compara criterios y exporta |
| Auditando una liquidación o una pericia | Escritorio ancho o dos monitores | Recorre 100 o más meses, filtra, lee fórmulas y normas, imprime en A4 |
| Con el cliente, en una reunión | Laptop o tablet, a veces compartiendo pantalla | Muestra el veredicto y la comparación; no quiere exponer datos de otros casos |
| En tribunales, ANSES o en viaje | Móvil (390 px) | Consulta un caso guardado, revisa un mes puntual o un monto vigente y hace un cálculo rápido en modo simulación |

### 1.2 Qué hace posible

Calcula haber inicial, retiro por invalidez, pensión, movilidad y liquidación de sentencias con **trazabilidad completa**: cada paso trae fórmula, norma y fuente oficial. Ese es el diferencial: el profesional puede defender cada cifra ante un juez.

### 1.3 Invariantes del dominio (no se negocian)

1. **El frontend no calcula montos.** Todo importe, total, porcentaje y coeficiente viene de la API (`contracts/openapi.yaml`). El frontend formatea, filtra la vista, ordena la presentación y compara textos (por ejemplo, `version_datos`), nunca opera con cifras.
2. **Nunca se muestran cifras inventadas**, ni siquiera durante una animación: nada de contadores que suben de 0 al valor ni de dígitos que giran mostrando montos intermedios.
3. **Precisión completa:** los montos no se abrevian (`$ 1,2 M` está prohibido), siempre con dos decimales y formato `es-AR` (`$ 1.253.182,22`).
4. **Datos ficticios** en ejemplos, capturas y pruebas.
5. **Cero emojis** en la interfaz.

---

## 2. Principios de diseño

1. **Que nadie se pierda en los datos.** Regla 3 · 30 · 300 segundos: veredicto, análisis y auditoría, en ese orden (§6).
2. **Oficial y judicial se distinguen sin leer.** Verde bosque es oficial y legal; índigo es judicial (sentencias, ISBIC, tramos de fallo). En los dos temas.
3. **El motion explica, no decora.** Cada animación confirma una acción, muestra un cambio de estado o mantiene la continuidad. Hay un solo momento de autor por pantalla (§9).
4. **Calma para jornadas largas.** Fondos cálidos de poca fatiga, contraste alto solo donde importa y un tema oscuro pensado para leer, no para lucirse.
5. **Lo conocido gana.** Iusia es una herramienta (modo *Operate*): tablas, formularios y navegación se comportan como el profesional espera. La marca vive en los detalles: la tipografía, la tinta y el guilloché.

---

## 3. Flujo de usuario y arquitectura de información

### 3.1 Mapa de rutas

Las rutas actuales se conservan. Las marcadas como **futuras** dependen del inicio de sesión y de la persistencia de casos, que requieren cambios en el backend y en el contrato (§16).

| Ruta | Pantalla | Estado |
| --- | --- | --- |
| `/ingresar`, `/crear-cuenta`, `/recuperar` | Acceso | Futura |
| `/inicio` | Tablero: continuar, empezar caso, casos recientes | Nueva (sin login: caso en memoria y abrir desde archivo) |
| `/casos` | Lista completa de casos guardados | Futura |
| `/caso` | Carga del caso (wizard) | Actual |
| `/haber-inicial` | Resultado del haber inicial | Actual |
| `/retiro-invalidez`, `/pension` | Prestaciones | Actual |
| `/movilidad`, `/liquidacion` | Reajuste y cobro | Actual |
| `/cuenta` | Perfil, preferencias (tema, densidad, privacidad) y sesión | Futura |

Cuando existan los casos guardados, las rutas de cálculo pasan a colgar del caso (`/casos/:id/haber-inicial`, etc.). Las rutas actuales redirigen al caso abierto.

### 3.2 Flujo principal

```mermaid
flowchart TD
    A[Ingresar] -->|sesión válida| B[Inicio]
    B --> C{¿Qué quiere hacer?}
    C -->|Continuar donde dejó| D[Último caso, en su último paso]
    C -->|Nuevo caso| E[Elegir trámite]
    C -->|Importar datos| F[CSV de servicios o remuneraciones · JSON de solicitud]
    C -->|Cálculo rápido| G[Modo simulación con promedio informado]
    E --> H[Carga del caso: afiliado → servicios → remuneraciones → revisión]
    F --> H
    H --> I[Calcular]
    G --> I
    I --> J[Resultado: veredicto · análisis · trazabilidad]
    J --> K{Siguiente paso}
    K -->|Comparar criterios| L[Oficial vs judicial]
    K -->|Reajustar| M[Movilidad]
    M --> N[Liquidación de sentencia]
    K -->|Exportar| O[XLSX · PDF A4]
    J -->|Editar caso| H
```

**Reglas del flujo:**

- **Un caso es el hilo conductor.** El chip del caso activo (topbar) siempre dice qué expediente se está mirando, y lleva a su resultado.
- **Volver nunca borra.** Editar el caso desde el resultado vuelve al wizard con todo cargado. Un error del motor conserva el formulario.
- **Cada resultado ofrece el siguiente paso natural** (haber inicial → movilidad → liquidación) con un botón secundario al pie del veredicto, no con un modal. Hoy: «Proyectar con movilidad» lleva el haber inicial y el período de alta a Movilidad, que avisa qué recibió.
- **Cálculo rápido** es de primera clase en el inicio: muchos usos en móvil son simulaciones de un minuto.

### 3.3 Tablero de inicio (`/inicio`)

Escritorio: dos columnas y la tabla de casos debajo. Móvil: una columna, en este orden:

1. **Continuar donde dejaste:** nombre del caso, trámite, último paso y fecha. Botón primario `Continuar`. Si no hay ninguno, este bloque cede su lugar a `Nuevo caso`.
2. **Empezar:** `Nuevo caso` (elige trámite: haber inicial, retiro, pensión, movilidad o liquidación) y, debajo, `Empezar con datos que ya tenés`: importar servicios (CSV), importar remuneraciones (CSV) y abrir una solicitud guardada (JSON).
3. **Cálculo rápido:** acceso directo al modo simulación.
4. **Montos vigentes:** haber mínimo, máximo y PBU del último período publicado (`/v1/salud` + `/v1/montos/{periodo}`), con su resolución.
5. **Casos recientes** (futuro): tabla de casos (§8.7).

**Hasta que haya inicio de sesión:** el caso vive en memoria. El tablero muestra el último haber inicial calculado, si existe. `Abrir una solicitud guardada` lee el JSON que descarga la revisión del caso, lo manda a calcular y abre el resultado: no recarga el wizard. Importar CSV de servicios o remuneraciones lleva a la carga del caso, donde viven esos pasos. El cálculo rápido queda pendiente: el modo simulación vive dentro del wizard. No se guardan datos personales en `localStorage`: el profesional puede estar en una computadora compartida.

### 3.4 Acceso e inicio de sesión (futuro)

```mermaid
flowchart LR
    A[/ingresar/] -->|correo + contraseña| B{¿Válido?}
    B -->|sí| C[Ruta que pidió, o /inicio]
    B -->|no| D[Error genérico, sin revelar si la cuenta existe]
    A --> E[/recuperar/] --> F[Correo con enlace] --> G[Nueva contraseña] --> A
    A --> H[/crear-cuenta/] --> I[Verificar correo] --> C
    C -.->|sesión vencida| J[Diálogo: volver a ingresar, sin perder el borrador]
```

- Las rutas de la aplicación quedan protegidas; una ruta pedida sin sesión vuelve a ella después de ingresar (`?volver=/liquidacion`).
- **Sesión vencida con un formulario abierto:** se abre un `<dialog>` para reingresar encima de la pantalla y el borrador queda intacto. Nunca se redirige perdiendo lo cargado.
- El diseño de las pantallas está en §11. El proveedor de identidad y el modelo de sesión los decide el backend (§16).

---

## 4. Modo, tono y voz

- **Modo Operate** en toda la aplicación. Si en el futuro hay una página pública de presentación, esa sí es modo *Persuade* y tiene su propio brief (§15).
- **Voz:** español rioplatense, profesional y directo. Verbos en infinitivo o voseo en botones (`Calcular`, `Exportar`, `Continuá donde dejaste`). Términos del dominio sin traducir: haber, PBU, PC, PAP, movilidad, tope.
- **Mensajes de error:** qué pasó, por qué (el `codigo` del motor traducido) y qué hacer. Ejemplo: *"No hay índices cargados para ceses anteriores a febrero de 2009. Probá con el modo simulación o cambiá la fecha de cese."*
- **Mayúsculas:** solo en micro-etiquetas de grupo del rail y en encabezados técnicos de tabla. Nunca en títulos de tarjeta.

---

## 5. Color y temas

### 5.1 Arquitectura de tokens en tres capas

```text
primitivos         →  semánticos                  →  de componente
--forest-900          --surface-paper                 --table-header-bg
--sage-200            --text-primary                  --button-primary-bg
--indigo-500          --tone-judicial-accent          --verdict-bg
```

- **Primitivos:** la paleta cruda. Nunca se usan directamente en un componente.
- **Semánticos:** el significado (`--surface-*`, `--text-*`, `--border-*`, `--tone-*`). **Cada tema redefine solo esta capa.**
- **De componente:** apuntan a semánticos (`--table-header-bg: var(--surface-raised)`). Permiten ajustar un componente sin tocar el tema.

### 5.2 Cambio de tema

- Tres opciones: **Sistema** (por defecto, sigue `prefers-color-scheme`), **Claro** y **Oscuro**. Selector en la topbar y en `/cuenta`.
- Se aplica con `data-theme="light|dark"` en `<html>`, y sin atributo sigue al sistema. Se declara `color-scheme: light dark` para que los controles nativos y las barras de desplazamiento acompañen.
- La preferencia se guarda en `localStorage` (es una comodidad del dispositivo, no un dato sensible), envuelta en `try/catch`. Un script en línea en `index.html` la aplica antes del primer pintado para que la pantalla no parpadee.
- **La impresión siempre usa el tema claro**, tinta negra sobre papel blanco.
- Transición de cambio de tema: §9.4.

### 5.3 Superficies

| Nivel | Token | Claro | Oscuro | Uso |
| --- | --- | --- | --- | --- |
| 0 · Lienzo | `--surface-canvas` | `#F4F2EB` | `#0C1713` | Fondo del `body` |
| 1 · Papel | `--surface-paper` | `#FFFFFF` | `#13221C` | Tarjetas, tablas, formularios |
| 2 · Técnica | `--surface-recessed` | `#EEF2EC` | `#1A2C25` | Encabezados `sticky`, toolbars, fórmulas, `tfoot` |
| 3 · Tinta | `--surface-ink` | `#0F2920` | `#173327` | Rail y veredicto principal |
| Superpuesta | `--surface-overlay` | `#FFFFFF` | `#1D3129` | Diálogos, hojas inferiores, menús |

En el tema oscuro **la elevación se expresa aclarando**, no con sombras: cada nivel es más claro que el anterior. Las sombras del tema claro se reemplazan por un borde de `1px` en `--border-subtle`.

### 5.4 Texto y bordes

| Token | Claro | Oscuro | Contraste (oscuro, sobre papel) |
| --- | --- | --- | --- |
| `--text-primary` | `#12231C` | `#E7EEE8` | 13,97:1 |
| `--text-secondary` | `#3E5248` | `#B4C3B9` | 8,99:1 |
| `--text-muted` | `#52665C` | `#8FA197` | 6,06:1 |
| `--text-on-ink` | `#F1F5EF` | `#F1F5EF` | 12,37:1 sobre tinta |
| `--border-subtle` (divisores) | `#DFE6DD` | `#263A31` | decorativo |
| `--border-strong` (bordes de input) | `#7E9284` | `#6B8176` | 3,95:1 (≥ 3:1 para controles) |
| `--focus-ring` | `#247455` | `#CBE0AE` | 11,63:1 |

### 5.5 Semántica jurídica y de datos

| Significado | Claro: texto / fondo / acento | Oscuro: texto / fondo / acento | Cuándo |
| --- | --- | --- | --- |
| **Oficial** (`official`) | `#103428` / `#EAF3EC` / `#255B48` | `#A8DCC0` / `#143026` / `#7FC4A0` | Criterio oficial, acciones primarias, `NormBadge` |
| **Judicial** (`judicial`) | `#1D3F66` / `#EDF3FA` / `#3A6A9E` | `#A9C6EA` / `#142338` / `#6F9BD1` | `judicial_isbic`, tramos de sentencia, comparativas |
| **Positivo** (`positive`) | `#16533C` / `#EAF5EF` / `#2D825F` | `#9FDDBF` / `#11301F` / `#4FB487` | Requisito cumplido, backend real activo |
| **Advertencia** (`warning`) | `#7A4109` / `#FDF5E6` / `#D99B38` | `#F2C78A` / `#33240E` / `#E0A245` | Tope aplicado, *Rapisarda*, modo Mock |
| **Error** (`danger`) | `#8C1D35` / `#FDF0F2` / `#C8435D` | `#F4A9B8` / `#3A1620` / `#E06A82` | Validación, requisito incumplido, 422/404 |
| **Prescripto** (`prescribed`) | `#586960` / `#F2F4F0` / `#CDD6CE` | `#8FA096` / `#18241F` / `#2A3A33` | Meses prescriptos |

Todos los pares texto/fondo del tema oscuro superan 8:1 (verificado). Los acentos sobre papel oscuro superan 5:1.

- **Botón primario:** claro `#255B48` con texto blanco (7,87:1); oscuro `#7FC4A0` con texto `#0C1713` (8,98:1).
- **El color nunca es la única señal:** cada estado lleva además un ícono, una etiqueta o un patrón (línea punteada en los gráficos judiciales).

---

## 6. Arquitectura de pantalla: regla 3 · 30 · 300

Toda pantalla de resultados se ordena en tres capas. No se apilan bloques del mismo peso sin orden de lectura.

```text
┌─────────────────────────────────────────────────────────────────────┐
│ CAPA 1 · VEREDICTO (3 s)                                            │
│  1 cifra protagonista · 2–3 KPIs · chips de estado · acciones        │
│  [Exportar] [Imprimir] [Editar caso]   → Siguiente paso sugerido     │
├─────────────────────────────────────────────────────────────────────┤
│ ANCLAS STICKY: Resumen · Comparativa · Detalle mensual (48) · Traza  │
├─────────────────────────────────────────────────────────────────────┤
│ CAPA 2 · ANÁLISIS (30 s)                                            │
│  Advertencias jurídicas → gráficos → tablas inteligentes             │
├─────────────────────────────────────────────────────────────────────┤
│ CAPA 3 · AUDITORÍA (300 s)                                          │
│  Trazabilidad paso a paso, expandir/contraer todo, fórmulas y normas │
└─────────────────────────────────────────────────────────────────────┘
```

- **Trazabilidad:** filas `<details>` con número de paso, nombre, valor y `NormBadge`. Al abrirse muestra la fórmula en mono y el enlace oficial. Se abren con animación de altura (§9.3). Al imprimir se abren todas.
- **Anclas:** con contador. En móvil se convierten en una fila de chips con desplazamiento horizontal, pegada debajo de la topbar.

---

## 7. Layout responsive

### 7.1 Puntos de corte

Se conservan los del código actual. Los componentes internos responden a su contenedor (`@container`), no a la ventana.

| Nombre | Rango | Dispositivo típico |
| --- | --- | --- |
| `xs` | < 40rem (640 px) | Móvil |
| `sm` | 40–62rem | Tablet vertical, móvil apaisado |
| `md` | 62–76rem | Tablet apaisada, laptop chica |
| `lg` | 76–96rem | Escritorio |
| `xl` | ≥ 96rem (1536 px) | Monitor ancho: la tabla gana ancho, el texto conserva su medida |

### 7.2 Navegación por tamaño

| Tamaño | Navegación |
| --- | --- |
| `lg`, `xl` | Rail lateral expandido (16rem) con grupos: **Caso** · **Cálculo inicial** · **Reajuste y cobro**. Abajo: cuenta y tema. |
| `md` | Rail colapsable a íconos (4.5rem) con tooltips (API popover). El estado se recuerda. |
| `sm` | Sin rail. Topbar con botón de menú que abre un panel lateral (`<dialog>` modal), con foco atrapado y cierre con Esc o deslizando. |
| `xs` | Topbar compacta (marca, pantalla actual, chip del caso e indicador del servidor: un punto de color; en modo Mock suma el texto «Mock», porque el color solo no alcanza para avisar que los resultados son de demostración) y **barra inferior** de 4 destinos. Hoy: `Inicio` · `Caso` · `Liquidación` · `Más` (hoja inferior con el menú completo y el selector de tema). Con `/casos` (etapa 5) pasa a `Inicio` · `Casos` · `Nuevo` · `Más`. Respeta `env(safe-area-inset-bottom)`. |

**Topbar:** miga de pan, chip del caso activo, indicador del servidor (FastAPI o Mock), selector de tema y menú de cuenta (futuro). En `xs` el tema pasa a la hoja «Más». **Búsqueda rápida** con `Ctrl+K` / `⌘K` y con el botón `Buscar` desde `sm`: abre una paleta de comandos para saltar a pantallas y ejecutar acciones (tema, imprimir); con casos guardados, también a casos.

### 7.3 Reglas de layout

- Contenido máximo de lectura `72rem`. Las tablas pueden ocupar todo el ancho disponible en `xl`.
- Carga del caso en `lg`: wizard a la izquierda y panel lateral `sticky` con el resumen del borrador (`minmax(0, 1.85fr) minmax(19rem, 1fr)`). En `xs` el resumen se vuelve un chip desplegable arriba del paso.
- **Barra de acción inferior fija en móvil** para el wizard (`Anterior` · `Siguiente` / `Calcular`) y para el veredicto (`Exportar` · `Editar`), por encima de la barra de navegación.
- Espaciado en escala de 4 px (`0.25rem`): 4, 8, 12, 16, 24, 32, 48, 64. Gutter lateral de 16 px en `xs`, 24 px en `sm`/`md` y 32 px en `lg` o más.
- Sin desplazamiento horizontal de página en ningún tamaño: solo las tablas se desplazan, dentro de su región.

---

## 8. Tablas (pieza central)

Las tablas son el corazón de Iusia: liquidación, movilidad, comparación de criterios, componentes PBU/PC/PAP, requisitos, servicios, remuneraciones, vista previa de CSV y lista de casos.

### 8.1 Anatomía de una tabla densa

Aplica a toda tabla con más de 5 filas o más de 4 columnas.

1. **Barra de control** (fuera del área desplazable): título, contador (`48 meses · 36 vigentes · 12 prescriptos`), filtros de vista en un control segmentado, búsqueda por período (`AAAA` o `AAAA-MM`) con más de 24 filas, selector de densidad y menú `Columnas`.
2. **Anclaje:** `<thead>` pegajoso y **primera columna pegajosa** (`Período` o `Concepto`). Con desplazamiento horizontal aparece una sombra interna en el borde que indica que hay más columnas (§8.4).
3. **Jerarquía por columna:**
   - ancla: `font-medium`, `--text-primary`;
   - referencia (percibido, coeficiente): `font-normal`, `--text-secondary`;
   - intermedia (diferencia, intereses, movilidad %): `font-medium`, `--text-primary`;
   - protagonista (total, haber): `font-semibold`, con un fondo de columna muy sutil (`--table-key-column-bg`).
4. **Estados por fila:**
   - hover de fila completa (`--table-row-hover`);
   - prescripta: tono `prescribed` y pill `Prescripto`;
   - con tope: pill ámbar `Tope aplicado` y la celda del período tintada en ámbar;
   - corte de prescripción: fila divisoria `Inicio del período vigente`;
   - sentencia frente a legal: fila tintada en índigo y pill `Sentencia`, frente a pill verde `Legal`.
   - **Sin bordes laterales de color** (una barra a un costado de la fila, la celda o la caja): el estado se marca con tinte, pill o ícono.
5. **`<tfoot>`** con los totales que devuelve el motor, nunca sumados en el cliente.
6. **Números:** `tabular-nums`, alineados a la derecha, siempre con dos decimales. Coeficientes con la precisión que trae la API (hasta 6 decimales), en mono. Los períodos `AAAA-MM` se muestran como `mar 2024` en pantalla y como `2024-03` en exportación.
7. **Accesibilidad:** `<caption>` (puede ser visualmente oculto), `<th scope>`, región desplazable con `role="region"`, `aria-label` y `tabIndex={0}`. Los filtros anuncian el resultado en una región `aria-live="polite"` (`Mostrando 36 de 48 meses`).

### 8.2 Densidad

| Densidad | Alto de fila | Uso |
| --- | --- | --- |
| **Cómoda** (por defecto en escritorio) | 44 px | Lectura general |
| **Compacta** | 32 px | Peritos auditando más de 100 meses |
| **Táctil** (automática en `xs` y con `pointer: coarse`) | 48 px | Móvil y tablet |

En `xs` el selector de densidad se esconde: rige la táctil. La densidad elegida se recuerda en el dispositivo (una sola preferencia para todas las tablas).

### 8.3 Interacción

- **Ordenar** solo donde el orden no tiene significado jurídico: lista de casos, servicios. Las series mensuales siempre son cronológicas.
- **Detalle de la fila:** cuando la tarjeta de la tabla mide menos de 62rem (hay columnas escondidas), el período se vuelve un botón que abre el detalle con todas las columnas del mes y sus condiciones: **hoja inferior** en `xs` y **panel lateral** desde 40rem (`<dialog>` nativo, se cierra con Esc, con la X o tocando afuera). En escritorio, con todas las columnas a la vista, no aparece. Si la API llega a dar traza por mes, el detalle la suma.
- **Prioridad de columnas:** cada columna declara `P1` (siempre visible), `P2` (desde `sm`) o `P3` (desde `lg`). El menú `Columnas` permite mostrar cualquiera.
- **Copiar un valor:** al pasar el mouse sobre una celda numérica aparece un botón de copiar. Copia el texto exacto de la API y confirma con el ícono animado (§9.3).
- **Recalcular:** las celdas cuyo valor cambió frente al resultado anterior se marcan un instante (§9.3) y un aviso dice cuántos valores cambiaron. La página recuerda el último resultado mostrado aunque lo haya ocultado mientras se editaba el formulario. Se comparan los textos de la respuesta, no se calcula nada.
- **Muchas filas:** por ahora no se virtualiza: dos años de liquidación son 24 filas y treinta años, unas 360. Se suma `@tanstack/react-virtual` solo si la tabla de liquidación supera un INP de 200 ms. En ese caso, al imprimir o exportar se renderizan todas (el evento `beforeprint` desactiva la virtualización).

### 8.4 Indicadores de desplazamiento

Sombras internas en los bordes del área desplazable, con `animation-timeline: scroll()` y, sin soporte, con una clase que activa un `IntersectionObserver`. En `xs`, la primera vez se muestra una pista discreta (`Deslizá para ver más columnas →`), y no vuelve a aparecer.

### 8.5 Estados de la tabla

| Estado | Patrón |
| --- | --- |
| Cargando | Filas esqueleto con la altura y las columnas reales, sin brillo con movimiento reducido |
| Sin resultados del filtro | Mensaje en la tabla, `Ninguna fila coincide con «Con tope»` y botón `Quitar filtro` |
| Vacía | Ilustración de línea (§10), qué falta y un botón primario hacia la acción |
| Error | Banner `danger` arriba de la tabla. La última respuesta válida queda visible y atenuada, con la marca `Desactualizado` |

### 8.6 Tablas en móvil, según su tipo

| Tipo | Ejemplos | Estrategia en `xs` |
| --- | --- | --- |
| **Serie mensual** | Liquidación, movilidad | Se mantiene la tabla. Período fijo, columnas `P1` (período, total, diferencia), desplazamiento horizontal para el resto, hoja inferior por fila y `tfoot` fijo |
| **Clave–valor** | Componentes PBU/PC/PAP, requisitos, beneficiarios | Lista de definiciones apilada: etiqueta arriba y valor grande a la derecha |
| **Registros** | Lista de casos, servicios | Tarjetas: título, dos datos clave y un menú de acciones |
| **Importación** | Haberes percibidos de la liquidación; remuneraciones del wizard, del retiro y de la pensión (con columna de tipo, que en móvil baja a un segundo renglón) | Libro compacto: una fila por mes con período, importe y quitar, y un resumen arriba (cantidad y rango de períodos, sin sumar importes). Con más de 12 filas muestra las primeras y el resto a pedido; si hay errores, todo queda a la vista y cada error se asocia a su campo. «Quitar todos» pide confirmación en la misma fila |

### 8.7 Lista de casos (futura)

Columnas:

- `Caso` (nombre o cliente, con el trámite debajo);
- `Estado`: `Borrador` · `Calculado` · `Desactualizado` (calculado con una `version_datos` anterior a la vigente, con el botón `Recalcular`);
- `Modificado` (fecha relativa, con la absoluta en un tooltip);
- `Acciones`: abrir, duplicar, exportar, archivar.

Búsqueda por nombre y filtro por trámite y estado. **Archivar en lugar de borrar**, con un toast `Caso archivado · Deshacer` de 6 segundos. El borrado definitivo vive en `/cuenta` y pide confirmación escrita.

---

## 9. Motion

### 9.1 Tesis

**"La tinta se asienta."** Iusia es un expediente vivo: los resultados se asientan como tinta sobre papel, los cambios dejan una marca breve y la navegación conserva el lugar. Hay mucho movimiento chico y útil, y un solo momento de autor por pantalla. Nada hace esperar al usuario.

### 9.2 Tokens

| Token | Valor | Uso |
| --- | --- | --- |
| `--dur-instant` | `100ms` | Presión de botón, cambio de check |
| `--dur-fast` | `160ms` | Hover, foco, pills, tooltips |
| `--dur-base` | `220ms` | Cambio de estado, filtros, apertura de `<details>` |
| `--dur-slow` | `320ms` | Hojas inferiores, panel lateral, diálogos |
| `--dur-view` | `400ms` | Transición entre pantallas, cambio de tema |
| `--dur-focal` | `640ms` | Momento de autor (veredicto) |
| `--ease-out` | `cubic-bezier(0.16, 1, 0.3, 1)` | Llegadas (por defecto) |
| `--ease-in-out` | `cubic-bezier(0.65, 0, 0.35, 1)` | Movimientos de ida y vuelta, indicadores |
| `--ease-exit` | `cubic-bezier(0.4, 0, 1, 1)` | Salidas: siempre un 30 % más rápidas que la entrada |

Sin rebotes ni curvas elásticas. Solo se animan `transform`, `opacity`, `clip-path`, `background-color`, `border-color` y `stroke-dashoffset`; la altura, solo con `interpolate-size` o `grid-template-rows`.

### 9.3 Catálogo

**Momento de autor: el veredicto se asienta** (solo con un cálculo nuevo, no al volver a la pantalla):

| t | Qué pasa |
| --- | --- |
| 0 ms | La superficie del veredicto pasa de `--surface-recessed` a `--surface-ink` (220 ms) |
| 80 ms | La cifra protagonista, **ya con su valor final**, se revela de izquierda a derecha con `clip-path: inset(0 100% 0 0)` → `inset(0)` (480 ms, `--ease-out`) |
| 360 ms | Se dibuja la **rúbrica**: un trazo SVG bajo la cifra, con `stroke-dashoffset` (280 ms) |
| 420 ms | KPIs y chips aparecen con opacidad y 4 px de desplazamiento, escalonados 40 ms |

Con movimiento reducido: todo aparece con un fundido de 160 ms.

**Navegación y continuidad:**

- **Entre pantallas («el expediente cambia de hoja»):** View Transitions API, iniciada por la propia app (`navigateWithTransition`), porque React Router 7 ignora `viewTransition` con `BrowserRouter`. La hoja vieja se aleja 2,5 rem desenfocándose (260 ms) y la nueva entra 3 rem desde el lado hacia el que se avanza en el menú, con desenfoque y recorte (560 ms). El deslizador del ítem activo viaja de una opción a la otra en el rail y en la barra inferior. Con movimiento reducido, solo fundido. Sin soporte del navegador, el cambio es instantáneo. **No** se le da `view-transition-name` al título: en Chromium frenaba la transición entera.
- **Indicador del rail y del control segmentado:** una pastilla que se desliza entre opciones (220 ms, `--ease-in-out`).
- **Pasos del wizard:** el paso nuevo entra desde el lado de la dirección (avanzar → derecha, volver → izquierda), 12 px y fundido. Los pasos completos cambian de color con transición.
- **Hoja inferior, panel lateral y paleta:** entran deslizando (320 ms) con `@starting-style` y fondo atenuado en fundido. Salen en 220 ms con la curva de salida: el diálogo se marca `data-closing`, corre la transición y recién después se desmonta (`useDialogExit`). Con movimiento reducido cierran al instante. Arrastrar para cerrar queda para cuando se sume `motion`.

**Tablas:**

- **Primera carga:** las primeras 12 filas aparecen escalonadas 20 ms (máximo 240 ms en total). El resto aparece sin animación.
- **Cambio de filtro:** con 60 filas o menos, View Transition por fila (las que quedan se reacomodan, las que salen se desvanecen). Con más filas, fundido cruzado del cuerpo de la tabla (160 ms).
- **Marca de recálculo:** las celdas que cambiaron se iluminan con `--tone-official-bg` y vuelven a su fondo en 1,2 s. Un punto en el margen de la fila indica el cambio durante 4 s.
- **Fila expandida y `<details>`:** altura con `interpolate-size: allow-keywords` (o `grid-template-rows: 0fr → 1fr` como respaldo), 220 ms. El chevron gira 90°.
- **Densidad:** el cambio es instantáneo, con un fundido de 120 ms para no animar la altura de cientos de filas.

**Retroalimentación:**

- Botones: `scale(0.98)` al presionar (100 ms). Hover sin mover el elemento ni empujar a sus vecinos.
- **Calculando:** el botón conserva su ancho, el texto pasa a `Calculando…` y aparece el loader del expediente (§10). Si tarda más de 400 ms, el área de resultado muestra esqueletos.
- Copiar: el ícono `Copy` se transforma en `Check` con un trazo dibujado (160 ms) y vuelve a los 1,5 s.
- Toasts: entran desde abajo (`xs`) o desde la esquina inferior derecha (escritorio), se apilan y se pausan con hover o foco.
- Validación: el campo con error recibe un borde `danger` y el mensaje aparece con fundido y 4 px de desplazamiento. **Sin sacudidas.**
- **Gráfico de movilidad:** el canvas toma su tamaño real por la densidad de píxeles. Con cada resultado nuevo, la línea legal se dibuja en 900 ms con un área tenue debajo; la de sentencia arranca un poco después. Al pasar el mouse, tocar o usar las flechas aparecen una guía vertical, los puntos del mes y una lectura con el mes, los montos de la API y la movilidad de ese mes. En pantallas angostas, la lectura va en una franja debajo. Un texto oculto la anuncia a los lectores de pantalla.

### 9.4 Cambio de tema

View Transition con un círculo que crece desde el botón del tema (`clip-path: circle()`, 400 ms) y revela el tema nuevo. Con movimiento reducido o sin soporte, fundido de 160 ms.

### 9.5 Movimiento reducido

`prefers-reduced-motion: reduce` quita desplazamientos, escalas, dibujos de trazo y escalonados. Se conservan los fundidos de 120 a 160 ms, los cambios de color de estado y la marca de recálculo (que se vuelve un tinte fijo de 4 s, sin fundido). Los loops decorativos (guilloché, Rive) muestran un cuadro fijo.

### 9.6 Presupuesto de rendimiento

- 60 fps en una laptop media y en un móvil de gama media con la tabla de liquidación (300 filas).
- Nunca más de una animación costosa a la vez (blur, clip-path grande o canvas).
- Los loops se pausan fuera de la pantalla (`IntersectionObserver`) o con la pestaña oculta (`visibilitychange`).
- Cada pantalla, salvo Inicio, va en su propio chunk. Se precargan todas cuando el navegador queda libre y, además, la de destino antes de cada transición, así la captura nueva nunca muestra la espera.
- `will-change` solo durante la animación. INP < 200 ms y CLS < 0,1: las animaciones no desplazan contenido ya pintado.

---

## 10. Assets: íconos, ilustraciones y animaciones

### 10.1 Íconos

- **Solo `lucide-react`** (ya instalado). `strokeWidth` 1,75 en navegación y títulos, 1,9 en pills de 13 a 15 px. Tamaños: 16 en tablas, 18 en navegación, 20 en botones grandes, 24 en estados vacíos.
- Íconos animados: se animan sus trazos SVG con CSS (`stroke-dashoffset`, rotación del chevron, giro de `RefreshCw` al recalcular). No se suma otra librería de íconos.

### 10.2 Guilloché: la textura de Iusia

El guilloché (los trazos entrelazados de los billetes, títulos y documentos oficiales) es el motivo propio de Iusia: nace del mundo de los documentos que certifican valor.

- **Asset:** SVG generado por código con `frontend/scripts/generar-guilloche.mjs` en `frontend/src/assets/guilloche/`: epitrocoides para la `roseta`, ondas compuestas para la `banda` y una trama cruzada para el `campo`. Se usan como **máscara** (`mask-image`), así el color sale de los tokens del tema.
- **Usos:**
  - fondo del veredicto, al 6 % en claro y al 8 % en oscuro;
  - pantalla de ingreso, en grande, con un desplazamiento lentísimo del trazo (60 s por ciclo);
  - estados vacíos;
  - encabezado del PDF exportado, estático (pendiente: hoy la impresión lo oculta).
- **Nunca** detrás de una tabla o de un texto largo.

### 10.3 Ilustraciones de estado

Ilustraciones de línea (trazo de 1,5 px, verde bosque e índigo sobre papel, sin personas ni caras), en SVG en línea para que hereden el tema:

| Asset | Dónde | Animación |
| --- | --- | --- |
| `expediente-vacio` | Inicio sin casos, lista vacía | Las hojas se asientan una vez (600 ms) |
| `sin-coincidencias` | Filtro sin resultados | Ninguna |
| `sin-datos-periodo` | 404 `SIN_DATOS` en carga del caso, movilidad, liquidación, retiro y pensión: aviso en tono de advertencia con el mensaje del motor y qué hacer en esa pantalla | La lupa recorre el calendario una vez |
| `sin-conexion` | Backend caído | Pulso suave del enchufe, se detiene a los 3 ciclos |
| `loader-expediente` | Calculando | Tres hojas que se apilan en loop, se pausa al terminar |
| `exportado` | Confirmación de exportación | Trazo de check sobre el documento |

**Primera etapa: SVG con CSS** (sin dependencias nuevas). **Segunda etapa (opcional): Rive** (`@rive-app/react-canvas`, cargado de forma diferida) solo para las ilustraciones que ganen interacción (que reaccionen al hover o al estado). Requiere quien las diseñe en el editor de Rive. Cada `.riv` tiene un SVG estático de respaldo para movimiento reducido, impresión y fallas de carga. **No se usa Lottie.**

### 10.4 Fotografía

`archivo-previsional.webp` (local) en el héroe de carga, oculta con `forced-colors`. No se usan fotos de bancos de imágenes en pantallas de la aplicación.

---

## 11. Componentes

### 11.1 Inventario y estados

Todo componente interactivo implementa: reposo, hover, foco visible, presionado, deshabilitado, cargando y error (cuando aplique).

| Componente | Notas |
| --- | --- |
| **Botón** | Primario (uno por zona), secundario (borde), fantasma (texto) y peligro. Alto mínimo de 44 px. Con ícono a la izquierda; el ícono solo, siempre con `aria-label` y tooltip |
| **Campo de texto** | Etiqueta siempre visible arriba, ayuda debajo y error con `AlertCircle`. Montos con `inputmode="decimal"`; períodos con `AAAA-MM` y validación inmediata al salir del campo |
| **Control segmentado** | Filtros de vista y densidad, con indicador deslizante |
| **Pill de estado** (`StatusPill`) | Ícono más texto, en los seis tonos semánticos |
| **NormBadge** | Norma compacta y enlace a la fuente oficial |
| **Resumen de errores** | Al validar recibe el foco y lista los campos con problema por su nombre; cada uno es un enlace que lleva al campo. El mensaje queda junto al campo, sin repetirse. En móvil, `scroll-padding` evita que lo tapen las barras fijas |
| **Diálogo** | `<dialog>` nativo. Solo para confirmar acciones destructivas o reingresar la sesión. **No es la primera opción**: primero, inline o progresivo |
| **Hoja inferior** (`xs`) | Detalle de fila y menú «Más». Con asa visual y cierre con Esc, con la X o tocando afuera |
| **Panel lateral** (`sm`) | Navegación |
| **Tooltip y popover** | API popover nativa con anclaje CSS (`anchor-name`) y respaldo con posicionamiento fijo. Nunca recortados por `overflow` |
| **Toast** | Éxito, información y error. Con acción opcional (`Deshacer`). `role="status"` |
| **Paleta de comandos** | `Ctrl+K` / `⌘K`: casos, pantallas y acciones (`Nuevo caso`, `Cambiar tema`). Navegable con teclado |
| **Selector de tema** | Sistema / Claro / Oscuro |
| **Menú de cuenta** (futuro) | Nombre, `/cuenta`, `Modo privado` y `Salir` |
| **Indicador de servidor** | FastAPI (positivo) o Mock (advertencia), con detalle desplegable |
| **Stepper del wizard** | Pasos con estado (pendiente, actual, completo, con error) y línea de progreso |

### 11.2 Modo privado

Interruptor en el menú de cuenta (y en la paleta de comandos) para **compartir pantalla con un cliente**: desenfoca nombres, CUIL y montos de los **otros** casos (lista de casos, chip del caso, paleta de comandos). El caso abierto se ve normal. Se indica con un pill `Modo privado` en la topbar.

### 11.3 Pantallas de acceso (futuro)

- **Composición:** en escritorio, dos mitades. A la izquierda, superficie de tinta con el guilloché en roseta animado lentamente, la marca y una frase sobre la trazabilidad. A la derecha, el formulario sobre papel. En móvil solo el formulario, con una banda de guilloché arriba.
- **Formulario:** correo (`autocomplete="email"`, `inputmode="email"`) y contraseña (`autocomplete="current-password"`), con botón para mostrarla. `Ingresar` como primario y `¿Olvidaste tu contraseña?` como enlace.
  - Errores genéricos: *"El correo o la contraseña no coinciden."* Nunca se dice si la cuenta existe.
  - Bloqueo de envío mientras se procesa, con el botón en estado cargando.
- **Crear cuenta:** nombre, correo y contraseña (`autocomplete="new-password"`) con indicador de requisitos en vivo, que no bloquea mientras se escribe. Aceptación de términos con casilla explícita.
- **Preparado para passkeys:** el diseño deja lugar para `Ingresar con passkey` cuando el backend lo soporte.
- **Al ingresar:** la marca se dibuja una vez (trazo, 600 ms) y la transición a `/inicio` usa el veredicto como elemento compartido si había una ruta pedida.

---

## 12. Tipografía

| Rol | Familia (Fontsource, ya instalada) | Uso |
| --- | --- | --- |
| Display | `Newsreader Variable` 400–500, `letter-spacing: -0.025em`, `text-wrap: balance` | Marca, `h1` de pantalla y cifra del veredicto. **Nunca** en etiquetas, botones ni tablas |
| UI y tablas | `IBM Plex Sans` 400 / 500 / 600 | Todo lo demás |
| Fórmulas y coeficientes | `IBM Plex Mono` 400 / 500 | Fórmulas, coeficientes y períodos técnicos |

**Escala fija en `rem`** (relación 1,2, sin tamaños fluidos en la interfaz de la aplicación): `0.75` · `0.8125` · `0.875` (base de tablas) · `1` (base) · `1.2` · `1.44` · `1.728` · `2.074`. La cifra del veredicto usa `clamp(2rem, 1.4rem + 2.4vw, 3.25rem)`: es la única excepción.

- Nunca se fija `font-size` en `html` ni en `:root`; se respeta `<meta name="text-scale" content="scale">`.
- Párrafos con `max-inline-size: 65ch` y `text-wrap: pretty`.
- Todo número lleva `tabular-nums`.

---

## 13. Radios, bordes y sombras

| Elemento | Radio | Claro | Oscuro |
| --- | --- | --- | --- |
| Tarjeta | 14 px | Borde `#D8DFD5` y sombra suave | Borde `--border-subtle`, sin sombra |
| Veredicto | 16 px | Borde `#244437` | Borde `#2F5443` |
| Contenedor de tabla | 10 px | Borde `--border-subtle` | Igual |
| Input, botón, tab | 8 px | Borde `--border-strong` en inputs | Igual |
| Pill | 9999 px | Borde del tono al 30 % | Igual |
| Hoja inferior | 20 px arriba | Sombra `0 -8px 32px rgb(15 41 32 / .12)` | Borde superior `--border-subtle` |

---

## 14. Accesibilidad, impresión y exportación

- **WCAG 2.2 AA como mínimo:** texto ≥ 4,5:1, controles ≥ 3:1, objetivos táctiles de 44 × 44 px y foco visible siempre (`outline: 2px solid var(--focus-ring); outline-offset: 3px`).
- **Teclado completo:** orden lógico, `Esc` cierra capas, la paleta de comandos y los atajos se documentan en un diálogo `?`. Un enlace `Saltar al contenido` al principio.
- **Lectores de pantalla:** regiones con `aria-label`, anuncios en vivo de los resultados (`Haber inicial calculado: $ 608.182,22`) y de los filtros.
- **`forced-colors`:** bordes y estados con `Highlight` y `CanvasText`. Se ocultan el guilloché y las fotos.
- **Impresión A4:** tema claro forzado, `@page` A4 (y A4 apaisada para liquidación), sin rail, topbar ni controles, tablas completas sin `sticky` ni virtualización, `thead` repetido en cada hoja y trazabilidad abierta.
- **XLSX:** los montos que exceden la precisión de Excel viajan como texto (como hoy).

---

## 15. Herramientas y plugins

Qué herramienta se usa en cada etapa del trabajo de diseño. Las herramientas no reemplazan este documento: si una sugiere algo que lo contradice, gana el documento.

| Etapa | Herramienta | Para qué |
| --- | --- | --- |
| Planificar una pantalla nueva | **Impeccable** `shape` y **frontend-design** | Brief, flujo y estados antes del código |
| Consultar patrones o accesibilidad | **ui-ux-pro-max** | Guías de UX, patrones de tablas y formularios, revisión de contraste |
| Documentación al día | **Context7** | Tailwind v4, React 19, React Router 7, View Transitions, Motion, Rive |
| Implementar motion | Impeccable `animate` | Revisar el plan contra §9 y capturar la animación normal y reducida |
| Verificar en el navegador | **Playwright** y **Chrome DevTools** | Capturas en 390, 768, 1280 y 1440 px, en claro y oscuro, con movimiento reducido. CSS computado, consola y Lighthouse |
| Revisar antes de entregar | Impeccable `critique`, `audit` y `polish` | Jerarquía, accesibilidad, responsive y terminación |
| Adaptar a móvil | Impeccable `adapt` | Revisión puntual de §7 y §8.6 |
| Desde un diseño en Figma (si existe) | **Figma** | Leer tokens y medidas exactas |
| Página pública futura (modo Persuade) | **Taste Skill** | Solo para la landing, nunca en pantallas de la aplicación |

**Dependencias aprobadas** (se fija la versión exacta al instalarlas):

| Paquete | Para qué | Cuándo |
| --- | --- | --- |
| `motion` (Motion para React) | Arrastre de la hoja inferior, salidas animadas de hojas y layout compartido donde la View Transition no alcance. La etapa 3 no lo necesitó: CSS, `@starting-style`, View Transitions y la Web Animations API alcanzaron | Cuando haga falta |
| `@tanstack/react-virtual` | Tablas largas, solo si la medición lo pide (§8.3) | Cuando haga falta |
| `@rive-app/react-canvas` | Ilustraciones interactivas, carga diferida | Opcional, etapa 5 |

**No se usan:**

- **GSAP y Lenis:** el desplazamiento suave secuestrado rompe `sticky`, las tablas y la accesibilidad.
- **Lottie.**
- **shadcn/ui, Aceternity, Magic UI, React Bits y 21st.dev en pantallas de la aplicación:** traen otra estética y otro vocabulario de componentes. shadcn sirve solo como referencia de patrones accesibles. Los efectos de esas librerías quedan, como mucho, para la landing futura.
- **Otra librería de íconos ni emojis.**

---

## 16. Hoja de ruta

| Etapa | Alcance | Depende de |
| --- | --- | --- |
| **1 · Tokens y temas** | Tres capas de tokens en `index.css`, tema oscuro completo, selector de tema con transición, script anti-parpadeo y tokens de motion | Nada |
| **2 · Tablas v3** | Densidad táctil, prioridad de columnas, detalle por fila, indicadores de desplazamiento, marca de recálculo, estrategias de móvil por tipo y estados sin bordes laterales | Etapa 1 |
| **3 · Navegación y motion** | Rail colapsable con tooltips, panel lateral en `sm`, barra inferior en `xs`, View Transitions entre rutas, veredicto que se asienta, wizard con dirección, toasts y paleta de comandos | Etapa 1 |
| **4 · Inicio y assets** | `/inicio` con caso en memoria y abrir desde archivo, guilloché, ilustraciones de estado y loader | Etapas 1 y 3 |
| **5 · Cuenta y casos** (futuro) | Acceso, `/casos`, `/cuenta`, modo privado, sesión vencida sin pérdida y estado `Desactualizado` | **Backend y contrato:** autenticación, sesión y persistencia de casos por usuario. Se pide a claude con la plantilla "Pedido" |

Cada etapa se entrega con capturas en `xs` y `lg`, en claro y oscuro, y con movimiento reducido.

---

## 17. Prohibido

- Calcular, sumar o redondear montos en el frontend.
- Contadores animados, dígitos que giran o cualquier cifra intermedia que la API no devolvió.
- Abreviar montos.
- Emojis, gradientes violetas, glassmorphism sobre datos y tarjetas idénticas repetidas sin jerarquía.
- Todas las columnas en negrita.
- Bordes laterales de color como marca de estado, en filas, celdas, avisos o tarjetas.
- Modales como primera opción.
- Secuencias de carga coreografiadas que hacen esperar.
- Animar `width`, `height`, `top` o `left` en tablas.
- Rebotes y sacudidas.
- Desplazamiento horizontal de la página.
- Placeholders como única etiqueta.
- Quitar el foco visible.
- Guardar datos personales del caso en `localStorage`.
- Fuentes display en etiquetas, botones o tablas.

---

## 18. Lista de verificación antes de entregar

- [ ] Capturas en 390, 768, 1280 y 1440 px; en claro y oscuro.
- [ ] Movimiento reducido revisado: nada se mueve y el estado igual se entiende.
- [ ] Teclado: todo se alcanza y el foco se ve en los dos temas.
- [ ] Estados de carga, vacío, error y advertencia presentes.
- [ ] Tablas: `thead` y primera columna fijas, `tfoot` con totales de la API y estrategia de móvil según §8.6.
- [ ] Ninguna cifra calculada en el cliente; ninguna cifra inventada durante una animación.
- [ ] Impresión A4 completa y legible.
- [ ] Sin emojis; íconos `lucide-react`.
- [ ] Lighthouse: accesibilidad ≥ 95; INP < 200 ms y CLS < 0,1 en la tabla de liquidación.
