# Análisis de experiencia y rediseño v5 «Valores»

Análisis pantalla por pantalla de la interfaz de Iusia sobre `main` al 2026-12-04 (después de T-41 a T-54), con lo que se cambió en la rama `humano/frontend-v5-color` y lo que queda propuesto. La guía de uso de cada pantalla está en [`guia-de-usuario.md`](guia-de-usuario.md).

- **Figma:** [Iusia v5 · Valores](https://www.figma.com/design/aE2qJCr2JWw5bRPPLHD3C1). Páginas «Fundaciones» (variables y muestras), «Assets» (holograma, banda, marca y denominaciones) y «Pantallas» (capturas de la app).
- **Assets en el repositorio:** [`docs/experiencia/assets/`](assets/) (marca morada, roseta y banda iridiscentes, denominaciones) y el favicon nuevo en `frontend/public/favicon.svg`.
- **v5.1 (2026-12-05):** la marca deja el espectro y pasa a **morado Iusia** `#6B2FD6`, plano, con la balanza blanca: el multicolor se veía poco profesional para un producto jurídico. El holograma queda solo en el guilloché. Se integró `main` con T-55 y T-56.

## 1. Diagnóstico general

Cuatro problemas se repetían en casi todas las pantallas.

### 1.1 Demasiada información a la vista

Cada pantalla mostraba todo a la vez, con el mismo peso: formularios completos, tablas de referencia, explicaciones largas y fórmulas abiertas. Inicio tenía el cálculo rápido entero (siete campos), cinco trámites, dos accesos y la tabla de nueve montos. El resultado del haber abría los siete pasos de la trazabilidad con sus fórmulas y normas, y además las fórmulas del cobro del mes.

Altura de página medida a 1440 px de ancho, tema claro:

| Pantalla | Antes | Después | Cambio |
| --- | --- | --- | --- |
| Inicio, sin caso | 1795 px | 995 px | −45 % |
| Inicio, con caso | 1795 px | 1063 px | −41 % |
| Haber inicial (caso de ejemplo) | 3170 px | 2448 px | −23 % |
| Carga del caso, paso 1 | 1653 px | 1358 px | −18 % |
| Retiro por invalidez | 1533 px | 1353 px | −12 % |

### 1.2 Un solo tono: verde sobre crema

Riel verde bosque, héroe verde bosque, botones verde bosque, chips verde pálido y fondo crema. Todo comunicaba «planilla contable». Además, crema con serif y un único acento verde es la combinación más repetida de las interfaces genéricas: no distinguía a Iusia.

### 1.3 Detalles de desarrollo a la vista del usuario

La barra superior mostraba «Modo Integración» con su desplegable y el selector de tema de tres botones en todas las pantallas. Al profesional no le dice nada saber que la API es la real; sí le importa que esté conectada. El riel tenía rótulos en mayúsculas espaciadas («CÁLCULO INICIAL»), uno de ellos redundante («INICIO» sobre «Inicio»).

### 1.4 Repetición entre pantallas

- La tabla de montos publicados, completa, en Inicio y en la carga.
- El bloque «Importar desde CSV» con su caja gris, su explicación y el control nativo del navegador, en cuatro formularios.
- «Concurrencia de haberes» abierto en tres formularios, aunque casi nunca se usa.

## 2. Principios del rediseño

1. **Lo primero que se ve es lo que se decide.** Cada pantalla abre con su cifra o su acción principal; el resto está a un clic, nunca a una pantalla.
2. **Plegar no es esconder.** Todo lo plegado tiene un rótulo que dice qué hay adentro («Cómo se calcula», «Todos los montos, con su norma») y se abre solo si ya tiene un valor o un error. Al imprimir, todo sale abierto.
3. **El color orienta y el color significa, pero nunca las dos cosas a la vez.** Los tonos de módulo ubican; los tonos semánticos (oficial, judicial, advertencia, error) informan. Un tono de módulo nunca aparece en un dato.
4. **Un solo momento de lujo.** El holograma iridiscente aparece en el héroe, el veredicto, el acceso y la portada del expediente. Nunca detrás de una tabla o de una cifra que se lee.

## 3. Sistema visual v5

### 3.1 La idea: papel de valores

El mundo de Iusia es el dinero oficial y los documentos que lo prueban. Los billetes y los documentos de seguridad usan papel de algodón, tinta calcográfica profunda, guilloché en varios tonos y una tinta que cambia de color. De ahí sale todo:

- **Porcelana fría** (`#F1F2F8`) en lugar de crema: limpia, sin fatiga, y no es el fondo genérico.
- **Noche calcográfica** (`#0F1233`) para el riel, el héroe y el veredicto: profundidad en lugar de verde plano.
- **Holograma:** la roseta y la banda de guilloché, que ya eran la textura de Iusia, toman el espectro jade, cian, violeta, rosa y oro (`--iridiscente`).
- **Valor facial:** la cifra del caso en Inicio y en el veredicto, grande y en Newsreader, como la denominación de un billete.
- **Denominaciones:** cada módulo tiene su color, como cada billete.

### 3.2 Paleta

| Rol | Claro | Oscuro | Contraste |
| --- | --- | --- | --- |
| Lienzo | `#F1F2F8` | `#0A0C1F` | — |
| Papel | `#FFFFFF` | `#121530` | — |
| Hundida | `#ECEEF5` | `#181C3B` | — |
| Tinta (riel y veredicto) | `#0F1233` | `#0E1130` | — |
| Texto principal | `#141831` | `#EBEDF8` | 15,6:1 · 15,3:1 |
| Texto secundario | `#414868` | `#B4B9D4` | 8,0:1 · 9,2:1 |
| Texto apagado | `#555C80` | `#8E95B8` | 5,8:1 · 6,1:1 |
| Acción primaria | `#0A7259` con blanco | `#5FD6B0` con `#06231C` | 5,9:1 · 9,3:1 |
| Oficial (texto / fondo) | `#064D3D` / `#E8F7F1` | `#A6EBD5` / `#0F2E2A` | 8,9:1 · 10,7:1 |
| Judicial (texto / fondo) | `#43218F` / `#F2EEFE` | `#CDBDFF` / `#1E1745` | 10,0:1 · 9,8:1 |
| Advertencia | `#7A4500` / `#FFF5E0` | `#FFD08A` / `#33250A` | 7,2:1 · 10,4:1 |
| Error | `#9B1C1C` / `#FFF0EE` | `#FFB0A8` / `#3A1517` | 7,4:1 · 9,3:1 |
| Foco | `#4C3FE0` | `#B3A8FF` | 6,8:1 · 8,5:1 |

Todos los pares se verificaron con la fórmula de WCAG 2.2: el texto supera 4,5:1 y los controles, 3:1.

**El judicial pasa de índigo pizarra a violeta de sello**, el color de los sellos de juzgado y de escribanía. Se distingue del jade a simple vista, también para quien no distingue bien el verde. *En la v5.4 pasa al azul de sello: el violeta quedó para la marca y la acción (§3.5).*

### 3.3 Denominaciones

| Módulo | Claro | Sobre la noche |
| --- | --- | --- |
| Inicio | `#414868` | `#C9CCE6` |
| Casos guardados | `#3B5A8F` | `#9FB6E3` |
| Carga del caso | `#0A87A6` | `#4FD0EE` |
| Cálculo rápido | `#B97C06` | `#F5BF4A` |
| Haber inicial | `#0B8467` | `#5FD6B0` |
| Retiro por invalidez | `#C95A20` | `#FF9C66` |
| Pensión | `#A8378A` | `#F08ACB` |
| Moratoria | `#5A8A16` | `#A6D65A` |
| Movilidad | `#2563C9` | `#7FB0FF` |
| Liquidación | `#C2335A` | `#FF8AA8` |
| Cuenta | `#555C80` | `#B4B9D4` |

**v5.3:** Inicio, Casos y Cuenta pasan a pizarra y azul acero, casi neutros, porque son lugares y no trámites; Movilidad pasa de violeta a azul para no confundirse con el criterio judicial. En el riel, solo el ícono de la pantalla actual lleva su denominación: con todos teñidos había diez colores compitiendo.

Se usan en el ícono de la pantalla actual en el riel, el mosaico de Inicio, el encabezado de pantalla (`.pagina-modulo`), los accesos «¿Es otra prestación?» y el ícono de «Importar CSV». Cada `[data-modulo]` fija `--hue`, y la pantalla lo hereda del `.pantalla` que pone el marco.

### 3.4 Tipografía

Se conservan Newsreader (títulos y valor facial), IBM Plex Sans (interfaz y tablas) e IBM Plex Mono (fórmulas): ya son parte de la marca y funcionan. Lo que cambia es el uso: los rótulos del riel pasan a minúscula inicial y sin espaciado, y el valor facial se agranda. En la v5.3, el texto más chico sube de 12 a 13 px (`--text-xs: 0.8125rem`).

### 3.5 v5.4: la columna, el mazo y la acción violeta

Pedido: un estilo más violeta, un logo con sentido y animado, imágenes de fondo, un mazo que golpee y suene como en una sentencia, y un Inicio casi limpio.

- **La marca tiene sentido.** *Ius* es «el derecho» en latín. La «I» de Iusia está dibujada como una columna (ábaco, fuste estriado y basa) dentro del sello morado: se lee como letra y como el pilar del derecho. Reemplaza a la balanza genérica de la biblioteca de íconos. En el acceso se levanta pieza por pieza y el sello se imprime con una onda.
- **Más violeta, sin confundir.** El botón primario, los enlaces, el foco, la selección, el paso actual y el hilo del caso pasan al morado Iusia (tono `accent`); la tinta del riel, el pórtico, el veredicto y el acceso pasa a una noche violeta, y los neutros toman un dejo violeta. Para que el violeta no signifique dos cosas, **lo judicial pasa al azul de sello**, que se sigue separando del jade también para quien no distingue el verde. Todos los pares pasan AA (el primario, 6,99:1; los enlaces, 7,66:1; el judicial, 9,13:1).
- **Imágenes de fondo propias.** Un tribunal genérico grabado con líneas paralelas, como las viñetas de los billetes, generado por código (31 KB) y usado como máscara con grano de papel de valores. Va en el acceso y en el pórtico de Inicio; se imprime de abajo hacia arriba al llegar. No se usaron fotos de stock ni imágenes de terceros.
- **El mazo.** Golpea con cada resultado nuevo (haber, retiro, pensión, liquidación) y al ingresar; la cifra del veredicto aparece con el golpe. El sonido es un golpe de madera sintetizado con Web Audio (chasquido, seis modos de la madera, el peso de la base y una sala corta), sin archivos ni licencias; se apaga en Preferencias y nunca suena solo.
- **Inicio casi limpio.** Queda el pórtico con la fecha y la pregunta, dos acciones, seis atajos, los casos recientes y dos enlaces al pie. Salen el elenco, los mosaicos con descripción y los montos publicados (están en la carga).

## 4. Pantalla por pantalla

Prioridad: **alta** (molesta en cada uso), **media** (molesta seguido), **baja** (pulido).

### Acceso (`/ingresar`, `/crear-cuenta`, `/recuperar`)

- **Antes:** panel verde con roseta verde tenue.
- **Hecho:** panel noche con la roseta iridiscente a la izquierda y el formulario sin cambios.
- **Hecho en v5.3:** en móvil, la franja de tinta sobre el formulario lleva la banda del holograma.
- **Hecho en v5.5:** el palacio grabado llena el panel de borde a borde en escritorio y reemplaza a la banda en la franja del teléfono.
- **Se mantiene:** el lugar del elenco mientras carga es la reserva de su entrada; quitarlo correría el formulario (CLS).

### Inicio (`/inicio`)

- **Antes:** héroe verde, tarjeta de estado vacío aparte, cálculo rápido completo, cinco trámites en lista, dos accesos y la tabla completa de montos.
- **Hecho:**
  - El héroe absorbe el estado vacío o el caso en curso. Con caso, muestra el haber como valor facial y «Ver resultado».
  - Los trámites pasan a seis mosaicos de color, con el cálculo rápido como uno más: el formulario vive en `/calculo-rapido`.
  - «Montos publicados» muestra tres cifras (haber mínimo, haber máximo y movilidad) y la tabla con sus normas a un clic.
  - Inicio ya no carga el código del cálculo rápido, así que el paquete principal pesa menos.
- **Hecho en v5.3:** «Casos recientes» (tres filas), con sesión. Va al pie y no debajo del héroe: llega después de la sesión y, arriba, correría lo que ya se ve.
- **Propuesto:**
  - Baja. Un «¿Qué cambió en los datos de este mes?» junto a los montos, cuando haya una versión nueva.

### Cálculo rápido (`/calculo-rapido`)

- **Hecho:** hereda la paleta.
- **Hecho en v5.3:** el resultado aparece al costado del formulario desde 76rem, con un lugar que explica qué va a aparecer; la descripción ya no se repite dentro del formulario; «Desde» y «Hasta» de cada período quedan alineados.
- **Propuesto:**
  - Baja. Permitir un solo período de aportes por defecto, con «Agregar período» como enlace y no como botón grande.

### Casos guardados y portada (`/casos`, `/casos/:id`)

- **Hecho:** paleta nueva. Los estados conservan su color semántico.
- **Hecho en v5.3:**
  - Toda la fila abre el caso y «Archivar» pasa a un menú de fila (`⋯`). En móvil, tarjetas.
  - En la portada, las etapas van en una franja horizontal, como el hilo, con la siguiente destacada.

### Carga del caso (`/caso`)

- **Antes:** foto de archivo en un héroe de 220 px, tres tarjetas («Formulario activo», retiro y pensión), el formulario y, al costado, la ficha y la tabla completa de montos.
- **Hecho:**
  - Encabezado compacto con su denominación.
  - Una línea «¿Es otra prestación?» con dos accesos en píldora.
  - Montos en versión resumida.
  - «Cobra otras jubilaciones o pensiones» plegado; se abre solo si tiene valor o error.
  - «Importar CSV» en una fila con su ícono y el botón de archivo con estilo propio.
- **Hecho en v5.3:**
  - «Régimen» e «Hijos» plegados con su valor actual.
  - La Historia Laboral es la primera opción, destacada, con el caso vacío.
  - Con un régimen especial, sus datos van en un paso propio, «Régimen», entre «Datos del caso» y «Servicios». El paso 1 de un docente con título baja de 2059 px a la mitad.
  - El título de ejecución lleva el tono judicial (borde, `legend` e ícono `Scale`).
- **Propuesto:**
  - Media. La ficha en carga podría marcar en jade lo completo y en ámbar lo que falta para calcular.

### Haber inicial (`/haber-inicial`)

- **Antes:** veredicto verde, componentes, cobro del mes con fórmulas abiertas, requisitos en tarjetas y siete pasos de trazabilidad abiertos.
- **Hecho:**
  - Veredicto en la noche con el holograma.
  - El cobro del mes muestra nombre, estado e importe; «Cómo se calcula» guarda la vía de acceso, la fórmula y la norma.
  - La trazabilidad abre con los pasos cerrados (nombre y valor) y «Expandir fórmulas» los abre todos.
  - Al imprimir, todo sale abierto.
- **Hecho en v5.3:**
  - Una sola acción «Entregar» con menú (imprimir, Excel y expediente) a la derecha del título, también en retiro, pensión, movilidad y liquidación.
  - Los requisitos cumplidos van en una línea; los incumplidos, abiertos y con su salida.
  - Las anclas parecen pestañas y marcan el apartado a la vista. Se descartó mostrar una sección por vez: el abogado compara el veredicto con la trazabilidad, y en la impresión todo tiene que salir.

### Retiro por invalidez y pensión (`/retiro-invalidez`, `/pension`)

- **Hecho:** paleta, concurrencia plegada e importación compacta.
- **Hecho en v5.3:**
  - El retiro va en dos pasos: afiliado e ingreso base.
  - En la pensión, cada beneficiario es una tarjeta compacta que se expande al editar.
  - El hilo del caso nombra la etapa con la prestación y no muestra la carga ni la comparación.

### Moratoria (`/moratoria`)

- **Hecho:** paleta. La barra de meses toma los tonos de estado.
- **Hecho en v5.3:** primero los regímenes disponibles; los no disponibles, al final y plegados, con su motivo en una línea. Al imprimir salen abiertos.

### Movilidad (`/movilidad`)

- **Hecho:** paleta. El gráfico usa jade (legal) y azul de sello punteado (sentencia, desde la v5.4).
- **Hecho en v5.3:** los dos haberes finales van lado a lado antes del gráfico. La diferencia no se resta en el frontend: aparecerá cuando la API la informe.
- **Propuesto:**
  - Baja. Recordar el filtro de la tabla mensual durante la sesión.

### Liquidación de sentencias (`/liquidacion`)

- **Hecho:** paleta e importación compacta.
- **Hecho en v5.3:** tres pasos (sentencia, haberes percibidos y ajustes opcionales). Los tramos y los pagos reconocidos viven en el tercero, que se puede saltear.

### Entrega del expediente (`/entrega` y el panel)

- **Hecho:** la banda de la portada pasa a la banda iridiscente.
- **Hecho en v5.3:** foliado «Hoja n de m» abajo a la derecha de cada hoja.
- **Propuesto:** baja. La portada impresa podría llevar la roseta iridiscente completa como sello de agua.

### Cuenta (`/cuenta`)

- **Hecho:** es el lugar del selector de tema, que salió de la barra superior.
- **Hecho en v5.3:** pestañas «Perfil» (con la sesión y la baja), «Estudio» (con la suscripción) y «Preferencias».

### Marco (riel, barra superior, hilo del caso)

- **Hecho:**
  - Riel en noche con íconos en su denominación y la pantalla actual resaltada con su color.
  - Rótulos en minúscula inicial; sale el rótulo redundante «Inicio».
  - Marca y favicon en morado Iusia, planos (v5.1; la primera versión los hacía iridiscentes).
  - En la barra superior, con el servidor real solo queda el punto verde (el modo de demostración se sigue nombrando). El selector de tema pasa a la cuenta.
- **Hecho en v5.3:**
  - El botón para colapsar el riel sale de la lista: es una manija redonda sobre el borde del riel, a la altura de la marca.
  - Los íconos del riel quedan neutros; solo el de la pantalla actual lleva su denominación. Colapsado, un punto de color la marca debajo del ícono.
  - El holograma va del jade al violeta, sin rosa ni oro.
  - Todas las pantallas de trabajo comparten el encabezado (`PageHeader`): ícono del módulo, título, propósito y, si hace falta, acciones.
  - El hilo del caso tiene etapas propias en retiro y pensión; en tablet es una línea que lleva la etapa actual a la vista.
  - Los plegados abren y cierran con su altura, y el cambio de paso entra desde el costado.

## 5. Cómo se mantiene

- Los tokens viven en `frontend/src/index.css`: la paleta en `:root`, las denominaciones en `--hue-*` y el holograma en `--iridiscente` y `--iridiscente-lineal`.
- En Figma, «Primitivos» guarda los valores crudos y «Color · Claro» y «Color · Oscuro», los semánticos, cada uno con su `var(--…)` del código. El plan Starter de Figma admite un solo modo por colección; con un plan pago se pueden unir en una colección con dos modos.
- `DESIGN.md` (§5) describe la v5 y sus reglas; su §21 lleva la cuenta de lo hecho y lo pendiente.

## 6. Qué no se tocó

- Ningún cálculo, monto ni regla del dominio: el frontend sigue sin calcular.
- El elenco: solo cambiaron el saco de Inés (de verde bosque a jade) y los grises neutros, para que acompañe la paleta.
- La estructura de las tablas densas, la impresión y la exportación a Excel (salvo el color del encabezado de la planilla).
