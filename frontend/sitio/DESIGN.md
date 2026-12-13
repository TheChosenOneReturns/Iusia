# DESIGN del sitio público de Iusia · «La lámina viva»

> Lo pidió el humano el 2026-12-11.

## 1. Por qué un diseño aparte

La landing de hoy (la v4 de #271 y la portada del sitio que salió de #270) se ve como una pantalla más de la app:
- la misma noche violeta y el mismo lavanda;
- el palacio del acceso como héroe;
- los siete pasos de la traza a la vista, con su letra monoespaciada y las citas completas, por ejemplo «IF-2021-13792765-APN-DNCRSS#MT»;
- es larga: la v4 mide 7.070 px a 1440 y 11.182 px a 390.

Le falta lo que una presentación tiene que contar: cómo se trabaja con Iusia, qué se lleva al juzgado y con qué datos calcula. La v4 ya trae el movimiento que este diseño necesita, y por eso se parte de ella.

| | La app | El sitio |
| --- | --- | --- |
| Para qué | Mesa de trabajo: cargar, calcular, entregar | Presentación: entender qué es y querer probarla |
| Fondo | Noche violeta y porcelana fría | Marfil, con dos bandas de noche en toda la portada |
| Densidad | Todo el dato, con su traza abierta | Una idea por pantalla; el dato completo, a un clic |
| Ilustración | Viñetas chicas detrás de los encabezados | Láminas grandes que se dibujan solas |
| Números | Resultados reales del caso | Un caso ficticio, con los ejemplos dorados del contrato |

**Comparte con la app:**
- la marca: la columna en el sello violeta y el nombre IUSIA con IUS resaltado;
- las tipografías;
- el lenguaje de grabado de billete y sus herramientas (`frontend/scripts/grabados/base.mjs`);
- los ejemplos dorados (`contracts/ejemplos/`).

**No comparte:** la noche como fondo general, el palacio del acceso, las tarjetas de traza, el riel ni los componentes de pantalla de la app.

**Se queda de la v4:**
- la capa de movimiento (`MotionLanding.tsx`, `movimientoLanding.ts`): `BarraEmisionScroll`, `BotonMagnetico`, `TarjetaInclinada`, `RevelaBloque` y sus resortes;
- los ornamentos (`OrnamentosLanding.tsx`): `FileteDeSeccion`, `GrabadoTrazado`, `Esquineros` y `BandaEmision`;
- el generador `generar-landing.mjs` con sus seis grabados, repintados con los tokens de §3;
- el comparador de cuatro escenarios de «Oficial y judicial».

**Una sola landing en dos lugares:**
- Las piezas viven en `features/landing/` y no dependen del router ni de la sesión: los enlaces y lo que cambia con sesión llegan por props.
- La raíz de la app (`LandingPage.tsx`) les suma el encabezado con sesión («Abrir Iusia»).
- La portada del sitio las monta como islas de Astro.
- Lo que cambia este diseño se ve en los dos lugares. Si la raíz de la app deja de mostrar la landing cuando se publique el sitio, lo decide el humano aparte.

**Regla de importación:** las piezas de la landing solo importan de `frontend/src` la marca (`components/brand/*`), las utilidades (`lib/format.ts`, `lib/movimiento.ts`), `features/verificacion/codigo.ts`, `components/ui/CodigoQr.tsx`, el `Mazo` y los ejemplos. No importan pantallas, el router ni la sesión.

## 2. Tesis: «La lámina viva»

El sitio es una lámina grabada, impresa en marfil.
- Al bajar, sus grabados se dibujan línea por línea, con las mismas herramientas que dibujan las viñetas y el palacio de la app.
- La tinta se asienta sobre el papel.
- El color aparece como en un billete: tinta oscura para el texto, violeta para la marca, oro viejo en los grabados y un brillo holográfico en pocos lugares.

La sensación buscada es la de un documento de valor bien hecho: cordial, claro, con oficio. No es la de un panel de control.

## 3. Color

Prefijo `--s-`, definido en `frontend/sitio/src/estilos/` con `light-dark()`. Ningún hex suelto en los componentes.

| Token | Claro | Oscuro | Uso |
| --- | --- | --- | --- |
| `--s-papel` | `#FBF8F2` | `#14102A` | Fondo general |
| `--s-papel-hondo` | `#F3EDE1` | `#1D1839` | Secciones alternas, tarjetas hundidas |
| `--s-tinta` | `#1B1433` | `#EEE8FF` | Texto y trazo principal de los grabados |
| `--s-tinta-suave` | `#4D4566` | `#B9B0D9` | Texto secundario, pies |
| `--s-violeta` | `#6B2FD6` | `#A98BFF` | Marca, llamados, enlaces, foco |
| `--s-violeta-hondo` | `#4A1FA8` | `#C9B8FF` | Hover y presión de los llamados, acento de títulos |
| `--s-oro` | `#8A5A12` | `#E2B867` | Rótulos, numerales, rayos y laurel de los grabados |
| `--s-jade` | `#0F6E57` | `#5FCFAE` | Lo oficial (como en la app) |
| `--s-sello` | `#2F5BD3` | `#8FAAFF` | Lo judicial (como en la app) |
| `--s-lacre` | `#A8231C` | `#FF8A80` | Solo el lacre de la constancia |
| `--s-noche` | `#1E1442` | `#0E0A20` | Las dos bandas oscuras: «Oficial y judicial» y el cierre |
| `--s-noche-tinta` | `#EDE6FF` | `#EDE6FF` | Texto sobre la noche |
| `--s-noche-lila` | `#C9B8FF` | `#C9B8FF` | Acento sobre la noche |
| `--s-noche-oro` | `#E6C27A` | `#E6C27A` | Grabados sobre la noche |

**Contraste,** calculado con la fórmula de WCAG 2.2.

| Fondo | Tintas | Contraste |
| --- | --- | --- |
| Marfil (claro) | tinta | 16,6:1 |
| | tinta suave | 8,4:1 |
| | violeta | 6,6:1 |
| | violeta hondo | 9,7:1 |
| | oro | 5,6:1 |
| | jade | 5,9:1 |
| | sello | 5,6:1 |
| | lacre | 6,8:1 |
| Marfil hondo (claro) | todas | 5,1:1 o más |
| Noche | tinta de noche | 14,1:1 |
| | lila | 9,6:1 |
| | oro | 10,0:1 |
| Tema oscuro, sobre los dos papeles | todas | 6,3:1 o más |

Blanco sobre el violeta de los llamados da 7,0:1.

**Holograma:** `--s-aurora: linear-gradient(115deg, #6B2FD6, #B04BD8 35%, #E6C27A 70%, #4FB3A0)`. Va solo en tres lugares:
- el aro de guilloché del héroe;
- el brillo que cruza los llamados;
- el brillo de los billetes.

Nunca va detrás de texto.

**Proporción en pantalla:** 70 % marfil, 20 % tinta, 7 % violeta y 3 % entre oro, jade y sello. El violeta deja de ser el fondo y pasa a ser la firma.

## 4. Tipografía

Las mismas familias que la app, usadas para presentar:

| Rol | Familia | Tamaño |
| --- | --- | --- |
| `h1` | Newsreader Variable, peso 500, eje óptico alto | `clamp(2.75rem, 5vw + 1rem, 5.5rem)`, interlínea 1,02 |
| `h2` | Newsreader Variable | `clamp(2rem, 2.4vw + 1rem, 3.25rem)` |
| Lema | Newsreader cursiva | 1,375rem |
| Cuerpo | IBM Plex Sans 400 | 1,0625rem, interlínea 1,6, medida de 34rem como máximo |
| Rótulo de sección | Plex Sans 600 en versalitas | 0,8125rem, `letter-spacing: 0.14em`, en `--s-oro` |
| Cifras | Newsreader, con `font-variant-numeric: tabular-nums lining-nums` | — |
| Códigos, huellas y la fórmula de la ecuación | Plex Mono | — |

- La frase que pesa del `h1` va en cursiva y en violeta, como hoy «número por número».
- Las citas normativas largas (resoluciones con su IF) no aparecen en la portada: van en la traza plegada y en las páginas de función.

## 5. Espacio y retícula

- **Retícula:** 12 columnas, ancho máximo de 76rem y medianil de 1,5rem.
- **Secciones:** `padding-block: clamp(5rem, 10vw, 9rem)`. Cada sección tiene un rótulo, un `h2`, un párrafo y su pieza.
- **Escritorio:** texto en 5 columnas y pieza en 7, alternando el lado.
- **Teléfono:** una columna. La pieza va debajo del texto y nunca hay paneles fijos.
- **Meta de largo:** como mucho 7.500 px a 390 px (hoy 10.058) y 6.000 px a 1440 (hoy 6.634).
- **Bordes:** las tarjetas llevan un filete fino de `--s-tinta` al 12 % y radio de 14 px. Sin sombras grandes: una sola sombra corta, `0 1px 0 rgb(27 20 51 / 6%), 0 8px 24px -12px rgb(27 20 51 / 18%)`.

## 6. Vectores

**Generador:** se amplía `frontend/scripts/generar-landing.mjs` de la v4, que ya usa `Grabado`, `campo`, `enPoligono`, `laurel` y `rayos` de `scripts/grabados/base.mjs`.
- Escribe en `src/assets/grabados/landing/`: un `.svg` por pieza quieta y un `obra.ts` por pieza que se construye.
- Las piezas que se construyen usan las fases de obra, como el palacio: `g.fase(id, inicio, duracion, { luz })` y `g.saveObra(ruta, NOMBRE)`.
- Con la misma semilla sale el mismo dibujo en cada corrida.
- Los grabados de la app (`generar-grabados.mjs`, `generar-vinetas.mjs`) tienen que salir idénticos: no se tocan, salvo para mover a `base.mjs` algo que haga falta compartir.

**Los seis grabados de la v4 se quedan** y se repintan con §3:
- `balanza-pliego`: «La cifra se dicta»;
- `compas-escalas`: «Oficial y judicial»;
- `escudo-cifrado`: «Tu Historia Laboral no sale del navegador»;
- `pluma-expediente`: «Con los datos oficiales del mes»;
- `roseta-emision`: el aro del héroe y el cierre;
- `banda-emision`: la cinta de los cortes hacia y desde la noche.

**Las piezas:**

| Pieza | Dónde | Qué dibuja | Presupuesto |
| --- | --- | --- | --- |
| `columna-laurel` | Héroe | La columna de la marca, grande, entre dos ramas de laurel (`laurel`), sobre un sol de rayos (`rayos`) y con el aro de guilloché detrás (rutas de `roseta.svg`). Fases: guías → basa → fuste (las estrías de a una) → capitel → laurel (las hojas de a pares, de abajo hacia arriba) → rayos con luz → aro. Unos 3,2 s en total | Hasta 400 piezas; obra de 40 kB comprimida como máximo |
| `lamina-carga` | Recorrido, paso 1 | Un legajo abierto con la Historia Laboral (renglones de servicios) y la pluma | 180 piezas; 20 kB comprimida |
| `lamina-calculo` | Recorrido, paso 2 | La balanza con tres pesas: PBU, PC y PAP | 180 piezas; 20 kB |
| `lamina-sentencia` | Recorrido, paso 3 | Un reloj sobre dos curvas escalonadas, la legal y la judicial, y monedas | 180 piezas; 20 kB |
| `lamina-entrega` | Recorrido, paso 4, y «Lo que llevás al juzgado» | Tres hojas apiladas, el sello de lacre y el marco de un QR (los módulos del QR no se dibujan) | 180 piezas; 20 kB |
| `banda-normas` | Franja de microimpresión | Dos líneas de guilloché que encierran el texto | Máscara de 3 kB |

- **El filete y el marco de los billetes** son `FileteDeSeccion` y `Esquineros` de la v4.
- **Las viñetas de los módulos** (`src/assets/grabados/*.svg`) se reusan en los billetes.
- **El palacio sale de la landing:** es el acceso de la app.
- **Los trazos:** los grabados quietos se trazan con `GrabadoTrazado` de la v4. Las piezas con fases usan `ObraGrabada`, más abajo.

**Color de los grabados:** cada fase toma su tinta por clase.
- Trazo principal: `--s-tinta` al 70 %.
- Rayado: `--s-tinta` al 35 %.
- Laurel y rayos: `--s-oro`.
- Luz del cometa: `--s-violeta` con halo `--s-noche-lila`.
- Sobre la noche: `--s-noche-tinta` y `--s-noche-oro`.
- Con colores forzados, los grabados se ocultan (`forced-colors: active` → `display: none`), como en la app.

**Motor de la obra:** el componente `ObraGrabada` generaliza la técnica de `PalacioEnObra`:
- `stroke-dashoffset` sobre `pathLength="1"`;
- el rayado de a pasadas de hasta doce líneas;
- las piezas que esperan, con `visibility: hidden`;
- un cometa en la punta de cada contorno con luz;
- al terminar, las piezas se juntan en las rutas completas.

Se monta cuando la pieza se acerca a la vista (`client:visible` con `rootMargin`) y la obra se pide entonces, con `import()`.

## 7. La portada, sección por sección

Todos los montos salen de los ejemplos dorados del contrato. Nada se calcula en el sitio.

| # | Sección | Fondo | Contenido | Pieza y movimiento |
| --- | --- | --- | --- | --- |
| 0 | Encabezado | Marfil translúcido con `backdrop-filter: blur(12px)` al bajar | Marca, Funciones, Trazabilidad, Privacidad, Preguntas, Ingresar y Crear cuenta | `BarraEmisionScroll` de la v4, repintada del violeta al oro |
| 1 | Héroe | Marfil | Rótulo «Cálculo previsional argentino»; `h1` «Cálculo previsional que se defiende *número por número*»; lema «Haber inicial, movilidad y liquidación de sentencias, con la fórmula, la norma y la fuente de cada peso.»; «Crear cuenta» con la nota «30 días de prueba» y «Ver cómo funciona» | `columna-laurel` en obra a la derecha (escritorio) o debajo (teléfono). Al final, el paralaje en planos de la v4 y `roseta-emision` girando. Los llamados son `BotonMagnetico` |
| 1b | Tres garantías | Marfil | «Cada monto con su norma y su fuente» · «Constancia firmada que el juzgado puede comprobar» · «Tu Historia Laboral no sale de tu equipo» | Se asientan escalonadas al terminar la obra |
| 2 | «Cómo funciona» | Marfil hondo | Cuatro pasos (detalle abajo) | `sitio-recorrido`: panel fijo con la lámina del paso y el hilo |
| 3 | «La cifra se dicta» | Marfil | La lámina de la v4, en un panel claro y sin la noche. Arriba, la ecuación del ejemplo `haber-inicial`: PBU $ 203.182,22 + PC $ 300.000,00 + PAP $ 750.000,00 = haber inicial $ 1.253.182,22. Cada término es un billete chico con su norma en una línea (Ley 24.241 arts. 20, 24 y 30); al elegirlo, `balanza-pliego` se inclina hacia él, como en la v4. La lista de los siete pasos, la fórmula y las citas largas van plegadas en «Ver los 7 pasos» (`<details>`) | Los términos se estampan de a uno, golpea el mazo y el total se revela con su valor final. «Dictar otra vez» repite con sonido |
| 4 | «Qué calcula» | Marfil | Los 9 módulos en tres familias: «El primer haber» (haber inicial, retiro por invalidez, pensión, moratoria), «Reajuste y cobro» (movilidad, comparar escenarios, liquidación de sentencias) y «Herramientas» (calculadoras, índices oficiales). Cada billete lleva su viñeta, dos líneas y el enlace a `/funciones/<modulo>/` | `sitio-estampa` al entrar; `TarjetaInclinada` de la v4 con el brillo `--s-aurora` |
| 5 | «Oficial y judicial, lado a lado» | Noche | Las dos vistas de la v4: la liquidación del ejemplo `liquidacion-badaro` (diferencias $ 5.932,32, intereses $ 672,92 y total $ 6.605,24) y «Comparar 4 escenarios» (ejemplo `comparativo`). `compas-escalas` acompaña el título | Las curvas de la v4 (primero la legal, después la judicial), el cambio de vista con `layoutId` y los totales que se revelan |
| 6 | «Lo que llevás al juzgado» (nueva) | Marfil hondo | El expediente en A4 para imprimir o guardar en PDF, el Excel del cálculo y la constancia sellada de la v4, con su QR, su lacre y su cadena de huellas (ejemplo `constancia`). «Simular comprobación» de la v4 pasa a ser «Comprobar la firma de este ejemplo», que comprueba de verdad la firma Ed25519 en el navegador (`VerificarFirma` del sitio). La verificación pública no pide cuenta | `lamina-entrega`: las hojas se apilan y el lacre se posa. Después, el recorrido de la v4 (visor sobre el QR y pulso por la cadena), ahora atado al resultado real de `sitio-firma` |
| 7 | «Tu Historia Laboral no sale del navegador» | Marfil | El diagrama del PDF local, las cuatro promesas de hoy y `escudo-cifrado` | `sitio-pdf-local` y el paralaje del escudo de la v4 |
| 8 | «Con los datos oficiales del mes» (nueva) | Marfil hondo | Cada cálculo dice con qué datos se hizo: versión de datos, huella del manifiesto y la fuente de cada tabla (ANSES, INDEC, BCRA, SSS). Si hay API, la versión sale de `/v1/salud`; si no, de `version_datos` del ejemplo. Debajo, la franja de microimpresión con las normas que cita el motor, verificadas en `backend/` | `pluma-expediente` y el sello de la v4 (pulso jade, o ámbar si `/v1/salud` dice `degradado`). `sitio-microimpresion` |
| 9 | Preguntas frecuentes | Marfil | Las 5 primeras de `contenido/preguntas.ts`, con «Ver todas» | Plegados con altura animada |
| 10 | Cierre | Noche | «Empezá por el caso que tenés sobre el escritorio», los dos llamados y «30 días de prueba» | La gloria del cierre, repintada en oro sobre noche, con el medallón de la columna |
| 11 | Pie | Marfil hondo | Enlaces, «Verificar una constancia» y «Los ejemplos de este sitio son ficticios» | — |

**«Cómo funciona», paso por paso.** Lo que dice cada paso está verificado en el código de la app:
1. **Cargás el caso:** la Historia Laboral de Mi ANSES se lee en tu equipo, también la escaneada, y propone servicios, remuneraciones, nombre y fecha de cese. También se carga a mano o pegando desde Excel o Google Sheets. El borrador se guarda solo.
2. **Iusia calcula:** el haber inicial con PBU, PC y PAP, los regímenes especiales y diferenciales, las vías de acceso, el neto estimado y los reclamos posibles. Cada paso trae su fórmula, su norma y su fuente.
3. **Comparás y liquidás:** los escenarios del mismo caso en un cuadro (ISBIC, Badaro, Ley 27.426), la movilidad mes a mes con los tramos de la sentencia y la liquidación con diferencias, aguinaldo, prescripción, intereses a tasa pasiva, pagos a cuenta y aporte al INSSJP.
4. **Entregás:** el expediente para el juzgado, el Excel y una constancia sellada que cualquiera comprueba con el código o el QR.

**Qué sale respecto de la v4:**
- el palacio y los aros del héroe;
- la lista de siete pasos y el detalle del paso a la vista: quedan plegados en «Ver los 7 pasos»;
- la alternancia de bandas violetas: quedan dos;
- «Simular comprobación»: la firma se comprueba de verdad;
- la tira de tres hitos de «Qué calcula»: la reemplaza «Cómo funciona».

## 8. Movimiento

### Reglas

1. **Nada parte invisible.** Textos, datos y botones arrancan legibles (opacidad 0,4 o más, a lo sumo 8 px corridos) y se asientan. Desde cero aparecen solo los grabados, los filetes, los sellos y las líneas de los gráficos. Sin JavaScript o sin soporte, todo se ve en su cuadro final.
2. **Las cifras no se cuentan.** Un monto llega con su valor final y se revela con `clip-path`.
3. **Qué se anima:** solo `transform`, `translate`, `scale`, `rotate`, `opacity`, `clip-path`, `stroke-dashoffset`, `offset-distance`, colores y variables registradas con `@property`.
4. **Una animación costosa a la vez.** Mientras se dibuja una obra, el paralaje, la microimpresión y el aro esperan (`data-obra`).
5. **Los bucles se pausan** fuera de vista y con la pestaña oculta. Nunca hay más de dos en pantalla.
6. **El sonido** suena solo después de un gesto: el mazo de «Dictar otra vez».
7. **Movimiento reducido:** el cuadro final, quieto. Entre páginas, un fundido de 120 ms.
8. **Colores forzados:** sin grabados ni brillos, y las transiciones son instantáneas.
9. **Una sola librería, `motion/react`, como en la v4:**
   - va con `LazyMotion` (`domMax`, `strict`) y `MotionConfig reducedMotion="user"`;
   - solo entra en el código de la landing, nunca en el paquete principal de la app;
   - lo que se resuelve con CSS (entradas con `view()`, bucles, transiciones entre páginas) no pasa por `motion`.

### Tokens

Son los de la app (§15.2 del DESIGN.md de la app), más estos:
- `--ease-rodillo: cubic-bezier(0.45, 0.05, 0.25, 1)`;
- `--dur-rodillo: 1200ms`;
- `--dur-escena: 2400ms`;
- `--escalon: 40ms`, con 12 elementos como máximo.

### Piezas

**Transiciones entre páginas:** View Transitions entre documentos, con `@view-transition { navigation: auto; }`.
- `sitio-hoja`: la hoja vieja se corre un 3 % y se apaga, y la nueva entra desde el otro lado 60 ms después. El lado lo marcan los tipos `adelante` y `atras` (por la profundidad de la ruta) en `pagereveal`.
- `sitio-fijo`: el encabezado y la marca quedan quietos.
- `sitio-vineta-viaja`: la viñeta del billete tocado viaja hasta el encabezado de su página de función. El nombre se pone en `pageswap`, solo en ese billete. El título no lleva `view-transition-name`.

**Entradas al bajar.** Corren una vez, atadas a `animation-timeline: view()`. Donde no hay soporte, las dispara `data-impreso` con IntersectionObserver.
- `sitio-entinta`: el `h2` pasa de 0,4 a 1 mientras una banda de tinta lo barre.
- `filete-dibuja`: el filete se dibuja del centro hacia los extremos.
- `sitio-asienta`: las listas suben 8 px y se asientan, escalonadas.
- `sitio-estampa`: los billetes bajan de `scale(1.04) rotate(-1.2deg)` a su lugar y su viñeta destella.
- `sitio-imprime-filas`: las tablas de datos oficiales se imprimen fila por fila.

**Momentos de autor:**
- **`obra-heroe`:** `columna-laurel` se dibuja al cargar la página, una vez por sesión (`sessionStorage`); en las visitas siguientes aparece dibujada. El `h1` está desde el primer cuadro: es el LCP.
- **`sitio-recorrido`:**
  - en escritorio (64rem o más), un panel fijo con la lámina del paso y el hilo;
  - el paso que cruza la franja central (IntersectionObserver con `rootMargin: -45% 0px -45% 0px`) pone `data-paso`;
  - su lámina se dibuja en 1,6 s y la anterior se apaga;
  - el tramo del hilo hasta el paso se dibuja;
  - en el teléfono, cada paso lleva su lámina arriba, quieta hasta entrar en vista.
- **`sitio-ecuacion`:** los términos se estampan de a uno, con `--escalon` × 4. Entra el signo «=», golpea el mazo (impacto a los 420 ms, como en la app) y el total se revela.
- **`landing-curvas`:** el gráfico de «Oficial y judicial».
- **`sitio-entrega`:** las tres hojas se apilan con `translate` y `rotate`, escalonadas a 120 ms, y el lacre se posa (`landing-lacre`).
- **`sitio-firma`:**
  - una línea barre el QR mientras corre `firmaEnElNavegador`;
  - el sello «Firma válida» aparece solo cuando la promesa responde que la firma vale;
  - si el navegador no sabe Ed25519, lo dice, sin sello;
  - el resultado se anuncia con `aria-live`.
- **`sitio-pdf-local`:**
  - la hoja aparece en «Tu navegador»;
  - tres líneas de lectura la recorren;
  - salen las fichas «Servicios» y «Remuneraciones»;
  - solo las fichas cruzan la frontera (`offset-distance`);
  - en el servidor se cierran con el candado «AES-256-GCM».
- **`sitio-microimpresion`:** dos copias de la lista de normas se desplazan de 0 a −50 % en 80 s, lineal. Se detiene al pasar el puntero. La segunda copia lleva `aria-hidden`.

**Microinteracciones:**
- `sitio-billete-holo`: es `TarjetaInclinada` de la v4, solo con `(hover: hover) and (pointer: fine)`. El billete se inclina hasta ±6° hacia el puntero y el brillo `--s-aurora` lo sigue con `--mx`/`--my`.
- `sitio-boton-sella`: es `BotonMagnetico` de la v4 en los llamados principales. Un brillo diagonal lo cruza una vez al pasar el puntero, y al presionarlo, `scale(0.98)`.
- `sitio-enlace-filete`: el subrayado se dibuja de izquierda a derecha con el puntero o con `:focus-visible`.
- `sitio-paralaje`: con la obra del héroe terminada, las capas siguen al puntero: rayos 4 px, laurel 8 px y columna 12 px.

**Bucles ambientales:**
- el aro del héroe, a 120 s por vuelta;
- la franja de normas;
- los rayos de la gloria del cierre, que respiran en opacidad (0,7 a 1, 6 s).

## 9. Accesibilidad

- Contraste AA en todo (§3) y foco visible: anillo de 2 px en `--s-violeta`, con 3 px de separación.
- Un solo `h1` por página, landmarks y migas de pan en las páginas interiores.
- Los grabados llevan `aria-hidden`. El diagrama del PDF tiene texto real y su descripción.
- Los plegados son `<details>` y se imprimen abiertos.
- **Colores forzados:** con la portada en papel ya no hay bandas oscuras que queden claras sobre blanco. El test «con colores forzados, el texto y el gráfico de la portada toman los colores del sistema» (`tests/sitio/sitio.spec.ts`) lo controla.

## 10. Rendimiento

En el teléfono, con la CPU cuatro veces más lenta y 4G lenta:
- **LCP** de 2,5 s como máximo (hoy 1,5 s en `humano/sitio-publico`);
- **CLS** menor a 0,1;
- **INP** menor a 200 ms.

Además:
- los cuadros por segundo no bajan respecto de la portada de #270, durante la obra del héroe, al bajar por el recorrido y al pasar el puntero por los billetes;
- ningún long animation frame de más de 50 ms causado por una animación, salvo el montaje de la primera obra;
- el paquete principal de la app no cambia;
- el JavaScript de la landing (piezas, `motion` y ejemplos) no pasa los 96 kB comprimidos del chunk de la v4, y en el sitio se reparte en islas que cargan al acercarse a la vista;
- los datos de cada obra se piden con `import()` cuando su pieza se acerca a la vista.

## 11. Cómo se verifica

- **Chrome de escritorio** (Playwright con `channel: 'chrome'`), a 1440 y 1920 px, en claro y oscuro.
- **Chrome en el teléfono:** emulación de Pixel 7 (412 × 915, táctil y user agent móvil) y de 360 × 800, en claro y oscuro.
- **Las cuatro variantes:** movimiento reducido, colores forzados, sin JavaScript y con la CPU cuatro veces más lenta.
- **Cuadros por segundo:** con `Page.bringToFront` y `Emulation.setFocusEmulationEnabled` por CDP. Si no, la pestaña en segundo plano va a un cuadro por segundo.
- **Interacción:** el recorrido avanza al bajar; «Dictar otra vez» suena después del clic; la firma se comprueba; el billete se inclina; las transiciones van de la portada a una función y vuelven.
- **Pruebas:** e2e del sitio y de la landing de la app (`landing.spec.ts` de la v4), `sitio:revisar` en todas las páginas indexables, y tipos, lint y tests unitarios.
- **Los dos lugares:** la landing se ve igual en la raíz de la app y en la portada del sitio. Con sesión, la raíz muestra «Abrir Iusia».

## 12. Lo que el sitio no hace

- Ni testimonios, ni precios, ni cifras de clientes, ni nombres de competidores.
- Ningún monto que no salga de un ejemplo dorado o de la API.
- No menciona el ingreso con Google hasta que esté configurado en producción. La app lo sabe por `listarMetodosIngreso`; el sitio no.
- Sobre la actualización de los datos, dice solo lo que pasa. El job `datos` de #269 (ya en `main`) baja cada día hábil el IPC, el RIPTE y la tasa pasiva, y abre un PR que alguien revisa y mergea. Los montos, el bono y el índice de remuneraciones se cargan a mano. Hasta que el job corra en producción, el sitio no menciona la frecuencia: dice que cada cálculo informa con qué datos se hizo.
- Términos y política de privacidad esperan los textos del humano, y las guías, su revisión.

## 13. Ajustes al implementar

Lo que no cerró contra el código o las mediciones, y cómo quedó (2026-12-12).

### Lugar de las cosas

- Los tokens `--s-*` viven en `features/landing/tokens.css` y no en el sitio: las piezas son las mismas en la raíz de la app y en la portada, y las dos los necesitan.
- Las preguntas de la portada salen de `features/landing/preguntasFrecuentes.ts`, que también usa `/preguntas-frecuentes/`. «Ver todas las preguntas» abre las demás ahí mismo, sin cambiar de página.
- Cada obra tiene su SVG estático en un `<noscript>`: sin JavaScript se ve el dibujo terminado.

### Tipografía y espacio

- Newsreader va sin el eje óptico (`opsz`): ese archivo pesa 132 kB. La cursiva usa `wght-italic`.
- `--s-seccion` es `clamp(3.5rem, 5.5vw, 5rem)` y no `clamp(5rem, 10vw, 9rem)`. Con el valor del documento, la portada medía 11.178 px a 1440.
- En el recorrido, cada paso ocupa 40svh y no casi una ventana, y el hilo mide `min(50svh, 20rem)`.

### Piezas

- **La ecuación:** el total va en su propio renglón. A su lado, el sello y el mazo chocaban con el monto. Elegir un término muestra su paso abajo (nombre, fórmula y norma), también con el pliego cerrado; antes no pasaba nada a la vista.
- **La firma:** el lacre va punteado hasta que la firma se comprueba. Recién ahí se llena.
- **La entrega** se dibuja como una obra (`lamina-entrega`) y no como tres hojas apiladas. Debajo de 64rem no aparece, porque quedaba lejos de su texto.
- **El PDF que no sale:** la columna del medio mide 7rem. «Servicios» y «Remuneraciones» viajan por un `offset-path` hasta el servidor; el candado se cierra después.
- **Datos al día:** sin `PUBLIC_URL_API`, la franja aparece igual, con las versiones de la constancia de ejemplo, y lo dice. Antes no aparecía.
- **Billetes:** el brillo se mueve con `translate`, que va en el compositor. Con las variables `--mx` y `--my` se repintaba cada billete en cada movimiento del puntero.

### En el teléfono

- La lámina de cada paso del recorrido va chica (6,5rem), al lado del número y el título.
- En la portada, los billetes van en dos columnas y la línea de cada uno queda solo para el lector de pantalla. `/funciones/` la muestra.
- La balanza de la cifra (debajo de 48rem), la pluma de los datos (debajo de 40rem) y la lámina de la entrega (debajo de 64rem) no aparecen: quedaban lejos de lo que acompañan.

### Lo que no se alcanzó

- **El largo:** 9.564 px a 1440, 9.912 a 1920, 12.871 a 412 y 13.539 a 360. La meta era 6.000 a 1440 y 7.500 a 390, y la v4 medía 6.634 y 10.058. El rediseño suma a la v4 el recorrido y las preguntas, que en el teléfono ocupan 1.310 y 603 px; en escritorio pesan más las láminas al lado del texto.
- **El JavaScript de la landing:** 101,7 kB comprimidos, contra 96 de la v4. La columna y cada lámina van en chunks aparte (16,1 kB y de 2,1 a 2,7 kB) que se piden al acercarse a la vista; lo que suma es la lógica de las piezas nuevas. En el sitio, la isla de la landing pesa 107 kB y el cliente de React, 65,6 kB.

### Mediciones

Cuadros por segundo en escritorio a 1440, con CPU normal y cuatro veces más lenta. La PC estaba cargada por otras sesiones y los números se mueven entre corridas.

| Momento | #270 | Sitio | Raíz de la app |
| --- | --- | --- | --- |
| Obra del héroe | 16 a 31 · 1 | 59 · 14 a 20 | 48 a 51 · 1 |
| Página quieta | 2 · 10 y 11 | 60 · 41 a 50 | 60 · 15 a 17 |
| Bajar por el recorrido | — | 52 y 53 · 31 a 33 | 58 · 19 a 22 |
| Bajar por la página | 26 a 57 · 7 a 11 | 37 y 38 · 30 a 32 | 48 · 27 |
| Puntero por los billetes | 55 a 59 · 8 y 9 | 30 a 60 · 14 a 16 | 30 a 60 · 17 a 21 |

En el teléfono (Pixel 7, CPU cuatro veces más lenta y 4G lenta):

- **Sitio:** LCP de 1,36 a 1,46 s en cuatro cargas en frío; es el `h1`. Una quinta, con la PC más cargada, dio 2,78 s. CLS de 0,042. INP de «Dictar otra vez» de 128 a 136 ms.
- **Raíz de la app:** LCP de 4,24 a 4,34 s, como en `humano/sitio-publico` (4,4 s): es una SPA y el `h1` espera al chunk de la landing. CLS de 0,03. INP de «Dictar otra vez» de 96 a 784 ms; el primer toque es el lento.
- **Escritorio:** LCP de 0,30 a 0,38 s en el sitio y de 0,84 a 0,92 s en la app. CLS de 0,046 a 0,06.

El paquete principal de la app no cambia: 429,75 kB (134,82 kB comprimidos).
