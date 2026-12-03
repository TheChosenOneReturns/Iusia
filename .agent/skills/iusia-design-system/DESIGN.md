# DESIGN.md: sistema de diseño de Iusia (v4 · Del cálculo al expediente)

> **Fuente de verdad visual y de experiencia de `frontend/`.** La leen Antigravity, Claude y cualquier herramienta de diseño antes de tocar una pantalla. La verdad de producto (usuarios, propósito, posicionamiento y modelo) está en [`PRODUCT.md`](../../../PRODUCT.md), en la raíz del repositorio.
>
> **Qué conserva:** la identidad Editorial Forense de la v2 y todo lo que entregó la v3. Eso incluye papel y tinta, verde bosque para lo oficial e índigo para lo judicial, tema claro y oscuro, tablas densas, navegación con View Transitions, el veredicto que se asienta y el guilloché. Las versiones anteriores quedan en el historial de git.
>
> **Qué suma la v4:** el recorrido del usuario como eje.
>
> - El caso como hilo conductor (§3.5).
> - El siguiente paso en cada resultado (§3.6).
> - Inicio como centro de mando y cálculo rápido (§3.3 y §3.8).
> - Casos guardados y estudios, construidos contra un mock (§3.7).
> - Nueve momentos animados en SVG, preparados para Rive (§9.7 y §10.5).
> - La entrega del expediente en PDF (§14).

---

## 0. Cómo usar este documento

| Si vas a… | Leé |
| --- | --- |
| Empezar cualquier tarea | `PRODUCT.md` y §1 a §3 |
| Diseñar o cambiar una pantalla | §1 a §4, y después la sección del componente |
| Llevar datos de un resultado a otro | §3.5 y §3.6 |
| Tocar una tabla | §8 completo (es la pieza central) |
| Agregar una animación | §9: cada animación tiene que estar en el catálogo o justificar su función. Para un asset animado, §10.5 |
| Trabajar en móvil | §7 y §8.6 |
| Implementar el inicio de sesión o los casos guardados | §3.4, §3.7 y §11.3 |
| Elegir una herramienta o dependencia | §15 |

Las cifras de este documento (colores, duraciones, tamaños) son tokens: se implementan como variables CSS en `frontend/src/index.css` y no se escriben a mano en los componentes.

---

## 1. Producto y usuarios

### 1.1 Quién usa Iusia

Tres usuarios, en orden de prioridad (detalle en `PRODUCT.md`):

1. **Profesional independiente:** abogado previsionalista o gestor que trabaja solo. Es el usuario principal y el que define las decisiones de diseño.
2. **Estudios con varios usuarios:** varios profesionales que comparten casos. Cada caso tiene un responsable (§3.7).
3. **Peritos contables:** liquidan sentencias para un juzgado y necesitan cada paso documentado y presentable.

| Situación | Dispositivo | Qué hace |
| --- | --- | --- |
| En el estudio, armando un caso | Escritorio (1280 px o más), mouse y teclado | Carga servicios y remuneraciones (a mano o por CSV), calcula, compara criterios y exporta |
| Auditando una liquidación o una pericia | Escritorio ancho o dos monitores | Recorre 100 o más meses, filtra, lee fórmulas y normas, imprime en A4 |
| Con el cliente, en una reunión | Laptop o tablet, a veces compartiendo pantalla | Muestra el veredicto y la comparación; no quiere exponer datos de otros casos |
| En tribunales, ANSES o en viaje | Móvil (390 px) | Consulta un caso guardado, revisa un mes puntual o un monto vigente y hace un cálculo rápido en modo simulación |
| Peritando para un juzgado | Escritorio | Liquida la sentencia, revisa cada mes y entrega el PDF con la trazabilidad completa |
| Retomando un caso otro día | Escritorio o móvil | Abre el caso, ve si los datos oficiales cambiaron, recalcula y sigue desde la última etapa |

### 1.2 Qué hace posible

Calcula haber inicial, retiro por invalidez, pensión, movilidad, liquidación de sentencias, bono previsional y suplemento del 82 % del SMVM. Cuatro diferenciales, que el diseño tiene que hacer visibles:

- **Trazabilidad completa:** cada paso trae fórmula, norma y fuente oficial, y el profesional puede defender cada cifra ante un juez.
- **Criterio oficial y judicial** sobre la misma historia.
- **Todo el ciclo del caso** en un lugar.
- **Datos oficiales al día**, con la versión de datos en cada resultado.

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
6. **Siempre sé dónde estoy y qué sigue.** El caso, lo hecho y el próximo paso están a la vista en cada pantalla (§3.5).
7. **El movimiento celebra hechos.** Calculado, guardado, exportado: un momento por pantalla, y solo cuando algo pasó. Nunca adorna la espera (§9.7).

---

## 3. Recorrido del usuario y arquitectura de información

**La tesis de la v4: del cálculo al expediente.** El caso es el producto. Todo lo que hace el profesional queda colgado de un expediente: el haber inicial, la comparación de criterios, la movilidad, la liquidación y las entregas. Navegar es recorrer el expediente, no saltar entre calculadoras.

### 3.1 Mapa de rutas

| Ruta | Pantalla | Datos | Estado |
| --- | --- | --- | --- |
| `/ingresar`, `/crear-cuenta`, `/recuperar` | Acceso | Sesión (mock hasta que exista en el backend) | V4.3 |
| `/inicio` | Centro de mando: continuar, cálculo rápido, empezar, casos recientes, montos vigentes | Casos (mock) + API real | Actual; se amplía en V4.1 |
| `/calculo-rapido` | Simulación de un minuto | API real | V4.1 |
| `/casos` | Lista de casos del profesional o del estudio | Casos (mock) | V4.3 |
| `/casos/:id` | Portada del expediente: ficha, hilo del caso y resultados guardados | Casos (mock) | V4.3 |
| `/casos/:id/carga` | Wizard de carga | Borrador en memoria + casos | V4.3 |
| `/casos/:id/haber-inicial`, `/retiro-invalidez`, `/pension`, `/movilidad`, `/liquidacion` | Resultados del caso | API real de cálculo | V4.3 |
| `/cuenta` | Perfil, preferencias, sesión y estudio | Sesión (mock) | V4.3 |
| `/caso`, `/haber-inicial`, `/retiro-invalidez`, `/pension`, `/movilidad`, `/liquidacion` | Las pantallas actuales | API real | Se conservan |

**Cómo quedó en la V4.3:** las pantallas de cálculo siguen planas (`/caso`, `/haber-inicial`…) y trabajan sobre el **caso abierto**, que nombra el chip de la topbar. Las rutas anidadas `/casos/:id/…` esperan el backend real. Las pantallas de acceso van fuera del marco (sin rail ni topbar).

**Las rutas actuales siguen funcionando.** Sin sesión, se comportan como en la v3, con un «caso sin guardar» en memoria. Con sesión, llevan al caso abierto (`/casos/:id/…`). Ningún enlace guardado ni e2e de la v3 se rompe.

### 3.2 Flujo principal

```mermaid
flowchart TD
    A[Ingresar] --> B[Inicio · centro de mando]
    B -->|Continuar| C[Caso abierto, en su último paso]
    B -->|Cálculo rápido| Q[Fecha de cese + promedio → veredicto] -->|Guardar como caso| D
    B -->|Nuevo caso| D[Portada del expediente]
    B -->|Abrir JSON o CSV| D
    D --> E[Carga: afiliado → servicios → remuneraciones → revisión]
    E -->|Calcular| F[Haber inicial: veredicto, sello y cobro del mes]
    F -->|Comparar criterios| G[Oficial vs judicial]
    F -->|Proyectar con movilidad| H[Movilidad con el haber cargado]
    H -->|Liquidar la sentencia| I[Liquidación con el haber y los tramos]
    F & H & I -->|Entregar| J[PDF con portada · XLSX]
    D -.->|datos oficiales nuevos| K[Desactualizado: Recalcular, nunca solo]
```

**Reglas del recorrido:**

1. **Siempre sé dónde estoy y qué sigue.** Cada pantalla responde, sin un clic, de qué caso es, qué ya está hecho y cuál es el siguiente paso natural (§3.5 y §3.6).
2. **Volver nunca borra.** El borrador sobrevive a la navegación, a un error del motor y a una sesión vencida. Editar desde un resultado vuelve al wizard con todo cargado.
3. **Se tipea una sola vez.** Un monto que ya devolvió la API viaja al paso siguiente; el profesional no lo copia a mano.
4. **El primer uso enseña sin tutoriales.** Nada de tours ni *coach marks*: estados vacíos que explican y un caso de ejemplo ficticio cargable con un clic (§3.8).

### 3.3 Centro de mando (`/inicio`)

Escritorio: dos columnas, con la tabla de casos recientes debajo. Móvil: una columna, en este orden:

1. **Continuar donde dejaste:** caso, trámite, última etapa del hilo y hace cuánto. Primario `Continuar`. Sin casos, cede el lugar a `Nuevo caso`.
2. **Cálculo rápido en línea:** fecha de cese y promedio actualizado, sin salir de Inicio. El veredicto aparece debajo y ofrece `Guardar como caso`.
3. **Empezar:** `Nuevo caso` (elige trámite) y `Empezar con datos que ya tenés` (CSV de servicios o remuneraciones, solicitud JSON).
4. **Casos recientes:** tabla compacta (§8.7), con estado y aviso de desactualizado.
5. **Montos vigentes:** haber mínimo, máximo, PBU, bono y SMVM del último período, con su norma (ya existe).

**Sin sesión:** el caso vive en memoria y Inicio muestra el último resultado calculado. No se guardan datos personales en `localStorage`.

### 3.4 Acceso e inicio de sesión

```mermaid
flowchart LR
    A[/ingresar/] -->|correo + contraseña| B{¿Válido?}
    B -->|sí| C[Ruta que pidió, o /inicio]
    B -->|no| D[Error genérico, sin revelar si la cuenta existe]
    A --> E[/recuperar/] --> F[Correo con enlace] --> G[Nueva contraseña] --> A
    A --> H[/crear-cuenta/] --> I[Verificar correo] --> C
    C -.->|sesión vencida| J[Diálogo: volver a ingresar, sin perder el borrador]
```

- **Iusia exige cuenta (v4.7, decisión del humano):** ninguna pantalla de la plataforma se ve sin sesión, ni siquiera el cálculo rápido. `RequireSession` envuelve el marco entero: mientras consulta la sesión no muestra nada de la plataforma; sin sesión, lleva a `/ingresar?volver=…` y, al ingresar, vuelve a la pantalla pedida. Si la persona salió, el acceso se muestra sin `?volver=`. La raíz `/` lleva al acceso: **la landing pública vendrá aparte**, con sus propias reglas, y por ahora no existe.
- **El guardián es del frontend:** protege la interfaz, no los datos. Los endpoints de cálculo hoy no piden sesión; protegerlos es parte del contrato de sesión (#129).
- **Sesión vencida con un formulario abierto:** un `<dialog>` para reingresar encima de la pantalla. El borrador queda intacto y, al reingresar, se reintenta la acción que falló.
- **Seguridad (para el contrato):** cookie `HttpOnly`, `Secure` y `SameSite=Lax`, con protección CSRF. Ningún token en `localStorage`. Lugar reservado para passkeys. El proveedor de identidad lo deciden el humano y el backend.
- **Iusia es un producto con suscripción** (PRODUCT.md). El estado de la suscripción vive en `/cuenta`. Los precios y planes no están definidos: ninguna pantalla los inventa.
- El diseño de las pantallas está en §11.3.

### 3.5 El hilo del caso

Una franja compacta debajo de la topbar en escritorio, y un chip desplegable en móvil, con las etapas del expediente:

`Carga · Haber inicial · Comparación · Movilidad · Liquidación · Entrega`

| Estado de la etapa | Señal |
| --- | --- |
| Pendiente | Punto hueco y texto `--text-muted` |
| Actual | Punto lleno en `official`, texto `--text-primary` y `aria-current="step"` |
| Hecha | Check, con la fecha del cálculo y su `version_datos` en el tooltip |
| Con error | `AlertCircle` en `danger` |
| Desactualizada | Pill `Desactualizado` (§3.7) |

- Las etapas hechas son enlaces. La siguiente natural se destaca como acción secundaria.
- **No es un stepper obligatorio:** se puede ir a Movilidad sin haber inicial. La etapa queda pendiente y Movilidad pide el haber a mano, como hoy.
- Al pasar de un cálculo al siguiente, el trazo que une las etapas se dibuja (momento C, §9.7).
- Es un `nav` con `aria-label="Etapas del caso"`. En `xs`, el chip dice `Haber inicial · 2 de 6` y despliega la lista debajo (botón con `aria-expanded`). Va entre la topbar y el contenido, fuera de la View Transition de la hoja.

### 3.6 Siguiente paso, en todas partes

Generaliza «Proyectar con movilidad» (`.verdict-next` + `.handoff-note`):

| Desde | Acción | Qué lleva | El destino avisa |
| --- | --- | --- | --- |
| Haber inicial | Proyectar con movilidad | `haber`, `periodo_base` y, si el suplemento aplica, `treinta_anios_efectivos` | «Cargamos el haber inicial de $ …» (ya existe) |
| Haber inicial | Comparar criterios | La misma solicitud | Vista de comparación |
| Movilidad | Liquidar la sentencia | Haber de sentencia, tramos y período de alta | «Usamos la movilidad calculada el …» |
| Retiro o pensión | Proyectar con movilidad | El haber resultante | Igual que arriba |
| Cualquier resultado | Entregar | El resultado en memoria o guardado | Panel de entrega (§11.1) |

**Reglas:** el traspaso nunca recalcula ni transforma montos: solo lleva valores de la API a campos del destino. El destino siempre dice qué recibió y deja cambiarlo. Es un botón secundario al pie del veredicto, nunca un modal.

### 3.7 Casos guardados y estudios

- **Hasta que el backend los tenga, se construyen contra un mock** en el cliente (`src/lib/casos/`), con una interfaz y dos implementaciones: `mock` (en memoria, con casos ficticios y latencia simulada de 150 a 400 ms) y `api` (contra el backend, según el contrato T-33 y T-35). Se elige con `IUSIA_CASOS=mock|api`. **Nada del mock va a `localStorage`.** En `sessionStorage` solo va el id de la cuenta ficticia con sesión (`iusia-sesion-demo`), como lo hará la cookie del servidor: una recarga no pide ingresar de nuevo y cerrar la pestaña o salir la borra. Nunca datos de casos.
- El contrato se propone en `docs/propuesta-contrato-casos-v1.md` y se pide a la sesión de backend con la plantilla «Pedido». El frontend no edita `contracts/`.
- **Estudios con varios usuarios** (PRODUCT.md): un caso pertenece a un estudio y tiene un responsable. La lista de casos filtra por responsable, y la portada del caso dice quién lo tiene. Compartir, asignar e invitar se diseñan en la propuesta de contrato, pero sus pantallas esperan el backend.
- **Desactualizado:** cada resultado guardado conserva su `version_datos`. Si `/v1/salud` informa una versión más nueva, la etapa del hilo y la fila del caso muestran `Desactualizado` con la acción `Recalcular`. **Nunca se recalcula solo.** Al recalcular, la marca de recálculo (§9.3) muestra qué cambió.
- **Archivar antes que borrar** (§8.7).
- **Cómo está hecho (V4.3):**
  - `src/lib/casos/` tiene los tipos, el mock en su propio chunk, la variante `api` y `SessionProvider`, que es la sesión con el reingreso y el modo privado.
  - El caso en memoria se guarda con `CaseStore.snapshot()` y se abre con `restore()`. El haber inicial vive en el store (`haber.calculo`).
  - Guardar vive en la barra del hilo (`SaveCase`). Con la sesión vencida, el diálogo de reingreso reintenta el guardado.
  - Con el mock, el estado del caso sale de comparar textos de `version_datos` (`caseState`). Con la API lo informará el servidor.

### 3.8 Cálculo rápido y primer uso

- **Cálculo rápido:** el modo simulación de `/v1/haber-inicial` (`promedio_actualizado`) en un formulario corto: sexo, fecha de nacimiento, fecha de cese, promedio actualizado y los períodos de servicio. El contrato exige servicios para contar los años de PC y PAP; el primer período termina en el cese por defecto, y el profesional escribe cuándo empezó. El frontend no inventa períodos. Vive en Inicio, en `/calculo-rapido` y en la paleta de comandos. El resultado ofrece `Guardar como caso` y `Completar la carga`.
- **Primer uso (sin casos):** la ilustración `expediente-vacio` se asienta una vez, con dos salidas: `Nuevo caso` y `Probar con un caso de ejemplo`. El ejemplo se arma con los ejemplos dorados de `contracts/ejemplos/` y permite recorrer el expediente completo en 30 segundos. Siempre dice que es un ejemplo ficticio.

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
| `xs` | Topbar compacta (marca, pantalla actual, chip del caso e indicador del servidor: un punto de color; en modo Mock suma el texto «Mock», porque el color solo no alcanza para avisar que los resultados son de demostración) y **barra inferior** de 4 destinos. Hoy: `Inicio` · `Caso` · `Liquidación` · `Más` (hoja inferior con el menú completo y el selector de tema). Con `/casos` (V4.3) pasa a `Inicio` · `Casos` · `Nuevo` · `Más`. Respeta `env(safe-area-inset-bottom)`. |

**Topbar:** miga de pan, chip del caso activo, indicador del servidor (FastAPI o Mock), selector de tema y menú de cuenta (V4.3). Debajo, el **hilo del caso** (§3.5). En `xs` el tema pasa a la hoja «Más». **Búsqueda rápida** con `Ctrl+K` / `⌘K` y con el botón `Buscar` desde `sm`: abre una paleta de comandos para saltar a pantallas y ejecutar acciones (tema, imprimir); con casos guardados, también a casos.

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

### 8.7 Lista de casos (V4.3, contra el mock)

Columnas:

- `Caso` (nombre o cliente, con el trámite debajo);
- `Etapa`: la última etapa hecha del hilo (§3.5);
- `Estado`: `Borrador` · `Calculado` · `Desactualizado` (calculado con una `version_datos` anterior a la vigente, con el botón `Recalcular`);
- `Responsable`, solo en un estudio con más de un usuario;
- `Modificado` (fecha relativa, con la absoluta en un tooltip);
- `Acciones`: abrir, duplicar, exportar, archivar.

Búsqueda por nombre y filtro por trámite, estado y responsable. **Archivar en lugar de borrar**, con un toast `Caso archivado · Deshacer` de 6 segundos. El borrado definitivo vive en `/cuenta` y pide confirmación escrita.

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

Sin rebotes ni curvas elásticas, con una sola excepción: el festejo del elenco (§10.6) puede pasar de largo, `cubic-bezier(0.34, 1.45, 0.64, 1)`, una vez. Solo se animan `transform`, `opacity`, `clip-path`, `background-color`, `border-color` y `stroke-dashoffset`, más las variables de pose del elenco (`--hombro`, `--codo`, `--vaiven` e `--inclina`, que terminan en `rotate`); la altura, solo con `interpolate-size` o `grid-template-rows`.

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
- **Navegaciones sin View Transition** (atrás y adelante del navegador, enlaces dentro de una pantalla, navegadores sin la API): la pantalla nueva entra igual, con un fundido y 0,75 rem de subida (420 ms). El marco lo decide en el render (`.pantalla[data-entra]`): si hay una View Transition en curso (`data-nav-direction`), no anima, para no duplicar. La primera carga no se anima.
- **Acceso ⇄ plataforma (v4.7):** al ingresar, el panel de tinta del acceso se encoge hasta volverse el riel (720 ms, `--ease-in-out`): el contenido del panel se va en 260 ms, el del riel aparece desde los 340 ms y la hoja de la pantalla entra con 260 ms de demora. La balanza viaja al logo del riel o, sin riel, al de la barra superior. Al salir, el recorrido inverso. Los nombres `tinta` y `marca` solo existen durante esta transición (`[data-transicion="acceso"]`).
  - **La transición espera a la pantalla nueva:** React Router navega dentro de una transición de React y el marco suspende la primera vez. La actualización espera a que exista `.app-content` (o `.acceso` al salir), con temporizadores, porque `requestAnimationFrame` no avanza mientras corre la actualización.
  - **El ancho no puede cambiar a mitad de camino:** si aparece la barra de desplazamiento, Chromium corta la transición. Mientras dura, la raíz fija la barra (`overflow-y: scroll`) y se fuerza el layout antes de capturar la pantalla vieja.
  - Los avisos viven fuera del marco: «Saliste de tu cuenta» se ve ya en el acceso.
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
- El paquete principal no importa zod: las etiquetas del caso viven en `caseLabels.ts`, y el cálculo rápido de Inicio va diferido. En la V4.2 bajó de 426 a 374 KB.
- Cada pantalla, salvo Inicio, va en su propio chunk. Se precargan todas cuando el navegador queda libre y, además, la de destino antes de cada transición, así la captura nueva nunca muestra la espera.
- `will-change` solo durante la animación. INP < 200 ms y CLS < 0,1: las animaciones no desplazan contenido ya pintado.
- **Lo que no corre el contenido (V4.5):**
  - `html { scrollbar-gutter: stable }` reserva la barra de desplazamiento desde el principio; sin eso, el hilo pasaba a dos líneas cuando aparecía.
  - Lo que depende de la sesión («Ingresar» en la topbar, «Ingresá para guardar» en el hilo) reserva su lugar con `.is-placeholder` mientras carga.
  - Un formulario que se ve en la primera carga no va diferido: si necesita reglas pesadas (zod), las importa al enviar.

### 9.7 Momentos de la v4

Cada momento celebra un hecho del recorrido. Todos usan los tokens de §9.2, solo animan las propiedades permitidas y tienen un **cuadro final estático** que comunica lo mismo con movimiento reducido, en impresión y sin JavaScript. **Ninguno hace esperar:** el contenido está interactivo desde el primer cuadro.

| # | Momento | Dónde | Qué pasa | Disparador | Asset (§10.5) |
| --- | --- | --- | --- | --- | --- |
| A | **Expediente vivo** | Cabecera del wizard y portada del caso | El legajo suma una hoja por paso completo (320 ms cada una). Una hoja con error lleva un trazo en `danger`, sin sacudida. Al calcular, las hojas se alinean y la tapa se cierra (500 ms). El stepper accesible sigue debajo | Validar un paso o calcular | `expediente` |
| B | **Sello de la versión** | Veredicto, después de la rúbrica | Un sello circular con la roseta de guilloché y el texto «Datos de {version_datos}» (de la API) se imprime: escala de 1,04 a 1, opacidad y un leve corrimiento de tinta (260 ms). **No lleva montos** | Cálculo nuevo, no al volver a la pantalla | `sello` |
| C | **Hilo del caso** | Franja del hilo (§3.5) | El trazo entre etapas avanza de la actual a la nueva (`stroke-dashoffset`, 400 ms), dentro de la View Transition | Pasar de un cálculo al siguiente | `hilo` |
| D | **Loader del expediente** | `CalculatingState` | Tres hojas que se apilan en loop. Al llegar la respuesta se detienen en el cuadro apilado. Solo aparece si el cálculo tarda más de 400 ms | Esperar al motor | `loader` |
| E | **Marca al ingresar** | Acceso (§11.3) | La marca se dibuja una vez (600 ms). La roseta del fondo deriva lentísimo (60 s por ciclo) y se pausa fuera de pantalla | Entrar a `/ingresar` | `marca` |
| F | **Guardado** | Topbar y fila del caso | El ícono pasa de nube a check con un trazo (160 ms) y vuelve a los 1,5 s. `role="status"`: «Caso guardado» | Guardar | `guardado` |
| G | **Exportado** | Panel de entrega | Trazo de check sobre el documento (§10.3) | Generar el PDF o el XLSX | `exportado` |
| H | **Desactualizado** | Pill y etapa del hilo | Aparece sin animación. Al recalcular, la marca de recálculo de las tablas (§9.3) | Versión nueva de datos | — |
| I | **Estados vacíos y sin datos** | Los de §10.3 | Se conservan, con el mismo trazo de 1,5 px | Ya existen | Los de §10.3 |

**Dónde vive cada momento (V4.2):**

- **A:** junto al título del paso del wizard (`.wizard-heading`).
- **B:** dentro de `VerdictAmount`, con `seal`, en haber inicial, retiro y pensión. Usa la roseta como máscara alfa: el guilloché tiene trazos negros.
- **C:** en `CaseThread`, cuando una etapa se completa con la pantalla abierta (al montar no hay llegadas).
- **D:** sigue siendo `CalculatingState`.
- **F (guardado) y E (marca):** llegan con la V4.3.

**Coreografía del veredicto con la v4:** fondo (0 ms) → cifra (80 ms) → rúbrica (360 ms) → **sello (560 ms)** → KPIs (420 ms en adelante, escalonados). El sello entra cuando termina la rúbrica, no antes, y sigue siendo un solo momento de autor.

**Cómo se coreografía:** CSS con `@starting-style` para entradas simples y la Web Animations API (`element.animate`, `animation.finished`) para secuencias de varias piezas SVG. No se suman librerías de timeline.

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
  - encabezado del PDF exportado, estático, al 6 % y siempre en claro (V4.4);
  - **sello** (v4): roseta con un anillo de texto, para el momento B;
  - **banda de portada** (v4): para la portada del PDF.

  El sello y la banda los suma el mismo generador, con semilla fija, para que el asset sea reproducible.
- **Nunca** detrás de una tabla o de un texto largo.

### 10.3 Ilustraciones de estado

Desde la v4.6 cada estado tiene **su personaje del elenco, en su escena** (§10.6). Debajo de 80 px de alto la escena no se lee y queda solo el personaje. El dibujo de línea anterior (trazo de 1,5 px, sin personas) queda como respaldo con colores forzados, donde el elenco se oculta:

| Asset | Dónde | Personaje y escena |
| --- | --- | --- |
| `expediente-vacio` | Inicio sin casos, lista vacía | Inés saluda; planta y diploma (`bienvenida`) |
| `sin-coincidencias` | Filtro sin resultados | Bruno piensa; lupa sobre papeles (`busqueda`) |
| `sin-datos-periodo` | 404 `SIN_DATOS` en carga del caso, movilidad, liquidación, retiro y pensión: aviso en tono de advertencia con el mensaje del motor y qué hacer en esa pantalla | Elsa preocupada; calendario con el día que falta (`calendario`) |
| `sin-conexion` | Backend caído | Ramiro preocupado; enchufe desconectado con chispa (`conexion`) |
| `loader-expediente` | Calculando | Bruno teclea la calculadora, sin escena |
| `exportado` | Confirmación de exportación | Inés festeja; documento con sello (`entrega`) |

Se hacen en **SVG con CSS**, sin dependencias nuevas. Las que ganen interacción pasan por `AnimatedAsset` y pueden tener su `.riv` (§10.5). **No se usa Lottie.**

### 10.6 El elenco de Iusia (v4.6)

Cuatro personas propias, planas y redondeadas, con la paleta de Iusia. **No copian a ninguna marca** (ni personajes, ni mascota, ni colores de otra app), y **no hay mascota**. Dan calidez a los momentos y estados; nunca acompañan tablas, montos ni trazabilidad, que siguen sobrios.

| Personaje | Quién es | Rasgos |
| --- | --- | --- |
| **Inés** | Abogada previsionalista | Rodete con gomita dorada, aros, saco verde bosque con pañuelo, carpeta |
| **Bruno** | Perito contable | Pelado con barba y bigote, anteojos redondos, pulóver índigo, calculadora |
| **Elsa** | Jubilada | Rulos blancos, collar de perlas, saquito ámbar, pollera índigo |
| **Ramiro** | Cliente | Pelo corto, chomba salvia de manga corta, jean, zapatillas |

- **Dibujo:** sin contornos. Ojos ovalados con brillo, rubor y nariz en el tono de la piel. Todos comparten el esqueleto del viewBox 120 × 172 (piso en y = 168), así las animaciones tienen los mismos orígenes: hombros (41,5 · 84) y (78,5 · 84), codos 17 más abajo, manos 18 más abajo del codo, cuello (60 · 78), ojos y = 56,5.
- **Brazos con codo:** dos tramos con extremos redondeados del mismo ancho, que se superponen en el codo y no se cortan al doblarse. La pose son dos ángulos registrados con `@property` (`--hombro` y `--codo`), así se interpolan en transiciones y keyframes; el objeto de la mano gira al revés y queda derecho.
- **Colores planos**, sin degradés ni sombras de volumen (se probaron y se descartaron, decisión del humano): cada superficie lleva su color y, donde hace falta separar, un tono más oscuro (mangas, solapas, cuello). La única sombra es la del piso, que se achica en el salto.
- **Ánimos** (cada uno con su pose):
  - `neutral`: codos apenas doblados;
  - `feliz`: brazos un poco abiertos;
  - `pensando`: la mano libre en el mentón, la cabeza inclinada y tres puntos;
  - `festejando`: ojos contentos, brazos arriba con los codos sueltos y cuatro destellos que se van;
  - `preocupado`: manos juntas adelante, la cabeza ladeada, cejas en ángulo y una gota.
- **Gestos:** `saluda` (levanta el brazo, dobla el codo y saluda tres veces con el antebrazo; una vez) y `calcula` (una mano sostiene la calculadora adelante y la otra teclea desde el codo, en loop).
- **Escenas** (fondo de cada estado): el arco del estudio, teñido con el color del texto (sirve en papel, en advertencia y en oscuro), con un filete fino, el piso y un objeto del lado libre. En la foto de grupo, un arco más ancho detrás de los cuatro. Sobre la tinta (portada, acceso, veredicto) el arco se aclara.
- **Movimiento:**
  - **Entrada, una vez por sesión** (el momento propio del elenco): el arco sube del piso (780 ms), el filete se dibuja desde las dos bases hasta la clave y el personaje sube al estrado desde debajo del piso, recortado (720 ms). En el grupo suben de a uno, con 90 ms entre cada uno. Después aparecen los objetos. Al volver en la misma sesión, el personaje ya está.
  - **Festejo, una vez:** se agacha con los codos doblados, salta estirando los brazos de más, aterriza y se asienta (940 ms). La sombra del piso se achica en el aire y el rodete llega tarde a cada cambio. Es la única excepción a la regla sin rebotes (§9.2).
  - **Cambio de ánimo:** los brazos se doblan hacia la pose nueva con un leve rebote (560 ms) y la cabeza se inclina (520 ms).
  - **Vida:** parpadeo (cada uno con su ritmo; Elsa y Ramiro a veces dos veces seguidas), respiración con la cabeza un instante después del torso y meciéndose un grado, las manos con un vaivén desde el codo (`--vaiven`, que se suma a la pose), el peso que se mece desde los pies cada uno en su fase, la planta, el día que falta que titila y la chispa del enchufe.
  - **Sin seguimiento del puntero:** se probó y no quedaba lindo (decisión del humano).

  Los loops se pausan fuera de pantalla y con la pestaña oculta. Con movimiento reducido no hay desplazamientos: el grupo y las escenas aparecen con un fundido de 320 ms y quedan las poses finales; los destellos no se muestran. Con colores forzados el elenco se oculta. Al imprimir, sin animaciones.
- **Dónde va:**

  | Lugar | Personaje |
  | --- | --- |
  | Portada de Inicio (desde tablet) y acceso | El grupo, delante del arco |
  | Primer uso, listas vacías | Inés saluda (`bienvenida`) |
  | Esperas | Bruno calcula |
  | Sin coincidencias | Bruno piensa (`busqueda`) |
  | Faltan datos oficiales | Elsa preocupada (`calendario`) |
  | Sin conexión | Ramiro preocupado (`conexion`) |
  | Haber calculado | Elsa festeja junto al siguiente paso, solo con un cálculo nuevo |
  | Entrega (momento G) | Inés festeja (`entrega`) |

  **No va** en tablas, filas, veredictos numéricos ni formularios.
- **Código:**
  - `src/components/elenco/Elenco.tsx` (`Personaje`, con `escena`, y `Elenco`);
  - las pantallas usan `ElencoDiferido.tsx`, que lo carga en su propio chunk (19 KB) con una reserva del mismo tamaño, sin CLS;
  - `entradas.ts` recuerda qué entradas ya se vieron en la sesión.

  La galería de todos los ánimos y escenas está en `/dev/elenco` (solo en desarrollo), con un botón para repetir las entradas.
- **Rive (preparado):** `elenco.riv`, con un artboard por personaje (`Ines`, `Bruno`, `Elsa`, `Ramiro`, 120 × 172) y la máquina `Animo`.
  - Entradas:
    - `animo`, número de 0 a 4, en el orden de los ánimos;
    - `festejar`, disparador;
    - `saluda` y `calcula`, booleanos;
    - `reducido`, booleano;
    - `tema`, booleano.
  - Reglas: cada estado emite `settled`; las poses finales coinciden con el SVG, y se comparan con una captura.

### 10.4 Fotografía

`archivo-previsional.webp` (local) en el héroe de carga, oculta con `forced-colors`. No se usan fotos de bancos de imágenes en pantallas de la aplicación.

### 10.5 Assets animados: SVG por código, Rive preparado

**Regla:** todo asset animado se construye primero en **SVG por código**, que hereda los tokens del tema. Cada uno tiene además una **especificación de Rive**, para que un diseñador haga el `.riv` cuando haya quien lo haga. El SVG queda siempre como respaldo.

#### `AnimatedAsset`

Componente único (`src/components/motion/AnimatedAsset.tsx`). La pantalla le pasa un estado del dominio, y no sabe si corre SVG o Rive.

```ts
interface AnimatedAssetProps<S extends string> {
  name: AssetName                              // 'expediente' | 'sello' | 'hilo' | 'loader' | 'marca' | 'guardado' | 'exportado'
  state: S                                     // estado del dominio: 'paso-2', 'calculado', 'error'…
  inputs?: Record<string, number | boolean>    // entradas numéricas o booleanas
  onSettled?: () => void                       // terminó la animación del estado actual
  label?: string                               // si comunica algo; si no, aria-hidden
}
```

- **Implementación SVG** (la única activa en la v4): cada asset es un componente con su SVG en línea, de 8 KB como máximo. Traduce `state` e `inputs` a animaciones WAAPI y respeta el movimiento reducido.
- **Implementación Rive** (escrita y apagada, `src/components/motion/riveRuntime.ts`): `AnimatedAsset` usa Rive solo si hay un runtime registrado con `registerRiveRuntime`, existe `public/rive/<name>.riv` (se consulta con un `HEAD`, una vez por archivo), no hay movimiento reducido y el archivo carga. Si algo falla, cae al SVG sin parpadeo. Sin runtime registrado no se consulta nada.
- **La dependencia de Rive no se instala hasta que exista el primer `.riv`**, porque Vite no puede resolver un `import()` de un paquete ausente. Ese día se escribe `riveCanvas.tsx` con `useRive` y `useStateMachineInput` y las props de `RiveAssetProps`, y se registra con `registerRiveRuntime(() => import('./riveCanvas'))`. Se fija la versión exacta y se anota en §15. Hasta entonces, la rama Rive se prueba con un runtime simulado.

#### Reglas para todo `.riv`

- **Colores:** los tokens en claro y oscuro, con una entrada booleana `tema` o dos artboards.
- **Sin cifras dentro del archivo.** El texto del sello lo pone el DOM.
- **Peso:** 40 KB como máximo por archivo.
- **Evento `settled`:** cada estado lo emite al terminar.
- **Entrada `reducido`:** booleana; salta al estado final sin transición.
- **Respaldo:** el cuadro final de cada estado coincide con el SVG, y se compara con una captura.

#### Especificaciones

**`expediente.riv`** · artboard `Expediente` · 160 × 120 · máquina `Legajo`

| Entrada | Tipo | Valores |
| --- | --- | --- |
| `hojas` | número | 0 a 4: pasos completos |
| `error` | booleano | La hoja actual tiene error |
| `calcular` | disparador | Alinear y cerrar la tapa |

| Estado | Entra con | Duración | Notas |
| --- | --- | --- | --- |
| `vacio` | inicio | — | Tapa abierta, sin hojas |
| `hoja_n` | cambia `hojas` | 320 ms | La hoja entra desde arriba con `--ease-out` |
| `error` | `error = true` | 160 ms | Trazo en `danger`, sin sacudida |
| `cerrado` | `calcular` | 500 ms | Hojas alineadas y tapa cerrada; emite `settled` |

**`sello.riv`** · artboard `Sello` · 96 × 96 · máquina `Sello`

| Entrada | Tipo | Valores |
| --- | --- | --- |
| `sellar` | disparador | Imprimir el sello |

| Estado | Entra con | Duración | Notas |
| --- | --- | --- | --- |
| `oculto` | inicio | — | Sin sello |
| `impreso` | `sellar` | 260 ms | Escala de 1,04 a 1, opacidad y corrimiento de tinta; el anillo de texto queda vacío para el DOM; emite `settled` |

**`hilo.riv`** · artboard `Hilo` · ancho fluido × 24 · máquina `Etapas`

| Entrada | Tipo | Valores |
| --- | --- | --- |
| `desde` | número | Etapa actual, de 0 a 5 |
| `hasta` | número | Etapa nueva, de 0 a 5 |
| `avanzar` | disparador | Dibujar el trazo de `desde` a `hasta` |

| Estado | Entra con | Duración | Notas |
| --- | --- | --- | --- |
| `quieto` | inicio | — | Trazo hasta la etapa actual |
| `avanzando` | `avanzar` | 400 ms | `--ease-in-out`; emite `settled` |

El ancho fluido complica Rive. Si el `.riv` no acompaña bien el ancho, el hilo se queda en SVG.

**`loader.riv`** · artboard `Loader` · 64 × 64 · máquina `Calculo`

| Entrada | Tipo | Valores |
| --- | --- | --- |
| `listo` | booleano | Llegó la respuesta |

| Estado | Entra con | Duración | Notas |
| --- | --- | --- | --- |
| `apilando` | inicio | loop de 1,2 s | Tres hojas que se apilan |
| `apilado` | `listo = true` | 200 ms | Termina el ciclo en curso y se detiene; emite `settled` |

**`marca.riv`** · artboard `Marca` · 160 × 48 · máquina `Ingreso`

| Entrada | Tipo | Valores |
| --- | --- | --- |
| `dibujar` | disparador | Trazar la marca |

| Estado | Entra con | Duración | Notas |
| --- | --- | --- | --- |
| `dibujada` | `dibujar` | 600 ms | Trazo de la marca; emite `settled` |

La roseta del fondo **no** va en Rive: es el guilloché por máscara (§10.2).

**`guardado.riv`** · artboard `Guardado` · 20 × 20 · máquina `Guardado`

| Entrada | Tipo | Valores |
| --- | --- | --- |
| `guardar` | disparador | Confirmar |

| Estado | Entra con | Duración | Notas |
| --- | --- | --- | --- |
| `nube` | inicio | — | Ícono de reposo |
| `check` | `guardar` | 160 ms | Vuelve a `nube` a los 1,5 s; emite `settled` |

**`exportado.riv`** · artboard `Exportado` · 96 × 96 · máquina `Exportado`

| Entrada | Tipo | Valores |
| --- | --- | --- |
| `exportar` | disparador | Confirmar la entrega |

| Estado | Entra con | Duración | Notas |
| --- | --- | --- | --- |
| `documento` | inicio | — | Documento sin marca |
| `entregado` | `exportar` | 320 ms | Trazo de check sobre el documento; emite `settled` |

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
| **Menú de cuenta** (V4.3) | Nombre, `/cuenta`, `Modo privado` y `Salir` |
| **Indicador de servidor** | FastAPI (positivo) o Mock (advertencia), con detalle desplegable |
| **Stepper del wizard** | Pasos con estado (pendiente, actual, completo, con error) y línea de progreso. En la v4 lo acompaña el expediente vivo (momento A) |
| **Hilo del caso** (v4) | Etapas del expediente con estado, enlaces a las hechas y el siguiente paso (§3.5) |
| **Siguiente paso** (v4) | Botón secundario al pie del veredicto (`.verdict-next`) y aviso en el destino (`.handoff-note`) (§3.6) |
| **Cobro del mes** | Haber, suplemento del 82 % del SMVM, bono y total del mes, cada uno con fórmula y norma. El total viene de la API; sin `total_mensual` no hay fila de total |
| **Sello de la versión** (v4) | Roseta con «Datos de {version_datos}». Sin montos (momento B) |
| **Panel de entrega** (v4) | Panel lateral en escritorio y hoja en `xs`: formato (PDF o XLSX), alcance (resultado actual o expediente completo) y vista previa de la portada |
| **Cálculo rápido** (v4) | Formulario corto del modo simulación, en Inicio y en `/calculo-rapido` (§3.8) |
| **Comparación de criterios** (v4) | Oficial en bosque e índigo para lo judicial, con los pasos alineados por fila y la marca «Cambia» cuando los textos difieren. Muestra las dos cifras sin restarlas, salvo que la API informe la diferencia. En `xs`, un control segmentado alterna los criterios. Si el haber se calculó sin comparar y tiene remuneraciones en relación de dependencia, el veredicto ofrece «Comparar con…» |
| **`AnimatedAsset`** (v4) | Adaptador de los assets animados, SVG o Rive (§10.5) |

### 11.2 Modo privado

Interruptor en el menú de cuenta (y en la paleta de comandos) para **compartir pantalla con un cliente**: desenfoca nombres, CUIL y montos de los **otros** casos (lista de casos, chip del caso, paleta de comandos). El caso abierto se ve normal. Se indica con un pill `Modo privado` en la topbar.

### 11.3 Pantallas de acceso (V4.3, contra el mock)

- **Composición:** en escritorio, dos mitades. A la izquierda, superficie de tinta con el guilloché en roseta animado lentamente, la marca y una frase sobre la trazabilidad. A la derecha, el formulario sobre papel. En móvil solo el formulario, con una banda de guilloché arriba.
- **Formulario:** correo (`autocomplete="email"`, `inputmode="email"`) y contraseña (`autocomplete="current-password"`), con botón para mostrarla. `Ingresar` como primario y `¿Olvidaste tu contraseña?` y `Crear una cuenta` como enlaces. **No hay «Seguir sin cuenta»:** la plataforma exige cuenta (§3.4). El nombre «Iusia» arriba del formulario es texto: sin landing, no lleva a ningún lado.
  - Errores genéricos: *"El correo o la contraseña no coinciden."* Nunca se dice si la cuenta existe.
  - Bloqueo de envío mientras se procesa, con el botón en estado cargando.
- **Crear cuenta:** nombre, correo y contraseña (`autocomplete="new-password"`) con indicador de requisitos en vivo, que no bloquea mientras se escribe. Aceptación de términos con casilla explícita.
- **Preparado para passkeys:** el diseño deja lugar para `Ingresar con passkey` cuando el backend lo soporte.
- **Al ingresar:** la marca se dibuja una vez (momento E, §9.7) y la transición del acceso (§9.3) lleva a la ruta pedida o a `/inicio`. Mientras entra, el formulario queda como está: la transición nunca captura un «Ya ingresaste» intermedio.
- **Suscripción:** `/cuenta` muestra el estado de la cuenta y del estudio. Precios y planes no están definidos: no se inventan.
- **Estudio:** `/cuenta` lista a los integrantes del estudio. Las pantallas para invitar y asignar esperan el backend (§3.7).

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
- **PDF del expediente (V4.4):** desde el panel de entrega. Lleva:
  - una portada con la banda de guilloché, el caso, la fecha y la `version_datos`;
  - un índice;
  - cada resultado con su trazabilidad abierta y el encabezado de guilloché estático en cada hoja.

  Es lo que entrega un perito al juzgado: tiene que leerse completo sin la pantalla.
- **Cómo está hecho (V4.4):**
  - `/entrega` arma el expediente con los mismos componentes de cada pantalla (el haber con `embedded`) y con la portada, el índice y una sección por resultado.
  - El encabezado de cada hoja usa `position: fixed` en impresión, que Chromium repite en cada página.
  - La liquidación va en `page: iusia-wide` (A4 apaisada) también dentro del expediente.
  - Los botones rápidos «Imprimir / Guardar PDF» y «Descargar Excel» siguen en cada resultado, para ese resultado solo. «Entregar el expediente» abre el panel.
- **XLSX:** los montos que exceden la precisión de Excel viajan como texto (como hoy).

---

## 15. Herramientas y plugins

Qué herramienta se usa en cada etapa del trabajo de diseño. Las herramientas no reemplazan este documento: si una sugiere algo que lo contradice, gana el documento.

| Etapa | Herramienta | Para qué |
| --- | --- | --- |
| Saber para quién se diseña | `PRODUCT.md` (Impeccable `init`) | Usuarios, propósito, posicionamiento y modelo |
| Planificar una pantalla nueva | **Impeccable** `shape` y **frontend-design** | Brief, flujo y estados antes del código |
| Consultar patrones o accesibilidad | **ui-ux-pro-max** | Guías de UX, patrones de tablas y formularios, revisión de contraste |
| Documentación al día | **Context7** | Tailwind v4, React 19, React Router 7, View Transitions, Motion, Rive |
| Implementar motion | Impeccable `animate` | Revisar el plan contra §9 y capturar la animación normal y reducida |
| Verificar en el navegador | **Playwright** y **Chrome DevTools** | Capturas en 390, 768, 1280 y 1440 px, en claro y oscuro, con movimiento reducido. CSS computado, consola y Lighthouse |
| Revisar antes de entregar | Impeccable `critique`, `audit` y `polish` | Jerarquía, accesibilidad, responsive y terminación |
| Adaptar a móvil | Impeccable `adapt` | Revisión puntual de §7 y §8.6 |
| Desde un diseño en Figma (si existe) | **Figma** | Leer tokens y medidas exactas |
| Página pública futura (modo Persuade) | **Taste Skill** e Impeccable | Solo para la landing, nunca en pantallas de la aplicación. Arranca con una imagen de referencia antes del código (`.impeccable/config.json`, `buildPath: comp`) |

**Dependencias aprobadas** (se fija la versión exacta al instalarlas):

| Paquete | Para qué | Cuándo |
| --- | --- | --- |
| `motion` (Motion para React) | Arrastre de la hoja inferior, salidas animadas de hojas y layout compartido donde la View Transition no alcance. La etapa 3 no lo necesitó: CSS, `@starting-style`, View Transitions y la Web Animations API alcanzaron | Cuando haga falta |
| `@tanstack/react-virtual` | Tablas largas, solo si la medición lo pide (§8.3) | Cuando haga falta |
| `@rive-app/react-canvas` | Assets animados por `AnimatedAsset` (§10.5), carga diferida | Recién cuando exista el primer `.riv` |

**No se usan:**

- **GSAP y Lenis:** el desplazamiento suave secuestrado rompe `sticky`, las tablas y la accesibilidad.
- **Lottie.**
- **shadcn/ui, Aceternity, Magic UI, React Bits y 21st.dev en pantallas de la aplicación:** traen otra estética y otro vocabulario de componentes. shadcn sirve solo como referencia de patrones accesibles. Los efectos de esas librerías quedan, como mucho, para la landing futura.
- **Otra librería de íconos ni emojis.**

---

## 16. Hoja de ruta

**La v3 está entregada:** tokens y temas, tablas v3, navegación y motion, Inicio y assets (PR #108, #121 y #122). F11 y F12 (bono, suplemento, total del mes y fórmulas anteriores a 2009) están en los PR #127 y #128.

| Etapa v4 | Alcance | Terminado cuando | Depende de |
| --- | --- | --- | --- |
| **4.0 · Brief y documento** | `PRODUCT.md`, este DESIGN.md v4 y la propuesta de contrato de casos y sesión, con su «Pedido» | El humano aprueba este documento | Nada |
| **4.1 · Recorrido** | Hilo del caso (sin animar), siguiente paso en todos los resultados, cálculo rápido, caso de ejemplo y centro de mando con el caso en memoria | Un e2e recorre carga → haber inicial → movilidad → liquidación sin tipear dos veces un monto, contra Prism y contra FastAPI | 4.0 |
| **4.2 · Motion y assets** | `AnimatedAsset` con SVG y la rama Rive apagada, momentos A, B, C, D y F, y sello y banda en el generador | Screencast sin saltos, versión reducida equivalente, sin correcciones materiales del revisor de motion, INP < 200 ms y CLS = 0 en producción | 4.1 |
| **4.3 · Acceso y casos (mock)** | `src/lib/casos/`, acceso, `/cuenta`, `/casos`, `/casos/:id`, sesión vencida sin pérdida, Desactualizado, modo privado y momento E | Los e2e de la v3 siguen verdes sin sesión; un e2e ingresa, crea un caso, calcula, sale, vuelve y lo retoma; el mock no escribe en `localStorage` | 4.0 (contrato propuesto) |
| **4.4 · Resultados y entrega** | Comparación de criterios, fila anclada al hilo, panel de entrega, PDF del expediente y momento G | El PDF completo se imprime en A4 sin cortes, con `thead` repetido y la trazabilidad legible | 4.1 |
| **4.5 · Pulido y auditoría** | Impeccable `critique`, `audit`, `polish` y `detect`, Lighthouse, reflow, `forced-colors`, teclado, chunks y suites e2e completas | Se cumple §18 y el informe queda en el PR | 4.1 a 4.4 |
| **4.7 · Acceso obligatorio** | `RequireSession`, sesión del mock recordada en la pestaña, transición acceso ⇄ plataforma, animación propia para las navegaciones sin View Transition | Ninguna pantalla se ve sin sesión; un e2e entra a una pantalla sin cuenta, ingresa y vuelve a ella; los e2e arrancan con la sesión del mock | 4.3 |
| **Landing pública** | Presentación del producto, con sus propias reglas de indexación y su `llms.txt` | Pendiente: la pide el humano | 4.7 |
| **Backend** | Autenticación, sesión, casos por estudio y suscripción | Lo implementa la sesión de backend según el contrato que acuerden | El «Pedido» de 4.0 |

Cada etapa se entrega con capturas en `xs` y `lg`, en claro y oscuro, y con movimiento reducido. **Estado:** la v4 quedó completa con la V4.5 (auditoría en el PR correspondiente). `robots.txt` no deja indexar la aplicación; `llms.txt` irá con la landing.

**Vara de calidad:** Lighthouse 100 de accesibilidad en todas las pantallas, INP < 200 ms y CLS < 0,1 en el build de producción, y chunk principal ≤ 425 KB, sin regresión.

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
- Rebotes y sacudidas en datos, tablas o controles (el elenco puede festejar con un rebote suave, §10.6). Sacudidas, nunca.
- El elenco junto a tablas, montos o trazabilidad, y confeti o sonidos de juego.
- Desplazamiento horizontal de la página.
- Placeholders como única etiqueta.
- Quitar el foco visible.
- Guardar datos personales del caso en `localStorage`.
- Fuentes display en etiquetas, botones o tablas.
- Tours en modales, *coach marks* que tapan la pantalla o confeti.
- Recalcular en silencio un caso desactualizado.
- Guardar el caso, la sesión o un token en `localStorage`.
- Cifras dentro de un asset animado, salvo texto que venga de la API (como `version_datos`).
- Instalar `@rive-app/react-canvas` antes de que exista el primer `.riv`.
- Inventar precios, planes, clientes o testimonios.
- Llevar a otra pantalla un monto transformado: el siguiente paso lleva valores de la API tal como llegaron.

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
- [ ] El hilo del caso dice dónde estoy y qué sigue; el siguiente paso no obliga a tipear de nuevo un monto.
- [ ] Cada momento animado tiene su cuadro final estático y no demora la interacción.
- [ ] INP < 200 ms y CLS < 0,1 medidos en el build de producción.
- [ ] Lighthouse: accesibilidad ≥ 95; INP < 200 ms y CLS < 0,1 en la tabla de liquidación.
