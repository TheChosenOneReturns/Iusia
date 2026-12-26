# DESIGN.md · Sistema de diseño de Iusia (v5 «Valores»)

> **Fuente de verdad visual, de contenido y de experiencia de `frontend/`.** La leen Antigravity, Claude y cualquier persona o herramienta antes de tocar una pantalla.
>
> - **Producto** (usuarios, propósito, modelo): [`PRODUCT.md`](../../../PRODUCT.md).
> - **Cómo se usa cada pantalla:** [`docs/experiencia/guia-de-usuario.md`](../../../docs/experiencia/guia-de-usuario.md).
> - **Diagnóstico y mejoras pendientes:** [`docs/experiencia/analisis-ux-v5.md`](../../../docs/experiencia/analisis-ux-v5.md).
> - **Figma:** [Iusia v5 · Valores](https://www.figma.com/design/aE2qJCr2JWw5bRPPLHD3C1), con variables, assets y capturas de la app.
>
> Las cifras de este documento (colores, duraciones, tamaños) son **tokens**: viven como variables CSS en `frontend/src/styles/tema.css` y como variables de Figma. No se escriben a mano en los componentes. Los estilos de una pantalla van en su hoja de `frontend/src/styles/`: `frontend/src/index.css` explica cómo se ordenan. Las versiones anteriores (v2 «Editorial Forense», v3 y v4 «Del cálculo al expediente») quedan en el historial de git. La v5 conserva el recorrido de la v4 y cambia la identidad, el color y la densidad; la v5.3 (diciembre 2026) calma el riel, lleva el holograma al violeta, sube la letra mínima a 13 px y pasa los formularios largos a pasos; la v5.4 da sentido a la marca (la «I» de *ius* como columna), suma el mazo con su sonido y los grabados de fondo, vuelve violeta la acción primaria y deja Inicio casi limpio. Está al día con `main` hasta T-56 (regímenes especiales con cargos, simultaneidad y título de ejecución).

---

## 0. Cómo usar este documento

| Si vas a… | Leé |
| --- | --- |
| Empezar cualquier tarea | §1, §2 y la pantalla que toques en §11 |
| Escribir un texto, un error o un botón | §4 completo |
| Elegir un color | §5 (y §5.9 antes de usar un tono de módulo) |
| Diseñar o cambiar una pantalla | §2, §9, §10 y su ficha en §11 |
| Tocar una tabla | §13 completo: es la pieza central |
| Tocar un formulario | §12.2 y la ficha de la pantalla |
| Agregar una animación | §15: cada animación está en el catálogo o justifica qué explica |
| Tocar la impresión, el PDF o el Excel | §16 |
| Manejar datos del afiliado | §17 |
| Trabajar en móvil | §14 y §13.6 |
| Usar la marca | §3.2 |

---

## 1. El producto y su mundo

### 1.1 Qué es Iusia

Iusia es una herramienta profesional de **derecho previsional argentino**. Calcula las prestaciones del Sistema Integrado Previsional Argentino y deja la prueba de cada número: su fórmula, su norma y su fuente oficial.

- **Haber inicial** de la jubilación ordinaria y de la prestación por edad avanzada (PBU, PC y PAP).
  - **Regímenes especiales:** docente, docente universitario, investigador, Magistratura y Ministerio Público, Servicio Exterior.
  - **Regímenes diferenciales:** tareas penosas, construcción, rural, discapacidad y ceguera, con su catálogo de actividades.
- **Retiro por invalidez** y **pensión por fallecimiento**.
- **Movilidad** desde 1995, con la ley de cada período o con los tramos que ordena una sentencia.
- **Liquidación de sentencias de reajuste**: diferencias, aguinaldo, prescripción e intereses.
- **Moratoria** para completar años de servicio.
- **Bono previsional** y **suplemento del 82 % del SMVM**.

El trabajo ocurre entre tres lugares:

- el **estudio** del profesional;
- la **ANSES**, donde se tramita y se reclama;
- el **fuero de la seguridad social**, donde se litiga el reajuste y se liquida la sentencia.

Iusia acompaña el caso en los tres: desde la primera simulación frente al cliente hasta la liquidación que un perito presenta en el juzgado.

### 1.2 Quién lo usa

| Usuario | Qué hace con Iusia | Qué necesita del diseño |
| --- | --- | --- |
| **Abogado previsionalista** (usuario principal; trabaja solo o en un estudio chico) | Atiende al cliente, calcula el haber, compara el criterio oficial con el judicial, decide si conviene reclamar, liquida la sentencia | Rapidez en la consulta, una cifra clara para explicarle al cliente y respaldo para el escrito |
| **Gestor previsional** | Arma el expediente administrativo ante ANSES, revisa la Historia Laboral, propone moratorias | Carga rápida desde documentos, ver qué falta y qué se puede regularizar |
| **Perito contable** | Liquida sentencias para un juzgado, audita cientos de meses, presenta la pericia | Cada paso documentado, tablas largas legibles, un PDF que se lea completo sin la pantalla |
| **Estudio con varios profesionales** | Comparte casos, asigna responsables, retoma casos de otros | Saber de quién es cada caso, en qué etapa está y si los datos oficiales cambiaron |

| Situación | Dispositivo | Qué hace |
| --- | --- | --- |
| En el estudio, armando un caso | Escritorio (1280 px o más), mouse y teclado | Carga servicios y remuneraciones desde el PDF de la Historia Laboral, pegando filas de una planilla o a mano; calcula, compara y entrega |
| Auditando una liquidación o una pericia | Escritorio ancho o dos monitores | Recorre 100 o más meses, filtra, lee fórmulas y normas, imprime en A4 |
| Con el cliente, en una reunión | Laptop o tablet, a veces compartiendo pantalla | Muestra el veredicto y la comparación; no quiere exponer datos de otros casos |
| En tribunales, en ANSES o en viaje | Móvil (390 px) | Consulta un caso, revisa un mes o un monto vigente, carga un caso en modo simulación |
| Retomando un caso otro día | Escritorio o móvil | Abre el caso, ve si los datos oficiales cambiaron, recalcula y sigue desde la última etapa |

### 1.3 Qué está en juego

Iusia se usa para un trabajo con consecuencias. Un monto mal calculado, una norma mal citada o un mes prescripto que se cuela le cuestan al profesional un reclamo, una sentencia, honorarios o su credibilidad ante el juzgado. Por eso el diseño cumple cuatro reglas:

- **Muestra el respaldo antes que el adorno.** Cada cifra lleva su fórmula, su norma y su fuente, y la versión de datos con que se calculó.
- **Nunca decide en silencio.** No recalcula un caso desactualizado, no completa datos que el profesional no cargó y no elige un criterio por él.
- **Distingue sin ambigüedad lo oficial de lo judicial**, porque ese es el núcleo del litigio previsional.
- **Produce documentos presentables.** Lo que se imprime tiene que poder agregarse a un expediente.

### 1.4 El vocabulario del dominio

Estos términos se usan tal cual, sin traducir ni simplificar. El profesional los conoce; reemplazarlos por palabras «más fáciles» le resta precisión y confianza.

| Término | Qué es |
| --- | --- |
| **Haber** | Lo que cobra el beneficiario por mes. El «haber inicial» es el del alta |
| **PBU, PC y PAP** | Prestación Básica Universal, Prestación Compensatoria y Prestación Adicional por Permanencia: los tres componentes del haber de la Ley 24.241 |
| **Alta, cese** | El mes en que empieza a cobrar (`AAAA-MM`) y la fecha en que dejó de trabajar |
| **Movilidad** | El ajuste periódico del haber, con la fórmula que fija cada ley o sentencia |
| **Tope** | El haber mínimo y el máximo del mes; también la base imponible máxima de las remuneraciones |
| **Criterio oficial / judicial** | Actualizar las remuneraciones con los coeficientes de ANSES o con el ISBIC que ordenan los fallos |
| **ISBIC** | Índice de Salarios Básicos de la Industria y la Construcción |
| **Sentencia de reajuste, tramos** | El fallo que ordena recalcular el haber; cada tramo es un período con su fórmula de movilidad |
| **Sentencia firme, título de ejecución** | La sentencia que ya no se puede recurrir y fija el haber; Iusia aplica solo lo que esa sentencia excluye de la ley |
| **Autos, considerando, punto resolutivo** | La carátula y el número del expediente; las partes de la sentencia donde se fundamenta y se dispone |
| **Badaro, Elliff, Blanco, Galleta, Rapisarda** | Fallos que la herramienta contempla, por su nombre de carátula y entre comillas latinas («Badaro») |
| **Régimen especial** | Docente, universitario, investigador, magistratura, servicio exterior: el haber sale de un porcentaje de la remuneración del cargo |
| **Cargo al cese, mejor cargo, simultaneidad** | Los cargos que dan la base del régimen especial; en el universitario, los cargos que se ejercen a la vez |
| **Deducción del art. 9 ap. 2** | La escala de la Ley 24.463 que reduce los haberes altos de algunos regímenes especiales |
| **Régimen diferencial, actividad** | Las tareas con requisitos de edad y servicios propios; cada actividad del catálogo trae sus reglas, con norma y fuente |
| **Requisitos del art. 19** | Los requisitos del régimen general (Ley 24.241 art. 19) que se aplican cuando no se cumplen los del régimen diferencial |
| **Liquidación** | El cálculo de lo que ANSES debe pagar por una sentencia: diferencias, aguinaldo e intereses |
| **Prescripción bienal** | Los meses anteriores a dos años del reclamo administrativo no se cobran |
| **Tasa pasiva** | La tasa del BCRA con que se calculan los intereses |
| **Moratoria** | El régimen que permite regularizar meses sin aportes (Leyes 24.476 y 27.705) |
| **SAC, SMVM** | Sueldo anual complementario (aguinaldo) y salario mínimo, vital y móvil |
| **Expediente, carátula** | El legajo del caso y su nombre («Pérez, Juan c/ ANSES s/ reajustes varios») |
| **Versión de datos** | El último período de las tablas oficiales cargadas (`version_datos`) |

### 1.5 Invariantes del dominio (no se negocian)

1. **El frontend no calcula montos.** Todo importe, total, porcentaje y coeficiente viene de la API (`contracts/openapi.yaml`). El frontend formatea, filtra la vista, ordena la presentación, compara textos (por ejemplo, `version_datos`) y marca antes de enviar las reglas de forma que el contrato rechazaría con 422 (§12.2). Nunca opera con cifras.
2. **Nunca se muestran cifras inventadas**, ni durante una animación: nada de contadores que suben de 0 al valor ni de dígitos que giran.
3. **Precisión completa:** los montos no se abrevian (`$ 1,2 M` está prohibido), siempre con dos decimales y formato `es-AR` (`$ 1.253.182,22`).
4. **Toda fórmula cita su norma y su fuente oficial**, como las devuelve el motor.
5. **Datos ficticios** en ejemplos, capturas, pruebas y diseños. Nunca datos de una persona real.
6. **Cero emojis** en la interfaz y en los documentos.
7. **Nada del caso en el almacenamiento del navegador** (§17).

---

## 2. Principios de diseño

1. **Cada número se puede defender.** Si un monto no tiene fórmula, norma y fuente a un clic, no está terminado. La trazabilidad no es un extra: es el producto.
2. **El expediente es el hilo.** Se carga una vez y acompaña cada cálculo. Siempre se ve de qué caso es la pantalla, qué está hecho y qué sigue.
3. **Oficial y judicial se distinguen sin leer.** Jade es oficial y legal; azul de sello es judicial. El violeta es de Iusia: la marca, la acción y la navegación. Vale en los dos temas, en pantalla y en el PDF, donde además se distinguen por patrón.
4. **Sobriedad que da confianza.** Iusia se parece a un documento de valor, no a una app de consumo: un solo momento de lujo por pantalla, colores planos en la marca y en los datos, nada que distraiga de la cifra.
5. **Por partes, sin esconder.** Lo primero que se ve es lo que se decide; el respaldo está a un clic, nunca a una pantalla. Lo que no está abierto ya muestra algo de lo que tiene, y se imprime entero (§10.2 y §21.1bu).
6. **Volver nunca borra.** El borrador sobrevive a la navegación, a un error del motor, a una sesión vencida y a un cambio de modalidad. Un cálculo que encuentra la sesión vencida pide la contraseña y termina solo (T-227).
7. **Rápido cuando hace falta.** La carga en modo simulación, con el promedio ya actualizado, da un haber frente al cliente en un minuto.
8. **El color orienta o significa, nunca las dos cosas.** Los tonos de módulo ubican; los semánticos informan (§5.9).
9. **Lo conocido gana.** Es una herramienta de trabajo (modo *Operate*): tablas, formularios y navegación se comportan como el profesional espera.

---

## 3. Identidad: el sello y el papel de valores

### 3.1 La idea

El mundo de Iusia son los **documentos que prueban un valor**: resoluciones, sentencias, liquidaciones, billetes. De ese mundo salen las tres piezas de la identidad:

- **El sello violeta y la columna.** En los juzgados y las escribanías, el sello que certifica un documento se imprime en tinta violeta. La marca de Iusia es ese sello, y adentro va la **«I» de *ius*** —«el derecho» en latín— dibujada como una columna: el pilar del derecho. Es la firma del producto.
- **El papel y la tinta.** Porcelana con un dejo lavanda como papel de algodón, y **noche violeta** (`#170F36`), la tinta profunda de los documentos de seguridad, para el riel, el pórtico, el veredicto y el acceso.
- **El grabado.** Las viñetas de los billetes: un tribunal genérico hecho solo con líneas paralelas, de fondo en el acceso y en el pórtico de Inicio (§3.3).
- **El mazo.** La sentencia: golpea, y suena, cuando llega un resultado (§15.6).
- **El guilloché.** Los trazos entrelazados de los billetes y los títulos, generados por código. Sobre la noche toman el espectro de las tintas de seguridad: es el **holograma**, el único momento de lujo (§3.3).

### 3.2 La marca

**Construcción:**

- **El sello:** un cuadrado redondeado (radio de 16 sobre 64) en morado Iusia `#6B2FD6`, con un filete interior blanco al 24 %.
- **La columna** (`Marca.tsx`, en blanco): ábaco, equino, fuste con tres estrías (en el morado del sello), basa y plinto. Leída como letra es una «I» con serifas; leída como figura, una columna dórica. Se dibuja en una grilla de 64 y no depende de ninguna fuente.
- **El nombre:** «IUSIA» en mayúsculas romanas de Newsreader, con `letter-spacing: 0.07em` (`components/brand/NombreIusia.tsx`). **IUS va resaltado**, porque *ius* es el derecho: en 620, blanco con un degradé lila. IA va en 360, en `--text-on-ink-label`. Va siempre sobre tinta, y el lector de pantalla lee «Iusia» de corrido.
  - Un destello tornasolado cruza IUS al pasar el puntero por la marca.
  - En el acceso suma un resplandor y un filete grabado bajo IUS. Desde el 2026-12-08 el acceso no lleva la etimología («*Ius*: el derecho, en latín»): el nombre basta (pedido del humano). Desde el 2026-12-26 tampoco lleva el lema. `MarcaConNombre` la conserva como opción.

| Uso | Forma | Color |
| --- | --- | --- |
| Riel (escritorio) | Sello de 38 px y nombre (1,5rem) | Sello morado, columna blanca, IUS en blanco y lila, IA en `--text-on-ink-label` |
| Barra superior (móvil) | Sello de 32 px | Igual |
| Acceso | Sello de 92 px y nombre | Se levanta pieza por pieza al llegar (momento E). Al ingresar, viaja al sello del riel |
| Favicon | La ficha | Morado y blanco (`frontend/public/favicon.svg`) |
| Portada del PDF | La ficha y el nombre | Morado y blanco sobre papel. En blanco y negro se lee como un gris oscuro |
| Figma | Componente «Marca» | Variables `marca/fondo`, `marca/sobre-marca` y `marca/lila` |

**Reglas:**

- **Un solo color.** La marca nunca lleva el espectro iridiscente, degradés ni sombras de color. El morado es plano. La única luz es un brillo blanco que la cruza al pasar el mouse por el enlace que la contiene, y al final de su animación.
- **Área de resguardo:** un cuarto del lado de la ficha alrededor. Nada se apoya en ella.
- **Tamaño mínimo:** 16 px en el favicon y 24 px en pantalla.
- **Contraste:** columna blanca sobre morado, 6,99:1. Sobre el riel nocturno, el filete interior y una sombra de 2 px separan el sello.
- **No se deforma, no se rota y no se recolorea** por módulo ni por tema.
- **La marca, la acción y la navegación son violeta; lo judicial no** (v5.4). Lo judicial pasó al azul de sello para que el violeta no signifique dos cosas.
- **Assets:** `docs/experiencia/assets/marca.svg` (ficha) y `marca-horizontal.svg` (ficha y nombre).

### 3.3 El holograma

El guilloché vive en `frontend/src/assets/guilloche/` (`roseta`, `banda` y `campo`, generados por `frontend/scripts/generar-guilloche.mjs`) y se usa como **máscara**.

- Sobre la noche, la máscara se pinta con `--iridiscente`, un gradiente cónico: jade `#3FD6A8` → cian `#5FB4FF` → violeta `#8B6CF5` → lila `#C9B5FF` → pervinca `#6D7DFF` (`--spectrum-jade`, `-cyan`, `-violet`, `-lila` y `-pervinca`).
- El espectro va del jade al violeta, sin rosa ni oro: así el holograma habla el idioma de la marca y no compite con las denominaciones (v5.3).
- La banda se pinta con `--iridiscente-lineal`.
- Detrás, dos halos radiales muy suaves (violeta y jade) dan profundidad.

| Dónde | Pieza | Opacidad |
| --- | --- | --- |
| Pórtico de Inicio | El tribunal grabado, no el holograma (§3.3.1) | 0,46 |
| Veredicto (haber, retiro, pensión) | Roseta abajo a la derecha | 0,42 |
| Acceso | Roseta grande detrás de la marca, muy tenue | 0,07 |
| Portada del expediente | Banda | 0,55 |
| Estados vacíos | Campo, en el tono del módulo | 0,08 |
| Móvil (< 48rem) | Roseta más chica, en la esquina | 0,22 en el veredicto |

**Reglas:**

- Nunca detrás de una tabla, un formulario o un texto largo.
- Nunca en tarjetas, botones ni datos.
- Con colores forzados se oculta; al imprimir, la banda sale estática.
- Solo con movimiento permitido, la banda deriva (60 s por ciclo) y la roseta gira (240 s por vuelta), muy lento. Las dos se pausan fuera de pantalla.

### 3.3.1 Los grabados

`frontend/scripts/generar-grabados.mjs` dibuja `src/assets/grabados/tribunal.svg`: la fachada de un tribunal genérico —frontón con el sello de guilloché en el tímpano, ocho columnas estriadas, la puerta en el intercolumnio central, escalinata y un cielo de líneas—, hecha solo con líneas paralelas como las viñetas de los billetes. No reproduce ningún edificio real.

- Se usa como **máscara** pintada con `--grabado-tinta` (lila a pervinca): donde hay más líneas, la tinta brilla más.
- Va sobre la noche con **grano** de papel de valores (`--grano`, ruido fractal blanco al 16 %).
- **Dónde:** el pórtico de Inicio (a la derecha, al 46 %, con un velo de tinta a la izquierda para leer). En móvil, debajo de los botones.

Desde la v5.5 hay más viñetas, del mismo generador y con las mismas reglas:

| Grabado | Qué es | Dónde |
| --- | --- | --- |
| `palacio.svg` | El templo con dos alas de ventanas en arco, una fila de faroles, el cielo rayado y una explanada con enlosado en perspectiva (2400 × 900). El eje del templo está en 640, a la izquierda: a la derecha quedan el ala larga y el cielo, detrás del mazo y de la tarjeta. En el acceso se construye por fases (§11.1) | El acceso: **llena la pantalla**. Su escala es `--u` y su eje, `--eje` (§21.1bv) |
| `columna.svg` | Una columna sola sobre su pedestal, la «I» de *ius* | El pie del riel |
| `balanza.svg` | La balanza nivelada con un sol de rayos detrás y laureles | La tarjeta del menú de la cuenta |
| `biblioteca.svg` | Tres estantes de códigos, con el fondo del mueble rayado | La portada de Cuenta, repetida a lo ancho y más intensa a la derecha |
- **Movimiento:** se imprime de abajo hacia arriba (1,6 s, `clip-path`), como una plancha que pasa por el rodillo; en Inicio, una vez por sesión.
- Nunca detrás de datos, tablas ni formularios. No se imprime y se oculta con colores forzados.

### 3.3.2 Las viñetas de cada pantalla

Desde la v5.6, cada pantalla de trabajo tiene su viñeta: **un objeto del oficio dentro de un campo de líneas**, como las viñetas de los billetes. Las dibuja `frontend/scripts/generar-vinetas.mjs` (600 × 340) con las herramientas de `scripts/grabados/base.mjs`, que comparte con `generar-grabados.mjs`. Todo es dibujo propio, línea por línea: ninguna viñeta copia una imagen, una ilustración ni un objeto real.

| Viñeta | Qué es | Pantalla |
| --- | --- | --- |
| `pluma.svg` | Una pluma de ave en el tintero, sobre una hoja escrita | Carga del caso |
| `abaco.svg` | Un ábaco de marco de madera que marca 1.253.182, el haber del caso de ejemplo | Calculadoras e Índices |
| `balanza.svg` | La balanza de la cuenta (§3.3.1) | Haber inicial |
| `faro.svg` | Un faro rayado sobre las rocas, con su haz de luz y un velero en el horizonte | Retiro por invalidez |
| `arbol.svg` | Un árbol con cinco medallones vacíos en las ramas: el grupo familiar | Pensión por fallecimiento |
| `reloj-arena.svg` | Un reloj de arena entre placas torneadas, con la arena a medio caer | Moratoria |
| `reloj.svg` | Un reloj de bolsillo con números romanos, el «IIII» de los relojeros, una roseta de guilloché y un sol de rayos | Movilidad |
| `monedas.svg` | Tres pilas de monedas con el canto estriado y una de canto con la columna | Liquidación de sentencias |
| `legajos.svg` | Dos pilas de expedientes atados en cruz, con su moño | Casos y la portada de un caso |
| `sello.svg` | El dorso de un sobre cerrado con un sello de lacre, la columna y dos cintas | La portada del expediente (Entrega) |

- **Dónde:** detrás del encabezado de la pantalla (`PageHeader` con `vineta`, o `<Vineta>` dentro de un contenedor `con-vineta`), a la derecha, desbordando apenas arriba y abajo. Se funde hacia el título y nunca baja hasta el formulario. Con acciones a la derecha («Exportar», «Nuevo caso»), se corre para no quedar detrás de los botones.
- **Color:** la tinta es el color del módulo (`--hue`, §3.2), más clara arriba como el papel de valores, al 56 %. Es la única decoración que toma ese color: el resto de la pantalla lo usa solo en el ícono y la denominación.
- **Teléfono:** arriba a la derecha, detrás del título y al 26 %, para que el `h1` se siga leyendo.
- **Movimiento** (solo con movimiento permitido):
  - **la tinta se asienta:** un círculo crece en la máscara desde el objeto hacia afuera (1,2 s, `--revelado` registrado con `@property`);
  - **el holograma:** un brillo tornasolado (rosa, violeta y celeste, los del holograma de §3.3) cruza la viñeta una sola vez, a los 0,7 s;
  - **flota:** al bajar la página, la viñeta se mueve más lento que el contenido y se desvanece (`animation-timeline: scroll()`, donde el navegador lo permite).
- No se imprime, se oculta con colores forzados y nunca va detrás de datos, tablas ni formularios.
- **Una viñeta nueva:** dibujarla en `generar-vinetas.mjs`, sumar su nombre a `GrabadoVineta` (`components/brand/Vineta.tsx`) y su regla `.vineta[data-grabado="…"]` en `styles/marca.css`. Un test controla que cada nombre tenga su archivo y su regla.

### 3.3.3 Los retratos de la cuenta

La foto de perfil es un **retrato grabado**: un busto genérico dentro de un medallón con perlas, hecho con líneas como los retratos de los billetes, pero **sin rasgos**: no es nadie en particular. Los dibuja `frontend/scripts/generar-retratos.mjs` (`retrato-1.svg` a `retrato-6.svg`, 240 × 240) con trazos más gruesos que las viñetas (`grosor`), porque se ven de 32 a 100 px.

| Retrato | Peinado y ropa |
| --- | --- |
| 1 | Pelo corto, saco y corbata |
| 2 | Pelo largo, saco y blusa |
| 3 | Rodete, saco y corbata |
| 4 | Rulos y suéter |
| 5 | Carré con raya al costado, saco y blusa |
| 6 | Entradas, anteojos, suéter y camisa |

- **Tinta clara sobre el morado del avatar:** más líneas es más luz. La cara y la camisa van densas, el saco y el pelo a medio tono, y el fondo, la corbata y las sombras, espaciados. La luz viene de la izquierda.
- **Quién tiene cuál:** sin elección, a cada persona le toca siempre el mismo según su id (`retratoPorDefecto`). En **Cuenta › Perfil › Retrato** se elige entre los seis o **las iniciales**; la elección se recuerda en el equipo, por cuenta (`lib/retrato.ts`), como el tema. Las invitaciones pendientes muestran las iniciales del correo.
- **Dónde:** la persona en la barra superior (32 px), la tarjeta del menú de la cuenta, la portada de Cuenta (el medallón entero) y los integrantes del estudio. En chico y mediano el busto se acerca (el borde del avatar ya es el medallón).
- **Movimiento:** el medallón de la portada gira como una moneda al entrar y al cambiar de retrato (`moneda-gira`); con movimiento reducido, no.
- Con colores forzados, el retrato deja paso a las iniciales. Es decorativo: el nombre siempre está escrito al lado.
- **Pendiente:** guardar la elección en la cuenta del servidor (hoy queda en el equipo) y, más adelante, una foto propia.

### 3.3.4 Los ornamentos de imprenta de valores

Desde la v5.7, la interfaz se viste con las piezas chicas de un billete o un título de valores, siempre **alrededor** de los datos. Los dibuja `frontend/scripts/generar-ornamentos.mjs`; el grano y la tinta irregular son ruido SVG en `styles/tema.css`.

| Pieza | Qué es | Dónde | Movimiento (con movimiento permitido) |
| --- | --- | --- | --- |
| **Grano de papel** (`--grano-papel`) | Un grano fino: oscuro en claro, claro en oscuro | El lienzo de la página | Ninguno |
| **Tinta irregular** (`--tinta-irregular`) | Un ruido que, cruzado con la máscara, deja las líneas con la carga desigual de una plancha | Las viñetas y el tribunal de Inicio | Ninguno |
| `fondo-seguridad.svg` | Dos familias de ondas que se cruzan: el fondo de seguridad del papel moneda, sin costuras | Arriba de cada pantalla de trabajo, en el color del módulo, desvanecido hacia abajo y los costados (no en Inicio ni en Cuenta, que tienen portada de tinta). En el riel, en tinta clara al 7 % | Entra una vez; al bajar, flota más lento que el contenido |
| `filete.svg` | Una roseta de guilloché con rombos, volutas y líneas que se afinan | Bajo el título de cada pantalla (`PageHeader`, componente `Filete`) | Se abre desde la roseta hacia los extremos con un solo recorte (`clip-path`), en 1,1 s, cuando la hoja nueva ya entró (a los 420 ms). Hasta el 2026-12-14 cada uno de sus 43 trazos se dibujaba por su cuenta |
| `orla.svg` | Un cordón de cinco ondas entre dos filetes | El canto superior del veredicto, el pórtico de Inicio y la portada de Cuenta; en miniatura, el borde inferior de la barra superior (microimpresión) | El brillo del holograma la recorre una vez al llegar |
| `esquinero.svg` | Una escuadra doble con roseta, volutas y hojas | Las esquinas inferiores de la portada del expediente | Ninguno |

- **Atajos de Inicio:** al pasar el puntero o con el foco, cada atajo deja asomar la viñeta de su sección (§3.3.2) y el brillo la cruza.
- **Reglas:** nunca detrás de una tabla, un monto o un campo; nunca sobre el texto en una opacidad que lo ensucie. No se imprimen (salvo los esquineros, que son de pantalla) y se ocultan con colores forzados.

### 3.4 Lo que Iusia no es

- **No es una app de consumo ni una fintech festiva:** sin confeti, sin colores chillones en los datos, sin tarjetas con degradé.
- **No es una planilla gris:** el color orienta y la marca tiene presencia, pero en lugares precisos.
- **No es un SaaS genérico:** en la aplicación no usa kits de componentes ajenos (shadcn, Aceternity, Magic UI), ilustraciones de banco ni fotos de stock.

---

## 4. Voz, tono y contenido

### 4.1 Voz

Iusia habla como **un colega abogado con experiencia**: preciso, directo y cordial, sin solemnidad ni jerga de software. Escribe en español rioplatense, con **voseo** en las acciones y las instrucciones («Cargá los servicios», «Revisá estos campos»).

| Sí | No |
| --- | --- |
| «No hay índices para ceses anteriores a febrero de 2009. Probá con el modo simulación.» | «Error 404: SIN_DATOS» |
| «Calcular haber inicial» | «Enviar», «Procesar» |
| «Los meses anteriores al 15/03/2024 están prescriptos (prescripción bienal).» | «Algunos registros fueron excluidos» |
| «Se aplica solo lo que excluye la sentencia firme; el resto del cálculo sigue la ley.» | «Override manual activo» |
| «Caso de ejemplo ficticio: los datos no son de una persona real.» | «¡Probá nuestra demo!» |

### 4.2 Escribir para abogados

- **Precisión antes que simplicidad:** «Prestación Compensatoria (PC)», no «parte por años de trabajo».
- **El motor es la autoridad e Iusia lo muestra:** «La API informa…», «Según la Res. ANSES 327/2026…». Un dato nunca dice «calculamos que…».
- **Sin promesas jurídicas:** Iusia no aconseja litigar ni dice que un reclamo «va a prosperar». Muestra las cifras de cada criterio y la norma.
- **Lo que Iusia no puede comprobar, lo dice:** «Iusia no puede verificar la condición de aportante: indicala según el caso».
- **Los criterios pendientes se nombran:** si un cálculo depende de una interpretación discutida, la advertencia lo dice y cita el criterio.
- **El lenguaje del expediente en los formularios:** «Autos» con la ayuda «Carátula y número de expediente»; «Dónde lo dispone la sentencia», con la ayuda «Considerando o punto resolutivo».

### 4.3 Citas normativas y jurisprudencia

| Tipo | Formato | Ejemplo |
| --- | --- | --- |
| Ley | `Ley N art. A inc. x` | Ley 24.241 art. 24 inc. a |
| Decreto | `Decreto N/AAAA art. A` | Decreto 1296/2026 arts. 1, 3 y 4 |
| Resolución | `Res. ORGANISMO N/AAAA art. A` | Res. ANSES 327/2026 art. 2 · Res. SSS 3/2021 anexo III |
| Disposición | `Disp. SSSS N/AAAA` | Disp. SSSS 15/2026 |
| Fallo | `Tribunal, «Carátula» (dd/mm/aaaa)` | CSJN, «Badaro» (26/11/2007) |

- La norma va en un `NormBadge`, con su enlace a la **fuente oficial** (Boletín Oficial, InfoLEG, argentina.gob.ar, BCRA, INDEC). Si el motor no manda enlace, la norma va sin enlace: nunca se inventa una URL.
- Las citas las arma el motor; el frontend no las reescribe.

### 4.4 Cifras, fechas y períodos

| Dato | En pantalla | En exportación |
| --- | --- | --- |
| Monto | `$ 1.253.182,22` (espacio después de `$`, nunca abreviado) | El texto exacto de la API si excede la precisión de Excel |
| Porcentaje | `2,17 %` | `2.17` |
| Coeficiente | Con la precisión de la API (hasta 6 decimales), en mono | Igual |
| Período | `11/2026` o `nov 2026` | `2026-11` |
| Fecha | `31/10/2026` | `2026-10-31` |
| Años | `35 años` | `35` |
| Meses de una ventana | `108 de 180` | Igual |

Todo número lleva `tabular-nums` y se alinea a la derecha en las tablas.

### 4.5 Errores, avisos y estados vacíos

- **Error:** qué pasó, por qué (el `codigo` del motor traducido) y qué hacer. No pide disculpas ni culpa al usuario.
- **Advertencia jurídica:** la condición y su consecuencia, con la norma o el fallo. Ejemplos:
  - «La quita por tope llega al 18 %: supera el umbral de «Rapisarda» (15 %).»
  - «Se evaluaron los requisitos del art. 19 de la Ley 24.241.»
- **Estado vacío:** una invitación a actuar. «Todavía no guardaste casos» y el botón «Cargar el primero».
- **Faltan datos oficiales** (404 `SIN_DATOS`): tono de advertencia, el mensaje del motor y qué hacer en esa pantalla.
- **Sin catálogo** (el servicio no respondió): se dice qué queda disponible («Otra actividad») y cómo reintentar («Volver a consultar el catálogo»).

### 4.6 Vocabulario de acciones

Una acción se llama igual en todo el recorrido: en el botón, en el aviso y en el registro.

| Acción | Botón | Confirmación |
| --- | --- | --- |
| Calcular el haber | Calcular haber inicial | «Haber inicial calculado: $ …» (lector de pantalla) |
| Simular | Simular haber | — |
| Llevar a movilidad | Proyectar con movilidad | «Cargamos el haber inicial de $ …» |
| Llevar a liquidación | Liquidar la sentencia | «Usamos la movilidad calculada el …» |
| Comparar | Comparar con criterio judicial / oficial | — |
| Guardar | Guardar caso | «Caso guardado» |
| Archivar | Archivar | «Caso archivado», con «Deshacer» |
| Entregar | Entregar el expediente | «Planilla descargada» |
| Regularizar | Sumar los meses del plan al caso | — |
| Agregar una fila repetible | Agregar cargo, Agregar período, Agregar tramo | — |

### 4.7 Mayúsculas y puntuación

- **Mayúscula inicial y nada más** en títulos, botones, rótulos y pestañas. Sin rótulos en mayúsculas espaciadas.
- Comillas latinas («») para carátulas, citas y nombres de botones dentro de un texto.
- Sin signos de exclamación, salvo en un festejo del elenco. Sin emojis.

---

## 5. Color

### 5.1 Arquitectura de tokens

```text
primitivos              →  semánticos                    →  de componente
--ink-night, --brand       --surface-paper                  --table-header-bg
--spectrum-violet          --text-primary                   --verdict-from
--hue-haber                --tone-judicial-accent           .pagina-modulo (--hue)
```

- **Primitivos:** la paleta cruda. Nunca se usan directo en un componente, salvo la marca y el espectro, que son identidad.
- **Semánticos:** el significado (`--surface-*`, `--text-*`, `--border-*`, `--tone-*`, `--action-*`). Cada valor es `light-dark(claro, oscuro)`.
- **De componente:** apuntan a semánticos y permiten ajustar un componente sin tocar el tema.
- **Utilidades de Tailwind:** `text-slate-*` y `text-teal-*` están redefinidas en `@theme` con `light-dark()`. En oscuro la escala se invierte y los componentes no cambian. **No se usan `bg-white` ni hex sueltos.**
- **En Figma:** «Primitivos» guarda los valores crudos; «Color · Claro» y «Color · Oscuro», los semánticos, con los mismos nombres y su `var(--…)` como sintaxis de código. El plan Starter de Figma admite un modo por colección; con un plan pago se unen en una colección con dos modos.

### 5.2 Temas

- Tres opciones: **Claro**, **Oscuro** y **Como el equipo** (sigue al sistema, por defecto).
- **Dónde:** en la barra superior, siempre junto a la persona, como tres botones con un deslizador que va hasta el elegido (el sol gira, la luna se mece, la pantalla late); debajo de 40rem, un solo botón que pasa al tema siguiente. También en el menú de la cuenta, en Cuenta › Preferencias (con una muestra de cada tema) y en el menú móvil.
- Se aplica con `data-theme="light|dark"` en `<html>`; sin el atributo, sigue a `prefers-color-scheme`. `color-scheme: light dark` hace que los controles nativos acompañen. Un script en `index.html` aplica la preferencia antes del primer pintado.
- La preferencia va en `localStorage`: es una comodidad del equipo, no un dato del caso.
- **La impresión siempre usa el tema claro.**
- En oscuro, **la elevación se expresa aclarando**, no con sombras.

### 5.3 Marca

| Token | Valor | Uso |
| --- | --- | --- |
| `--brand` | `#6B2FD6` (morado Iusia) | Ficha de la marca y favicon |
| `--brand-on` | `#FFFFFF` | Columna sobre el sello (6,99:1) |
| `--brand-lila` | `#C9B5FF` | La onda del sello al imprimirse; acentos sobre la noche (9,99:1) |

- **Rampa de referencia** (Figma y documentos): 50 `#F4EFFF` · 100 `#E9DFFF` · 200 `#D4C2FF` · 400 `#9468F5` · 600 `#6B2FD6` · 800 `#461C91` · 950 `#1F1045`.
- **Desde la v5.4, el morado también es la acción:** botón primario, enlaces, selección, foco, pasos y progreso (tono `accent`, §5.6). Lo judicial dejó el violeta.

### 5.4 Superficies

| Nivel | Token | Claro | Oscuro | Uso |
| --- | --- | --- | --- | --- |
| 0 · Lienzo | `--surface-canvas` | `#F4F2FA` (porcelana lavanda) | `#0D0A1F` | Fondo del `body` |
| 1 · Papel | `--surface-paper` | `#FFFFFF` | `#15112E` | Tarjetas, tablas, formularios |
| 2 · Técnica | `--surface-recessed` | `#EEEBF6` | `#1C1739` | Encabezados `sticky`, toolbars, fórmulas, `tfoot`, montos clave |
| 3 · Tinta | `--surface-ink` | `#170F36` (noche violeta) | `#120C2E` | Riel, pórtico, veredicto, acceso |
| Superpuesta | `--surface-overlay` | `#FFFFFF` | `#221B45` | Diálogos, hojas, menús |

Las sombras del tema claro son de tinta violeta muy diluida: `0 1px 2px rgb(34 18 80 / .05), 0 12px 32px -8px rgb(34 18 80 / .06)`. La escala neutra (`--color-slate-*`) tiene un dejo violeta.

### 5.5 Texto y bordes

| Token | Claro | Oscuro | Contraste (claro sobre lienzo · oscuro sobre papel) |
| --- | --- | --- | --- |
| `--text-primary` | `#161230` | `#EEECF8` | 16,27:1 · 15,6:1 |
| `--text-secondary` | `#443E66` | `#B8B3D4` | 9,87:1 sobre papel · 9,66:1 |
| `--text-muted` | `#58527E` | `#938CB8` | 6,48:1 · 5,80:1 |
| `--text-link` | `#5A23C4` | `#C9B5FF` | 7,66:1 · 10,02:1 |
| `--text-on-ink` | `#F5F2FD` | `#F5F2FD` | Sobre tinta |
| `--text-on-ink-soft` | `#D3CBEF` | `#D3CBEF` | 9,70:1 sobre tinta |
| `--text-on-ink-label` | `#A99FD0` | `#A99FD0` | 7,39:1 sobre tinta |
| `--text-on-ink-accent` | `#D6C8FF` | `#D6C8FF` | 11,71:1 con texto noche (acciones sobre la noche) |
| `--border-subtle` | `#DFE2EE` | `#262C4D` | Divisores |
| `--border-strong` | `#7A80A3` | `#6A7298` | 3,86:1 · 3,80:1 (controles ≥ 3:1) |
| `--focus-ring` | `#5A23C4` | `#C4B2FF` | 7,66:1 · sobre tinta `#C9B5FF`, 9,96:1 |

### 5.6 Semántica jurídica y de datos

| Significado | Claro: texto / fondo / acento | Oscuro: texto / fondo / acento | Cuándo |
| --- | --- | --- | --- |
| **Oficial** (`official`) | `#064D3D` / `#E8F7F1` / `#0B7A60` | `#A6EBD5` / `#0F2E2A` / `#5FD6B0` | Criterio oficial (ANSES), la línea legal del gráfico |
| **Judicial** (`judicial`) | `#1D3A8F` / `#EDF2FF` / `#2F5BD3` | `#BCD0FF` / `#121D45` / `#8FB0FF` | ISBIC, Badaro, tramos de sentencia, título de ejecución, escenario judicial («azul de sello») |
| **Acento** (`accent`) | `#4A1FA8` / `#F3EEFF` / `#6B2FD6` | `#DDD2FF` / `#221748` / `#B9A2FF` | Interfaz, nunca datos: paso actual, hilo del caso, selección, paleta, siguiente paso, `NormBadge`, casillas |
| **Positivo** (`positive`) | `#075A44` / `#E6F7EF` / `#11946F` | `#9BE9CC` / `#0E2D25` / `#45C99D` | Requisito cumplido |
| **Advertencia** (`warning`) | `#7A4500` / `#FFF5E0` / `#E09A1A` | `#FFD08A` / `#33250A` / `#F0B240` | Tope aplicado, «Rapisarda», requisitos del art. 19 en un diferencial, dato para revisar, modo Mock |
| **Error** (`danger`) | `#9B1C1C` / `#FFF0EE` / `#D93A2E` | `#FFB0A8` / `#3A1517` / `#F2766A` | Validación, requisito incumplido, rechazo del motor |
| **Prescripto** (`prescribed`) | `#5C627E` / `#F2F3F8` / `#D3D6E4` | `#8E95B8` / `#161A30` / `#2A3050` | Meses prescriptos, no aplica |

- Todos los pares texto/fondo superan 7:1, y los acentos sobre papel, 5:1 (verificado con la fórmula de WCAG 2.2).
- **Botón primario:** en claro, morado Iusia `#6B2FD6` con blanco (6,99:1; al pasar, `#5822BD`, 8,83:1); en oscuro, `#C4B2FF` con `#1C0D47` (9,32:1). Sobre la noche, `--text-on-ink-accent` con texto noche (11,71:1).
- **Por qué el judicial es azul:** con la acción en violeta, un judicial violeta dejaba de distinguirse. El azul se separa del jade también para quien no distingue el verde (deuteranopía), como antes el violeta.
- **Lo que viene de una sentencia lleva el tono judicial:** los tramos de sentencia, el título de ejecución y el escenario de la sentencia en los gráficos. Siempre con su rótulo y su ícono (`Scale`).
- **El color nunca es la única señal:** cada estado lleva un ícono, un rótulo o un patrón.

### 5.7 Denominaciones de módulo

Como los billetes, cada módulo tiene su color. **Orienta, nunca informa.**

| Módulo (`data-modulo`) | Token | Claro | Sobre la noche (`--hue-tinta`) |
| --- | --- | --- | --- |
| `inicio` | `--hue-inicio` | `#4A4070` | `#CFC8EC` |
| `casos` | `--hue-casos` | `#3B5A8F` | `#9FB6E3` |
| `carga` | `--hue-carga` | `#0A87A6` | `#4FD0EE` |
| `haber` | `--hue-haber` | `#0B8467` | `#5FD6B0` |
| `retiro` | `--hue-retiro` | `#C95A20` | `#FF9C66` |
| `pension` | `--hue-pension` | `#A8378A` | `#F08ACB` |
| `moratoria` | `--hue-moratoria` | `#5A8A16` | `#A6D65A` |
| `movilidad` | `--hue-movilidad` | `#7A3FC4` | `#C7A6FF` |
| `liquidacion` | `--hue-liquidacion` | `#C2335A` | `#FF8AA8` |
| `cuenta` | `--hue-cuenta` | `#5A5480` | `#D3CBEF` |

Inicio, Casos y Cuenta son lugares, no trámites: van en pizarra violácea y azul acero, casi neutros. Movilidad es orquídea desde la v5.4: el azul quedó para lo judicial.

- **Dónde sí:**
  - el ícono de la pantalla actual en el riel y en la barra inferior (los demás quedan neutros, en `--text-on-ink-label`);
  - el mosaico de Inicio;
  - el encabezado de pantalla (`.pagina-modulo`);
  - los accesos a otra prestación;
  - el ícono de «Importar CSV»;
  - la trama de los estados vacíos.
- **Cómo:**
  - Cada `[data-modulo]` fija `--hue` y `--hue-tinta`. El marco pone `data-modulo` en `.pantalla` según la ruta (`navigation.ts`).
  - El fondo del ícono es `color-mix(in oklab, var(--hue) 13%, var(--surface-paper))` y el trazo, `var(--hue)`.
  - Al pasar el mouse, el ícono se llena del tono.

### 5.8 Gráficos

| Serie | Trazo | Color |
| --- | --- | --- |
| Criterio legal / oficial | Continuo, 2 px, con área tenue | `--chart-legal` (jade) |
| Escenario de la sentencia / judicial | **Punteado**, 2 px | `--chart-judicial` (violeta) |
| Grilla | 1 px | `--chart-grid` |

Las series se distinguen por color **y** por trazo: al imprimir en blanco y negro, el trazo alcanza.

### 5.9 Reglas de color

1. Un tono de denominación **nunca** aparece en un monto, una fila, un chip de estado, un gráfico ni una advertencia.
2. La marca es **morada y plana**; el espectro es del holograma, nunca de la marca.
3. Jade y violeta en los datos siempre significan oficial y judicial. No decoran.
4. Gradientes de color: solo el holograma, sus halos y el halo violeta al pie del riel.
5. Cada color nuevo se agrega como token, con su par oscuro y su contraste verificado.

---

## 6. Tipografía

| Rol | Familia (Fontsource, instalada) | Uso |
| --- | --- | --- |
| Display | `Newsreader Variable` 400–500, `letter-spacing: -0.025em`, `text-wrap: balance` | Nombre de la marca, `h1` de pantalla y **valor facial** (la cifra del veredicto y la de Inicio). Nunca en rótulos, botones ni tablas |
| Interfaz y tablas | `IBM Plex Sans` 400 / 500 / 600 | Todo lo demás |
| Fórmulas y coeficientes | `IBM Plex Mono` 400 / 500 | Fórmulas, coeficientes, sintaxis técnica |

**Escala fija en `rem`** (relación 1,2): `0.8125` (`text-xs`, el mínimo) · `0.875` (base de tablas) · `1` (base) · `1.2` · `1.44` · `1.728` · `2.074`. Hay tres excepciones fluidas:

- el `h1` de pantalla: `clamp(1.75rem, 1.3rem + 1.6vw, 2.625rem)`;
- el héroe de Inicio: hasta `3.5rem`;
- el valor facial: `clamp(2rem, 1.4rem + 2vw, 3.25rem)`.

Reglas:

- Nunca se fija `font-size` en `html` ni en `:root`; se respeta el tamaño de texto del usuario.
- **Nada baja de 13 px:** `--text-xs` vale `0.8125rem` con interlineado 1,45, y lo usan rótulos, ayudas, pies de tabla y pills. Solo las pills de una tabla ancha impresa pueden bajar a 10 px.
- Párrafos con `max-inline-size: 65ch` y `text-wrap: pretty`.
- Todo número con `tabular-nums`.
- Las citas normativas van en Plex Sans, no en mono: son texto jurídico, no código.

---

## 7. Espacio, forma y elevación

- **Escala de 4 px:** 4, 8, 12, 16, 24, 32, 48, 64.
- **Gutter lateral:** 16 px en `xs`, 24 px en `sm` y `md`, y 32 px en `lg` o más.
- Contenido máximo de lectura: `72rem`. Las tablas pueden usar todo el ancho en `xl`.

| Elemento | Radio | Claro | Oscuro |
| --- | --- | --- | --- |
| Héroe, veredicto | 16 px | Borde `#262B6A` | Igual |
| Tarjeta, mosaico | 14–16 px | Borde `--panel-border` y sombra suave | Borde, sin sombra |
| Contenedor de tabla | 10 px | Borde `--border-subtle` | Igual |
| Campo, botón | 8 px | Borde `--border-strong` en los campos | Igual |
| Grupo repetible (cargo, período) | 10 px | Borde `--border-subtle`, `legend` con el número | Igual |
| Ícono de módulo | 14 px (48 px) · 12 px (44 px) | Tinte del módulo | Igual |
| Dato opcional (`Agregado`) | 12 px | Borde punteado; sólido al abrir | Igual |
| Pill | 9999 px | Borde del tono al 30 % | Igual |
| Hoja inferior | 20 px arriba | Sombra `0 -8px 32px rgb(20 24 60 / .12)` | Borde superior |

---

## 8. Iconografía e ilustración

### 8.1 Íconos

- **Solo `lucide-react`.** `strokeWidth` de 1,75 en navegación y títulos, y de 1,9 en pills.
- **Tamaños:** 16 en tablas, 18 en navegación, 20 en botones grandes y mosaicos, 22 en encabezados de pantalla y 24 en estados vacíos.
- **Íconos por módulo** (`navigation.ts`): Inicio `House`, Casos `FolderOpen`, Carga `ClipboardList`, Haber `WalletCards`, Retiro `HeartPulse`, Pensión `Users`, Moratoria `CalendarClock`, Movilidad `ChartNoAxesCombined` y Liquidación `FileCheck2`.
- **Íconos del dominio:** `Scale` para lo judicial (tramos, título de ejecución), `Landmark` para los montos publicados y `Wallet` para el cobro del mes.
- Se animan con CSS sus trazos (chevron, `RefreshCw` al recalcular, copiar → check). No se suma otra librería.

### 8.2 El elenco

Cuatro personas propias, planas, con la paleta de Iusia. Dan calidez a los **momentos y estados**, y nunca acompañan datos.

| Personaje | Quién es | Rasgos |
| --- | --- | --- |
| **Inés** | Abogada previsionalista | Rodete con gomita dorada, aros, saco jade con pañuelo, carpeta |
| **Bruno** | Perito contable | Pelado con barba, anteojos redondos, pulóver índigo, calculadora |
| **Elsa** | Jubilada | Rulos blancos, collar de perlas, saquito ámbar |
| **Ramiro** | Cliente | Pelo corto, chomba salvia, jean, zapatillas |

| Lugar | Personaje |
| --- | --- |
| Héroe de Inicio (desde tablet) y acceso | El grupo, delante del arco |
| Primer uso, listas vacías | Inés saluda (`bienvenida`) |
| Esperas | Bruno calcula |
| Sin coincidencias | Bruno piensa (`busqueda`) |
| Faltan datos oficiales | Elsa preocupada (`calendario`) |
| Sin conexión | Ramiro preocupado (`conexion`) |
| Haber calculado | Elsa festeja junto al siguiente paso, solo con un cálculo nuevo |
| Entrega | Inés festeja (`entrega`) |

**Reglas (decisiones del humano):**

- **Sin mascota** ni objetos con cara. Si hacen falta, se suman personas.
- **Colores planos:** sin degradés ni sombreado de volumen. La única sombra es la del piso.
- **Brazos con codo** (dos tramos, `@property --hombro` y `--codo`). **Los ojos no siguen al puntero.**
- **Nunca junto a tablas, montos, trazabilidad ni formularios.** Sin confeti. Los únicos sonidos de Iusia son los de la sala (§15.6).
- Entrada una vez por sesión (`entradas.ts`) y festejo una vez, con la única curva con rebote del sistema.
- **Código:** `components/elenco/Elenco.tsx`, cargado con `ElencoDiferido.tsx` en su propio chunk (19 KB) y con una reserva del mismo tamaño. La galería está en `/dev/elenco` (solo en desarrollo).
- **Esqueleto común:** viewBox de 120 × 172, piso en y = 168 y hombros en (41,5 · 84) y (78,5 · 84).
- **Rive preparado:** `elenco.riv`, con un artboard por personaje y la máquina `Animo` (§19).

### 8.3 Fotografía

No se usan fotos en la aplicación, ni de banco de imágenes ni del dominio. El lujo visual es el holograma; la calidez, el elenco.

---

## 9. Arquitectura de la información

### 9.1 Mapa de rutas

| Ruta | Pantalla | Módulo | Ficha |
| --- | --- | --- | --- |
| `/` | Lleva a Inicio; sin sesión, al ingreso | — | §11.17 |
| `/ingresar`, `/crear-cuenta`, `/recuperar`, `/verificar`, `/invitacion` | Acceso | — | §11.1 |
| `/inicio` | Inicio | `inicio` | §11.2 |
| `/guia` | Guía de herramientas | `inicio` | §11.20 |
| `/calculo-rapido` | Lleva a `/caso`: el cálculo rápido se retiró | — | §11.3 |
| `/clientes`, `/clientes/:id` | Clientes y su ficha | `casos` | §11.18 |
| `/agenda` | Agenda del estudio | `casos` | §11.19 |
| `/casos`, `/casos/:id` | Casos guardados y portada | `casos` | §11.4 |
| `/caso` | Carga del caso | `carga` | §11.5 |
| `/haber-inicial` | Haber inicial | `haber` | §11.6 |
| `/conciliacion` | Comparar con ANSES | `haber` | §21.1aw |
| `/retiro-invalidez`, `/pension` | Retiro y pensión | `retiro`, `pension` | §11.7 |
| `/moratoria` | Moratoria | `moratoria` | §11.8 |
| `/movilidad` | Movilidad | `movilidad` | §11.9 |
| `/liquidacion` | Liquidación de sentencias | `liquidacion` | §11.10 |
| `/entrega` | Resumen para el cliente y expediente técnico, para imprimir | `carga` | §11.11 y §16 |
| `/cuenta` | Cuenta | `cuenta` | §11.12 |
| `/verificacion`, `/verificacion/:codigo` | Verificación pública de una constancia, sin cuenta | — | §11.13 |
| `/indices` | Índices oficiales | `indices` | §11.14 |

Todas, salvo el acceso y la verificación, exigen sesión (`RequireSession`): sin sesión, llevan a `/ingresar?volver=…`. La raíz `/` va a `/inicio`.

**El sitio público** es otro proyecto, en `sitio/` (§11.17), con sus propias direcciones.

### 9.2 Recorrido principal

```mermaid
flowchart TD
    A[Ingresar] --> B[Inicio]
    B -->|Continuar| C[Caso abierto en su último paso]
    B -->|Nuevo caso o Historia Laboral| D[Carga del caso]
    D -->|Calcular| F[Haber inicial: veredicto, cobro del mes, requisitos, trazabilidad]
    F -->|Comparar criterios| G[Oficial frente a judicial]
    F -->|Faltan servicios| M[Moratoria] -->|Sumar los meses| D
    F -->|Proyectar con movilidad| H[Movilidad]
    H -->|Liquidar la sentencia| I[Liquidación]
    F & H & I -->|Entregar el expediente| J[PDF para el juzgado o Excel]
    D -.->|datos oficiales nuevos| K[Desactualizado: Recalcular, nunca solo]
```

**Reglas del recorrido:**

- siempre sé dónde estoy y qué sigue;
- volver nunca borra;
- se tipea una sola vez;
- el primer uso enseña sin tutoriales: estados vacíos que explican y un caso de ejemplo ficticio.

### 9.3 El marco

- **Riel** (desde 62rem):
  - noche calcográfica con un halo violeta al pie, y arriba la marca;
  - grupos con rótulo en minúscula inicial: **Caso**, **Cálculo inicial** y **Reajuste y cobro**. El grupo de un solo ítem con su mismo nombre no lleva rótulo;
  - íconos neutros; solo la pantalla actual toma su denominación (`--hue-tinta`), con un fondo teñido de su tono y un filete;
  - colapsable a íconos con una **manija** (`.app-rail-toggle`): un círculo de 1,5rem sobre el **borde derecho, a la altura de la marca**. Ahí no tapa ningún ítem; a media altura caía encima del que estuviera ahí. La flecha gira hacia donde va el menú; al acercarse, la manija crece un poco, una línea de luz recorre el borde del riel y aparece su rótulo («Colapsar menú» o «Expandir menú»). Al tocarla, el ancho del riel se anima (440 ms) y la manija da un empujón. La preferencia se recuerda en el equipo;
  - colapsado, cada ícono va **más chico** (1rem en lugar de 1,125rem) en una pastilla centrada de 2,5rem, con aire hasta el borde. Un punto de la denominación marca el activo;
  - al pie, la **columna grabada** (§3.3.1), al 30 %, desvanecida hacia arriba. Va **entera o no va**: el riel mide el lugar libre debajo del menú y la muestra solo si entra con al menos 9rem (hasta 17rem). Aparece con un fundido y una subida, cuando el riel ya casi terminó de moverse, y se va rápido. Abierto, los títulos de grupo suelen quitarle el lugar.
- **Barra superior:**
  - miga de pan y chip del caso abierto o del período de alta;
  - **Buscar** (`Ctrl K`): por el nombre de la pantalla o por la pregunta que responde;
  - **Guía** (§11.20);
  - el **tema**, siempre a mano junto a la persona (§5.2);
  - **la persona** (iniciales en un sello morado, nombre y flecha), que abre el **menú de la cuenta** (§9.3.1);
  - el **estado del servidor:** un punto con el servidor real, y «Modo Mock (:4010)» en ámbar con el de demostración. En el teléfono, el punto verde no aparece: no pide nada y le quitaba el lugar al buscador.
- **Hilo del caso** (en las pantallas de cálculo):
  - las etapas `Carga · Haber inicial · Comparación · Movilidad · Liquidación · Entrega`;
  - estados pendiente, actual, hecha (check, fecha y versión de datos), con error y desactualizada;
  - no es un stepper obligatorio;
  - en retiro y pensión, la etapa del haber toma el nombre de la prestación y no aparecen la carga ni la comparación;
  - es una barra que flota **abajo a la izquierda**, con «Etapa» y el nombre de la actual. Al tocarla se ven todas. No cuenta pasos: el «1 de 4» es del formulario, y dos cuentas en la misma pantalla confunden;
  - a la izquierda, porque **el botón principal de una pantalla va siempre a la derecha** y no puede quedar tapado;
  - al lado, **Guardar caso**.
- **Móvil** (< 62rem): barra superior compacta y **barra inferior** con `Inicio · Caso · Liquidación · Más`. «Más» abre el menú completo y el selector de tema. Respeta `env(safe-area-inset-bottom)`.

### 9.3.1 El menú de la cuenta

Se abre desde la persona en la barra superior. Es un diálogo no modal (`AccountMenu`), anclado arriba a la derecha; en el teléfono ocupa el ancho, debajo de la barra.

- **Tarjeta de la persona**, sobre la noche con la balanza grabada: iniciales, nombre, correo, estudio y rol, y **Ver mi cuenta** a todo el ancho.
- **Renglones** con el ícono en un círculo, el texto y, a la derecha, una flecha, un atajo o el valor actual: **Perfil y contraseña**, **Estudio y suscripción** (con el estudio y el estado de la suscripción), **Pantalla y sonido** (con el tema elegido) y **Buscar en Iusia** (`Ctrl K`). Separado, **Salir**.
- Al pie, la versión de los datos oficiales y el servidor.
- **Pantalla y sonido** abre su propia vista dentro del menú, con «Volver»: el tema como tres opciones con su descripción y dos interruptores, **Sonidos de la sala** (encenderlo lo hace sonar una vez) y **Modo privado**.
- **Teclado:** al abrir, el foco va a «Ver mi cuenta»; Escape vuelve de la subvista y, en la principal, cierra y devuelve el foco a la persona. Un clic afuera o navegar lo cierran.
- **Movimiento:** entra desde la esquina con una escala leve (240 ms) y sale en 140 ms; los renglones llegan en cascada (30 ms) y la subvista se desliza de costado. Con movimiento reducido, sin desplazamientos.

### 9.4 Siguiente paso

| Desde | Acción | Qué lleva | El destino avisa |
| --- | --- | --- | --- |
| Haber inicial | Proyectar con movilidad | `haber`, `periodo_base` y, si aplica, `treinta_anios_efectivos` | «Cargamos el haber inicial de $ …» |
| Haber inicial | Comparar criterios | La misma solicitud | Vista de comparación |
| Haber inicial (sin servicios suficientes) | Ver qué meses se pueden regularizar | Los datos del caso | Moratoria con los servicios cargados |
| Moratoria | Sumar los meses del plan al caso | `servicios_propuestos` | Vuelve al paso Servicios |
| Movilidad | Liquidar la sentencia | Haber de sentencia, tramos y alta | «Usamos la movilidad calculada el …» |
| Retiro o pensión | Proyectar con movilidad | El haber resultante | Igual que arriba |
| Cualquier resultado | Entregar el expediente | El resultado en memoria o guardado | Panel de entrega |

El traspaso nunca recalcula ni transforma montos: lleva los valores de la API tal como llegaron. El destino dice qué recibió y deja cambiarlo. Es un botón al pie del veredicto, nunca un modal.

### 9.5 Casos guardados y estudios

- Un caso pertenece a un **estudio** y tiene un **responsable**, que es quien lo lleva. Lo ve todo el estudio, salvo que sea reservado; lo cambian quien lo lleva, el titular y las personas que ellos elijan (E4-02, §11.4).
- Cada resultado guarda su `version_datos`. Si la versión vigente es más nueva, el caso queda **Desactualizado** y ofrece **Recalcular**: nunca se recalcula solo.
- **Archivar antes que borrar**, con «Deshacer». El borrado definitivo vive en `/cuenta`.
- Con la suscripción vencida, se lee y se archiva, pero no se crean casos ni se guardan cambios. Precios y planes no se inventan.
- **Implementación:** `src/lib/casos/` con las variantes `mock` (en memoria) y `api` (`IUSIA_CASOS`), `SessionProvider`, y `CaseStore.snapshot()` y `restore()`.

---

## 10. Arquitectura de pantalla

### 10.1 Regla 3 · 30 · 300

Toda pantalla de resultados se ordena en tres capas de lectura:

```text
┌──────────────────────────────────────────────────────────────────────┐
│ VEREDICTO (3 s) · sobre la noche, con el holograma                   │
│  valor facial · sello «Datos de 12/2026» · 2–3 datos · chips         │
│  [Proyectar con movilidad]  Siguiente paso: …                        │
├──────────────────────────────────────────────────────────────────────┤
│ Componentes y topes (tabla clave–valor)                              │
├──────────────────────────────────────────────────────────────────────┤
│ ANCLAS: Veredicto · Cobro del mes · Requisitos y avisos (2) · Traza (7)│
├──────────────────────────────────────────────────────────────────────┤
│ ANÁLISIS (30 s): cobro del mes · régimen · requisitos · advertencias │
├──────────────────────────────────────────────────────────────────────┤
│ AUDITORÍA (300 s): trazabilidad paso a paso, cerrada; fórmulas a un clic│
└──────────────────────────────────────────────────────────────────────┘
```

### 10.2 Por partes, sin esconder

Desde T-255 no hay renglones que empujen la página al abrirse. Cada cosa tiene su pieza (§21.1bu):

| Qué | Sin tocar nada se ve | Al elegirlo |
| --- | --- | --- |
| Módulo de un resultado (`Tablero`) | Su dibujo y su dato: lo que queda en la mano, los requisitos medidos, el lugar entre los topes | El módulo entero, en el lugar de las fichas |
| Paso de la cuenta y criterio (`Fichero`) | Número, nombre y valor | Al lado: la fórmula en mono, la norma y el enlace oficial |
| Fila del cobro del mes | Concepto, estado e importe | «Cómo se calcula»: vía de acceso, meses, fórmula y norma |
| Gráfico (`Vistas`) | El gráfico | Los mismos números en una tabla |
| Montos publicados | Haber mínimo, haber máximo y movilidad | «Todos los montos, con su norma» |
| Dato opcional (`Agregado`) | Qué es y qué vale hoy («General», «2 hijos», «Solo cambia el bono previsional») | El campo, en su propio renglón |
| Subformulario condicional (título de ejecución) | La casilla con su condición («Hay una sentencia firme que fija el haber») | Los datos de la sentencia, con su explicación |

- Se abre **solo** lo que hay que mirar primero: un requisito que no se cumple, una vía por confirmar, un dato con valor o con error.
- **Nunca se esconde** un requisito incumplido, un error, una advertencia jurídica ni la cifra principal. Si su módulo no está abierto, la ficha lo dice.
- Al imprimir sale todo entero, y los controles para elegir no se imprimen.
- «Ver todo junto» muestra todos los módulos y «Ver todas las cuentas», todos los pasos.
- Un `<details>` queda solo adentro de `Agregado` y `Solapa`. Su altura se anima (`interpolate-size: allow-keywords` y transición de `::details-content`, `--dur-base`), solo en pantalla y con movimiento permitido.

### 10.3 Patrones de pantalla

| Patrón | Pantallas | Estructura |
| --- | --- | --- |
| **Encabezado de pantalla** | Todas, salvo Inicio y el acceso | `PageHeader`: ícono del módulo (48 px), `h1`, una línea de propósito, la viñeta grabada de la pantalla detrás (§3.3.2) y, si hace falta, acciones a la derecha («Entregar») y un enlace de vuelta arriba. Sin fotos ni héroes en las pantallas de trabajo |
| **Error del motor** | Todas las que calculan | El mensaje del contrato, los campos con problema y, si el backend lo informó, el **código de la consulta** (`X-Request-ID`, `CodigoSolicitud`): chico, en monoespaciada y seleccionable de un clic, para citarlo en un reclamo |
| **Datos vencidos** | Todas | Si `/v1/salud` responde `degradado`, una franja de advertencia arriba del contenido: «Algunos datos oficiales no están al día. Iusia calcula con los últimos publicados (mes): revisá los montos antes de entregarlos.» No bloquea nada |
| **Formulario por pasos** | Carga del caso (cuatro pasos, cinco con régimen especial), retiro (dos) y liquidación (tres) | `FormSteps` arriba, un paso a la vez, «Anterior» y «Siguiente» al pie, y los errores llevan al primer paso que los tiene. En la carga, la ficha del borrador va al costado (`minmax(0, 1.85fr) minmax(19rem, 1fr)`) y la barra de acción queda fija en móvil |
| **Formulario de una página** | Pensión, movilidad, moratoria | Grupos con `fieldset` y `legend`, lo opcional en «Solo si corresponde» y un solo botón primario al pie |
| **Resultado** | Haber, retiro, pensión, movilidad, liquidación | §10.1. El resultado reemplaza al formulario en la vista y «Editar» vuelve con todo cargado |
| **Lista** | Casos | Búsqueda y filtro arriba, y tabla de registros (tarjetas en móvil) |
| **Portada** | Inicio, portada del caso | Héroe o encabezado, una acción principal, y el resto en mosaicos o etapas |

---

## 11. Pantallas

Cada ficha dice qué tiene que lograr la pantalla, qué muestra en orden y sus reglas propias. Cómo se usa está en la guía de usuario; lo pendiente, en la hoja de ruta (§21).

### 11.1 Acceso

- **Propósito:** entrar con confianza a una herramienta profesional.
- **Escritorio:** dos mitades.
  - A la izquierda, la noche violeta con grano, el **sello con la columna** (92 px) que se levanta pieza por pieza, el nombre y el lema «Cada monto, con su fórmula, su norma y su fuente.».
  - **Los aros del sello** (`components/brand/ArosDelSello.tsx`, desde el 2026-12-08). Vuelve la roseta de guilloché (`roseta.svg`): tres aros de epitrocoides centrados en la marca, como el medallón de un billete.
    - Llegan con el palacio. Cada aro se traza de punta a punta, como con un espirógrafo, en 1,9 s y de adentro hacia afuera (0,2, 0,5 y 0,8 s), con un cometa en la punta: un punto blanco y un halo lila.
    - Después giran sin parar, cada uno a su ritmo: 90, 120 y 160 s por vuelta, el del medio al revés, como el torno de un grabador. Cada aro gira en su propia capa (`transform`), así el giro va en la tarjeta gráfica y no repinta: con la obra terminada, la página va a 166 cuadros por segundo y el hilo principal queda libre.
      - El giro va en un `div` que envuelve al `svg` (`.aro-giro`), no en el `svg`: animado en el `svg`, Chrome lo hacía en el hilo principal (17 % del tiempo con la página quieta). En el `div`, 0 %.
    - El brillo es una copia clara de cada aro, que gira igual, vista a través de dos haces de luz quietos (máscara cónica arriba a la izquierda y a la derecha): cada línea brilla al pasar.
    - Cuando el sello del frontón se enciende, el brillo destella una vez (de 0,5 a 1 y vuelta, en 1,5 s).
    - El trazo va en el holograma de la casa (jade, cian, violeta, lila y pervinca) al 30 %. Los aros se desvanecen hacia abajo (máscara del 44 % al 76 %), así rodean la marca sin pasar por detrás del nombre ni del lema.
    - Ocupan `clamp(20rem, 32vw, 27rem)`; en el teléfono, 11,5rem alrededor de la marca chica.
    - Con movimiento reducido aparecen trazados y quietos. Con la pestaña oculta, el giro se pausa. Al imprimir y con colores forzados no están.
  - En toda la pantalla (desde la T-256; antes, el 55 % de abajo), **el palacio grabado que se construye** (`components/brand/palacio/PalacioEnObra.tsx`), más tenue detrás del nombre. Es el mismo dibujo de `palacio.svg` (§3.3.1), separado en fases por `generar-grabados.mjs` (`g.fase`, `saveObra` → `palacio/obra.ts`). El orden es el de una obra, en 6,8 s:
    1. las líneas de trazado (horizonte y eje), que después quedan tenues;
    2. la explanada con su enlosado en perspectiva;
    3. la escalinata y los zócalos;
    4. las columnas, del par central hacia afuera, con la sombra del fuste (un rayado horizontal que cruza las estrías del lado derecho), y las pilastras y ventanas de las alas, de adentro hacia afuera;
    5. los muros y el interior;
    6. el entablamento y los áticos;
    7. el frontón con su sello y las acroteras;
    8. **la gloria**: cuando el sello termina, salen de él rayos por encima del frontón, como el resplandor de un billete. Son 60 rayos largos en trazo medio, cada uno con su cometa, y entre ellos 59 cortos que llegan al 72 % del óvalo. Se abren del centro hacia los costados (`g.fase(…, { luz: true })`). En ese óvalo el cielo no entra;
    9. las urnas y los faroles;
    10. al final, el cielo renglón por renglón.
    - **Cómo se dibuja** (`palacio/dibujo.ts`, desde el 2026-12-08). Antes, cada fase era una sola ruta con cientos de tramos: la luz saltaba de un tramo al otro y el rayado parpadeaba como un escáner.
      - Ahora cada fase traza primero sus contornos, del más grueso al más fino, en el 60 % de su ventana, y desde el 30 % el rayado que los llena.
      - Cada contorno con luz (de 1,4 de grosor y 40 unidades de largo, o más), las guías y las líneas de una fase con luz (la gloria) son piezas propias. El rayado y los detalles cortos van de a pasadas de hasta doce líneas seguidas, como una pasada de la pluma.
      - Cada pieza dura en proporción a su largo, con un mínimo de 0,22 s para que nada parpadee. Empieza cuando el frente de plumas llega a ella, en el orden del dibujo, y ninguna termina después de su fase.
      - La pluma (`--pluma`, `cubic-bezier(0.4, 0.05, 0.3, 1)`) arranca suave, va pareja y se posa al final. La luz usa el mismo paso, así va siempre en la punta.
      - Una pieza que espera su turno queda oculta por su estilo (`visibility: hidden`), no por la animación (`fill-mode: forwards`; las luces, `none`). El navegador no la pinta ni la recalcula hasta que empieza.
      - Al terminar la obra, las piezas se reemplazan por las 102 rutas completas, que se ven igual. Se probó reemplazar cada fase al terminar, y no conviene: cada reemplazo obliga a volver a medir una ruta larga y deja cuadros de 400 ms con la CPU lenta.
      - Son unas 3 600 líneas en 625 piezas. En producción va a 132 cuadros por segundo, con el peor cuadro en 34 ms, y a 37 con la CPU cuatro veces más lenta. El único cuadro largo es el montaje inicial, cuando el formulario ya está listo. Sin canvas, sin filtros y sin bucles.
    - **La luz del lienzo:**
      - Cada contorno se graba con un cometa en la punta de su propia línea: una estela lila tenue de 72 unidades, un núcleo blanco de 20 y un punto de luz de 6. Las tres terminan en la punta del trazo y se apagan cuando la línea termina. El rayado no lleva luz: serían chispas. Desde el 2026-12-14, solo llevan cometa los contornos de 120 unidades o más (206 de 417 piezas); con 40 eran 300 cometas y más de 1.800 animaciones a la vez, y un equipo lento se trababa. El rayado va de a pasadas de 24 líneas. En la gloria, los cometas salen del sello y se pierden donde el cielo se desvanece.
      - Una **luz rasante** cruza el lienzo en diagonal una vez, de 0,9 s a 5,9 s, y pasa por las columnas mientras se levantan. Son dos capas con el mismo recorrido: una en `overlay`, que hace brillar lo grabado, y un velo en `screen`, el aire iluminado.
      - Detrás del templo sube una **lumbre** lila a medida que crece la obra; queda encendida y tenue, más viva al pie de la puerta.
      - Cuando el sello del frontón termina de grabarse, se enciende y guarda un poco de luz. Enseguida, un destello cruza IUS en el nombre.
      - **El sello en limpio** (desde el 2026-12-08). Dentro del palacio, el sello queda bajo el desvanecido del cielo y al 40 %: se veía como una mancha borrosa.
        - Ahora sus aros (las tres epitrocoides y el círculo) van también en un medallón propio, nítido y sin máscara. Aparece con la luz del sello: crece hasta 1,14 y se asienta.
        - Cada aro gira en su capa, a 26, 35, 44 y 53 s por vuelta y alternando el sentido. Brilla al pasar por la misma luz quieta que los aros de la marca, con un halo lila.
        - El medallón se ubica sobre el dibujo en porcentajes de su lienzo de 2400 × 900 (`.sello-medallon`): como el palacio ya no se recorta, no hace falta calcular su escala aparte.
        - El contenedor no va en `.palacio-obra`: la contención armaría un contexto de apilado propio, el palacio pasaría por delante del texto y la luz rasante dejaría de mezclarse con el fondo.
        - Primero se probó girarlo dentro del SVG del palacio: costaba un 12 % del hilo principal con la página quieta, aun a pasos (`steps()`). En capas, 0,5 %.
      - Las luces de los trazos solo existen mientras dura la obra. Con movimiento reducido o en modo liviano (§15.5) no hay luces ni recorrido: el palacio aparece terminado, y la lumbre y el sello, quietos. Si el modo liviano se activa a mitad de la obra, el palacio se completa de una vez.
    - Se monta cuando el navegador queda libre, después del formulario, en su propio chunk (28 KB comprimido), que se pide al montar el acceso: así está listo cuando llega su turno. Se graba la primera vez de la carga; al pasar entre «Ingresar» y «Crear cuenta», y con movimiento reducido, aparece terminado.
    - Sin cartel.
  - A la derecha, el formulario, en una tarjeta de papel sobre la escena. El mazo ya no va junto al título: es parte del fondo (§21.1bv).
  - El botón «Ingresar» ocupa todo el ancho del formulario.
- **Móvil:** la misma escena en vertical. La marca y el nombre van arriba, el templo queda centrado y el mazo cuelga entre el nombre y la tarjeta (§21.1bv). El palacio se pierde a los costados del formulario.
  - Revisado el 2026-12-08 en 360 × 640, 390 × 844 («Ingresar» y «Crear cuenta»), el teléfono acostado (844 × 390) y la tableta (768 × 1024): sin desborde horizontal.
  - Con la CPU cuatro veces más lenta, la obra va a unos 22 cuadros por segundo en el teléfono. Lo que pesa es pintar el palacio, no los aros: sacarlos cambia de 21 a 23. Pasadas más grandes ganan poco (26) y pierden detalle, así que se dejaron como están.
- **Ingresar:** correo (`autocomplete="email"`) y contraseña (`current-password`, con un botón para mostrarla). Los errores son genéricos: nunca dicen si la cuenta existe. Hay bloqueo tras varios intentos fallidos.
- **Crear cuenta:** los requisitos de la contraseña se tildan en vivo sin bloquear al escribir. La respuesta es igual exista o no la cuenta, y se verifica por correo.
- **Enlaces** (`/verificar`, `/recuperar`, `/invitacion`): el token viaja en el fragmento y se borra de la barra.
- **Continuar con Google** (T-90, desde el 2026-12-09). Va debajo del botón principal, después de una línea con «o»: la cuenta con correo sigue siendo lo primero. Solo aparece si el servidor lo tiene (`GET /v1/cuentas/metodos`); la sesión lo pregunta al arrancar, así el botón llega con la pantalla y no corre nada.
  - Es el único lugar con colores que no son de la casa: sigue las pautas de marca de Google. En claro, relleno blanco, borde #747775 y texto #1F1F1F; en oscuro, relleno #131314, borde #8E918F y texto #E3E3E3. La «G» va en sus cuatro colores, sin cambiarla, y el texto es la versión en castellano de «Continue with Google». La letra es Google Sans Medium 14/20 si está instalada; si no, la de la interfaz (no se suma una fuente para un botón).
  - Al tocarlo, el navegador se va a Google y vuelve a `volver` con la sesión abierta. Si algo falla, vuelve a `/ingresar#error=…`: el aviso va arriba del formulario, en tono de peligro, y el fragmento sale de la barra.
  - En crear cuenta, debajo dice que con Google no hace falta contraseña y que continuar es aceptar los términos.
  - En el reingreso con la sesión vencida, una cuenta sin contraseña ve solo este botón. Google se abre en una ventana aparte (`/ingreso-google` avisa y se cierra), porque ir y volver recargaría la pantalla y se perdería lo cargado. Si se elige otra cuenta no sigue: lo dice, cierra esa sesión y espera la cuenta del caso.
- **Transición al ingresar:** el mazo del fondo golpea, la tarjeta recibe el sello «Ha lugar», el panel de tinta se encoge hasta volverse el riel y el sello viaja al del riel (§15).
- Hay un lugar reservado para las passkeys.

### 11.2 Inicio

- **Propósito:** empezar o seguir un caso. Responde tres preguntas, en este orden: «¿Qué caso trabajamos hoy?», «¿Con qué empezás?» y «¿Qué necesitás saber?».
- **Orden:**
  1. **Pórtico** (`.inicio-portico`): la noche violeta con el tribunal grabado, la fecha del día y **una sola acción**.
     - Sin cálculo: **Cargar un caso**, o **Seguir con «…»** si hay uno abierto.
     - Con cálculo: «Continuar donde dejaste», el alta, el importe y **Ver resultado**. Si no se cumple algún requisito, el importe lleva al lado «No cumple los requisitos: es una referencia». Un número suelto parece un derecho.
  2. **¿Con qué empezás?** Cuatro fichas (`.atajo`) por lo que la persona tiene en la mano: la Historia Laboral, solo los datos, una sentencia o un recibo. Cada una abre la pantalla que lo recibe, con la importación ya a la vista si corresponde. Debajo, **Abrir solicitud descargada**.
  3. **Al costado, los casos** (`TusCasos`): los cuatro más recientes. Quien todavía no tiene ninguno ve **Tu primer caso**: cuatro pasos y **Practicar con un ejemplo**, que abre la guía (§11.20).
  4. **¿Qué necesitás saber?** Las doce herramientas, una sola vez cada una, por la pregunta que responden: «¿Ya se puede jubilar?», «¿Cuánto le deben?». Van en tres momentos: antes de pedir el beneficio, cuando ya cobra y para una consulta suelta. La que parte de un caso lo dice: «con un caso cargado».
- **La lista de preguntas es una sola** (`features/inicio/preguntas.ts`). La usan Inicio, el buscador y la guía de herramientas. Una pantalla nueva del menú suma ahí su pregunta; un test lo exige.
- **El cielo sigue la hora** (`features/inicio/cielo.ts`): amanecer, día, atardecer y noche, con el sol o la luna en su arco. El lado del texto queda siempre de noche, así el contraste no cambia.
- **Reglas:** los montos publicados y el elenco no viven en Inicio. El grabado se imprime una vez por sesión. Lo que llega después de la sesión tiene su lugar reservado (CLS 0).

### 11.3 Cálculo rápido (retirado)

- Se retiró el 12/12/2026: hacía lo mismo que la carga del caso en modo simulación, con menos datos. Lo cargado en la carga sirve después para todo lo demás; lo del cálculo rápido había que volver a cargarlo.
- `/calculo-rapido` lleva a `/caso`, así no se rompen los enlaces guardados. Para probar Iusia sin datos queda «Probar con un caso de ejemplo» en Inicio.

### 11.4 Casos guardados y portada del caso

- **Lista:** buscar por caso o cliente, filtrar por estado (borrador, calculado, desactualizado), cliente y responsable, y una tabla con caso y trámite, cliente, etapa, estado, responsable, modificado y acciones. **Toda la fila abre el caso**; archivar y restaurar van en el menú de la fila. En móvil, tarjetas con el nombre, el estado, el cliente, la etapa, el responsable y la fecha.
- **Los números de la actividad** (T-210, §21.1bc): cinco, arriba de los filtros. Cada uno es un filtro de la tabla y cuenta sus filas. Elegido, una línea dice qué cuenta y ofrece **Ver todos**. La fila repite el motivo debajo del estado.
- **Portada:**
  - el nombre del caso, el trámite, la última modificación y el estado; debajo, el cliente y el responsable, con «Asignar cliente» o «Cambiar»;
  - las seis etapas en una franja horizontal, como el hilo, con su fecha, su versión de datos y la siguiente destacada;
  - **Abrir y continuar**, **Ir a la carga** y, si está desactualizado, **Recalcular desde la revisión**;
  - una etapa con constancia lleva «Con constancia» con el escudo, en el tono positivo;
  - **Constancias de cálculo** (T-60): la cuenta corriente del caso, de la más nueva a la más vieja. Cada fila dice el cálculo, cuándo, quién («Persona que ya no está en el estudio» si dejó la cuenta), los datos y el motor, y su código, que lleva a la verificación. Se ven 6 y el resto a pedido. En la demostración (mock) explica que los cálculos no se sellan: un código inventado no se podría verificar.
  - **Reproducir y comparar** (T-63): cada constancia lleva **Reproducir** y, si hay otra del mismo cálculo, **Comparar**. Las dos abren un panel debajo de la lista, con el título enfocado y **Cerrar**, que devuelve el foco al botón; la constancia elegida se tiñe con el acento.
    - **Reproducir:** el servidor vuelve a correr la solicitud sellada con el motor y los datos de hoy. El veredicto es «Da idéntico» (tono positivo, escudo) o «Hoy da distinto» (ámbar, triángulo), con qué cambió: el motor (versión de y a) o los datos oficiales. Debajo, las versiones de cada lado y, si algo cambió, las diferencias. Un aviso del servidor (mismo motor y mismos datos que no dan idéntico) va en tono de peligro.
    - **Comparar:** dos selectores, «Constancia A» y «Constancia B», con las del mismo cálculo; por defecto B es la de la fila y A, la anterior. Elegir la misma en los dos lados no consulta y lo dice.
    - **Vista de diferencias**, en este orden: un resumen con el total del cálculo (A → B y la diferencia en una píldora), la solicitud, los datos oficiales y el motor; la solicitud dato por dato; las tablas oficiales que cambiaron (archivo, filas y hasta qué período); y el resultado: los datos que cambian, las listas de textos (las advertencias, con «Ahora dice» y «Ya no dice»), el paso a paso (valor de cada lado, diferencia y las fórmulas y normas que cambian) y el mes por mes (12 meses y el resto a pedido).
    - **Las cifras y las diferencias son de la API.** El frontend nombra cada dato por su ruta («Tramos de la sentencia › 1.º › Hasta», «Haberes cobrados › 03/2024 › Monto»), da formato y escribe el signo («+ $ 246.931,57», «− $ 15.431,40»), sin restar. Ningún color dice si una diferencia «es buena»: la diferencia va en neutro; «Cambia» en ámbar, «Nuevo» en tinta y «Ya no está» en el tono de prescripto, siempre con su rótulo.
    - Los números van a la derecha y en una línea; un texto largo, a la izquierda y cortado, para que los importes no se vayan de la vista.
  - **Entregas** (T-210): qué se imprimió o descargó, quién y cuándo, y si es «Del último cálculo» o «De un cálculo anterior». Se ven 5 y el resto plegado. Un borrador sin resultados no la muestra.
  - **Quién puede verlo y cambiarlo** (T-204): una fila por persona, con «Lo ve» o «Lo ve y lo cambia» (y «No lo ve» si es reservado). Quien lo lleva y el titular lo eligen en un desplegable que guarda al cambiar; los demás lo leen. **Reservar** y **Abrir al estudio** preguntan antes y dicen con nombres quién lo va a ver. No aparece en un estudio de una sola persona.
- **Solo lectura** (T-204): un caso que la persona ve pero no puede cambiar lo dice en la portada, al abrirlo y en la barra del caso, siempre con quién lo lleva. Se recorre entero. En lugar de «Guardar» va **Guardar una copia**, y no se muestran las acciones que el servidor negaría.
- **Un caso reservado lleva un candado** junto a su nombre en toda lista, en el chip de la barra superior y en la portada, con «Reservado» para el lector de pantalla.
- **Guardar sella** (T-58): el servidor vuelve a correr cada cálculo de la etapa (la comparación es el haber con el otro criterio; la movilidad, el escenario legal y el de la sentencia) y el resultado guardado cita sus constancias. Si una corrida ya no se puede sellar (faltan datos o la solicitud no llegó completa), la etapa se guarda sin constancia, como antes.
- **Modo privado:** desenfoca los nombres de los otros casos.

### 11.5 Carga del caso

- **Propósito:** cargar una sola vez lo que necesita el cálculo, con la menor fricción posible.
- **Arriba:** un encabezado compacto, con **Caso nuevo** a la derecha, y la línea «¿Es otra prestación?», con accesos a retiro y pensión.
- **Caso nuevo** pide confirmación. Un caso guardado queda guardado (con la casilla «Archivarlo también»); uno sin guardar se descarta. La carga vuelve a empezar vacía. «Nuevo caso», en Casos, también la vacía.
- **Dejar un caso nunca pierde nada en silencio (E1-06):** abrir otro, empezar uno nuevo, archivarlo o salir de la cuenta guarda antes el borrador. Si queda algo sin guardar, pregunta: «Volver al caso», «Seguir sin guardar» o «Guardar y seguir». Cerrar o recargar la pestaña muestra el aviso del navegador.
- **Borrador automático:** con sesión, la carga se guarda sola como borrador 1,5 s después del último cambio, sin sellar resultados (cada sello es una constancia para siempre: se sella con «Guardar»).
  - Sin caso abierto, se crea en cuanto hay datos: servicios, remuneraciones, fechas o un resultado. Lleva el nombre elegido de la Historia Laboral o «Borrador del 6 de diciembre». Pasar de paso no crea nada, y el caso de ejemplo no se guarda.
  - Junto a «Guardar», el estado: «Guardando el borrador…», «Borrador guardado» o «Borrador sin guardar», con un punto del color del estado. Un conflicto o una sesión vencida lo pausan y se avisan una vez, sin abrir el reingreso.
  - En pausa, el estado es un botón con la salida, también en móvil: «Revisar cambios» o «Volver a ingresar». Si el caso no está más o ya no se puede cambiar, «Guardar» pasa a ser «Guardar una copia» (E4-02). Sin conexión vuelve a intentar solo.
  - Mirar un caso no es cambiarlo: pasar de paso o entrar a otra pantalla no crea una versión.
- **Dos sesiones sobre el mismo caso:** si lo de la otra se perdería, no se guarda encima. El diálogo «… cambió en otra sesión» muestra por sección el dato en tu pantalla, el guardado y de qué lado cambió (con texto, no solo con color). Tres salidas: «Guardar lo mío aparte» (la primera, porque no pierde nada), «Reemplazar con lo mío» y «Usar la guardada». «Decidir después» no cambia nada.
- **Después de recargar o reingresar**, la pantalla arranca vacía y, junto a «Guardar», ofrece **Retomar** el último caso propio de las últimas 12 horas. Lo trae del servidor: nada del caso queda en el navegador.
- **Paso 1 · Datos del caso:**
  - **Importar la Historia Laboral:** PDF o fotos, leídos en el navegador. Con el caso vacío es la primera opción, destacada; con datos, una línea con lo importado y **Importar otra** (en los pasos 1 a 3; nunca en la revisión). Cada fila queda *lista*, *para revisar* (con su motivo) u *omitida*.
    - Propone, cada uno con su casilla, el **nombre del caso** (el apellido y nombre del documento) y la **fecha de cese** (el fin del último servicio listo con aportes). Marcadas si el caso no los tiene; sin marcar si tiene otro.
    - **Agregar al caso** suma servicios y remuneraciones directo: no hay CSV que bajar y volver a subir.
    - Las secciones informativas (plan de pagos, desempleo, blanqueo…) van en un renglón por sección; el plan de pagos suma un aviso que lleva a Moratoria.
  - Si el motor dice que falta algo en la **fecha de cese** (por ejemplo, ninguna remuneración en los 120 meses anteriores), la revisión ofrece **Corregir la fecha de cese**, que vuelve a este paso con el aviso en el campo.
  - **Prestación y fechas:** prestación, criterio, alta y cese.
  - **Afiliado:** sexo y nacimiento.
  - **Solo si corresponde** (`Agregados`): el régimen de jubilación, los hijos, las otras jubilaciones o pensiones y la zona austral, cada uno con su valor de hoy.
- **Paso «Régimen»** (solo con un régimen especial, entre «Datos del caso» y «Servicios»):
  - la **base del haber**: la remuneración del cargo al cese (docente, universitario, investigador) o el promedio de 120 remuneraciones (magistratura y servicio exterior), con el cargo al cese como límite opcional;
  - los **cargos** con sus períodos, como grupos repetibles («Cargo 1», «Cargo 2»), con la regla del régimen como ayuda;
  - la **simultaneidad universitaria**: mejor cargo, horas semanales y períodos simultáneos;
  - los **requisitos propios**: años en el régimen y frente a alumnos, años continuos, último cese, los cinco años previos en el país. Los opcionales sin dato no viajan;
  - el **título de ejecución**, con el tono judicial (borde, `legend` e ícono `Scale`), detrás de la casilla «Hay una sentencia firme que fija el haber»: tribunal, autos, fecha de la sentencia, fecha en que quedó firme, alcance y dónde lo dispone la sentencia.
- **Paso 2 · Servicios:**
  - desde, hasta, tipo, aportes, régimen diferencial y moratoria. Al pie, «Desde una planilla» (§11.5b);
  - con servicios diferenciales en tareas penosas, discapacidad o ceguera, se elige la **actividad del catálogo** (`GET /v1/regimenes-diferenciales`). Una tarjeta muestra la edad, los años, el método, la modalidad, cada regla con su norma y su fuente, «Cómo se prueba» y la contribución adicional;
  - las 29 actividades de tareas penosas van por rubro, con un buscador (§21.1ab). Si los servicios son de actividades distintas, se elige una por servicio (§21.1ah). Con cámaras frías, lugares insalubres u «Otra actividad» se puede cargar la declaración de insalubridad de cada servicio;
  - «Otra actividad» abre los requisitos declarados. Construcción y rural muestran las reglas de su única actividad;
  - la fecha de la solicitud aparece solo cuando define una ventana (construcción y discapacidad).
- **Paso 3 · Remuneraciones:** mensuales (con el SAC aparte, en un libro de 12 filas y el resto a pedido) o simulación con promedio.
- **Paso 4 · Revisión:** la solicitud tal como viajará, la descarga en JSON y **Calcular haber inicial**.
- **Al costado:** la ficha del borrador (con el criterio y el régimen) y los montos publicados resumidos.
- **Reglas:**
  - el nombre, el DNI y el CUIL del documento importado no se guardan (§17);
  - lo que está para revisar nunca entra solo;
  - el borrador guarda los campos de todas las modalidades de un régimen: cambiar de base o de régimen y volver no borra lo cargado. Viaja solo la modalidad elegida;
  - el paso «Régimen» ocupa la posición 0,5 de `carga.paso`: los casos guardados antes de que existiera siguen abriendo en su paso.

### 11.6 Haber inicial

- **Veredicto:**
  - «Haber inicial bruto informado», el valor facial y el sello «Datos de {version_datos}»;
  - el alta, los años computados y el cobro del mes;
  - un chip si hay tope;
  - **Proyectar con movilidad**, con Elsa festejando solo con un cálculo nuevo.
- **Componentes y topes:** PBU, PC y PAP con años e importe, el haber sin topes, el mínimo y el máximo.
- **Régimen especial:** el bloque propio, con las filas que informe la API:
  - el porcentaje, la base, el haber general otorgado y el suplemento;
  - el límite del cargo;
  - la deducción del art. 9 ap. 2 con su escala;
  - con simultaneidad: los años, el porcentaje y el adicional, en lugar del suplemento;
  - el alcance del título de ejecución, en un aviso con el tono judicial.
- **Régimen diferencial:**
  - la actividad, el método y de qué régimen son los requisitos;
  - los años equivalentes y la edad exigida;
  - los años compensados (rural) y los meses en la ventana («108 de 180»), con su fin.
  - Con los requisitos del régimen general, un aviso lo dice y la sección se titula «Requisitos del régimen general (art. 19)»; si no, «Requisitos del régimen diferencial».
- **Después:**
  - las anclas, como pestañas que marcan el apartado a la vista;
  - el **cobro del mes**, con «Cómo se calcula»;
  - **¿Conviene cesar otro mes?** (§21.1v), con un botón que pide las fechas de cese a la API;
  - los **requisitos**: los cumplidos en una línea; los incumplidos, abiertos y con su salida (la moratoria, si faltan servicios);
  - las **advertencias**, en ámbar;
  - la **trazabilidad**, cerrada.
- **Comparación de criterios:**
  - oficial (jade) y judicial (violeta) lado a lado, con los pasos alineados por nombre y la marca «Cambia»;
  - las dos cifras sin restarlas, salvo que la API informe la diferencia;
  - la comparación suma la deducción del régimen cuando la hay;
  - en móvil, un control segmentado alterna los criterios.
- **Entregar**, junto al título: un solo botón con menú (Imprimir / Guardar PDF, Descargar Excel con las mismas filas del régimen y Entregar el expediente). Lo mismo en retiro, pensión, movilidad y liquidación.

### 11.7 Retiro por invalidez y pensión por fallecimiento

- **Retiro**, en dos pasos:
  1. el afiliado, la fecha de invalidez, la incapacidad dictaminada (un dato de salud, §17) y la condición del aportante, declarada;
  2. el ingreso base (60 meses o simulado) y la concurrencia, en «Solo si corresponde».
  - El resultado trae el ingreso base, los meses, el porcentaje, el haber con sus topes, el cobro del mes y la trazabilidad.
- **Régimen especial** del cargo o del causante, en las dos: §21.1ag.
- **Pensión:**
  - el causante (jubilado o en actividad), las fechas y hasta 20 beneficiarios, con vínculo, nacimiento, convivencia o incapacidad. Cada beneficiario es una tarjeta compacta (vínculo y datos clave) que se expande al editar, y una con error queda abierta;
  - el resultado trae la pensión del grupo, la prorrata y, por beneficiario, el derecho y su fundamento, la parte legal, la parte aplicada y el importe («Ver la parte de cada uno»).
- **Reglas:**
  - el hilo del caso nombra la etapa con la prestación («Retiro por invalidez», «Pensión»);
  - la condición del aportante nunca se deduce.

### 11.8 Moratoria

- **Propósito:** cuando faltan años de servicio, ver qué meses se pueden regularizar y con qué ley.
- Toma los datos de la carga y pide la fecha de la solicitud y las cuotas de la Unidad de Pago.
- **Barra de meses:** lo que tiene y lo que cubre el plan, con los tonos de estado y su leyenda.
- **Una tarjeta por régimen disponible** (Ley 24.476, Unidad de Pago y UCAP), primero los disponibles:
  - la disponibilidad y su motivo;
  - los meses, el valor del mes, la deuda y las cuotas;
  - **lo que Iusia no puede comprobar**;
  - el enlace al texto oficial.
- Cada ley es un módulo del tablero, disponible o no: su ficha dice los meses que cubre o por qué no se puede.
- **Sumar los meses del plan al caso** vuelve a la carga sin perder nada.

### 11.9 Movilidad

- **Formulario:**
  - el haber de partida, el período base, el período final y los 30 años de aportes efectivos;
  - los tramos de sentencia, con su fórmula, en el tono judicial. Un tramo fuera de vigencia se marca antes de calcular.
- **Resultado:**
  - el criterio legal frente al escenario de la sentencia;
  - el gráfico: jade continuo y violeta punteado, con la lectura de cada mes con mouse, toque o flechas;
  - los dos haberes finales lado a lado, antes del gráfico y sin restarlos (la diferencia, solo si la API la informa);
  - el detalle mensual con la movilidad, la fórmula, la norma, el bono y el suplemento.
- **Liquidar la sentencia** lleva el haber y los tramos. «Ver ese mes en Movilidad», desde la liquidación, ancla la fila y la resalta 4 s.

### 11.10 Liquidación de sentencias

- **Propósito:** la cifra que se reclama en el juzgado, con cada mes justificado.
- **Formulario**, en tres pasos:
  1. **Sentencia:** alta, haber inicial judicial, reclamo administrativo, fecha de liquidación, aguinaldo y tope declarado inconstitucional;
  2. **Haberes percibidos**, con el suplemento y los subsidios si los cobró. Arriba, «Completar con lo que pagó ANSES»: con el haber del alta, la API calcula la movilidad legal de cada mes hasta la liquidación (`POST /v1/movilidad`) y los importes entran tal como llegan. Al pie, «Desde una planilla»;
  3. **Ajustes**, opcionales: los tramos, los pagos reconocidos (uno por mes), los pagos a cuenta por fecha (hasta 15), el aporte al INSSJP (no descontar, general o ex autónomo) y la tasa de interés (T-102). La tasa usa `TasaInteresSelector`, el mismo de Calculadoras: la pasiva del BCRA viene elegida y no viaja; la ayuda recuerda que, para una deuda previsional, la Corte fijó la pasiva. Elegir otra suma «la tasa … de ARCA» al aviso de ajustes del paso 2.
- **Resultado:**
  - el veredicto es lo que se cobra: el neto si se descontó el aporte, el saldo si hubo pagos a cuenta, y si no, el total. Debajo, la cadena del total al neto (total, pagos a cuenta, saldo y aporte), cada eslabón un dato de `totales`; en el teléfono, dos columnas;
  - con pagos a cuenta, la tabla de su imputación (intereses a la fecha, a intereses, a capital y lo pendiente) y el saldo;
  - el total, el capital retroactivo, los intereses (tasa pasiva del BCRA), el corte de prescripción y el tope;
  - la tabla mensual con percibido, reajustado, diferencia, coeficiente, intereses, aporte al INSSJP (si se pidió) y condición (vigente, prescripto, tope aplicado);
  - la advertencia de «Rapisarda» cuando la quita llega al 15 %.
- Se imprime en **A4 apaisada**.

### 11.11 Entrega del expediente

- **Panel** (lateral en escritorio, hoja en móvil): el formato (PDF o Excel), el alcance (este resultado, el resumen para el cliente o el expediente técnico) y la vista previa de la portada. El resumen es solo PDF.
- **`/entrega`:** lo que se imprime (§16). Arriba se elige «Resumen para el cliente», «Expediente técnico» o «Los dos», con la versión del cálculo. La elección va en la dirección (`?documento=resumen` o `ambos`).
- **«Recomendación del estudio»** se escribe ahí, sale solo en el resumen y se guarda con el caso (`entrega.recomendacion`).
- Cada hoja lleva el foliado «Hoja n de m» abajo a la derecha.
- Bajo el título de cada hoja, el código de su constancia, su QR y la dirección para verificarla, en el tono positivo (gris al imprimir). Solo si el resultado en pantalla es el que se selló al guardar: un cálculo nuevo sin guardar no lleva el código del anterior, y la pantalla avisa que hay resultados sin constancia.
- **Un resultado suelto** («Imprimir / Guardar PDF», o el panel con alcance «Este resultado»), desde el 2026-12-14: arriba, bajo el título, el mismo bloque de la constancia con su QR (`ConstanciaImpresa`, `.solo-impresion`). Va en haber inicial, retiro, pensión, movilidad y liquidación.
  - En pantalla no se ve: el código está en la portada del caso.
  - Dentro del expediente no se repite (`EnElExpediente`).
  - Con cuentas reales, el menú «Entregar» lo dice: «con el QR de su constancia» si el resultado está sellado, o «Sin QR todavía: guardá el caso para que se selle». La demostración no sella y no dice nada.
- Al descargar, Inés festeja (momento G).

### 11.12 Cuenta

- **Portada de la persona** sobre la noche con la biblioteca grabada: iniciales grandes en el sello, el nombre como título (`h1`), el correo, dos chips (estudio y rol; suscripción y vencimiento, en ámbar si venció) y **Salir**.
- **Secciones** a la izquierda (`role="tablist"`, vertical, flechas arriba y abajo), cada una con ícono, rótulo y propósito; la elegida, teñida de morado con el ícono lleno. Debajo de 56rem es una franja; en el teléfono, ícono arriba y rótulo abajo. Un enlace con `#estudio` o `#preferencias` abre esa sección, también desde el menú de la cuenta.
- **Tarjetas** con ícono, título y una línea de propósito:
  - **Perfil:** nombre; **cómo ingresás** (correo y contraseña, Google, cada uno con su estado); contraseña (actual y nueva, a dos columnas; sin contraseña, «Crear una contraseña» con un solo campo); sesión (cuándo vence); y la baja, en una tarjeta de riesgo con contraseña (o, sin contraseña, el correo de la cuenta escrito) y confirmación explícita, sin deshacer.
  - **Estudio:** la suscripción (estado, fecha y, en la prueba, los días que quedan en una barra); el estudio con sus integrantes (iniciales, nombre, correo y rol); las invitaciones; y, para el titular, **descargar todo lo del estudio** (§21.1bk).
  - **Preferencias:** el tema con una muestra de cada uno; las **animaciones** (Automáticas, Completas o Livianas, §15.5), con una línea que dice cómo están en automático; el sonido del mazo con «Probar», y el modo privado, con interruptores.

### 11.13 Verificación de constancias

- **Propósito:** que un juzgado, un perito o la contraparte comprueben un expediente de Iusia sin cuenta.
- **Pública**, fuera del marco y sin sesión, en su propio chunk: una banda de tinta con la marca y el nombre, y el formulario sobre papel.
- **El código** se acepta como se copie: mayúsculas o minúsculas, con espacios o guiones de más. Con menos de 20 caracteres, avisa sin consultar.
- **Veredicto:** «La constancia es auténtica», con el escudo en el tono positivo, o «La constancia no pasó la comprobación», en el de peligro, y qué falló (el registro o la firma).
- **Datos:** el código, el cálculo, cuándo se emitió, los datos oficiales, el motor (y el commit) y la firma. La firma se comprueba también en el navegador con WebCrypto (Ed25519) y la clave pública: «Comprobada por el servidor y también en este navegador». Sin Ed25519 en el navegador, queda la del servidor.
- **Detalles técnicos** (en una `Solapa`): las huellas de registro, solicitud, respuesta, anterior y datos, la firma y la huella de la clave pública, en mono y cortadas donde haga falta.
- **Nunca** muestra datos de la persona ni importes. Un código que no existe y el límite de consultas (429, con la espera) tienen su aviso.

### 11.14 Índices oficiales

- **Propósito:** ver las series con que calcula el motor (IPC, RIPTE, tasa pasiva del BCRA, ISBIC, remuneraciones e índice de salarios del INDEC), con su fuente, para explicar de dónde sale un coeficiente o una movilidad.
- **En el riel**, al final de «Reajuste y cobro», con su denominación índigo (`--hue-indices`) y la viñeta del ábaco.
- **Controles:** la serie en un grupo de botones (`aria-pressed`) y el período en un desplegable: 12 meses, 24 (por defecto), 5 años o toda la serie. Cada serie se pide una vez (`GET /v1/indices/{serie}`) y el período solo recorta lo que se muestra.
- **Resumen:** la descripción de la serie, para qué la usa el motor, el último dato con su mes, la variación del mes, la cobertura, la unidad y la fuente con su enlace, en una fila propia. Si la API manda una `nota` (dónde se corta la serie, qué aclara el organismo), va debajo de para qué se usa, tal cual.
- **Gráfico:** los valores del período en una línea con su área en el color del módulo, que se descubre de izquierda a derecha. Solo ubica los valores de la API en la pantalla; la tabla es la versión accesible.
- **Mes por mes:** período, valor y variación mensual, de lo más nuevo a lo más viejo, tal como los devuelve la API (`formatDecimal`, sin pasar por un número). Se ven 12 y el resto a pedido.

### 11.15 Comparar escenarios

- **Propósito:** decidir si conviene reclamar y con qué criterio: qué paga cada criterio y cada fallo para el mismo caso, como el cálculo comparativo de los programas del oficio.
- **En el riel**, en «Reajuste y cobro», antes de Liquidación, con su denominación azul (`--hue-comparativo`) y la viñeta del sello. El veredicto del haber inicial ofrece «Comparar escenarios».
- **Formulario:** usa la solicitud con que se calculó el haber (o la de la carga) y no repite datos. Pide la fecha del reclamo y la de liquidación, las dos opcionales («vacía: lo que se reclamaría hoy»), y lo que pagó ANSES: estimarlo con el cálculo legal o usar los haberes de Liquidación. Mientras la persona no eligió nada, propone las fechas y los haberes que el caso ya tiene en Liquidación y dice «La misma que en Liquidación»; lo que vacía o cambia no se vuelve a completar. Si compara con lo cobrado estimado y Liquidación tiene haberes, lo avisa antes del resultado. Sin caso, manda a la carga.
- **Barra del caso** (§3.5), con la etapa «Comparación»: acá también se guarda y se ve el estado del guardado.
- **Resultado** (`POST /v1/comparativo`; la API propone los escenarios):
  - el veredicto: el escenario que más paga, su retroactivo con intereses y su diferencia por mes, en pesos y en %, tal como llegan;
  - la tabla: una fila por escenario con el nombre, qué cambia, el haber inicial, el del último mes, la diferencia y el retroactivo, con una barra que solo ubica el total de la API en proporción al mayor. El de mayor retroactivo lleva su pill y el borde del módulo. Un escenario sin datos ocupa su fila con el motivo;
  - «No se comparan»: los escenarios que no aplican al caso, con el motivo;
  - el bono en las dos partes (§21.1bi);
  - el detalle de cada escenario, que se elige en «Cada escenario, por dentro» o tocándolo en el gráfico: capital, intereses, total, la mayor quita del tope (con «Llega al 15 %»), los avisos y la trazabilidad. **Liquidar este escenario** lleva a Liquidación el haber inicial, los tramos, el tope y las fechas.
- El frontend no resta ni compara importes: el mayor, las diferencias y los porcentajes vienen de la API.

### 11.16 Calculadoras

- **Propósito:** las cuentas sueltas de todos los días (guía del backend B-25): los intereses de una lista de importes hasta una fecha, y la actualización de importes de un mes a otro.
- **En el riel**, en «Reajuste y cobro», entre Liquidación e Índices, con su denominación ocre (`--hue-calculadoras`) y la viñeta del ábaco.
- **Cuatro herramientas** en un selector segmentado, «Intereses», «Actualizar importes», «Monedas anteriores» (§21.1bl) y «Montos de un período»; cada una guarda su borrador y su resultado en el caso.
  - **Intereses** (`POST /v1/intereses`): fecha de liquidación, la tasa (`TasaInteresSelector`, T-102) y filas de fecha, importe y concepto opcional. La ayuda remite a la liquidación cuando hay sentencia.
  - **La tasa** es un grupo de opciones: la pasiva del BCRA (por defecto), la resarcitoria y la punitoria de ARCA. Cada opción muestra su nombre, la norma que la funda y una línea de para qué sirve (`features/intereses/tasasInteres.ts`). La norma de cada período aplicado y la tasa vigente llegan en la trazabilidad de la API, no en la pantalla.
  - **Actualizar importes** (`POST /v1/actualizacion`): serie (las seis que acepta la API, con su cobertura en la ayuda), período de destino y filas de mes, importe y concepto. La ayuda aclara que no es la movilidad legal.
  - Las filas se cargan a mano o se pegan desde una planilla («Desde una planilla»), hasta 600. Cada fila es un grupo «Fila N» para que su nombre no se confunda con el del campo «Importe N».
  - **Montos de un período** (`GET /v1/montos/{periodo}`, contrato T-94; `MontosDelPeriodo.tsx`): un mes, desde abril 1995. El resultado muestra el haber mínimo, el máximo y la PBU como tres indicadores, las notas de la tabla y una tabla con concepto, monto, norma (enlace a la fuente) y «Rige desde». Suma la PUAM (desde 2016-07), la movilidad con su IPC de referencia (desde 2024-07), el bono y el SMVM solo si la API los manda. Al pie, la norma general y el sitio donde se leyó. Fuera de la cobertura, el aviso de datos faltantes con el mensaje de la API. No calcula ni valida la cobertura: el rango lo dice la API.
- **Resultado:** veredicto con el total y el sello de la tasa (su nombre y la fecha) o la serie, tres indicadores, las advertencias, la tabla con el coeficiente (p3) y los totales al pie, la trazabilidad y «Entregar» con el Excel. La pantalla no calcula: coeficientes, intereses y totales vienen de la API.

### 11.17 El sitio público

La presentación de Iusia vive en [`sitio/`](../../../sitio/README.md), un proyecto de Astro que no comparte código con la aplicación y se publica por separado. Su diseño está en [`sitio/DESIGN.md`](../../../sitio/DESIGN.md).

- **La raíz de la aplicación** lleva a `/inicio` y, sin sesión, al ingreso.
- **Lo que tiene que seguir igual en los dos lados:** la marca, el violeta, las letras, los grabados, la pluma y el tono de cada herramienta. Si cambia acá, se cambia también en `sitio/src/estilos/base.css`.
- **Lo que promete el sitio** es lo que la aplicación hace. Una función nueva o que cambia se revisa en `sitio/src/contenido/`.
- **El sitio enlaza a:** `/crear-cuenta`, `/ingresar?volver=…` y `/verificacion`. Si una de esas direcciones cambia, avisar.

### 11.18 Clientes

`/clientes` y `/clientes/:id`, en el grupo «Caso» del riel, con el color y la viñeta de los casos.

- **Lista:** búsqueda por nombre, sin acentos, o por CUIL; nombre, CUIL y cuántos casos activos tiene. Toda la fila abre la ficha. Si dos se llaman igual, la fila lo dice.
- **Ficha:** los datos arriba, con «Editar» a la vista y «Borrar cliente» en el menú, solo para el titular. Debajo, sus casos con etapa, estado y responsable.
- **Tres formas de sumar un caso:** «Nuevo caso», que queda a su nombre al guardarse; «Vincular un caso», que ofrece los que no tienen cliente, con los parecidos primero; o «Asignar cliente» desde la portada del caso.
- **Quitar un caso** ofrece «Deshacer». Borrar el cliente avisa cuántos casos quedan sin cliente.
- **En Casos guardados,** la búsqueda mira también el cliente, y los filtros de cliente y responsable aparecen si hay más de una opción para elegir.
- **En papel y en las planillas** se nombra «Cliente · Caso»; si se llaman igual, una sola vez.

### 11.19 Agenda

`/agenda`, primera del grupo «Caso» del riel, con el color de los casos y la viñeta del reloj.

- **Propósito:** qué venció, qué es para hoy, qué viene y qué no tiene quien lo haga, en los casos que la persona puede ver.
- **Orden:** Vencidas, Para hoy, En los próximos 7 días, Más adelante y Sin fecha. Un grupo vacío no aparece. Arriba, una línea con las cuentas y «Ver N tareas sin responsable».
- **Fila:** casilla, título, caso, responsable, nota y, a la derecha, cuándo vence con el día de la semana. En el teléfono, primero la fecha.
- **La fecha siempre dice quién la puso, cuándo y su origen.** La pantalla avisa que Iusia no calcula plazos, y no propone ninguno.
- **Completar es en el lugar:** la pluma tilda y tacha, y la fila queda donde estaba y se puede desmarcar. Con todo hecho, la agenda recibe el sello «Al día». Editar, reasignar y borrar van en el menú, solo para quien puede cambiar el caso.
- **En la portada del caso** va la misma lista, sin repetir el caso, con «Hechas» plegado.
- **En Inicio**, junto a la fecha del día: «2 tareas vencidas y 1 para hoy», solo lo propio y lo que no tiene responsable. Sin nada de eso, no aparece.

### 11.20 La guía

Enseña sobre la aplicación de verdad, no sobre dibujos de la aplicación. Está en `features/guia/` y viaja en su propio chunk.

- **Se abre desde «Guía»**, en la barra de arriba de cualquier pantalla: «Cómo se usa esta pantalla», «Recorrer un caso completo» y «Todas las herramientas». También desde el buscador y desde Inicio, si no hay casos.
- **La guía viva** (`GuiaViva.tsx`) ilumina una parte de la pantalla y pone al lado una tarjeta con un título y dos oraciones como mucho.
  - **No bloquea nada:** la pantalla sigue andando. Si la persona se va por su cuenta, el recorrido queda en pausa y se puede retomar.
  - **Hacer de verdad también avanza:** en «Revisá y calculá», tocar el botón iluminado o el de la tarjeta es lo mismo.
  - La tarjeta va al primer costado donde entra sin tapar lo iluminado. En el teléfono va al pie, o arriba si lo que señala está abajo.
  - El foco va al título en cada paso. Escape termina y devuelve el foco. Con las flechas se pasa de un paso a otro y, en el teléfono, también con el dedo.
- **La pluma** (`escena.ts`, `Pluma.tsx`) es quien guía. No es un personaje: es la herramienta de la casa, la misma de los grabados.
  - **Dibuja el marco** de lo iluminado de un trazo, con la punta en el extremo de la línea, y después pasa por lo que importa (`recorre`), que se recuadra en tinta y se borra.
  - **Escribe el caso de verdad** (`demostracion.ts`): en el recorrido completo los campos arrancan vacíos y se completan delante de la persona, en la pantalla real. Si se avanza, se cierra o se toca la pantalla antes de que termine, lo que faltaba queda escrito: nunca se ve un ejemplo a medias.
  - En el primer paso trae la hoja de la Historia Laboral; en «Entregalo», abre el menú; al final, firma y el lacre sella la tarjeta, con el golpe del mazo si el sonido está activado.
  - Descansa en la esquina del marco, afuera: nunca queda encima de un dato.
- **El fundamento se abre de verdad:** la pluma toca «Ver fundamento», la luz pasa a la ventana y recorre la cuenta, la norma y los criterios. Mientras dura la guía, `Dialogo` se muestra como `popover` (`data-guia-abre`), sin bloquear la página: la tarjeta sigue a mano. Al seguir, se cierra.
- **«Cambiá un dato y mirá»** (`Probar.tsx`) rehace el haber del ejemplo con otro dato: lo hace la pluma una vez y después la persona. El importe lo da siempre el servidor. Uno de los datos deja de cumplir los requisitos a propósito: se ve cómo se avisa. Al dejar el paso, el ejemplo vuelve a quedar como estaba.
- **Las doce herramientas se ven funcionando** (`enVivo`). La pluma carga datos ficticios, se calcula y se recorre el resultado. Cada ejemplo está elegido para que haya algo que ver: en comparar, alguien que se jubiló en 2015; en encuadre, una docente con años comunes; en «Comparar con ANSES», un detalle con tres errores; en la pensión, un hijo mayor que no tiene derecho.
  - Haber inicial empieza con el caso ya calculado (`preparar`) y los índices, que son públicos, se muestran como están.
  - Lo que una pantalla guarda ella y no el caso (Moratoria) se completa en el campo (`Trazo.pone`), como si lo escribiera la persona.
  - **Solo si la persona no tiene nada cargado** (`hayAlgoPropio`). Con algo propio, en cualquier pantalla, la guía señala las partes y no escribe (`porPantalla`).
  - Al terminar, «Usarla con lo mío» saca los datos de ejemplo y deja la pantalla vacía. Debajo ofrece dos herramientas que todavía no se vieron.
- **Las pantallas del estudio también tienen la suya** (`recorridosDelEstudio.ts`): casos y papelera, portada del caso, clientes, agenda, entrega y cuenta. Ahí los datos son los de la persona: la guía abre menús y pestañas, pero **no crea, mueve ni borra nada**.
  - **La escena chica** (`Escenita.tsx`) muestra, dentro de la tarjeta, lo que no conviene hacer con un caso real: la pluma lleva un caso a la papelera y lo restaura, marca una tarea, reserva un caso o comprueba un papel. Es un dibujo, oculto para el lector de pantalla: lo que explica está en el texto.
  - **Pestañas y módulos** (`Paso.vista`): la pluma toca la que hace falta. Al cerrar, la pantalla vuelve a como estaba.
- **La guía sabe qué se está mirando.** Con la papelera abierta, lo primero que ofrece es «Cómo funciona la papelera» (`tema`). Si la pantalla tiene varias partes, el menú suma atajos para ir directo a una (`atajo`). El menú de la cuenta tiene «Cómo funciona tu cuenta». En pausa, se puede ver la de la pantalla donde se está.
- **Lo que estaba a medio cargar vuelve.** Una liquidación o una calculadora empezada no es un caso que se guarde solo: si se abre el recorrido completo, se aparta en memoria y vuelve al cerrarlo. Al salir de la cuenta se olvida, junto con el recorrido (`olvidarGuia`): era de esa persona.
- **Cada momento tiene su grabado**, tenue, en la esquina de la tarjeta: el mismo de su pantalla. En el recorrido completo la tarjeta nombra el momento (Cargar, Calcular, Entender, Seguir, Entregar). Tocar un tramo ya hecho de la barra vuelve a ese paso.
- **Se retoma:** si el recorrido completo se cierra a mitad de camino, la guía de herramientas ofrece seguir desde ese paso mientras el ejemplo siga en memoria.
- **«Reproducir»** pasa los pasos solo, cuando hubo tiempo de leer y la pluma terminó. El tramo de la barra se llena mientras tanto. Se pausa en cualquier momento.
- **Con movimiento reducido o en modo liviano** no hay pluma ni viajes: cada cosa aparece en su lugar y el ejemplo ya está escrito. «Reproducir» funciona igual.
- **Un paso que en esa pantalla no existe** (el menú lateral en el teléfono) se saltea en el momento, sin mostrarse.
- **El caso de ejemplo** es el ficticio del contrato. No se guarda, ni solo ni a mano, y se dice en la barra de arriba y en la del caso. Antes de cargarlo, cuida el caso que haya (E1-06).
- **Los recorridos** están en `recorridos.ts`: el del primer caso, de la carga a la entrega, uno corto por pantalla y los que se ven funcionando. Cada paso señala un selector real. `tests/e2e/guia.spec.ts` los recorre todos: si una pantalla cambia y un paso queda señalando la nada, falla.
- **La guía de herramientas** (`/guia`) lista las doce con su pregunta, qué necesita y qué da, y abajo lo que organiza el estudio: casos, clientes, agenda y cuenta. Se filtra por lo que se tiene a mano: las fichas viajan a su lugar nuevo. «Ver cómo se usa» abre la pantalla con su recorrido, y las que la persona ya vio dicen «Vista» (`iusia-guia-vistos`, en el equipo: es una preferencia, no tiene nada del caso: de la portada de un caso guarda `/casos/:id`, sin decir cuál).
- **Motion**: la guía usa `motion/mini` y el resorte `spring`, no `motion/react`. La guía viva pesa 19 kB comprimidos y se baja recién al abrirla. Se descartaron las librerías de recorridos: driver.js y Joyride solo iluminan y muestran un cartel, y Shepherd e Intro.js piden licencia comercial. GSAP y anime.js pesan más y hacen lo mismo que ya da Motion.
- **Fluidez** medida en la versión final: 155 cuadros por segundo o más en una computadora normal y de 47 a 68 con el procesador frenado cuatro veces (2026-12-23). Cuatro vueltas seguidas no acumulan memoria.
- **Voz:** dice para qué sirve, no cómo está hecho. Nada de «la API», «el motor» ni «JSON».

---

## 12. Componentes

### 12.1 Inventario y estados

Todo componente interactivo implementa reposo, hover, foco visible, presionado, deshabilitado, cargando y error (cuando aplique).

| Componente | Notas |
| --- | --- |
| **Botón** | Primario morado Iusia (uno por zona), secundario con borde, fantasma y peligro. Alto mínimo de 44 px. Sobre la noche: el primario en `--text-on-ink-accent` con texto noche, y el secundario translúcido con borde lila |
| **Campo de texto** | Etiqueta visible arriba, ayuda debajo y error con ícono. Montos con `inputmode="decimal"`, períodos `AAAA-MM` y validación al salir del campo |
| **Casilla y opción** (`styles/marcas.css`) | Todo `input` de la plataforma, sin una clase. La casilla se tilda de un trazo que se pasa apenas del cuadro; la opción elegida queda encerrada a mano; la fila se tiñe desde la marca. Al señalarla, la tilde se insinúa. Verde solo para lo hecho (`--marca-tinta`), nunca del color del módulo: en Liquidación se leería como un error |
| **Interruptor** (`.interruptor`) | La perilla se estira al apretarla, llega con envión y muestra la tilde |
| **Marcado** (`Marcado`) | Subraya o encierra algo a mano. Con `clave`, la primera vez de la visita viene la pluma (§15.7). Uno por pantalla, además del título |
| **Dato opcional** (`Agregado`, `Agregados`) | Una ficha con su ícono, su valor de hoy y un «+». Las que comparten formulario van juntas en «Solo si corresponde» y se acomodan. Se abre sola con valor o error |
| **Subformulario condicional** | Una casilla o una opción que abre un `fieldset` con su explicación arriba (título de ejecución, simultaneidad). Sus campos viajan solo si está activo |
| **Grupo repetible** | Un `fieldset` por fila («Cargo 1», «Período simultáneo 2»), con «Quitar» y un botón «Agregar…» al pie |
| **Tarjeta de reglas** | La actividad diferencial elegida: edad, años, método, modalidad y cada regla con su `NormBadge`. Si el catálogo los trae, «Cómo se prueba» y la contribución adicional |
| **Selector con buscador** (`ActivityPicker`) | Combobox con lista agrupada: se escribe en el campo, se recorre con las flechas y se elige con Enter. Abre hacia arriba si abajo no entra |
| **Desplegable** (`.campo-desplegable`) | Un `select` nativo con la flecha de la casa, la misma del selector con buscador |
| **Desde una planilla** (`PlanillaInput`, `.planilla`) | Un `Agregado` al pie de la lista. Adentro, las columnas esperadas, un campo para pegar lo copiado de Excel o Google Sheets y, como alternativa, el botón de archivo CSV. El estado aparece debajo solo si hay mensaje |
| **Atajo a datos del caso** (`.atajo-carga`) | Una fila con el ícono del módulo, qué hay y un botón: «Usar las de la carga», «Completar los haberes» |
| **Importar la Historia Laboral** | Zona para soltar el archivo, lectura en el navegador con progreso cancelable y filas lista / para revisar / omitida |
| **Control segmentado** (`.segmented-group`, `.casos-pestanas`) | Filtros de vista y densidad. La elegida se desliza hasta la nueva; donde el navegador no sabe anclar, cambia en el lugar |
| **Pill de estado** (`StatusPill`) | Ícono más texto, en los seis tonos semánticos |
| **NormBadge** | Norma compacta y enlace a la fuente oficial |
| **Resumen de errores** | Recibe el foco y lista los campos por su nombre, con enlaces. El mensaje queda junto al campo |
| **Datos rechazados** (`DatosRechazados`) | Lo que el motor no aceptó: el nombre del dato como lo ve la persona, el motivo en español y «Corregir «…»», que cambia de paso si hace falta y deja el foco en el campo. Nunca la ruta interna ni un mensaje en inglés Si el dato se carga en otra pantalla, «Corregir «…» en Liquidación» lleva ahí con el dato marcado (`enOtraPantalla` y `useLlegaPorCorregir`). |
| **Ayuda de campo** (`ayuda` en `CaseInput` y `CaseSelect`) | Un «?» junto a la etiqueta, con 44 px de área de toque. Abre debajo qué cambia con el dato y un ejemplo, y queda abierta. Solo en los campos que mueven el resultado; los textos están en `features/caso/ayudas.ts` |
| **Ver fundamento** (`VerFundamento`) | Botón junto a cada importe final. Un diálogo con la fórmula, la norma y su fuente, el período, los datos y si los criterios están validados. El paso sale de la trazabilidad por su valor: si la respuesta no lo trae, se dice |
| **Reparto** (`Reparto`) | De qué está hecho un importe: barra repartida y partes que se tocan (§21.1bq) |
| **Tablero** (`Tablero`) | El detalle de un resultado, en módulos que se eligen (§21.1bu) |
| **Fichero** (`Fichero`) | Una lista y su lectura al lado: los pasos, los criterios (§21.1bu) |
| **Vistas** (`Vistas`) | Lo mismo en gráfico o en tabla, en el mismo lugar (§21.1bu) |
| **Solapa** (`Solapa`) | Algo más para leer, a pedido (§21.1bu) |
| **Requisitos medidos** (`RequisitosMedidos`) | Lo que tiene y lo que se exige, en una barra con su marca (§21.1bu) |
| **Miniaturas** (`Miniaturas.tsx`) | Los dibujos de las fichas (§21.1bu) |
| **Lectura** (`Lectura`) | Lo que dice un gráfico en el punto elegido, en grande (§21.1br) |
| **Mesa** (`Mesa` y `useMesa`) | Los datos y su resultado: se pliegan al calcular, y al cambiar uno la cuenta se rehace (§21.1bs) |
| **Año de la planilla** (`FilaDeAnio` y `usePorAnio`) | Los meses de un año, plegados en una fila con sus barras (§21.1bs) |
| **Regleta** (`Regleta`) | Acerca un tramo de un gráfico largo (§21.1bs) |
| **Tira de meses** (`TiraDeMeses`) | Los meses cargados y los que faltan, para ir a uno (§21.1bs) |
| **Veredicto** (`VerdictAmount`) | Valor facial, rúbrica, sello de la versión, datos clave, chips y siguiente paso |
| **Pasos de la cuenta** (`StepTraceList`) | Un `Fichero` numerado: el primero a la vista |
| **Cobro del mes** | Haber, suplemento, bono y total del mes de la API. Sin `total_mensual`, no hay fila de total |
| **Montos publicados** | Completo o `compact` (tres cifras y la tabla en una `Solapa`). Las cifras se acomodan al contenedor y nunca se cortan |
| **Mosaico de denominación** (`.denominacion`) | Ícono del módulo, nombre y una línea. El ícono se llena del tono al pasar el mouse |
| **Encabezado de pantalla** (`PageHeader`) | Ícono del módulo, `h1`, propósito y, opcional, acciones a la derecha y un enlace de vuelta. Es el foco de destino al navegar |
| **Pasos de formulario** (`FormSteps`) | Número y nombre de cada paso; el actual con `aria-current="step"`. En contenedores angostos, una fila de números y el nombre del actual |
| **Menú Entregar** (`ExportToolbar`) | Un botón con menú: imprimir, Excel y expediente. El menú aparece desde su botón |
| **Menú de fila** (`RowMenu`) | «⋯» con las acciones secundarias de un registro (archivar, restaurar) |
| **Casos recientes** | Tres filas al pie de Inicio, con sesión |
| **Hilo del caso** | Abajo a la izquierda: etapas con estado y enlaces, y «Guardar caso» |
| **Botón** | Cuatro clases: `.boton-principal`, `.boton`, `.boton-chico` y `.boton-texto` (§21.1bt) |
| **Placa** (`.result-primary`) | El resultado, igual en todas las pantallas: rótulo, importe o frase, fundamento y qué sigue (§21.1bt) |
| **Siguiente paso** | Botón blanco al pie de la placa (`NextStep` o `.placa-sigue`) y aviso en el destino (`.handoff-note`) |
| **Comparación de criterios** | Columnas oficial y judicial con su color y su rótulo, pasos alineados y la marca «Cambia» |
| **Panel de entrega** | Formato, alcance y la portada arriba de los papeles en abanico; al cambiar el alcance llega otra |
| **Diálogo** (`Dialogo`) | `<dialog>` nativo, para acciones destructivas, reingresar a la sesión, resolver un conflicto o ver el fundamento. Nunca la primera opción |
| **Botón de Google** (`BotonGoogle`) | «Continuar con Google» con los colores de las pautas de Google (claro u oscuro según el tema) y la «G» sin tocar. Ancho completo en el acceso, debajo del principal; en el diálogo de reingreso, para las cuentas con Google |
| **Hoja inferior** (`xs`) y **panel lateral** | Detalle de fila, menú «Más» y entrega |
| **Toast** | Éxito, información y error, con acción opcional («Deshacer»). `role="status"` |
| **Paleta de comandos** | `Ctrl K` / `⌘K`: pantallas, acciones y casos |
| **Indicador de servidor** | Un punto con el servidor real; «Modo Mock» en ámbar |
| **`AnimatedAsset`** | Adaptador de los assets animados, SVG o Rive (§19) |
| **Marca** (`Marca`, `MarcaConNombre`) | El sello con la columna; `animar` la levanta pieza por pieza |
| **Mazo** (`Mazo`) | Grabado; cada cambio de `golpe` lo hace golpear y sonar (§15.6) |

### 12.2 Formularios

- **Etiqueta siempre visible:** el placeholder nunca es la única etiqueta.
- **Primero lo que se sabe:** la persona y sus fechas antes que la prestación, y el criterio técnico al final. En los servicios, la Historia Laboral, después cargarlos a mano y recién entonces los demás documentos.
- **El valor inicial es el caso común.** Un trabajo cargado a mano empieza «Con aportes». Destildado, dice al lado qué pasa: «Sin aportes, no suma años». Antes arrancaba destildado y 36 años daban cero sin ningún aviso.
- **El botón principal, a la derecha.** En el teléfono ocupa todo el renglón.
- **El título de la pantalla es el nombre del menú,** con una oración que dice qué responde.
- **Lo que no tiene efecto no ocupa lugar:** sin datos para revisar no hay aviso, y sin ajustes activos queda un renglón.
- **Agrupar** con `fieldset` y `legend`, en el lenguaje del dominio: «Causante y fechas», «Haberes percibidos», «Cargos del régimen», «Título de ejecución».
- **Un paso a la vez** cuando un formulario tiene más de 12 campos visibles. Hoy falta en retiro, liquidación y en el paso 1 de la carga con un régimen especial (§21).
- **Mostrar solo lo que corresponde:** los campos de una modalidad aparecen al elegirla. El borrador conserva los de todas las modalidades para que volver no borre, y la solicitud lleva solo los de la elegida.
- **Opcional aparte, obligatorio marcado** con `*` y explicado una vez. Un opcional sin dato no viaja.
- **Marcar antes de enviar lo que el contrato rechazaría:** importes en cero o negativos, un período que termina antes de empezar o después del cese, filas del mismo cargo que comparten meses, años parciales por encima de los totales, una sentencia firme antes de dictarse, una modalidad que no coincide con la actividad. Es validación de forma: nunca se calcula un monto.
- **Validar al salir del campo y al enviar.** El resumen de errores recibe el foco.
- **Nunca se borra lo cargado** ante un error del motor: el formulario queda como estaba, con el motivo arriba y un botón que lleva al campo.
- **Nada desactivado sin motivo a la vista (E1-07).** Si una acción no se puede hacer, al tocarla dice qué falta, o el motivo está escrito al lado. Un `title` no alcanza: no existe en el teléfono. Mientras calcula, sí se desactiva.
- **Importar antes que tipear:** la Historia Laboral, lo que el caso ya tiene y lo que calcula la API son la vía rápida, y lo importado se revisa antes de entrar. Nadie arma ni descarga un archivo para cargar datos: una planilla se pega.

### 12.3 Modo privado

Un interruptor en la cuenta y en la paleta de comandos, para compartir pantalla con un cliente. Desenfoca los nombres, el CUIL y los montos de los **otros** casos; el caso abierto se ve normal. Se indica con el pill «Modo privado» en la barra superior.

---

## 13. Tablas (pieza central)

Liquidación, movilidad, comparación de criterios, componentes, requisitos, régimen, servicios, remuneraciones, montos publicados y lista de casos.

### 13.1 Anatomía de una tabla densa

Aplica a toda tabla con más de 5 filas o más de 4 columnas.

1. **Barra de control**, fuera del área desplazable: título, contador (`48 meses · 36 vigentes · 12 prescriptos`), filtros de vista, búsqueda por período (con más de 24 filas), densidad y columnas.
2. **Anclaje:** `<thead>` y primera columna pegajosos, con una sombra interna en el borde cuando hay más columnas.
3. **Jerarquía por columna:**
   - ancla: `font-medium`;
   - referencia (percibido, coeficiente): `font-normal`, en `--text-secondary`;
   - intermedia (diferencia, intereses): `font-medium`;
   - protagonista (total, haber): `font-semibold`, con fondo de columna `--table-key-column-bg`;
   - nunca todas en negrita.
4. **Estados por fila:**
   - hover de fila completa;
   - prescripta, en tono `prescribed` con su pill;
   - tope, con pill ámbar;
   - corte de prescripción, como fila divisoria;
   - sentencia frente a legal, con tinte violeta y el pill «Sentencia»;
   - **sin bordes laterales de color**.
5. **`<tfoot>`** con los totales del motor, nunca sumados en el cliente.
6. **Números** alineados a la derecha, con `tabular-nums` y dos decimales. Los coeficientes van en mono, con la precisión de la API.
7. **Accesibilidad:** `<caption>`, `<th scope>` y región desplazable con `role="region"`, `aria-label` y `tabIndex={0}`. Los filtros anuncian el resultado en `aria-live="polite"`.

### 13.2 Densidad

| Densidad | Alto de fila | Uso |
| --- | --- | --- |
| Cómoda (por defecto) | 44 px | Lectura general |
| Compacta | 32 px | Peritos que auditan más de 100 meses |
| Táctil (automática en `xs` y con `pointer: coarse`) | 48 px | Móvil y tablet |

La densidad elegida se recuerda en el equipo; es una sola para todas las tablas.

### 13.3 Interacción

- **Ordenar** solo donde el orden no tiene significado jurídico (casos, servicios). Las series mensuales son siempre cronológicas.
- **Detalle de la fila,** cuando hay columnas escondidas: hoja inferior en `xs` y panel lateral desde 40rem.
- **Prioridad de columnas:** `P1` siempre, `P2` desde `sm` y `P3` desde `lg`.
- **Copiar un valor:** copia el texto exacto de la API.
- **Recalcular:** las celdas que cambiaron se marcan un instante, comparando textos, sin calcular.
- **Muchas filas:** no se virtualiza hasta que la liquidación supere un INP de 200 ms. Si se virtualiza, la impresión renderiza todas las filas.

### 13.4 Indicadores de desplazamiento

Sombras internas con `animation-timeline: scroll()` (o con `IntersectionObserver`). En `xs` aparece una sola vez la pista «Deslizá para ver más columnas».

### 13.5 Estados de la tabla

| Estado | Patrón |
| --- | --- |
| Cargando | Filas esqueleto con la altura real |
| Sin resultados del filtro | «Ninguna fila coincide con…» y «Quitar filtro» |
| Vacía | El elenco en su escena, qué falta y la acción |
| Error | Banner `danger`. La última respuesta válida queda atenuada, con «Desactualizado» |

### 13.6 Tablas en móvil

| Tipo | Ejemplos | Estrategia en `xs` |
| --- | --- | --- |
| Serie mensual | Liquidación, movilidad | Tabla con período fijo, columnas `P1`, desplazamiento para el resto, detalle por fila y `tfoot` fijo |
| Clave–valor | Componentes, régimen, requisitos, beneficiarios | Lista apilada: etiqueta arriba y valor grande a la derecha |
| Registros | Casos, servicios, cargos | Tarjetas con título, dos datos y un menú |
| Importación | Haberes percibidos, remuneraciones | Libro compacto: 12 filas y el resto a pedido. Con errores, todo a la vista |

---

## 14. Responsive

| Nombre | Rango | Navegación |
| --- | --- | --- |
| `xs` | < 40rem | Barra superior compacta y barra inferior |
| `sm` | 40–62rem | Barra superior con menú lateral (`<dialog>`) |
| `md` | 62–76rem | Riel colapsable |
| `lg` | 76–96rem | Riel expandido (16rem) |
| `xl` | ≥ 96rem | Igual. Las tablas ganan ancho y el texto conserva su medida |

- Los componentes internos responden a su contenedor (`@container`, `auto-fit`), no a la ventana.
- **Sin desplazamiento horizontal de página** en ningún tamaño: solo las tablas se desplazan, dentro de su región.
- En móvil, las acciones del wizard van al final del formulario, no fijas (E1-08): fijas quedaban detrás del pie del caso y tapaban media pantalla. Nada fijo puede tapar el control que recibe el foco: lo cuidan `scroll-padding` y el espacio al pie.
- **Zoom al 200 %** equivale a 640 px de ancho. Las acciones del encabezado pasan debajo del título y el grabado se atenúa, para que el texto se lea.
- En móvil, la roseta del héroe se achica y baja su opacidad para no tapar el texto.
- Se verifica en 390, 768, 1280 y 1440 px, y con texto al 200 % en 640 px.

---

## 15. Motion

### 15.1 Tesis

**«La tinta se asienta.»** Los resultados se asientan como tinta sobre papel, los cambios dejan una marca breve y la navegación conserva el lugar. Hay mucho movimiento chico y útil, un solo momento de autor por pantalla y nada que haga esperar.

### 15.2 Tokens

| Token | Valor | Uso |
| --- | --- | --- |
| `--dur-instant` | 100 ms | Presión de botón |
| `--dur-fast` | 160 ms | Hover, foco, pills, chevrons |
| `--dur-base` | 220 ms | Cambio de estado, filtros, `<details>` |
| `--dur-slow` | 320 ms | Hojas, paneles, diálogos |
| `--dur-view` | 400 ms | Transición entre pantallas, tema |
| `--dur-focal` | 640 ms | Momento de autor (veredicto) |
| `--ease-out` | `cubic-bezier(0.16, 1, 0.3, 1)` | Llegadas |
| `--ease-in-out` | `cubic-bezier(0.65, 0, 0.35, 1)` | Ida y vuelta, indicadores |
| `--ease-exit` | `cubic-bezier(0.4, 0, 1, 1)` | Salidas, un 30 % más rápidas |

- Sin rebotes, salvo el festejo del elenco.
- Solo se animan `transform`, `opacity`, `clip-path`, los colores y `stroke-dashoffset`, más las variables de pose del elenco. La altura, solo con `interpolate-size` o `grid-template-rows`.

### 15.3 Catálogo

- **El veredicto se asienta** (solo con un cálculo nuevo):
  1. el fondo, a los 0 ms;
  2. el valor facial, ya con su valor final, revelado con `clip-path` (desde los 80 ms, en 480 ms);
  3. la rúbrica, a los 360 ms;
  4. el sello de la versión, a los 560 ms;
  5. los datos y los chips, escalonados.

  Con movimiento reducido, un fundido de 160 ms.
- **Entre pantallas** («el expediente cambia de hoja»):
  - View Transitions iniciadas por la app (`navigateWithTransition`): la hoja vieja se aleja y la nueva entra desde el lado hacia el que se avanza. Solo se deslizan y se funden: sin desenfoque ni recorte sobre la captura de la pantalla entera, que trababa un equipo lento;
  - el fondo de seguridad entra enseguida, en 600 ms (antes, 1,4 s); el filete y la viñeta arrancan cuando la hoja ya entró, a los 420 y 450 ms;
  - sin View Transition, `.pantalla[data-entra]` con un fundido corto;
  - nunca `view-transition-name` en el título.
- **Acceso ⇄ plataforma:** se entra y se sale **por la puerta del palacio** (1.250 ms al entrar y 1.050 al salir, `lib/puerta.ts`). Al entrar, la cámara avanza hacia la puerta, su luz crece hasta llenar la pantalla y de esa luz se abre la aplicación; al salir, el mismo camino hacia atrás. El sello viaja al del riel. Las reglas, en §21.1bv.
- **La marca se levanta** (acceso, 1,4 s): el sello aparece girando apenas, el plinto y la basa suben, el fuste crece desde abajo, se trazan las estrías, el equino y el ábaco bajan, el sello se imprime con una onda lila y un brillo lo cruza.
- **Tablas:** las primeras 12 filas, escalonadas cada 20 ms; los filtros, con View Transition por fila hasta 60 filas; la marca de recálculo, en 1,2 s.
- **Retroalimentación:**
  - el botón hace `scale(0.98)`;
  - «Calculando…» no cambia el ancho del botón;
  - copiar se vuelve un check;
  - los toasts se pausan con hover;
  - la validación aparece con un fundido, **sin sacudidas**.
- **Gráfico de movilidad:** la línea legal se dibuja en 900 ms, y la judicial, después.
- **Cambio de paso** (carga, retiro, liquidación): el panel nuevo entra con un fundido y 12 px desde el costado (`paso-entra`, `--dur-slow`).
- **Agregados y solapas:** abren y cierran con su altura (360 ms), y el «+» gira. Lo que aparece al marcar una casilla también se despliega.
- **Al bajar** (`lib/asomar.ts`): cada `.surface` que asoma por abajo sube 28 px, su ícono se dibuja y sus barras crecen una vez. Nada se esconde de antemano: si no corre, la pantalla se ve igual.
- **Íconos:** el de la pantalla se dibuja al entrar, y el del menú, al señalarlo.
- **Mosaicos de Inicio:** al pasar el mouse, el ícono se llena del tono y la tarjeta sube 2 px con una sombra en su denominación.
- **Cambio de tema:** un círculo que crece desde el botón (400 ms).

### 15.4 Momentos

| # | Momento | Dónde | Disparador |
| --- | --- | --- | --- |
| A | Expediente vivo | Título del paso del wizard | Validar un paso o calcular |
| B | Sello de la versión | Veredicto | Cálculo nuevo |
| C | Hilo del caso | Franja del hilo | Pasar de un cálculo al siguiente |
| D | Loader del expediente | `CalculatingState` (más de 400 ms) | Esperar al motor |
| E | La columna se levanta | Acceso | Entrar a `/ingresar` |
| F | Guardado | Hilo y fila del caso | Guardar |
| G | Exportado | Panel de entrega | Generar el PDF o el Excel |
| H | La sentencia | Veredicto (haber, retiro, pensión, liquidación) y acceso | Un resultado nuevo; ingresar |

Cada momento tiene un cuadro final estático que comunica lo mismo con movimiento reducido, en impresión y sin JavaScript. **Ninguno lleva montos.**

### 15.5 Movimiento reducido y rendimiento

- **Movimiento reducido** (`prefers-reduced-motion: reduce`): quita desplazamientos, escalas, trazos y escalonados, y conserva los fundidos de 120 a 160 ms y los cambios de color de estado. Los loops muestran un cuadro fijo.
- **Modo liviano** (`src/lib/movimiento.ts`, `:root[data-movimiento="liviano"]`), desde el 2026-12-14. En un equipo lento, los adornos quedan como con movimiento reducido:
  - el palacio y los aros del acceso aparecen terminados, con un fundido de 600 ms;
  - el filete, la viñeta y el fondo ya están; el elenco no respira;
  - las pantallas cambian con un fundido (160 y 200 ms), el acceso entra sin la transición del panel y el tema cambia con un fundido;
  - el menú se pliega sin animar su ancho.

  Lo que orienta sigue: el deslizador del menú, los diálogos, los avisos y la retroalimentación de los botones. También los gestos cortos (`gestosPermitidos`): la pluma, las casillas y lo que entra al bajar. Con «Livianas» elegida por la persona, tampoco esos.

  **Manda la persona** (Cuenta → Preferencias → Animaciones: `iusia-animaciones`). En automático, que es lo que viene, se activa:
  - con dos núcleos o menos, 2 GB de memoria o menos, o el ahorro de datos pedido;
  - o si va lento buena parte del tiempo. Se miden 8 s desde medio segundo después de cargar, y las primeras seis navegaciones. El tiempo se parte en tramos de 500 ms: un tramo es lento si el 15 % de sus cuadros tarda más de 45 ms. Con doce tramos o más, si el 40 % es lento, pasa a liviano.

  Medido con el procesador frenado (2026-12-15), los tramos lentos son hasta el 6 % en una computadora normal o dos veces más lenta; el 44 % en una cuatro veces más lenta, y del 69 al 88 % en una seis veces. La primera versión contaba ocho cuadros lentos: la carga de `npm run dev` en un clon nuevo ya los juntaba, y apagaba las animaciones 30 días en una computadora rápida. Los huecos de 900 ms o más no cuentan: son el sistema que dejó de dibujar la ventana.

  Lo medido vale diez horas (`iusia-movimiento-3`) y se avisa con «Animarlos igual». Antes duraba una semana, en silencio, y parecía que las animaciones se habían perdido (T-249).
- **Rendimiento:**
  - 60 fps con la liquidación de 300 filas;
  - una sola animación costosa a la vez;
  - un adorno es una sola animación, no una por trazo: el filete se abre con un recorte, no con 43 trazos;
  - nunca `filter: blur()` ni `clip-path` sobre una captura de View Transition de la pantalla entera;
  - no animar ancho ni alto para achicar algo: `scale`;
  - los loops se pausan fuera de pantalla.
- **INP < 200 ms y CLS < 0,1:**
  - `scrollbar-gutter: stable`;
  - lugares reservados (`.is-placeholder`) para lo que depende de la sesión.
- **Paquete principal ≤ 425 KB** (400,3 KB en la v5, con T-56). Cada pantalla, salvo Inicio, va en su propio chunk, y el elenco, aparte.

---

### 15.6 El mazo y su sonido

**El mazo** (`components/brand/Mazo.tsx`) es la sentencia: el momento en que el motor «dicta» la cifra.

- **Dibujo (v5.5):** el martillo de Figma «Se levanta la sesión · Martillo de juez» (archivo `K0LHbdMTKBNi2NH8YCV7ad`, nodo `2:2`): cabeza torneada, banda, mango y el estrado con su sombra y el eco. Se usan las piezas exportadas (`src/assets/mazo/`) con su geometría, recoloreadas a la casa: **el nogal pasa a madera violeta** (tono 266°, misma luminosidad) y **el latón a plata lila** (tono 254°, más clara que la madera); la sombra es noche violeta y el eco, lila claro sobre la cara del estrado. La escena mide 448 × 324 y se escala entera. Sobre la noche toma un poco de luz (`brightness` y un halo lila).
- **Golpe** (1,4 s, el balanceo de Figma en un solo golpe): en reposo descansa a 20° sobre el estrado; toma impulso hasta 13° más (230 ms), cae seco y **golpea a los 420 ms** (`IMPACTO_MS`), rebota (−11°, −19°, −17,6°) y vuelve. En el impacto el estrado se aplasta (94 %), el martillo tiembla 2 px y el eco se abre desde el estrado.
- **En el veredicto**, el mazo descansa a la derecha (124 px). Con un resultado nuevo golpea, y con el golpe la cifra se revela: el revelado, la rúbrica y los datos se corren para empezar en el impacto. Debajo de 44rem no se dibuja, pero suena.
- **En el acceso** no se usa esta pieza: el mazo es un grabado de la escena (`MazoDeFondo`, §21.1bv).

**Los sonidos de la sala** (`lib/sonido.ts`) se sintetizan con Web Audio, sin archivos de audio. Lo que los arma está en `lib/sintesis.ts`, que llega con el primer gesto de la persona:

| Sonido | Cuándo | Cómo es |
| --- | --- | --- |
| **Mazo** (`golpeDeMazo`) | Llega un resultado | El golpe de abajo |
| **Admisión** | Se inicia la sesión | El golpe y, detrás, un acorde grave que se apaga en la sala (1,2 s) |
| **Orden** | Un aviso de error, o un formulario con datos por corregir | Dos golpes secos y más graves, a 210 ms, y un tono que baja |
| **Sello** | Un aviso de que algo se guardó | Un sello de goma que apoya y se despega |
| **Aviso** | Un aviso informativo | Un toque agudo en la madera |
| **Foja** | Se pasa a mano un cartel del acceso | Un roce de papel |

El golpe tiene cuatro partes:

- un **chasquido** de ruido (pasaaltos 700 Hz, banda 2,5 kHz, 32 ms);
- el **cuerpo de la madera:** seis senoidales amortiguadas (196, 418, 702, 1063, 1724 y 2790 Hz, de 30 a 170 ms), cada una con una caída de afinación de 5 % al golpear;
- el **peso de la base:** una senoidal que cae de 140 a 72 Hz en 150 ms;
- una **sala** corta (respuesta al impulso de 1,15 s, al 20 %) y un compresor suave. Pico de 0,79 sin recortes; la cola se apaga a los 0,8 s.

**Reglas:**

- Suena solo como respuesta a algo que hizo la persona (un cálculo, ingresar, guardar, «Probar»). Nunca al cargar una pantalla, nunca en bucle.
- El sonido acompaña y no informa: lo que dice está siempre escrito, en la pantalla y para el lector.
- Dos sonidos a menos de 280 ms no se pisan: vale el primero. Uno que llega más de 350 ms tarde no suena.
- `showToast` ya suena según su tono, y `ErrorSummary`, cuando aparecen errores: una pantalla nueva no tiene que hacer nada. `sonoro={false}` lo calla donde ya sonó otra cosa.
- El audio se desbloquea con el primer gesto (`prepararSonido`), porque el resultado llega después del clic.
- **Cuenta › Preferencias › Sonidos de la sala** los apaga, y también el botón del acceso, junto al tema; la elección se recuerda en el equipo. Están encendidos por defecto.
- Con la pestaña oculta no suena. Dos golpes a menos de 150 ms se cuentan como uno.
- Con movimiento reducido, el mazo no se mueve: solo suena y se ve el eco.
- Sin Web Audio (tests, navegadores viejos) no hace nada.

### 15.7 La pluma suelta (T-249)

La pluma de la guía (§11.20) y del sitio aparece también en la plataforma, un momento y para marcar algo que acaba de pasar (`lib/pluma.ts`):

| Cuándo | Qué hace |
| --- | --- |
| Se completa una tarea | Tilda la casilla y tacha el título, renglón por renglón |
| Llega un resultado | Después del golpe del mazo, hace la rúbrica bajo el importe |
| Se abre una pantalla por primera vez en la visita | Subraya el título. Las siguientes, el subrayado se dibuja solo |
| Se compara con ANSES | Sube la escalera de la diferencia, que crece a su paso, y encierra el importe en la tabla |
| Se llega a un gráfico de líneas | Lo dibuja, y después sigue el punto que se mira |
| Se llega a las fechas de cese | Lleva la elección desde la fecha cargada hasta la que más paga |
| Se toca una parte de un importe | La subraya mientras se abre su cuenta |
| Un requisito se cumple o un paso queda completo | Lo tilda (`data-pluma="tilda"`) |
| Hay un importe que conviene mirar | Lo encierra: el escenario o la vía que más paga |
| Algo salió bien | Tilda el ícono del aviso |
| Se está calculando | Escribe un renglón (`PlumaQueEscribe`) |

- **Nunca hace esperar.** La tarea se guarda en el momento y el importe ya está escrito con su valor final.
- **La tinta no depende de la pluma:** si no viene, o se corta, el trazo se dibuja solo. Un resultado o una tarea cortan lo que haya; lo demás espera su turno, y a que la página deje de correrse.
- **De a una**, y nunca con la guía abierta, con movimiento reducido o con «Livianas».
- **No escribe texto ni importes** en la plataforma: solo marca.

## 16. El documento para el juzgado: impresión, PDF y Excel

Lo que Iusia imprime termina en un expediente judicial o administrativo, en manos de un juez, un perito, un abogado de ANSES o el cliente. Tiene que leerse completo **sin la pantalla, en papel y en blanco y negro**, porque se fotocopia y se escanea.

### 16.1 Reglas

- **A4 vertical**, y la liquidación en **A4 apaisada** (`page: iusia-wide`).
- **Tema claro forzado**, con tinta negra sobre papel blanco. Sin riel, barra superior, controles, elenco ni holograma animado.
- **Todo abierto:** la trazabilidad, los cálculos del cobro del mes, los montos con su norma y el título de ejecución con sus datos.
- **Tablas completas**, sin `sticky` ni virtualización, con el `<thead>` repetido en cada hoja y filas que no se parten.
- **Lo que distingue con color distingue también sin color:** lo judicial va con patrón punteado y rótulo; lo prescripto, con pill y texto.
- **Cada hoja dice de qué es:** el caso, el resultado y la fecha de emisión, en el margen de la página (`EncabezadoDeHoja`, con `@page`). Vale para el expediente y para un resultado suelto. La versión de datos va junto al importe.
- **El veredicto va en negro sobre blanco**, sin el fondo violeta, se impriman o no los gráficos de fondo.
- **Lo que se toca no se imprime:** formularios, botones, selectores de gráfico y ayudas. La dirección de cada fuente va escrita.
- **Las normas se imprimen con su cita completa** y, si hay espacio, con su URL oficial.

### 16.2 El expediente (`/entrega`)

1. **Portada:** la marca, «Expediente previsional», el nombre del caso (o «Caso sin guardar»), la fecha de emisión (`es-AR`, larga), la versión de datos y la banda de guilloché.
2. **Índice** de los resultados.
3. **Una sección por resultado**, con los mismos componentes de la pantalla y su trazabilidad abierta. También los escenarios comparados. Al final de cada una, los **parámetros del cálculo**: todo lo que se mandó, también lo que no cambió el resultado. En el haber, además, las remuneraciones del promedio mes por mes.
4. **Foliado:** «Hoja n de m» abajo a la derecha de cada hoja (`@page` con `counter(page)` y `counter(pages)`).
5. **QR de cada constancia** (`CodigoQr`), con la dirección de verificación: en SVG para que se imprima nítido, de 22 mm en papel (un módulo pasa del medio milímetro), corrección de errores M y dos módulos de margen. Siempre oscuro sobre blanco, también en el tema oscuro y con colores forzados, porque hay lectores que no leen el invertido.

6. **Versión del cálculo** en la portada y abajo a la izquierda de cada hoja: la misma del resumen.
7. **La fecha de un diagnóstico no se imprime** en los parámetros: dice que se informó.

### 16.3 Excel

- **Cada resumen empieza con el caso, la fecha de emisión y la moneda** (`conCaso`): una planilla suelta tiene que poder atribuirse.
- Un libro con una hoja por resultado («Haber ·», «Movilidad ·», «Liquidación ·»), con las mismas filas del régimen especial o diferencial que la pantalla.
- El libro del caso suma los escenarios comparados, una hoja «Parámetros» y la versión del cálculo en cada resumen.
- Los montos que exceden la precisión de Excel viajan como texto.
- El encabezado de la planilla va en el violeta de la marca `#6B2FD6`, con texto blanco (6,9:1).

### 16.4 El resumen para el cliente (E3-07, T-198)

Una hoja A4 para quien no sabe de cálculo previsional (`HojaDelCliente`, `resumenCliente.ts`).

- **Elige y nombra, no calcula:** cada importe, fecha y advertencia es el texto de la API. Una prueba comprueba, con diez casos, que todos estén en el expediente técnico.
- **Un importe principal.** Con liquidación, lo que se cobra: el neto, el saldo o el total, en ese orden, y el título lo dice. Sin ella, el primer haber, el retiro, la pensión o la movilidad.
- **Solo lo que cambia el resultado:** los ajustes activos y la quita del haber máximo. El resto está en los parámetros del expediente.
- **El mayor importe no es la recomendación.** La tabla marca «(mayor importe)» y abajo dice quién decide. La recomendación es otro bloque, con el filete azul, y sale solo si el estudio la escribió.
- **Todas las advertencias, enteras.** Los criterios sin validar van contados en una línea: sus nombres y normas están en el expediente.
- **La versión del cálculo** (`KQYS-QAS1`) sale de las solicitudes y los resultados (`versionDelCalculo`). Es la misma en los dos documentos y en la planilla, y no cambia al reabrir el caso. No es la constancia: identifica, no prueba.
- **Siempre una hoja.** Según cuánto haya para decir baja la letra (`data-densidad="compacta"`), nunca de 8 puntos, y si ni así entra, las advertencias van corridas (`"corrida"`). No se saca ninguna.
- **Palabras del cliente:** «lo que cobró», «en mano», «PAMI». Sin siglas de componentes. Cada ajuste tiene su frase en `EN_PALABRAS_DEL_CLIENTE` (T-212): «Años de aportes: 30 o más», y no «Suplemento 82 % SMVM». Un ajuste nuevo suma la suya, y una prueba lo exige.

### 16.5 Lo entregado (`/casos/:id/entregas/:entregaId`, E4-03, T-215)

Es el documento de un día, para volver a leerlo. No es el caso.

- **Primero dice qué es:** «Lo entregado el …», quién lo generó y si es del último cálculo. Recién abajo, el documento.
- **Es el mismo papel.** `DocumentosDelCaso` arma `/entrega` y la copia: un cambio en el documento va ahí, nunca en una de las dos pantallas.
- **La comparación pone los dos importes, sin restarlos.** Si coinciden dice «El mismo importe», para que se vea qué cambió.
- **El margen de cada hoja dice «copia de lo entregado el …».** Un papel viejo no puede pasar por el de hoy.

---

## 17. Confidencialidad y datos personales

Los casos contienen **datos personales** del afiliado (nombre, CUIL, fechas, remuneraciones) y, en el retiro por invalidez, **datos de salud** (el porcentaje de incapacidad), que la Ley 25.326 de Protección de Datos Personales trata como sensibles. El profesional, además, está alcanzado por el **secreto profesional**.

- **Nada del caso en el navegador:** ni en `localStorage` ni en `sessionStorage`. Solo las preferencias del equipo (tema, densidad, riel) y, con el mock, el id de la cuenta ficticia.
- **Los casos guardados se cifran en el servidor** (AES-256-GCM). El nombre del caso queda en claro para buscar.
- **Un caso reservado no se nota** (E4-02): quien no puede verlo no lo encuentra en listas, búsquedas ni en la cuenta de casos del cliente, y su dirección responde como la de un caso que no existe. La regla la aplica el servidor; esconder un botón no protege nada.
- **De un cliente se guarda lo que el estudio cargue** (T-201, decisión del humano): nombre, CUIL, teléfono, correo y nota. Solo el nombre es obligatorio y queda en claro; lo demás va cifrado. El CUIL no viaja nunca en una dirección: se busca en la pantalla, sobre la lista ya traída.
- **La Historia Laboral se lee en el navegador:** el PDF no sale del equipo. El DNI y el CUIL no se guardan; el nombre, solo si la persona lo elige como nombre del caso (decisión del humano, T-65).
- **El catálogo de actividades** se guarda solo mientras dura la pestaña, y no tiene datos del caso.
- **Computadora compartida y pantalla compartida:** modo privado, sesión de 12 horas sin extensión y cierre de sesión visible en la cuenta.
- **Ejemplos y diseños con datos ficticios** («Pérez Ficticio, Juan»). Ninguna captura de Figma ni de documentación con datos reales.
- **Errores sin datos:** los mensajes no repiten datos personales ni los mandan a servicios externos.

---

## 18. Accesibilidad

- **WCAG 2.2 AA como mínimo:**
  - texto ≥ 4,5:1 y controles ≥ 3:1;
  - objetivos táctiles de 44 × 44 px;
  - foco visible siempre (`outline: 2px solid var(--focus-ring); outline-offset: 3px`; sobre la noche, `--focus-ring-on-ink`).
- **Teclado completo:** orden lógico, `Esc` cierra las capas, «Saltar al contenido» al principio y la paleta de comandos.
- **Lectores de pantalla:**
  - regiones con `aria-label`;
  - anuncios en vivo de los resultados («Haber inicial calculado: $ 1.253.182,22») y de los filtros;
  - títulos que reciben el foco al llegar.
- **Sin depender del color:** en los gráficos, lo judicial lleva línea cortada o trama; en papel va hueco con borde, porque el PDF pierde la trama. Verde y azul son el mismo gris en una fotocopia.
- **Lo que está plegado no recibe el foco** (`visibility: hidden` o `inert`).
- **Colores forzados:** bordes y estados con `Highlight` y `CanvasText`. El holograma y el elenco se ocultan, y queda el dibujo de línea.
- **Reflow** sin desplazamiento horizontal a 320 px y con texto al 200 %.
- **Vara de calidad:** Lighthouse 100 de accesibilidad en todas las pantallas.

---

## 19. Assets animados y Rive

**Regla:** todo asset animado se construye primero en **SVG por código**, que hereda los tokens, y tiene una especificación de Rive para cuando haya quien la haga. El SVG queda siempre como respaldo.

- **`AnimatedAsset`** (`src/components/motion/AnimatedAsset.tsx`): la pantalla le pasa un estado del dominio (`name`, `state`, `inputs`, `onSettled`, `label`) y no sabe si corre SVG o Rive.
- **Rive está escrito y apagado** (`riveRuntime.ts`). Se usa solo si hay un runtime registrado, existe `public/rive/<name>.riv`, no hay movimiento reducido y el archivo carga. **`@rive-app/react-canvas` no se instala hasta que exista el primer `.riv`.**
- **Reglas de todo `.riv`:**
  - los colores de los tokens (entrada `tema`);
  - sin cifras adentro;
  - 40 KB como máximo;
  - el evento `settled` en cada estado y la entrada `reducido`;
  - un cuadro final igual al SVG.

| Archivo | Artboard | Tamaño | Entradas | Estados |
| --- | --- | --- | --- | --- |
| `expediente.riv` | `Expediente` | 160 × 120 | `hojas` (0–4), `error`, `calcular` | `vacio`, `hoja_n` (320 ms), `error`, `cerrado` (500 ms) |
| `sello.riv` | `Sello` | 96 × 96 | `sellar` | `oculto`, `impreso` (260 ms; el texto lo pone el DOM) |
| `hilo.riv` | `Hilo` | fluido × 24 | `desde`, `hasta`, `avanzar` | `quieto`, `avanzando` (400 ms) |
| `loader.riv` | `Loader` | 64 × 64 | `listo` | `apilando` (loop de 1,2 s), `apilado` |
| `marca.riv` | `Marca` | 160 × 48 | `dibujar` | `dibujada` (600 ms, en lila sobre la noche) |
| `guardado.riv` | `Guardado` | 20 × 20 | `guardar` | `nube`, `check` (160 ms) |
| `exportado.riv` | `Exportado` | 96 × 96 | `exportar` | `documento`, `entregado` (320 ms) |
| `elenco.riv` | `Ines`, `Bruno`, `Elsa`, `Ramiro` | 120 × 172 | `animo` (0–4), `festejar`, `saluda`, `calcula`, `reducido`, `tema` | Uno por ánimo |

---

## 20. Herramientas, Figma y dependencias

| Etapa | Herramienta | Para qué |
| --- | --- | --- |
| Saber para quién se diseña | `PRODUCT.md` y este documento | Usuarios, dominio y reglas |
| Ver cómo se usa hoy | `docs/experiencia/guia-de-usuario.md` | El recorrido de cada pantalla |
| Diseñar | **Figma** «Iusia v5 · Valores» | Variables (Primitivos, Color · Claro, Color · Oscuro), componentes «Marca», «Roseta iridiscente» y «Banda iridiscente», denominaciones y capturas |
| Planificar una pantalla | Impeccable `shape` y frontend-design | Brief, flujo y estados antes del código |
| Consultar patrones o accesibilidad | ui-ux-pro-max | Patrones de tablas y formularios, contraste |
| Documentación de librerías | Context7 | Tailwind v4, React 19, React Router 7, View Transitions |
| Verificar | Playwright y Chrome DevTools | Capturas en 390, 768, 1280 y 1440 px, en claro y oscuro y con movimiento reducido; consola; Lighthouse |
| Revisar | Impeccable `critique`, `audit` y `polish` | Jerarquía, accesibilidad, terminación |

**Dependencias aprobadas** (con la versión exacta al instalar):

- `motion`, para arrastrar hojas, si hace falta;
- `@tanstack/react-virtual`, solo si la medición lo pide;
- `@rive-app/react-canvas`, con el primer `.riv`.

**No se usan:**

- GSAP ni Lenis, que rompen `sticky` y la accesibilidad;
- Lottie;
- shadcn/ui, Aceternity, Magic UI, React Bits ni 21st.dev en la aplicación (sirven como referencia de patrones accesibles);
- otra librería de íconos;
- fotos de stock.

---

## 21. Hoja de ruta v5

Sale del análisis de experiencia. **Alta:** molesta en cada uso; **media:** molesta seguido; **baja:** pulido.

### 21.1 Hecho en v5.2 y v5.3

| Pantalla | Mejora | Dónde |
| --- | --- | --- |
| Carga del caso | Paso «Régimen» propio con un régimen especial; régimen e hijos plegados con su valor; la Historia Laboral destacada con el caso vacío; el título de ejecución en tono judicial | §11.5 |
| Liquidación | Tres pasos: sentencia, haberes percibidos y ajustes opcionales | §11.10 |
| Retiro | Dos pasos: afiliado e ingreso base | §11.7 |
| Haber inicial y resultados | Un solo «Entregar» con menú junto al título; requisitos cumplidos en una línea; anclas como pestañas con el apartado a la vista | §11.6 |
| Casos | Toda la fila abre el caso; archivar en el menú de la fila; tarjetas en móvil; portada con las etapas en franja | §11.4 |
| Inicio | Casos recientes, al pie (no debajo del héroe, para no correr el contenido al llegar la sesión) | §11.2 |
| Movilidad | Los dos haberes finales antes del gráfico, sin restarlos | §11.9 |
| Pensión | Beneficiarios como tarjetas que se expanden al editar | §11.7 |
| Moratoria | Regímenes no disponibles plegados, con su motivo en una línea | §11.8 |
| Marco | Hilo con etapas propias en retiro y pensión; en tablet, una línea que lleva la etapa actual a la vista; manija para colapsar el riel en su borde, a la altura de la marca; íconos del riel neutros salvo el actual; punto de la denominación con el riel colapsado | §9.3 |
| Cuenta | Pestañas Perfil, Estudio y Preferencias | §11.12 |
| Entrega | Foliado «Hoja n de m» | §16.2 |
| Acceso | En móvil, la franja de tinta sobre el formulario lleva la banda del holograma | §11.1 |
| Todas | `PageHeader` común; letra mínima de 13 px; holograma del jade al violeta; plegados y pasos animados | §5.7, §6, §15.3 |

### 21.1b Hecho en v5.4

| Pantalla | Mejora | Dónde |
| --- | --- | --- |
| Marca | La «I» de *ius* como columna dentro del sello; se levanta al llegar; favicon y assets nuevos | §3.2 |
| Fondos | El tribunal grabado y el grano, en el acceso y el pórtico de Inicio | §3.3.1 |
| Color | Acción, enlaces, selección y progreso en morado Iusia; noche violeta; judicial en azul de sello | §5 |
| Veredicto y acceso | El mazo golpea y suena con cada resultado nuevo y al ingresar | §15.6 |
| Acceso | Identidad a la izquierda, mazo junto al formulario, «Ingresar» a todo el ancho | §11.1 |
| Inicio | Casi limpio: pórtico, atajos, recientes y dos enlaces al pie | §11.2 |
| Cuenta | «Sonido del mazo» en Preferencias, con «Probar» | §15.6 |

### 21.1c Hecho en v5.5

| Pantalla | Mejora | Dónde |
| --- | --- | --- |
| Acceso | El palacio en panorámica llena el panel a cualquier ancho y aparece en el teléfono | §3.3.1 |
| Fondos | Columna al pie del riel, balanza en el menú de la cuenta y biblioteca en la portada de Cuenta | §3.3.1 |
| Marco | Manija a media altura, animada, y el ancho del riel que se anima | §9.3 |
| Marco | El tema junto a la persona, siempre a mano | §5.2 |
| Marco | Menú de la cuenta desde la persona, con «Pantalla y sonido» | §9.3.1 |
| Cuenta | Portada, secciones a la izquierda, tarjetas con propósito, días de prueba y muestras de tema | §11.12 |

### 21.1d Hecho en v5.6

| Pantalla | Mejora | Dónde |
| --- | --- | --- |
| Todas las de trabajo | Una viñeta grabada por pantalla, en el color del módulo, con la tinta que se asienta, el brillo del holograma y la flotación al bajar | §3.3.2 |
| Casos y Entrega | Legajos en la portada de un caso y el sello de lacre en la portada del expediente | §3.3.2 |
| Errores | El código de la consulta (`X-Request-ID`) debajo de cada error del motor | §10.3 |
| Todas | La franja de datos vencidos cuando `/v1/salud` responde `degradado` | §10.3 |
| Hilo del caso | Ya no se parte en dos renglones: pasa a una línea que se desplaza según su propio ancho (consulta de contenedor), también en escritorio con el menú abierto | §9.3 |
| Cuenta | Retratos grabados como foto de perfil: seis bustos o las iniciales, a elección, y el medallón que gira como una moneda | §3.3.3 |
| Retiro y pensión | «Proyectar con movilidad» va debajo del veredicto, no antes del resultado | §10.1 |
| Encabezados | Con viñeta, el título se parte en dos renglones parejos antes de meterse debajo del grabado | §3.3.2 |
| Móvil y tablet | El cajón del menú mostraba solo íconos si el riel de escritorio había quedado colapsado: el colapso ahora vale solo para el riel | §9.3 |
| Inicio en el teléfono | El tribunal va debajo de los botones, entero, en lugar de detrás del texto donde no se veía | §11.2 |
| Teléfono | Las anclas del informe se funden a la derecha mientras hay más para desplazar; los nombres de los casos recientes usan hasta dos renglones | §10.1 |
| Moratoria | Con un solo régimen disponible, su tarjeta ocupa todo el ancho: el texto a la izquierda y los meses, grandes, a la derecha | §11.8 |
| Liquidación | En el teléfono, cada haber percibido va en dos renglones (el mes entero y el importe); la importación de CSV muestra solo su botón, sin el texto cortado del navegador | §10.3 |

### 21.1e Hecho en v5.7

| Pantalla | Mejora | Dónde |
| --- | --- | --- |
| Todas | Grano de papel en el lienzo y tinta irregular en los grabados | §3.3.4 |
| Pantallas de trabajo | Fondo de seguridad arriba, en el color del módulo, que entra y flota al bajar; filete grabado bajo el título | §3.3.4 |
| Veredictos, Inicio y Cuenta | Orla de billete en el canto superior, con el brillo del holograma | §3.3.4 |
| Marco | Enrejado tenue en el riel y microimpresión en el borde de la barra superior | §3.3.4 |
| Entrega | Esquineros grabados en la portada del expediente | §3.3.4 |
| Inicio | Los atajos dejan asomar la viñeta de su sección al pasar el puntero | §3.3.2 |
| Acceso | El palacio grabado se construye por fases, como una obra (trazado, explanada, escalinata, columnas, alas, entablamento, frontón y cielo), con urnas, faroles, enlosado en perspectiva y la gloria del frontón; los aros del sello se trazan, giran y brillan alrededor de la marca; sin cartel | §11.1 |

### 21.1f Hecho en v5.8

| Pantalla | Mejora | Dónde |
| --- | --- | --- |
| Acceso | La luz del lienzo: cada contorno se graba con un cometa en la punta, una luz rasante cruza mientras se construye, una lumbre sube detrás del templo y el sello se enciende al final | §11.1 |
| Marca | El nombre en mayúsculas romanas, «IUSIA», con IUS resaltado; en el acceso, con resplandor, filete y un destello al terminar la obra | §3.2 |

### 21.1g Hecho en v5.9

| Pantalla | Mejora | Dónde |
| --- | --- | --- |
| Casos | Guardar sella cada cálculo en el servidor; la portada muestra la cuenta corriente con el código de cada constancia | §11.4 |
| Entrega | Cada hoja lleva el código de su constancia y dónde verificarla | §11.11 |
| Verificación | Pantalla pública para comprobar una constancia, con la firma comprobada también en el navegador | §11.13 |
| Marco | Los detalles de conexión dicen la versión del motor y la huella de los datos | §11 |

### 21.1h Hecho en v5.9 (índices)

| Pantalla | Mejora | Dónde |
| --- | --- | --- |
| Índices | Consulta de las series oficiales (IPC, RIPTE, tasa pasiva, ISBIC) con su fuente, un gráfico y la tabla mes por mes | §11.14 |
| Pruebas | Los e2e corren en el Chrome del equipo, sin descargar navegadores: `PLAYWRIGHT_CHANNEL=chrome npx playwright test` (con Prism) y `--config playwright.integration.config.ts` (con FastAPI). En un worktree, Vite con `vite.local.config.ts`, o las fuentes dan 403 | §23 |

### 21.1i Pulido de v5.9

| Pantalla | Mejora | Dónde |
| --- | --- | --- |
| Hilo del caso | En tablet, el fundido izquierdo aparece al desplazar la franja y el derecho se va al llegar al final (línea de tiempo de desplazamiento; sin ella, queda el fundido derecho) | §10 |
| Excel | El encabezado de cada hoja pasa del jade al violeta de la marca (`#6B2FD6`, con blanco encima a 6,9:1) | §16 |

### 21.1j QR del expediente

| Pantalla | Mejora | Dónde |
| --- | --- | --- |
| Entrega | Cada constancia lleva su QR junto al código, para verificarla con el teléfono desde el papel (`uqr`, solo en el chunk del expediente) | §16.2 |
| Resultados | El menú «Entregar» quedaba debajo de la tarjeta del resultado, y «Entregar el expediente» no se podía tocar: el encabezado con viñeta sube de capa mientras el menú está abierto. Un e2e lo cubre | §11.11 |

### 21.1k Carga del caso (T-65)

| Pantalla | Mejora | Dónde |
| --- | --- | --- |
| Carga del caso | Borrador automático sin sellar, con su estado junto a «Guardar» | §11.5 |
| Carga del caso | «Caso nuevo» con confirmación: descarta lo sin guardar o cierra (y archiva, si se pide) lo guardado | §11.5 |
| Carga del caso | La Historia Laboral se achica a una línea con datos, propone nombre y cese, entra directo al caso y agrupa el plan de pagos | §11.5 |
| Carga del caso | «Corregir la fecha de cese» cuando el motor señala ese campo (T-64) | §11.5 |

### 21.1l Cargar sin archivos CSV (T-66)

- **Planilla plegada:** «Desde una planilla» reemplaza los botones de CSV en la carga del caso, el retiro, la pensión y la liquidación. Va al pie y plegado, porque la Historia Laboral y los atajos van primero.
- **Pegar en lugar de armar un archivo:** el lector acepta tabuladores, encabezado opcional (sin él, las columnas van en orden), filas que terminan antes si falta lo opcional, períodos MM/AAAA, fechas DD/MM/AAAA, «Autónomo» o «Relación de dependencia», y los importes con signo pesos y separador de miles, como «$ 1.234.567,89». Un separador seguido de tres cifras es de miles, porque los importes tienen a lo sumo dos decimales.
- **Retiro y pensión:** el ingreso base ofrece «Usar las de la carga» si la carga del caso tiene remuneraciones que no están, y lee la Historia Laboral solo para las remuneraciones (`soloRemuneraciones`): sin servicios, nombre, cese ni sexo.
- **Liquidación:** «Completar con lo que pagó ANSES» propone el haber inicial que calculó Iusia en el caso y lo dice; si ANSES otorgó otro, se cambia. Los meses que ya están no se repiten. Desde T-242 también parte de lo cargado (§21.1bn).

### 21.1m Zona austral (T-67)

- **Carga del caso:** «Zona austral» va plegado junto a «Cobra otras jubilaciones o pensiones», con el valor en el rótulo («Reside en Chubut» o «No reside en la zona austral»). Vacío no viaja. La revisión lo muestra.
- **Cobro del mes:** la fila «Bonificación por zona austral» va entre el suplemento y el bono, con la zona en una pill, la nota de la residencia (90 días fuera del país la hacen perder) y, plegados, el coeficiente, la fórmula y la norma que manda la API. El veredicto dice «con suplemento, zona austral y bono».
- **Movilidad:** el selector «Zona austral» llega con la zona desde el haber; la tabla suma la columna «Zona austral» y el detalle del mes, su fila. El Excel suma la fila y la columna.

### 21.1n Reproducir y comparar constancias (T-63)

| Pantalla | Mejora | Dónde |
| --- | --- | --- |
| Portada del caso | Cada constancia se puede reproducir con el motor y los datos de hoy, y dos del mismo cálculo se pueden comparar: total, solicitud, datos, motor, pasos y meses, con las diferencias de la API | §11.4 |

### 21.1o Comparar escenarios (T-72)

- Pantalla nueva `/comparativo` (§11.15), sobre el contrato T-70: tabla de escenarios con barras, veredicto del que más paga, detalle con trazabilidad y paso a Liquidación.
- Liquidación recibe del comparativo, además del haber y los tramos, el tope declarado inconstitucional y las dos fechas.

### 21.1p Zona austral en el retiro, la pensión y la liquidación (T-78)

- **Retiro:** «Zona austral» va plegado en el paso del ingreso base, junto a «Cobra otras jubilaciones o pensiones», con el mismo componente que la carga (`ZonaAustralField`). El cobro del mes suma la fila de la bonificación y el rótulo del total dice «con suplemento, bono y zona austral». La ayuda avisa que aplicarla al retiro es un criterio.
- **Pensión:** cada beneficiario elige su zona, porque cada uno puede vivir en otro lugar; la tarjeta compacta dice «reside en Neuquén». La tabla de beneficiarios suma la columna «Zona austral» con el importe y la zona, y el cobro del mes, la fila del grupo con `total_zona_austral`: la pantalla no suma.
- **Liquidación:** la zona va en «Ajustes opcionales», después del aporte al INSSJP, con la ayuda «Cargá lo cobrado sin la bonificación». La tabla mensual suma la columna «Zona austral» (p3) con su total al pie, el detalle del mes su fila y el capital dice cuánto de la bonificación incluye. El Excel suma la columna y la fila del resumen.

### 21.1q Calculadoras (T-81)

- Pantalla nueva `/calculadoras` (§11.16), sobre el contrato T-79: intereses con la tasa pasiva del BCRA y actualización por IPC, RIPTE o ISBIC, con planilla, trazabilidad y Excel.

### 21.1r Primer haber: neto, sustitución, otras vías y reclamos (T-84)

Sobre el contrato T-82 (`docs/primer-haber-variantes.md`). La pantalla no calcula: cada cifra es un dato de la API.

- **Veredicto.**
  - Sin los requisitos, el veredicto suma la pastilla «No cumple los requisitos» (peligro), que lleva a los requisitos. El haber queda como referencia, y lo dice la sección de otras vías.
  - Debajo de la fecha, la cadena del cobro (`liquidacion-cadena`, la de la liquidación): cobro del mes, − aporte al INSSJP, neto estimado y el porcentaje del promedio actualizado (`tasa_sustitucion`).
  - Los montos de la cadena heredan el blanco del eslabón. En el tema claro, MoneyDisplay traía un color oscuro que los ocultaba (también en la liquidación).
- **Cobro del mes.**
  - El pie suma «Aporte al INSSJP (PAMI)», en tono secundario y con «Cómo se calcula» (fórmula y norma), y «Neto estimado». Las tres filas del pie no son fijas, para que no se pisen.
  - Las advertencias del neto (Ganancias y cuota de moratoria) van debajo, bajo el título «El neto no descuenta».
- **Otras vías** (`#vias-section`, después del veredicto).
  - Cada vía disponible es una tarjeta con el filo del módulo, su haber «por mes, sin el bono», los requisitos con ícono, las notas, lo que Iusia no puede comprobar (plegado) y el texto oficial.
  - Una vía no disponible queda en una línea, con el primer requisito que falta, y se despliega (§11.8, como la moratoria).
  - **Régimen especial que no se cumple, y el general sí (T-165).** El veredicto lo dice en una franja con filo verde, antes del importe de referencia: «Por el régimen general sí cumple lo evaluado: $ …». El botón «Calcular por el régimen general» recalcula el caso con los mismos datos y deja la carga en ese régimen, sin borrar los años del especial. La sección de vías ya viene abierta. En papel queda el dato, sin el botón.
- **Reclamos** (`#reclamos-section`, después del cobro del mes).
  - Los años diferenciales equivalentes van en su propio grupo (§21.1ad).
  - Una tarjeta por tope, con el filo azul de sello: haber sin el tope, diferencia por mes en azul judicial y la quita.
  - Debajo, la descripción, el precedente con la pastilla judicial y la norma. *Rapisarda* suma la pastilla «Llega al 15 %» (advertencia) o «No llega al 15 %».
  - Una sola tarjeta usa el diseño de la moratoria: texto a la izquierda y cifras apiladas a la derecha, sin cortar los montos.
- **Cálculo rápido.** Sin los requisitos, el resultado avisa «No cumple los requisitos: este haber es solo una referencia», con lo que falta y las vías disponibles con su haber. Antes, el haber simulado parecía otorgable.
- **Carga.** El tipo de servicio dice «Autónomo o monotributo»: ANSES calcula la PC y la PAP con las rentas de referencia de los dos. Las planillas aceptan «Monotributo» y «Monotributista».
- **Excel.** El resumen suma la tasa de sustitución y el cobro del mes, el aporte y el neto. Suma las hojas «Otras vías» y «Reclamos».

### 21.1s La ficha del caso

La primera lectura de un caso cargado: quién es, con qué promedio, cuántos años y cuándo cesa.

- **En el resultado** (`CaseSummary`, antes del veredicto): una banda de hasta cuatro datos, con la cifra grande y la aclaración debajo. En un contenedor de menos de 46rem va de a dos.
  - **Caso o afiliado:** el nombre del caso, con el sexo y la edad al cese. Sin nombre, la persona es el dato principal.
  - **Promedio actualizado:** `promedio_actualizado`. Debajo, cuántas remuneraciones y de qué meses, como lo dice el paso del promedio de la API, o «Informado para la simulación».
  - **Servicios con aportes:** el detalle del requisito y si se cumple.
  - **Cese:** la fecha, con el período de alta.
- **En la carga** («Ficha en carga»): el nombre del caso, la persona, el cese y el promedio actualizado.
  - El promedio aparece solo si el último cálculo es de la misma solicitud; si la carga cambió, dice «Al calcular el haber».
- La edad es la única cuenta de la pantalla: años cumplidos entre la fecha de nacimiento y el cese, que no es un monto.

### 21.1t Las 120 remuneraciones en Excel (T-87)

Sobre el contrato T-85: con remuneraciones mensuales, la carga pide `detalle_promedio` y la API devuelve los 120 meses del promedio tal como los usó.

- **En el resultado** (`RemuneracionesExport`, `#remuneraciones-section`, al final, después de la trazabilidad): el período, los meses computados, con tope y con SAC, el promedio y «Descargar en Excel».
  - Es una fila que se parte: el texto pide 26rem y, si no entran los dos, el botón baja y ocupa el ancho. Un contenedor no puede consultar su propio ancho, así que la consulta (`@container remuneraciones`) solo cambia a los hijos.
  - La barra de anclas suma «Remuneraciones» con los meses computados.
  - Un cálculo anterior al detalle (un caso guardado) lo pide a la API en el momento, con la misma solicitud. En el modo simulación la sección no aparece.
- **La planilla** (`remuneracionesWorkbook.ts`, `iusia-remuneraciones-AAAA-MM.xlsx`):
  - Hoja «Remuneraciones», horizontal y sin cuadrícula. Arriba, la marca y el título. Debajo, el caso, la persona, el período, el criterio, los meses y el promedio, todo fijo hasta el encabezado de la tabla.
  - Una fila por mes: remuneración declarada, SAC, computable, base imponible máxima («Sin tope» antes de 02/1994), «¿Topeada?» (en ámbar si se topeó), tomada, coeficiente al cese (guarda los 12 decimales y muestra 6) y actualizada. Las filas alternan el lila de fila. Un mes sin remuneración lo dice en una sola celda.
  - Al pie, la suma, el divisor y el promedio de la API, y las notas: cómo se actualiza (la fórmula del paso), el redondeo y la fecha con la versión de los datos.
  - Hoja «Trazabilidad» con cada paso, su valor, fórmula, norma y fuente.
- **La marca** (`logoIusia.ts`): el sello y el nombre dibujados en un canvas con la geometría de `Marca.tsx` y la display de la casa, en PNG de 176 × 56 px (Excel no muestra SVG). Sin canvas, la planilla sale sin la marca.
- La pantalla y la planilla no calculan: cada importe es el que devolvió la API.

### 21.1u Montos de un período (T-96)

- `/calculadoras` suma la pestaña «Montos de un período» (§11.16), sobre el contrato T-94: el haber mínimo y el máximo, la PBU, la PUAM y las bases imponibles de cualquier mes desde abril 1995, cada uno con su norma y desde cuándo rige. Antes de 2009 cada monto puede venir de una norma distinta, y la columna «Rige desde» lo muestra (el máximo de $ 3.100 rige desde 04/1995 aunque el mínimo cambie en 2005).
- Los montos publicados de la carga no cambian: como `movilidad`, `ipc_referencia` y `puam` pasaron a opcionales en el contrato, sus filas aparecen solo si vienen.

### 21.1v ¿Conviene cesar otro mes? (T-99)

Sobre el contrato T-97: la API recalcula el haber con el cese el último día de cada uno de los 12 meses que terminan en el del cese cargado, más la fecha cargada, y marca la que más paga. La pantalla no calcula: cada cifra y la explicación son datos de la API.

- **Dónde:** en el resultado del haber (`FechasDeCeseSection`, `#fechas-cese-section`), después de los reclamos. Las anclas suman «Fecha de cese». No aparece en el expediente (`embedded`).
- **Cuándo:** solo con remuneraciones en relación de dependencia mes a mes y en el régimen general (`admiteFechasDeCese`). En el modo simulación, con rentas de autónomos o en un régimen especial, la API responde 422 y la sección no se ofrece.
- **Antes de pedir:** el título, un párrafo que explica el escalón trimestral del índice y «Comparar fechas de cese». La comparación se pide al tocar el botón, no al abrir el resultado: son trece haberes.
- **Veredicto** (`fechas-cese-veredicto`, en verde positivo): «Conviene cesar el DD/MM/AAAA» o «La fecha cargada es la que más paga», la `explicacion` de la API tal cual y, si gana otra fecha, el haber en el mes comparado, la diferencia por mes y la primera fecha con derecho. Sin ninguna fecha con derecho, el bloque va en tono de peligro.
- **Tabla** (`fechas-cese-tabla`): una fila por fecha con el alta, el índice que toma (con «+7,90 % en el mes» en verde si es un escalón, o «sin ajuste en el mes»), el haber inicial, el haber llevado al mes comparado, la diferencia con la cargada y los requisitos («No cumple: edad»).
  - La mejor lleva «La que más paga» y el filo verde; la cargada, «La cargada» y el fondo hundido.
  - **La barra divergente** solo ubica la diferencia que dio la API: el centro es la fecha cargada, a la derecha paga más (verde positivo; la mejor, con el holograma) y a la izquierda paga menos (gris). El importe va siempre escrito al lado, con su signo. No se imprime.
  - En un contenedor de menos de 46rem cada fecha es una ficha con sus rótulos y la diferencia a lo ancho, como el comparativo.
- **Después:** «Qué se compara» (las advertencias de la API, en ámbar) y la cuenta de la fecha elegida, con los pasos de su haber y el de «Haber llevado a AAAA-MM». Se pasa de una fecha a otra desde ahí o desde el gráfico; en papel va la elegida.
- Si cambia la solicitud (otro cálculo), la sección vuelve al botón.

### 21.1w Haber mínimo garantizado (T-108)

Sobre el contrato T-106: el beneficio con derecho al haber mínimo (Ley 24.241 art. 125) cobra al menos el mínimo de cada mes. Es una comprobación del mes, fuera de la cadena de movilidad (criterio del issue #105).

- **Movilidad:** la casilla «Tiene derecho al haber mínimo garantizado», debajo de la de los 30 años efectivos. Con ella, la tabla suma «Haber garantizado» (p2): el mínimo con la nota «el mínimo» en los meses en que la cadena queda debajo, y «—» en los demás. La tarjeta del escenario dice en cuántos meses se paga el mínimo, y el detalle del mes muestra el mínimo y el haber garantizado.
- **Liquidación:** la casilla junto a la del tope. Con ella, la tabla suma «Haber mínimo» (p3) y el haber reajustado dice «Rige el haber mínimo» cuando la API lo llevó al mínimo.
- La pantalla no compara importes: el mínimo y el haber garantizado vienen de la API.

### 21.1x Adicional de la sentencia sobre la tasa pasiva (T-111)

Sobre el contrato T-109 (issue #290): algunas sentencias ordenan «la tasa pasiva más el 1 % mensual». Iusia no lo ofrece como criterio; lo aplica solo si la persona cita el fallo.

- **Dónde:** `AdicionalTituloFields`, debajo del selector de la tasa, en la calculadora de intereses y en el paso de ajustes de la liquidación. Aparece solo con la tasa pasiva: con una de ARCA no se ofrece y no viaja.
- **Apagado por defecto:** una casilla («La sentencia suma un porcentaje mensual a la tasa pasiva»). Al prenderla, primero el aviso en ámbar (no tiene fuente legal; la Corte fijó la tasa pasiva y la Cámara Federal de Córdoba revocó un 1 % así en Wortley) y después los campos: porcentaje mensual (con coma o punto), la sentencia que lo ordena (obligatoria; va como norma en la trazabilidad) y «Desde», opcional.
- **Resultado:** el sello de la calculadora dice «Tasa pasiva + 1,00 %», con el porcentaje del paso «Adicional que ordena la sentencia» de la API. Ese paso y el aviso llegan de la API tal cual; el coeficiente de cada importe y de cada mes ya lo incluye.
- La liquidación lo nombra en el resumen del paso de ajustes («el adicional de la sentencia»).

### 21.1y Criterios de interpretación (T-114)

Sobre el contrato T-112 (B-12): cada resultado lista en `criterios` las decisiones de interpretación que usó el cálculo y si un previsionalista las validó. La pantalla no decide nada: el nombre, la descripción, la norma y el estado vienen de la API.

- **Dónde:** `CriteriosAplicados`, al pie de la trazabilidad de cada resultado: haber inicial (y el escenario comparado), retiro, pensión, liquidación, calculadoras, moratoria y fechas de cese (dentro de «Trazabilidad de cada fecha»). En la movilidad y el comparativo, que no tienen un bloque de pasos debajo, va en su propia tarjeta; la movilidad junta los de los dos escenarios sin repetir (`unirCriterios`). Sin criterios, no aparece.
- **Forma:** un grupo con nombre («Criterio de interpretación» o «N criterios de interpretación»), una línea que explica qué es un criterio y, si hay pendientes, qué quiere decir «Sin validar». Cada criterio es un renglón del `Fichero`: a la vista, el nombre y su estado; al elegirlo, qué hace y su norma con el enlace al texto oficial, y la fecha de validación si la tiene.
- **Estado:** la etiqueta siempre escrita («Sin validar» en ámbar, «Validado» en verde) y el filo del mismo tono a la izquierda. Con más de un criterio, el resumen dice «Todos sin validar», «N sin validar» o «Todos validados».
- **Aviso:** la API ya suma a las advertencias la línea que nombra los pendientes. La pantalla la muestra tal cual, con las demás.
- **Impresión y Excel:** al imprimir, los criterios se abren como los pasos. Las planillas suman la hoja «Criterios», con el nombre, el estado, la norma, qué hace y la fuente.
- La lista de pasos se llama «Pasos del cálculo», así se cuentan aparte de los criterios.

### 21.1aa Documentos sellados y comprobar el archivo (T-120)

Sobre el contrato T-118 (B-15 y B-13): el servidor arma el PDF/A y el Excel de cada constancia, y cualquiera puede comprobar que un archivo es el que se entregó.

- **Cuenta corriente del caso:** cada constancia suma «PDF» y «Excel», antes de «Reproducir». Mientras el servidor arma el archivo, el botón dice «Armando…» y los demás se desactivan. El archivo se baja con el nombre que da el servidor (`iusia-CODIGO.pdf`), y una línea de estado debajo de la lista lo confirma, o muestra el error en rojo. En la demostración no aparecen: no hay constancias.
- **Verificación pública:** debajo del veredicto, «¿Es este el archivo?», con un campo punteado para elegir el PDF o el Excel. El archivo viaja tal cual (sus bytes) y no se guarda.
  - **Coincide:** banda verde con el nombre del archivo, «Nadie lo modificó desde que se descargó por primera vez, el…» y la huella en monoespaciada.
  - **No coincide:** banda roja que dice que puede haber sido modificado, y que abrirlo y guardarlo de nuevo también lo cambia.
  - Otro tipo de archivo no se manda.
- La pantalla no calcula la huella: la compara el servidor.

### 21.1ab Catálogo ampliado de tareas penosas (T-123)

Sobre el contrato T-121: el catálogo pasa de 13 a 32 actividades, 27 de ellas de tareas penosas. Los requisitos, las normas y la prueba vienen de la API; la pantalla solo agrupa y busca.

- **Selector:** `ActivityPicker` agrupa las actividades por rubro, en orden alfabético (`activitySectors.ts`). Debajo de cada una, su norma y sus requisitos para el sexo del caso («55 años de edad y 30 de servicios»).
  - Busca sin acentos en la descripción, la norma, el rubro y cómo le dice la gente («chofer», «frigorífico»).
  - «Otra actividad» queda siempre a la vista al pie, también sin resultados.
  - Una actividad que no admite al afiliado (telefonistas, solo mujeres) se ve en gris con su motivo y no se elige. Si el sexo del caso cambió después, se marca antes de enviar.
  - Discapacidad y ceguera, con una o dos actividades, siguen con un desplegable común.
- **Tarjeta:** suma «Cómo se prueba», con cada medio de prueba y su norma, y la «Contribución adicional» («Aporte adicional» en el camionero autónomo), que dice que es informativa. Sin esos datos en el catálogo, no hay bloque.
- **Declaración de insalubridad:** la fecha y el acto de cada servicio del régimen, debajo de la tarjeta. A la vista con cámaras frías y lugares insalubres; plegada con «Otra actividad». Es opcional: vacía no viaja, y a medias se marca. Si el servicio empezó después de la declaración, lo dice. La revisión la muestra.
- **Pulido de la carga:** los desplegables comparten la flecha, y cada paso del indicador mide lo que su nombre («Remuneraciones» se partía en dos renglones).

### 21.1ac Movilidad propia de los regímenes especiales (T-126)

Sobre el contrato T-124: el haber de un docente, un investigador, un magistrado o un diplomático sigue la remuneración del cargo. Los importes del régimen, el suplemento y la deducción vienen de la API; la pantalla no suma ni resta.

- **La serie del cargo:** `SerieDelCargo` pide un importe por cada mes en que cambió, en el libro mensual, pegado desde una planilla o por CSV. Es una sola por caso: se carga en Movilidad, Liquidación o Comparativo y vale en las tres.
  - Si el caso ya tiene la remuneración del cese, ofrece «Empezar con esa».
  - Avisa los meses posteriores al cálculo, que no se usan. Cambiarla saca los resultados que salieron de ella.
  - Hasta 12 filas se ve entera, sin desplazamiento propio.
- **Movilidad y Liquidación:** «Movilidad de un régimen especial» va plegada, con «Movilidad general» como valor. Al elegir un régimen dice su regla con la norma. Desde el haber inicial o el comparativo llega completa.
  - No admite tramos de sentencia: lo dice y ofrece quitarlos ahí mismo. En la liquidación, la casilla del tope queda apagada con el motivo.
- **Resultado:** en la movilidad, los escenarios se llaman «Con la movilidad general» y «Con la movilidad del régimen». Con tramos siguen los nombres de siempre.
- **«Cómo sale el haber de cada mes»:** `MesesDelRegimen`, una tabla propia con su ancla «Régimen»: cargo, haber del régimen, haber general, suplemento, deducción (solo si el régimen la tiene) y haber. El cargo resalta en el mes en que cambia. En el teléfono quedan período, suplemento y haber, y la fila abre el resto. En papel (`data-wide`) entran las siete columnas.
- **Comparativo:** la serie es opcional; sin ella compara solo con la movilidad general. En un docente, estimar lo cobrado lleva un aviso (ANSES usa el RIPDOC) y al lado se pegan los recibos, que quedan en Liquidación.
- **Planillas:** con dos en la misma pantalla, cada una dice qué trae («Lo que cobró, desde una planilla»). Un plegado dentro de otro gira solo su flecha.

### 21.1ad Años diferenciales equivalentes (T-129)

Sobre el contrato T-127: en tareas penosas, el haber si cada año diferencial contara como más de uno en la PC y la PAP. Es un grupo aparte dentro de «Reclamos posibles», porque no son topes de la Corte sino fallos de cámara, con otros en contra.

- **Una tarjeta por lectura:** «Todos los años diferenciales» y «Solo los años por encima del mínimo». Con dos, el texto dice que se comparan y no se suman. Con una sola, la tarjeta usa el diseño ancho de los topes.
- **Cifras:** haber con esa lectura, diferencia por mes, años para la PC y la PAP («36 en lugar de 30») y la quita. Todas vienen de la API.
- **Respaldo, siempre escrito:** la pastilla dice «Fallos de cámara» (judicial) o «Voto en disidencia» (advertencia). Debajo, «A favor», con el enlace a la copia del fallo, y «En contra», con el mismo peso.
- **La cuenta:** los cuatro pasos de la lectura van en su lista, «Pasos del reclamo», y no con los del haber. `StepTraceList` acepta `label` para eso.
- **Excel:** la hoja «Reclamos» suma respaldo, en contra y años, y cada lectura tiene su hoja de pasos.
- **Reclamos a tinta entera:** las tarjetas de reclamo tomaban la opacidad de una opción no disponible.

### 21.1ae Prorrateo docente y bonificación de 4 por 3 (T-132)

Sobre el contrato T-130. No hay componentes nuevos: los requisitos, los pasos, los avisos y los criterios ya se muestran como vienen de la API.

- **Un campo más, solo en el docente:** «Años en escuelas muy desfavorables o de educación especial (opcional)». La ayuda dice que van sin bonificar: la cuenta de 4 por 3 la hace la API.
- **El prorrateo no se pide:** la ayuda de «Años de servicios en el régimen» dice que, si no alcanzan, se prorratean con los demás servicios. La pantalla no decide ni calcula nada.
- **Años opcionales mal escritos:** el error dice qué cargar. Antes mostraba «Invalid input», en inglés.
- **Con servicios diferenciales (T-168):** el régimen del servicio se elige en cualquier prestación. Si no es la jubilación ordinaria del régimen general, una nota arriba de las actividades dice qué efecto tienen: el docente los prorratea y las demás los cuentan como cualquier otro servicio. El texto sale de `differentialNote`.

### 21.1af Jubilación especial de la Ley 27.675 (T-135)

Sobre el contrato T-133. No hay componentes nuevos: los requisitos, los avisos y los criterios ya se muestran como vienen de la API.

- **Una prestación más:** «Jubilación especial (Ley 27.675)». Con ella aparecen, en «Prestación y fechas», la fecha de la solicitud y la del diagnóstico, las dos obligatorias. No aparecen el régimen especial ni el régimen de cada servicio, que la API no combina.
- **Dato de salud:** la carga nunca pregunta ni nombra la enfermedad. La ayuda del campo dice dónde queda la fecha: en la solicitud del caso, que el PDF sellado lleva adjunta.
- **El diagnóstico no se arrastra:** al cambiar de prestación sale del borrador, a diferencia de los demás campos.
- **Lista de casos:** el trámite sigue siendo «Jubilación ordinaria», como en la edad avanzada. La lista no dice que el caso es de esta ley.

### 21.1ag Regímenes especiales en el retiro y la pensión (T-138)

Sobre el contrato T-136. Con «Régimen general», las dos pantallas y sus solicitudes quedan como antes.

- **Dónde va:** el régimen es un selector más. En el retiro, en el primer paso, y sus datos abren el segundo, antes del ingreso base. En la pensión, al lado de la situación del causante, con los datos debajo. Son `ContingencyRegimeSelect` y `ContingencyRegimeFields`, que reusan las filas de cargos y el título de ejecución de la carga del caso.
- **Primero, si estaba en funciones.** De eso depende todo lo demás. Con «No», desaparecen la base y el título, y un aviso dice que el cálculo va a ser el general.
- **La base es una sola:** un importe o los cargos con sus períodos. La regla escrita arriba de los cargos es la de la invalidez o la muerte, que no es la de la jubilación ordinaria.
- **Con un causante jubilado** no se pide la base, sino el suplemento que cobraba: obligatorio donde el recibo lo separa (docente, universitario e investigador) y opcional en magistrados y Servicio Exterior. La ayuda del haber dice qué incluye.
- **El título de ejecución** ofrece solo lo que se puede excluir en cada caso. Si no hay nada que excluir, no aparece.
- **Otro régimen empieza de cero**, salvo «en funciones», que es un dato de la persona.
- **El resultado** suma el bloque «Régimen especial» con su ancla. Es `RegimeSection`, el mismo del haber inicial. En la pensión es del grupo: la parte de cada uno sigue en su tabla.
- **El paso siguiente:** el retiro pasa a Movilidad con su régimen. La pensión especial no se puede proyectar, y en lugar del enlace va una nota que dice por qué.
- **La condición del aportante** sigue siendo del usuario. Su ayuda suma la regla de la Ley 27.675, sin nombrar enfermedades, y en un docente o un investigador en funciones avisa que el régimen lo cuenta como regular.
- **En papel**, los pasos y los criterios van en bloque y no en grilla: partida entre dos hojas, la grilla dejaba los criterios encima del último paso. La regla vale para todos los resultados.

### 21.1ah Aeronavegantes, Antártida y más de una actividad diferencial (T-141)

Sobre el contrato T-139. El caso común, un régimen con una actividad, se carga igual que antes.

- **Un bloque por régimen**, debajo de los servicios: su actividad, sus reglas y los datos que pide. `DifferentialSection` los arma con `useDifferentialDraft`; las reglas de qué viaja están en `differentialDraft.ts`.
- **La actividad de cada servicio:** en tareas penosas, con dos servicios o más, la casilla «Los servicios son de actividades distintas» cambia el selector único por uno por servicio, con sus fechas en el nombre. Al marcarla, cada servicio arranca con la actividad que ya tenía. Va arriba de los selectores, así no se mueve al marcarla.
- **Con más de una actividad**, una nota dice que la edad y los años se prorratean entre todas. Las tarjetas de reglas van plegadas, con sus requisitos y su norma a la vista.
- **Horas de vuelo:** un campo por función, por servicio. La ayuda de cada uno dice cada cuántas horas suma un año y su inciso, como vienen del catálogo. Se escriben enteras, con o sin el punto de los miles. Las vacías no viajan.
- **Antártida:** es una actividad más, sin otro dato.
- **Lo que no se combina** (discapacidad o ceguera con otra, y «Otra actividad» en dos regímenes) se marca en su campo antes de enviar.
- **Lo que no viaja se conserva:** las horas, la declaración y la actividad de un servicio quedan en el borrador aunque se elija otra actividad.
- **El resultado** suma la tabla «Tiempo computado en cada actividad», con más de una o con horas o tiempo doble. «Meses bonificados» aparece solo si hay. Con varias actividades, el título dice cuántas son, porque no hay un régimen único. Los encabezados parten en dos renglones: en una tableta entran todas las columnas. El Excel lleva la tabla en su hoja.

### 21.1ai El original al lado de lo leído (E2-01)

- **Dónde:** en la revisión de un documento importado. «pág. N» y «Ver el original» abren `VisorDeDocumento`.
- **Disposición:** desde 992 px, la página a la izquierda y los datos a la derecha, en un diálogo más ancho. Por debajo, la página ocupa la revisión entera y «Volver a los datos» devuelve el foco al botón que la abrió.
- **Teléfono (menos de 768 px):** la revisión ocupa toda la pantalla, con las pestañas en una fila. Acostado (menos de 512 px de alto), se desplaza entera.
- **Resaltado:** borde morado de 2 px y fondo al 14 % con `multiply`, así la cifra se sigue leyendo. Con colores forzados, solo el borde con `Highlight`. Nunca es la única señal: debajo va el texto leído.
- **La hoja es blanca también en el tema oscuro:** es una imagen del documento, no parte de la interfaz.
- **Nada del original se guarda ni viaja** (§17). Una pantalla nueva que lea documentos usa `leerDocumento` y este visor.

### 21.1aj Leer un recibo de ANSES (E2-02)

- **Dónde:** en Liquidación › Haberes percibidos (`ReciboInput`) y en Inicio › Herramientas, «Tengo un recibo». Usa el mismo diálogo, lector y visor que la Historia Laboral (§21.1ai).
- **Desde 992 px el original se abre solo.** Al enfocar un campo, el visor va a su renglón sin mover el foco.
- **Cada concepto es un grupo** «Concepto N» con cuatro campos: concepto, importe, si suma o resta, y adónde va. El último aparece después de clasificar.
- **Pendiente:** fondo y borde de advertencia, el ícono y el motivo escrito. El color nunca va solo.
- **El pie dice en qué está la cuenta:** el haber cobrado, si da el neto y qué falta resolver. Mientras se vuelve a controlar, el importe anterior no se muestra y no se puede sumar.
- **La primera consulta la pide la persona.** Antes de eso, el pie dice qué se va a enviar.

### 21.1ak El tope a la remuneración actualizada (T-153)

- **Dónde:** en «Reclamos posibles» del haber inicial, en el resumen de las 120 remuneraciones y en su planilla.
- **La tarjeta dice quién lo sostiene.** Con `respaldo`, la etiqueta es «Fallos de cámara» y no «Precedente». Con `en_contra`, una segunda línea con la etiqueta «Con condiciones». Ninguna depende solo del color.
- **El umbral se escribe como lo pide cada fallo** (`thresholdText`): «Llega al 15 %» en *Rapisarda*, «Supera el 15 %» en *Torre*. Lo evalúa la API.
- **En la planilla, la columna «¿Topeada?» distingue los dos topes:** «Sí» es el del mes; «Al cese», el de la remuneración ya actualizada; «Mes y cese», los dos. Una nota al pie lo explica solo si hay algún mes.
- **Un resultado guardado con un motor anterior** no trae el tope y se muestra como siempre.

### 21.1al Dependencia y autónomo a la vez (T-156)

- **La fórmula nombra cada clase:** «388 meses en dependencia × $ … + 24 meses como autónomo × $ …». Llega así de la API y se muestra tal cual.
- **El reclamo de *Lohle*** usa la misma tarjeta que los demás topes. Es de la Corte, así que lleva «Precedente» y no tiene umbral.
- **En la planilla,** las columnas «Renta de autónomo» y «Excedente descontado» aparecen solo si algún mes tiene renta. Sin autónomo siguen siendo nueve columnas.
- **En el resumen de las remuneraciones,** «Con excedente descontado» aparece solo si es mayor que cero.

### 21.1am El dictamen y los criterios de cada escenario (T-159)

- **Un criterio validado** lleva «Ver el dictamen», con el ícono de enlace externo. Al imprimir sale la dirección. Solo se enlaza un `https` de un criterio validado.
- **Sin el enlace** (un resultado guardado antes) dice «Profesional no identificado en el registro». Nunca se muestra un nombre: la API no lo manda.
- **En el comparativo,** cada criterio dice, dentro de su detalle, en qué escenarios se usó. Si el resultado no trae ese dato, van todos juntos.

### 21.1an Reclamos posibles en el retiro y la pensión (T-162)

- **Un solo componente:** `features/reclamos/ReclamosPosibles.tsx`, para el haber inicial, el retiro y la pensión. Va antes de las advertencias y la trazabilidad, con su ancla.
- **`id` distinto en cada resultado:** en `/entrega` conviven varios y no pueden repetir identificadores.
- **`sobre`:** con `pension`, las cifras dicen «Pensión del grupo sin el tope» y «Quita sobre la pensión».
- **Sin reclamos no hay sección,** ni ancla, ni un aviso vacío.

### 21.1ao Qué cubren los servicios (E2-05)

- **Dónde:** en Servicios, debajo de la lista; en Remuneraciones, solo si falta algún importe. `ControlDeServicios` dibuja y `coberturaDeServicios.ts` cuenta.
- **Línea de tiempo:** un carril por clase, en jade la dependencia y en violeta el autónomo. El hueco va rayado sobre ámbar. Es `aria-hidden`: las listas dicen lo mismo con palabras. Un tramo nunca mide menos de 2 px.
- **El detalle se abre solo si falta un importe.** Los huecos y los trabajos a la vez quedan plegados, con su cuenta en el título.
- **Cada lista muestra seis tramos** y cuenta el resto.
- **Cuenta meses, no años ni importes.** Nunca dice si alcanza para jubilarse: eso lo responde la API.

### 21.1ap En qué régimen encuadra (T-171)

Sobre el contrato T-169. Pantalla `/encuadre`, «Comparar regímenes» en el menú, con la viñeta y el color de Derecho.

- **La clase de un servicio es un solo campo:** «Régimen del servicio» reúne comunes, diferenciales y especiales en grupos (`ServiceClassField`). Un servicio docente suma «Frente a alumnos» y, si no es universitario, «Escuela muy desfavorable o de educación especial».
- **Se llega desde la revisión de la carga,** con los mismos datos y sin elegir régimen. La pantalla pregunta solo la base de cada régimen marcado, y es opcional.
- **Una tarjeta por vía,** en el orden de la API. «La que más paga» va como pastilla oficial: informa, no recomienda. Las que no se cumplen quedan en una línea con el primer requisito que falta, como en «Otras vías».
- **«Falta un dato» no es «No cumple»:** si lo único pendiente es un dato sin cargar, la pastilla es de advertencia.
- **«Ver el cálculo completo»** manda la solicitud que trae la vía y deja la carga en ese régimen, con los años que se contaron.
- **La comparación no se guarda con el caso:** se rehace con un botón. Se guarda lo que se tipeó.

### 21.1aq Servicios en otra caja (T-174)

Sobre el contrato T-172.

- **«Caja» va en cada servicio,** después del tipo: ANSES, provincial o municipal, o de una profesión. El nombre se pide solo si no es ANSES. Con una profesión no se pregunta el régimen ni la moratoria, que la API rechaza.
- **El resultado suma el módulo «Servicios en más de una caja»,** abierto: la explicación de la API, una tabla con los meses de cada una y quién puede otorgar. Solo aparece si hay otra caja.
- **Si otorga otra caja,** el veredicto es un importe de referencia y dice por qué. Es el requisito «Caja otorgante» sin cumplir: no hay un estado nuevo.
- **Si ANSES paga una parte,** la nota va debajo de la cifra, en el mismo bloque. El importe nunca aparece sin ella: solo, se leería como el haber completo.

### 21.1ar Otras cajas en el retiro y la pensión (T-177)

Sobre el contrato T-175. El retiro y la pensión no reciben servicios, así que se cargan meses.

- **«Aportes en otra caja (opcional)»** es un bloque plegado, en el paso del ingreso base del retiro y en la pensión de un afiliado en actividad: los meses en ANSES y, por cada caja, su tipo, su nombre y sus meses. Hasta cinco. Con un régimen especial no aparece, porque la API lo rechaza.
- **La pensión de un jubilado** pide «Parte que pagaba ANSES (%, opcional)», con la resolución de su beneficio como fuente.
- **El resultado** reusa `CajasSection` y la nota «Es la parte de ANSES» debajo de la cifra, como el haber inicial (§21.1aq).

### 21.1as La Ley 27.675 con un régimen especial (T-180)

Sobre el contrato T-178. La Res. SSS 42/2022 art. 3 permite cobrar el suplemento del régimen especial con esta jubilación.

- **«Régimen de jubilación»** aparece también con la Ley 27.675, con el mismo paso «Régimen» y los mismos campos que en la ordinaria. La ayuda de la prestación dice que, con un régimen especial, suma su suplemento.
- **Los servicios diferenciales** siguen contando como cualquier otro: con la Ley 27.675 no bajan la edad ni los años (T-166).
- **El resultado** no cambia de forma: el bloque «Régimen especial» (`RegimeSection`), los requisitos de la ley más los del régimen sin la edad, el aviso y el criterio pendiente vienen de la API. Si no se cumplen, la primera vía de «Otras vías de acceso» es la jubilación ordinaria del mismo régimen.

### 21.1at La prorrata tempore del magistrado (T-183)

Sobre el contrato T-181. Un magistrado sin los 10 años continuos o 15 discontinuos en el cargo cobra el suplemento en proporción (Ley 24.018 art. 10 bis).

- **La carga no cambia:** los años en el régimen y los continuos deciden. La ayuda de «Años continuos en el régimen» avisa que con menos el suplemento va en proporción.
- **El resultado** suma al detalle del régimen, en este orden: años en cargos del régimen, años en el régimen general, la parte del tiempo, la edad exigida promediada, el suplemento sin la prorrata y el suplemento a prorrata tempore. La píldora dice «Prorrata tempore». El Excel lleva las mismas filas (`regimeDetails`).
- **«Proyectar con movilidad»** no pasa el régimen especial: con la prorrata, el régimen general siempre tiene más años, y rige su movilidad (Res. SSS 10/2020 anexo I pt. 4 g). El comparativo tampoco pide la serie del cargo, y un aviso dice por qué.

### 21.1au El docente que compensa con la edad y los 12 meses en el cargo (T-186)

Sobre el contrato T-184. Cambian las ayudas; el resultado se muestra como viene de la API.

- **«Años de servicios en el régimen»** dice que, si los docentes no alcanzan, se prorratean o los compensa la edad.
- **Los cargos del docente** piden también el anterior si el del cese tiene menos de 12 meses. La remuneración única sugiere cargarlos por cargos en ese caso.
- **La otra base va en un aviso,** no en un reclamo ni en otra cifra del veredicto: el haber sigue la ley, y la circular es de menor rango.

### 21.1av El reclamo por dos regímenes especiales (T-189)

Sobre el contrato T-187. Quien fue docente universitario y a la vez trabajó en otro régimen especial.

- **Va en «Comparar regímenes», debajo de las vías** y no como una vía más: ninguna tarjeta cambia ni pierde «La que más paga». El título empieza con «Reclamo posible» y la primera frase dice que hay una ley en contra.
- **«A favor» y «En contra» pesan igual,** como en los años equivalentes (§21.1ad), con el tono judicial en la píldora «Fallos de cámara».
- **Las cifras** son los dos haberes, la deducción, el resultado y la diferencia, todas de la API. Las notas del caso y los pasos van al final.

### 21.1aw Comparar con ANSES (E2-04, T-192)

Sobre el contrato T-190. Pantalla `/conciliacion`, «Comparar con ANSES» en el menú, después de Haber inicial, con su color y la viñeta de la balanza. También se llega desde el veredicto del haber.

- **El formulario acepta lo que haya:** nada es obligatorio salvo tener algún dato. Los campos leídos dicen de qué página salieron; si se corrigen, «corregido a mano». Los que se cargaron a mano lo dicen recién en el resultado.
- **Leer el documento** usa el diálogo, el lector y el visor de §21.1ai. Como el formato no es público, cada columna tiene un desplegable con un ejemplo de su valor, y la tabla de abajo tacha la que no se usa. El texto dice si la cuenta comprobó las columnas o no.
- **El veredicto es la diferencia** y su frase no acusa: «Iusia calcula más que lo que otorgó ANSES». Debajo, los dos haberes y lo que queda sin explicar.
- **Las causas** van en el orden de la API, con el importe con signo y una barra que solo lo ubica. A favor del documento, la barra es rayada: el signo ya lo dice, el color no hace falta. «Sin explicar» va último, en tono de advertencia.
- **«Mes por mes» empieza por los que difieren.** El motivo y la diferencia van en las primeras columnas, y los importes de las dos cuentas después: a 1280 px se entiende sin desplazar la tabla. En el teléfono, una ficha por mes sin desplazamiento interno.
- **Desactualizada:** aviso arriba, pastilla en el veredicto, sin «Entregar» y sin poder decidir.
- **La decisión** es del profesional. Para aceptar una diferencia pide el motivo.
- **En papel** van todos los meses, con cualquier filtro, en A4 apaisado (`iusia-wide`). La decisión sale escrita y, si no hay, no aparece. Una fila que solo va en el papel lleva `conciliacion-solo-papel`: el atributo `hidden` no se puede deshacer al imprimir, porque Tailwind lo fuerza.

### 21.1ax Topes y quitas (E3-04, T-197)

Sobre el contrato T-195. Las piezas están en `features/topes/` y las usan el comparativo y Liquidación. No calculan: los importes, los porcentajes, las cuentas de meses y los motivos llegan de la API.

- **«Topes y quitas»**, en el comparativo, junta por alternativa la quita del haber inicial, la del peor mes, la del último y en cuántos meses llega al 15 %. La primera columna es la que importa: una alternativa puede mostrar «Sin quita» todos los meses porque su haber ya nació recortado.
- **Si ningún tope recorta,** la tabla se reemplaza por una línea. Los motivos quedan en el detalle de cada alternativa.
- **En el detalle van los topes que bajan el haber** y el que la alternativa invalida, con la pastilla «Invalidado» en azul de sello. Los demás van debajo, con su motivo.
- **Cada tope se mide sacándolo y dejando los demás:** la sección lo dice, para que nadie sume las pérdidas.
- **Un tope invalidado muestra lo que evita,** con «No se aplica» o «No se descuenta». En Liquidación, la pastilla dice «Tope invalidado · 21,01 %» y nunca «Tope aplicado».
- **El mes se abre desde donde se lo nombra:** en el resumen de Liquidación, el mes es un botón que abre su detalle; en el comparativo, «Liquidar y abrir 06/2024» lo abre después del primer cálculo, una sola vez.
- **Con el tope aplicado no se dice «Rige el piso legal»,** aunque los dos importes coincidan: lo que rige es el haber máximo.
- **Sin base no hay porcentaje:** se muestra la pérdida sola o el motivo de la API.
- **Un resultado guardado antes de T-195** se ve como siempre, sin la sección: la pantalla no completa lo que no vino.

### 21.1ay Resumen para el cliente y expediente técnico (E3-07, T-198)

Lo que lleva cada documento está en §16.2 y §16.4. Las piezas están en `features/exportacion/`.

- **Un selector en `/entrega`** y no dos pantallas: los dos salen de los mismos resultados en memoria y se cambia de uno a otro sin recalcular.
- **La hoja se ve en pantalla como sale en papel:** el ancho de lectura de un A4, centrada. En el teléfono ocupa todo el ancho y las alternativas conservan sus tres columnas.
- **La recomendación se escribe al lado de la hoja** y aparece en ella mientras se escribe.
- **Comparar escenarios tiene «Entregar»,** como los demás resultados. Sin comparación, el botón no está.
- **`embedded`** en un resultado significa que está dentro del expediente: no toma el foco ni ofrece pasar a otra pantalla.
- **Los parámetros son una tabla por lista** (servicios, pagos, tramos) y pares de nombre y valor para el resto. Un dato vacío no se imprime.
- **El signo y su importe van en el mismo renglón,** también dentro de un texto.
- **Al imprimir, el marco no ocupa lugar:** ni el alto de la barra ni el mínimo de la pantalla. Vale para todas las pantallas.

### 21.1az Clientes con varios casos (E4-01, T-201)

Las pantallas están en §11.18. Las piezas, en `features/clientes/`.

- **No hay «asuntos» aparte:** cada caso guardado es un asunto del cliente. Otra capa obligaría a cargar un dato más sin decir nada nuevo.
- **Nada se agrupa solo.** Los casos de antes quedan «Sin cliente». El diálogo propone crear uno con el nombre del caso, y la persona decide: dos que se llaman igual pueden no ser la misma.
- **Un homónimo avisa; un CUIL repetido no se deja guardar** y dice de quién es.
- **`cambiarFicha`** (`lib/casos/ficha.ts`) es la única forma de cambiar el cliente o el responsable: va en orden con el autoguardado y no choca con el caso abierto.
- **En una tabla de casos, cada celda dice cuál es** con `data-celda`. En el teléfono se ubican por ese nombre y no por su posición: sumar una columna ya no corre a las demás.
- **Una celda con `data-junta`** se esconde entre 48 y 78 rem, donde no entran todas; su dato va debajo del nombre del caso.
- **El aviso de un campo va fuera de su etiqueta.** Adentro, un lector de pantalla lo lee como parte del nombre.
- **La búsqueda rápida (Ctrl+K) se carga aparte,** con la precarga de las pantallas. Con eso el paquete principal bajó a 497,7 kB.

### 21.1ba Permisos por caso (E4-02, T-204)

Las reglas de pantalla están en §11.4. Las piezas, en `features/casos/`.

- **La pantalla no deduce permisos.** Mira `caso.permisos` y nunca el rol ni el responsable: la regla vive en `backend/api/permisos.py`.
- **`soloLectura(caso)`** dice si se puede cambiar; **`useSoloEnCopia`** suma los casos en que se perdió el permiso con el caso abierto. Una pantalla nueva que guarde usa `useSaveCaseAction`, que ya los contempla.
- **Los permisos cambian mientras el caso está abierto.** Lo que los cambie desde la pantalla pasa por `actualizarPermisos`.
- **El candado es `marcaReservado`** (`piezas.ts`), en el ámbar de las advertencias.
- **Un diálogo que confirma un cambio de estado** decide su texto al abrirse. Si lo lee del dato, mientras se cierra pasa a preguntar lo contrario.
- **El aviso «Solo lectura» de la barra tiene fondo propio:** la barra es translúcida y se perdía sobre el veredicto.

### 21.1bb Tareas y agenda (E4-04, T-207)

Las reglas de pantalla están en §11.19. Las piezas, en `features/agenda/`.

- **`situacion` llega de la API** y decide el grupo. La pantalla solo escribe «Venció ayer» o «Vence en 5 días», con el `hoy` de la misma respuesta y nunca con el reloj del equipo.
- **`useTareas`** trae la lista, la pone al día al volver a la pestaña y guarda el grupo donde se vio cada tarea: al completarla no salta.
- **`ListaDeTareas`** sirve a la agenda y a la portada, con sus diálogos. Al cerrarlos, el foco vuelve a la fila.
- **Dentro de un diálogo modal, la fecha usa el campo del navegador.** El calendario propio (`DateInput`) se dibuja en `document.body` y quedaría detrás.
- **Lo que cambie quién ve un caso** avisa con `onAccesos`: sus tareas pueden haber quedado sin responsable.
- **`ReauthDialog` va en su propio archivo** y se precarga. El paquete principal queda en 496 kB.

### 21.1bc Actividad del estudio (E4-05, T-210)

Las piezas están en `features/casos/` (`senales.ts`, `ActividadDeCasos`, `EntregasDelCaso`) y en `features/exportacion/useEntregar.ts`.

- **La misma función cuenta y filtra** (`cumple`). Las señales llegan de la API con cada caso: la pantalla no decide qué es un borrador detenido.
- **Son botones con `aria-pressed`, no tarjetas.** Una sola tira con separadores finos; en el teléfono, una lista. Un número en cero no se puede tocar, porque no abre nada. Ninguno va en rojo: son casos para mirar, no errores.
- **Los filtros van en la dirección** (`ver`, `estado`, `cliente`, `responsable`), siempre con identificadores. El texto del buscador no, porque puede ser un nombre.
- **No se comparan personas** ni se muestran metas ni tendencias.
- **Todo lo que imprime o descarga un resultado usa `useEntregar`**, que marca la etapa y anota la entrega si el resultado está guardado. El documento no espera al servidor.
- **`TareaDialogo` con `revision`** cambia los textos y propone a la otra persona. Es la misma tarea: no hay otra pantalla para revisar.

### 21.1bd Lo que mostró el ensayo del piloto (E4-08, T-212)

- **Ninguna pantalla termina en un error.** Un caso que no está, o al que no hay acceso, dice los dos motivos posibles, a quién pedírselo y «Volver a los casos». El texto es el mismo en los dos: decir cuál es revelaría que el caso existe.
- **La cantidad concuerda con la palabra.** `contar(n, 'advertencia', 'advertencias')`, en `lib/format.ts`. Nunca «1 advertencias».
- **Que un recorrido pase no dice que se entienda.** Al cerrar una etapa, mirar una captura de cada paso como si fuera la primera vez.

### 21.1be Abrir lo entregado (E4-03, T-215)

- **La copia vive en su propia memoria.** `EntregadaPage` arma un `CaseStore` con lo que mandó el servidor y pone la sesión sin caso abierto alrededor del documento. Así nada de adentro puede guardar, sellar ni anotar sobre el caso que la persona tenga abierto.
- **`EsUnaCopia`** saca de los resultados lo que actúa sobre el caso. Un botón nuevo que guarde o entregue lo tiene que mirar.
- **Un resultado no toma datos del caso abierto si se los pueden pasar.** La ficha del haber leía ahí el nombre y en la copia lo perdía. Lo encontró la prueba que compara el papel palabra por palabra.
- **`seccion` en `ExportToolbar`:** dice qué parte del caso es. Sin ella, como en las calculadoras, no se anota ninguna entrega.
- **`CopiarEnlace`** confirma en el botón y con un aviso, que dice quién lo puede abrir. Si el navegador no deja copiar, explica cómo.
- **Un enlace con `#` tiene que sobrevivir al ingreso** (`RequireSession` lo lleva en `volver`).

### 21.1bf El haber en la consulta de derecho (T-216, B25)

- **Dos preguntas, en orden:** si puede jubilarse (el veredicto) y cuánto cobraría (`EstimacionDelHaber`, debajo). El importe va en una tarjeta clara y sin el golpe del mazo: es una estimación, no el resultado.
- **Lo calcula la operación del paso siguiente.** `prepararEstimacion` arma la solicitud con `prepareCase`, la función de la carga. Una prueba compara los dos importes contra el motor. No sumar otra manera de armarla.
- **No se guarda.** Se pide de nuevo si cambia un dato, así no puede quedar viejo.
- **Nunca un importe sin derecho.** Si el cálculo no confirma los requisitos, se dice cuál y no se muestra el número.
- **Lo que falta se pide ahí** y queda en el caso. Sin base, el campo explica qué es; con un importe, invita a probar con otro.
- **`altaDespuesDe`** es la única regla para proponer el período de alta desde un cese: el mes del día siguiente.
- **El tono `ink` de `StatusPill` es para fondos oscuros.** En una tarjeta clara no se lee.

### 21.1bg La consulta de derecho en el caso (T-217, B30)

- **Una etapa opcional, y primera.** `derecho` está en `caseStages`, pero `etapasDelCaso` la muestra solo si se hizo o si se está ahí. No es «Siguiente» de nadie: el recorrido obligatorio sigue siendo `mainPath`.
- **Las pantallas de apoyo llevan la barra de su etapa:** `/encuadre` y `/conciliacion`, la del haber; `/moratoria`, la de la carga. Desde ellas, la etapa actual es un enlace a su pantalla.
- **`derechoDesactualizado`** compara lo que decide el derecho (persona, fecha y servicios), no toda la carga. Va aparte de `resultadosDesactualizadosPorBase` porque la consulta no se entrega.
- **La consulta conserva su prestación.** Si el caso sigue por otra vía, `derecho.prestacion` guarda la consultada: al volver se ve lo evaluado.
- **«Caso nuevo» va en toda pantalla donde se empieza con una persona,** no solo en la carga.
- **En el teléfono, la barra lleva dos cosas como mucho.** Con el caso vacío, «Retomar» reemplaza a «Guardar».

### 21.1bh Un promedio de cada clase (T-220, B14)

- **El segundo importe aparece solo si hace falta:** con servicios en dependencia y como autónomo que entren en la PC o la PAP (`tieneLasDosClases`). La carga y Derecho usan el mismo campo, `PromedioAutonomoInput`, y arman la base con `pagosDeLaBase`.
- **Es opcional y dice qué pasa si queda vacío.** Un caso guardado con un solo promedio sigue dando lo mismo.
- **Un dato escondido no viaja.** Si los servicios cambian, el importe queda en el borrador, pero la solicitud no lo lleva.
- **En el resultado, el promedio grande es el de dependencia** y el detalle dice cuánto es el de autónomo. Donde se muestra un porcentaje del promedio, se aclara de cuál. Vale también para la carga mes por mes.

### 21.1bi El bono en las dos partes (T-223, B48)

- **Una sección propia, después de «Topes y quitas»:** el bono con lo que pagó ANSES en la primera fila y, debajo, con cada escenario. Nunca se suma a la diferencia ni al retroactivo.
- **Cero se dice con palabras:** «Sin cambios», y al lado lo que cambia solo el haber. Un «$ 0,00» suelto parece un dato que falta.
- **El veredicto lo dice si cambia la decisión:** «Contando el bono, lo que se cobra por mes no cambia». Aparece solo cuando el cambio es distinto del que ya está escrito.
- **Sin bono que comparar, una frase** en lugar de una tabla de ceros. En el detalle de un escenario, lo mismo si ningún mes cambia.
- **En la hoja del cliente,** una oración debajo de las alternativas, solo para la de mayor importe.

### 21.1bj Los valores oficiales de cada paso (T-230, B-12)

- **Debajo de la norma del paso,** cada dato con su origen y sus valores (`ValoresOficiales`, dentro de `StepTraceList`). Una pantalla nueva que muestre pasos no tiene que hacer nada.
- **La norma, una sola vez si es la misma para todos;** si cada valor tiene la suya, va al lado, con su enlace. Con norma propia son renglones; sin ella, una grilla.
- **Doce a la vista y el resto a pedido.** En papel van todos, en un solo párrafo: una liquidación larga usa cientos, y así no suman nodos.
- **El valor va con todos sus decimales** (`lib/valoresOficiales.ts`): es para rehacer la cuenta, no para leerlo de corrido.
- **En la movilidad,** los índices de un ajuste recalculado van en el detalle del mes.
- **`StepTraceList` tiene su propio archivo.** Con `MoneyDisplay` en el mismo, viajaba en el paquete principal.

### 21.1bk Descargar todo lo del estudio (T-233, B-09)

- **En Cuenta › Estudio, solo para el titular.** La baja de la cuenta lleva hasta ahí y deja el foco en el botón.
- **Primero el botón, después la contraseña.** Con un ingreso solo por Google, se escribe el correo. `CampoDeIdentidad` lo comparten la descarga y la baja.
- **Mientras se arma,** el botón lo dice y una línea avisa que no se cierre la pestaña. Sin barra: el servidor no sabe el tamaño de antemano.
- **Al terminar,** la línea recuerda que el archivo tiene datos personales. La contraseña no queda escrita.
- **En la demostración** no hay botón: se explica que no hay nada guardado en un servidor.

### 21.1bl Monedas anteriores (T-236, B-25)

- **Pestaña de Calculadoras** (`ConversorDeMoneda.tsx`, `POST /v1/conversion-moneda`): importes en australes, pesos argentinos, pesos ley o pesos moneda nacional, llevados a pesos.
- **Con el mes alcanza.** La moneda viene en «La que regía en el mes» y la pone la API. En junio de 1985 cambió el día 15: la API pide cuál, y «Corregir» lleva al campo.
- **El valor exacto siempre está a la vista,** porque un importe viejo suele dar menos de un centavo. En el teléfono va debajo del redondeado.
- **En el resultado del haber,** si una parece cargada en la moneda de su época, el aviso va arriba del importe y no solo entre las advertencias plegadas: el número está mal.
- **Piezas comunes:** las filas, los avisos y el resultado de las calculadoras están en `PiezasDeCalculadora.tsx`. Una calculadora nueva las usa.

### 21.1bm La moneda de cada remuneración (T-239, #579)

- **En el libro de remuneraciones** (`MonthlyLedger` con `withCurrency`), una fila anterior a 1992 en relación de dependencia suma un renglón con su moneda. Desde 1992 no aparece. Vale en la carga, el retiro y la pensión.
- **Se completa sola con el mes** (`conSuMoneda`, en `lib/monedas.ts`) y ofrece solo las que rigieron, más «Pesos: ya está convertida». En junio de 1985 hay dos y queda por elegir.
- **Una fila que no la dice sigue en pesos:** puede ser de un borrador anterior o de una planilla. `MonedaDeLasAnteriores` pregunta una vez, con dos respuestas. Nada cambia sin que la persona lo diga.
- **La pantalla no convierte.** Muestra el importe con el signo de su moneda (`formatEnMoneda`) y, en el resultado, lo que la API toma en pesos sin redondear (`tomada_exacta`).
- **En lo que se entrega** (expediente, planilla de las 120 remuneraciones y comparación con ANSES) va lo que se cargó: «$a 27.000,00» se toma como «$ 0,0027».
- **El aviso del resultado** lleva a la fila que falta corregir. Si el caso no pasó por la carga, al conversor.

### 21.1bn Completar lo cobrado desde los recibos (T-242, #583)

- **En Liquidación › Haberes percibidos** (`CompletarHaberes.tsx`, `POST /v1/haberes-cobrados`), debajo de la carga de recibos: primero se carga lo que hay y después se completa.
- **Dos puntos de partida.** «Desde lo que ya cargaste» viene elegido si hay algún mes cargado: completa para atrás y para adelante. «Desde el haber del alta» es el de siempre, y el único si no hay nada.
- **Lo cargado no se toca.** Las estimaciones anteriores se rehacen, porque otro recibo las puede cambiar. Un mes estimado y sin corregir nunca vale como recibo.
- **Cada mes dice de dónde salió:** «Estimación por movilidad · desde 08/2026 · haber mínimo». La serie sigue contando como estimada o mixta (E3-03).
- **Lo que no se sabe queda sin cargar,** con el motivo que manda la API y entre qué importes está. Si dos recibos no coinciden, el aviso dice cuánto difieren y pide otro del medio.
- **La pantalla no calcula:** los importes, las diferencias y los porcentajes llegan de la API.

### 21.1bo Índice de salarios del INDEC (T-245, #587)

- **Dos series, dos botones.** «Salarios» y «Salarios 2001-2015» en Índices, y las dos en «Actualizar importes». No se ofrece una sola serie unida: el INDEC no publicó un empalme.
- **La `nota` de la API va a la vista** en Índices, sin plegar: dice dónde se corta la serie y qué pide tomar con reservas.
- **La anterior es la de *Badaro*,** y la ayuda de la calculadora manda a Movilidad para mover un haber: el tramo Badaro no es la misma cuenta.
- **El sello usa un nombre corto** (`sello` en `updateSeries`): el de la lista no entra en el anillo.
- **También se ofrece el índice de remuneraciones,** que la API aceptaba desde T-92.

### 21.1bp Guía viva, Inicio y pantallas más claras (T-247)

- **Salió de recorrer la aplicación como alguien que entra por primera vez.** Lo que se encontró y se corrigió está en `docs/experiencia/recorrido-primer-uso.md`, con lo que queda.
- **Inicio** (§11.2) parte de lo que se tiene a mano y ordena las herramientas por pregunta.
- **La guía** (§11.20): recorrido completo, uno por pantalla y la lista de herramientas. Después sumó la pluma, que escribe el caso de ejemplo en vivo, y «Reproducir». En la tercera vuelta, el fundamento que se abre, el dato que se cambia, seis herramientas funcionando y el lacre. En la cuarta, las doce herramientas, las pantallas del estudio y la cuenta, con escenas chicas.
- **Un menú que se abre desde la barra de arriba usa todo el ancho del teléfono.** El `backdrop-filter` de la barra los encerraba y salían de 160 px. Un elemento con ese filtro no puede contener nada con `position: fixed`: el vidrio va en su `::before`.
- **Un desplegable no se sale de la pantalla:** si su botón cambia de lado según el ancho, se ubica midiendo (`ExportToolbar`). Al mover una barra, hay que revisar para qué lado crecen sus listas (`desplegables.spec.ts`).
- **Derecho a jubilarse** va en dos pasos (`derecho.paso`), como Retiro: «La persona» y «Sus trabajos». Sin trabajos cargados, el primero sigue con «Continuar»; si el caso ya los tiene, «Evaluar derecho» está desde el primero, y «Revisar 2 servicios» lleva al segundo. Un error abre el paso donde está.
- **Un plegado recorta también lo que sale del flujo.** En Haber inicial, un texto para lectores de pantalla se escapaba de una sección plegada y dejaba unos 200 px en blanco al pie. Todo contenedor que se pliega lleva `position: relative`.
- **El desenfoque de las barras** no se veía en la versión final: con `backdrop-filter` y `-webkit-backdrop-filter` escritos los dos, el empaquetado dejaba solo el segundo. Se escribe solo el primero y el otro lo agrega el empaquetado.
- **`FormSteps`** usa el mismo renglón que los pasos de la carga. En Liquidación y en Retiro, el nombre del paso pisaba el número.
- **Un mes vacío dice «mes y año»** hasta que se entra al campo. El navegador escribía «---------- de ----».

### 21.1bq Un resultado, una tarjeta (T-250)

Lo pidió el humano: que la información se lea como en la presentación (`sitio/`).

- **La billetera** (`.result-primary`, y `.surface.placa` para lo que no tiene un importe propio): el importe, de qué está hecho, lo que queda en la mano y qué hacer después van en una sola tarjeta de tinta, con el grabado del módulo atrás. Adentro rige `color-scheme: dark`: los tokens toman su valor de noche solos, así que una pieza común sirve sin variantes.
- **`Reparto`** muestra de qué está hecho un importe: una barra repartida y cada parte con su valor. Las partes que salen de un paso de la trazabilidad se tocan y abren su cuenta, su norma y su fuente. Lo que se distingue además del color va rayado (los intereses). La usan Haber inicial, Liquidación, Calculadoras, Retiro y Pensión; en la pensión, cada persona lleva su medallón y quien no tiene derecho queda en gris, con el motivo.
- **Los escenarios** (`.carrera`) son renglones: el nombre, el importe y una barra con el capital y los intereses. Tocar uno lo abre en «Cada escenario, por dentro» (T-255).
- **Comparar con ANSES** dibuja la diferencia como una escalera (`Cascada`), del haber que otorgó al que calcula Iusia. La escala no empieza en cero y se dice.
- **Las tablas siguen**, en `Vistas`, en el mismo lugar que el gráfico. En papel salen los dos: lo que se imprime tiene los mismos datos.
- **Una acción clara** después del resultado, en blanco; las demás, al lado y sin borde.
- **Arreglo:** en el teléfono, «Mes por mes» mostraba también los meses que el filtro esconde. La página medía el doble.

### 21.1br Gráficos que se leen en grande (T-250)

- **La lectura** (`Lectura`) reemplaza al globo que seguía al mouse: arriba del gráfico, siempre en el mismo lugar, el punto elegido con su fecha y sus importes grandes. Sin nada elegido, dice el último punto o el destacado. Un lector de pantalla recibe lo mismo por `aria-live`.
- **La pluma dibuja la línea** la primera vez que se llega (`useTrazo`), y después acompaña a quien recorre el gráfico: su punta va al punto elegido (`PlumaLectora`).
- **Las fechas de cese** son doce columnas que se recorren con el mouse, el dedo o las flechas (`FechasDeCeseGrafico`, un `range` accesible). Las que no cumplen los requisitos van rayadas.
- **Nada entra antes de que se vea** (`useEntrada`): lo que está más abajo espera en su primer cuadro. En papel, y sin adornos, está entero.

### 21.1bs Planillas, láminas y la mesa de trabajo (T-254)

Lo pidió el humano: que las planillas y los gráficos se parezcan a la presentación, y que el recorrido sea más ágil y más sólido.

**La planilla** (`.data-table`):

- Sin caja ni rayas: una línea del color del módulo debajo del encabezado, una fina entre filas y los totales en tinta.
- **La barra detrás del importe principal** (`.con-barra`, `barras.ts`) ubica cada mes frente al mayor; los intereses van rayados. Solo dibuja la proporción, no calcula.
- **Lo que no cambia se dice una vez.** Una columna en cero todos los meses, el mismo origen en todas las filas o la misma norma pasan a una nota debajo (`.planilla-nota`). En papel y en «Todas las columnas» están.
- **Las series largas van por año** (`usePorAnio`, `FilaDeAnio`): con más de 26 filas quedan plegados todos menos el último, con sus barras en chico. Un filtro o una búsqueda abren lo que hace falta. En papel van todos los meses.
- **Dos cuentas del mismo dato** van una arriba de la otra en la misma celda (Comparar con ANSES), y una sola vez si son iguales.
- **El libro de meses** (`MonthlyLedger`) es una hoja: los renglones son del papel y los campos no tienen caja hasta que se entra. Enter y las flechas pasan de mes. La tira de arriba (`TiraDeMeses`) muestra los meses cargados y los huecos, y lleva al que se toca.

**La lámina** (`.lamina-grafico`), todos los gráficos sobre tinta:

- **Un solo eje.** Dos medidas de distinta escala (la liquidación por mes y el índice) van en dos paneles con los meses alineados, nunca con dos escalas en el mismo.
- La escala usa la misma unidad en todas sus marcas. Los cuatro colores se controlaron sobre la tinta, también para quien no distingue algunos.
- **La regleta** acerca un tramo desde 19 meses: dos controles accesibles y «Últimos 12, 24, 36».
- **El gráfico y su planilla se siguen** (`mesLeido`): el mes que se recorre en uno se marca en el otro. Tocar el gráfico fija el mes y abre su año. Desde 78rem van uno al lado del otro.
- **Los nombres de las leyes** (`Hitos`) van en hasta tres renglones y se dibujan después de todas las líneas, con aire alrededor.
- **En papel** el dibujo toma el ancho de la hoja (`beforeprint`), los totales salen una sola vez al final y en negro, y la norma de cada mes va en un renglón. Con colores forzados, los textos van sin contorno.

**La mesa** (`Mesa`, `useMesa`), en las diez pantallas de cálculo:

- Al calcular, los datos se pliegan en un renglón con «Cambiar datos» y el foco va al resultado.
- Con los datos abiertos, el importe acompaña al pie con «Ver el resultado». Al cambiar un dato, el resultado anterior queda atenuado y sin poder usarse, y la cuenta se rehace sola a los 850 ms. Si falta un dato lo dice ahí, sin marcar errores.
- **No es recalcular en silencio** (§22): lo dispara quien está editando y se ve. Un caso que se abre desactualizado sigue esperando un clic.
- **Comparar escenarios y Comparar con ANSES no se rehacen solas:** cada comparación queda en el registro del caso o lleva una decisión del profesional. El pie ofrece «Volver a comparar».
- **`conErrores` y `vencido` no son lo mismo:** con errores, el pie dice «Hay un dato para corregir»; vencido es un resultado que dejó de valer por algo que cambió en otra pantalla, y se avisa ahí.
- **Las vías que no se cumplen** (En qué régimen encuadra) van al final, para no cortar la fila de las demás.
- Con la guía abierta no pliega ni calcula: la guía muestra cada paso.
- Una pantalla de cálculo nueva usa `useMesa` con los datos que determinan el resultado y una lectura corta para el pie.

### 21.1bt Las piezas, una sola vez (T-254)

Lo pidió el humano al mirar el rediseño: que todo sea más coherente. Había 49 formas de botón, 43 combinaciones de letra, 33 de tarjeta y 6 de campo. Ahora cada cosa tiene una y se mira en **`/dev/piezas`** (solo en desarrollo).

**Las medidas** viven en `styles/tema.css`. Ninguna hoja escribe un tamaño, una esquina o una sombra a mano:

- **Letra:** `--letra-rotulo` (12, solo sellos, cuentas y ejes), `-chica` (13, rótulos y normas), `-base` (14, **todo lo que se lee**), `-dato` (15), `-media` (16, los campos), `-grande`, `-titulo`, `-bloque`, `-frase`, `-pantalla`, `-portada` e `-importe`.
- **Esquinas:** `--radio-1` (controles y recuadros), `--radio-2` (tarjetas), `--radio-3` (placas y diálogos) y `--radio-total`. `--radio-dentro` es para la pieza pegada al borde de un control.
- **Sombras:** `--sombra-1` (apoyado), `--sombra-2` (flota) y `--sombra-3` (placas y diálogos). Un campo no lleva sombra.

**Los títulos** son dos: `.surface-heading`, el de la tarjeta, con la letra de la casa (Newsreader), y `.subtitulo`, el de adentro, con la de la interfaz.

**Los botones** son cuatro (`styles/botones.css`). El principal de un formulario va a la derecha; en el teléfono, a lo ancho. Sobre la tinta el principal es blanco. El rojo es para lo que no se deshace: sacar una fila queda en gris hasta que se señala.

**La placa del resultado** tiene siempre el mismo orden: el rótulo a la izquierda y los sellos a la derecha; el importe, o la frase si no hay uno (`.placa-frase`); de qué está hecho; «Ver fundamento»; y al pie qué sigue (`.placa-sigue`). «Entregar» va en el renglón del título, encima de la placa.

**Cada color, un papel:** el violeta es lo que se toca; el del módulo dice dónde estás (íconos, líneas, barras) y no tiñe recuadros, porque el rosado de Liquidación parecía un error; verde, ocre y rojo solo dicen cómo está algo.

**Lo que se controla solo:**

- `tests/unit/medidas.test.ts` falla con un tamaño, una esquina, un botón o un título escritos a mano, y si aumentan los colores sueltos.
- `npm run test:visual` compara cada pantalla con su captura anterior. Las capturas quedan en cada PC: antes de tocar un estilo, `npm run test:visual -- --update-snapshots`.

**Quedan aparte a propósito:** la barra de arriba, el hilo del caso, el almanaque y la guía, que flotan sobre la pantalla y tienen su propia forma.

### 21.1bu El tablero: módulos en lugar de renglones que se abren (T-255)

Lo pidió el humano al ver el resultado del haber: «no me gusta que se desplieguen esos menús así sin más». Un resultado era una pila de renglones que empujaban la página al abrirse. Ahora son módulos que se ven, se eligen y ocupan su lugar.

**Las piezas** (`components/ui/`), una para cada caso:

| Pieza | Cuándo | Cómo se comporta |
| --- | --- | --- |
| `Tablero` | El detalle de un resultado | Cada módulo es una ficha con su dibujo y su dato. Al tocarla crece y ocupa el lugar; las demás pasan a una tira que queda a mano. «Ver todo junto» las pone una debajo de la otra |
| `Fichero` | Una lista con su lectura: los pasos de la cuenta, los criterios | Los renglones a un lado y el elegido al otro, sobre la tinta. En el teléfono, la lectura va debajo de su renglón |
| `Vistas` | Lo mismo mirado de otra manera | Un selector: gráfico o tabla; la cuenta, los topes o el bono |
| `Agregado` / `Agregados` | Lo opcional de un formulario | Fichas con su valor de hoy y un «+», una al lado de la otra. La que se abre toma el renglón |
| `Solapa` | Algo más para leer, a pedido | Un botón con «+» y su hoja |

**El dibujo de una ficha** (`Miniaturas.tsx`) sale de la respuesta y dice algo sin abrirla: el importe con su barra, los requisitos con lo que tienen y lo que se exige, los meses, los pasos, el lugar del haber entre el mínimo y el máximo. Es una lectura, no una cuenta: la barra ubica importes de la API. Si un módulo no tiene nada que dibujar, muestra el comienzo de su texto (`Extracto`).

**Reglas:**

- Un módulo que diría una sola frase no va: la frase queda como nota junto al gráfico (los topes y el bono del comparativo cuando no cambian nada).
- Con un solo módulo no hay tablero: va entero.
- Los que se repiten entre pantallas (cobro del mes, reclamos, otras cajas, advertencias, trazabilidad, criterios y excepciones) salen de `features/prestaciones/modulosComunes.tsx`: mismo nombre, ícono y dibujo.
- Para llevar a la persona a un lugar que puede estar en un módulo cerrado, `mostrar(id)` (`lib/tablero.ts`). Un enlace `#id` también lo abre, y la búsqueda del navegador encuentra lo cerrado (`hidden="until-found"`).
- En la guía, un paso que mira un módulo pide su ficha con `vista: ficha('id')`.
- Lo primero que hay que mirar abre solo: los requisitos que no se cumplen, o la vía que hay que confirmar.
- Al imprimir y en el expediente van todos enteros, con cada paso y cada criterio abiertos.
- En papel, una vista que repite los datos de la otra lleva `soloPantalla` (el gráfico de las fechas de cese, que tiene su tabla). Una grilla que se corta entre dos hojas encima lo que sigue: lo que contiene listas o tablas va en bloque. Después de tocar un resultado se mira su PDF.
- Teclado: las flechas pasan de una ficha a otra y Escape vuelve a las fichas. El foco sigue al módulo.
- Con movimiento reducido o el modo liviano cambia sin volar.

**Los requisitos** se miden (`RequisitosMedidos`): la barra es lo que tiene y la marca, lo que se exige. Se dibuja solo si el texto de la API trae los dos números (`lib/requisitos.ts`); el texto va siempre.

**«Datos del cálculo»**, en Movilidad, Liquidación y Comparar escenarios, abre una hoja aparte y no empuja el formulario.

### 21.1bv La sala: el acceso y sus sonidos (T-256)

Pedido del humano: solo el nombre a la izquierda, carteles más dinámicos, el mazo como fondo que se mueve al ingresar y sonidos «al estilo judicial».

- **Una sola escena** (`styles/acceso.css`, `.acceso`): la noche violeta ocupa toda la pantalla en los dos temas, con el palacio a la izquierda y el mazo entre el palacio y la tarjeta. El tema cambia solo la tarjeta.
- **La marca** va sola: el sello con sus aros e IUSIA. Sin lema.
- **Los carteles** (`Carteles.tsx`) son tres fojas apiladas: haber inicial, movilidad y sentencias, trazabilidad. Cada una lleva su lámina, que se dibuja al quedar al frente.
  - Pasan solas cada siete segundos, con una marca que se llena abajo. La que sale se corre y vuelve a la pila por detrás.
  - El puntero encima las detiene; un toque pasa a la siguiente, con el roce del papel. Dan tres vueltas y quedan quietas.
  - Son un adorno: van dentro de `aria-hidden`. Con movimiento reducido o en modo liviano, queda la primera. No van en el teléfono.
- **El mazo** (`MazoDeFondo.tsx`) es un grabado propio, de `scripts/generar-mazo.mjs`: la cabeza torneada con su banda, el mango y la base. La tarjeta tapa parte del mango, así se lee detrás.
  - En reposo está alzado 21° y apenas se mece.
  - **Admite:** toma impulso, cae, la base responde con dos ondas y la tarjeta queda sellada con «Ha lugar». Ahí empieza la transición.
  - **Rechaza:** dos golpes cortos, a 210 ms, y el sello «No ha lugar». El mensaje de siempre dice qué pasó; el sello no reemplaza nada. Se borra al corregir un campo.
  - Cada movimiento se suma a la lista de `animation` y no la reemplaza: si la llegada sale de la lista, vuelve a correr al terminar y la tarjeta parpadea. Los golpes no dicen de dónde salen ni adónde vuelven, así empalman con el vaivén.
  - En el teléfono cuelga entre el nombre y la tarjeta, y golpea en su borde. Su tamaño sale del lugar que queda.
- **El palacio llena la escena.** Pedido del humano: «está muy chico, queda un poco raro». El templo corona su eje con la marca, los carteles cuelgan entre sus columnas y el ala derecha llega al borde, detrás del mazo y de la tarjeta.
  - Todo se mide con dos valores de `.acceso`: `--eje`, el centro del templo (26 % del ancho; en el teléfono, la mitad), y `--u`, lo que mide una unidad del dibujo. Un elemento nuevo de la escena se ubica con ellos, así sigue al palacio en cualquier pantalla.
  - En una ventana baja, la escena queda fija y se desplaza solo la tarjeta.
- **Entrar y salir por la puerta** (`lib/puerta.ts`, bajo `:root[data-transicion]` en `movimiento.css`). Pedido del humano: una transición mejor, y que la salida no «amague a romperse».
  - **Entrar:** al admitir, la puerta se ilumina. La fachada se acerca y la luz, un óvalo alto como la puerta, crece hasta taparla. Ahí cambian las pantallas. Después la luz se abre desde la puerta hacia los bordes, y adentro está Iusia.
  - **Salir:** la sesión se cierra primero en el servidor. Después, el camino inverso. Los carteles vuelven al terminar. «Saliste de tu cuenta.» se lee con el acceso ya a la vista.
  - **La fachada y la aplicación nunca se ven juntas:** cambian mientras la luz tapa todo. Una prueba lo controla en cuatro medidas de pantalla. La primera versión mostraba la aplicación por el hueco de la puerta: los textos quedaban cortados y las columnas, borrosas.
  - **La fachada se acerca hasta 4,5 veces.** Más cerca, sus líneas se ven borrosas.
  - **Lo que está más cerca pasa por el costado**, cada cosa en su capa: la tarjeta, el mazo y su base. En el teléfono la tarjeta tapa la puerta, así que baja y la deja a la vista, con la base del mazo; el martillo sube.
  - **El menú llega a recibir al sello:** el riel entra desde la izquierda y la barra del teléfono, desde abajo. El nombre no viaja, porque es blanco y sobre la luz se perdería.
  - **Los colores de la luz** son `--sala-umbral` y `--sala-umbral-centro`. En claro va hacia el papel de la aplicación; en oscuro, del lila al violeta, para que la puerta brille y no se apague.
  - **Solo se mueven tamaños y transparencias**, que lleva la tarjeta gráfica aunque el navegador esté montando Inicio. La luz se dibuja a un cuarto de su tamaño y se agranda: dibujada entera, se perdía la primera mitad del cruce.
  - Al volver, el palacio se monta terminado (`data-vuelta`): se fotografía la sala entera, no una a medio construir.
  - **Espera a estar lista.** El cruce arranca en pausa, con la puerta encendida, y avanza tras 90 ms sin cuadros largos (1,7 s como máximo).
  - Con el teléfono acostado la puerta queda debajo de la pantalla: se cruza por el borde.
  - Al terminar, el cruce suelta sus animaciones: si quedaran puestas, la navegación siguiente heredaría sus medidas.
  - Salir gana siempre. Si otra navegación se adelanta mientras se prepara el cruce, la pantalla pasa igual al acceso, sin transición: la sesión ya está cerrada.
  - Con movimiento reducido o en modo liviano no hay puerta: las pantallas se funden.
- **Con movimiento reducido** la escena está quieta: queda el sello, y el sonido si está encendido.
- **Los colores** de la escena son `--sala-*` y el tamaño del nombre, `--letra-marca` (tema.css).
- **Medido** en producción: 165 cuadros por segundo en reposo y más de 120 al golpear.
  - El palacio más grande cuesta lo mismo que el anterior: 97 cuadros por segundo mientras se construye (antes, 91) y 25 con la CPU cuatro veces más lenta, igual que antes.
  - Entrar y salir van a 165, con el peor cuadro en 12 ms, y a 42 con la CPU cuatro veces más lenta. La espera previa es de 0,1 a 0,2 s. La primera vez que un equipo abre Iusia, la placa de video prepara todo y la espera llega a 1,7 s.

### 21.2 Pendiente

| Prioridad | Pantalla | Mejora |
| --- | --- | --- |
| Baja | Figma | Pasar a Figma la marca de la columna, el mazo, los grabados y las viñetas (con sus animaciones), la paleta v5.4 y el menú de la cuenta |

**Se mantiene a propósito:** el lugar reservado del elenco en el acceso. Es la reserva de su entrada: quitarlo correría el formulario al llegar el chunk (CLS).

---

## 22. Prohibido

- Calcular, sumar, restar o redondear montos en el frontend.
- Contadores animados, dígitos que giran o cifras intermedias que la API no devolvió.
- Abreviar montos.
- Emojis.
- **La marca con el espectro, con degradés o en otro color que no sea morado Iusia.**
- Un sonido que no responda a un gesto de la persona, o cualquiera que no sea de la sala (§15.6).
- El violeta en un dato judicial: lo judicial es azul de sello.
- Gradientes de color fuera del holograma, glassmorphism sobre datos y tarjetas idénticas repetidas sin jerarquía.
- Un color de denominación en un estado o una advertencia, o en un gráfico para distinguir una serie de otra. Vale cuando hay una sola magnitud: la carrera de los escenarios y las fechas de cese (T-250).
- Rótulos en mayúsculas espaciadas.
- Todas las columnas en negrita.
- Bordes laterales de color como marca de estado.
- Modales como primera opción; tours, *coach marks* o confeti.
- Secuencias de carga coreografiadas que hacen esperar.
- Animar `width`, `height`, `top` o `left` en tablas, y sacudidas en cualquier lugar.
- El elenco junto a tablas, montos, trazabilidad o formularios; una mascota; sombreado de volumen; ojos que siguen al puntero.
- Desplazamiento horizontal de la página.
- Placeholders como única etiqueta, y quitar el foco visible.
- Datos del caso, la sesión o un token en `localStorage`.
- Datos personales reales en ejemplos, capturas, pruebas o Figma.
- Esconder un requisito incumplido, un error o una advertencia jurídica.
- Un renglón que se despliega y empuja lo de abajo, en un resultado o en un formulario: va una de las piezas de §21.1bu.
- Mandar al motor campos de una modalidad que no está elegida.
- Recalcular en silencio un caso desactualizado. Rehacer la cuenta mientras se edita, a la vista, sí (§21.1bs).
- Dos escalas en un mismo gráfico.
- Llevar a otra pantalla un monto transformado.
- Inventar normas, enlaces, precios, planes, clientes o testimonios.
- Fotos en la aplicación.
- Instalar `@rive-app/react-canvas` antes de que exista el primer `.riv`.

---

## 23. Lista de verificación antes de entregar

- [ ] Capturas en 390, 768, 1280 y 1440 px, en claro y oscuro.
- [ ] Movimiento reducido: nada se desplaza y el estado igual se entiende.
- [ ] Teclado: todo se alcanza y el foco se ve en los dos temas y sobre la noche.
- [ ] Están los estados de carga, vacío, error, sin datos oficiales, sin catálogo y advertencia.
- [ ] Textos con voseo, con el vocabulario de acciones (§4.6) y con las citas normativas en su formato (§4.3).
- [ ] Ninguna cifra calculada en el cliente ni inventada durante una animación.
- [ ] Colores: oficial en jade, judicial en violeta, denominaciones solo en la navegación, y la marca morada y plana.
- [ ] Lo que no está abierto muestra algo de lo que tiene, se abre solo con valor o error y se imprime entero.
- [ ] Formularios: solo los campos de la modalidad elegida, los 422 del contrato marcados antes de enviar y el borrador intacto al cambiar de modalidad.
- [ ] Tablas: `thead` y primera columna fijas, `tfoot` del motor y estrategia de móvil.
- [ ] Impresión A4 completa y legible en blanco y negro.
- [ ] Ningún dato del caso en el navegador, y datos ficticios en todo lo visible.
- [ ] Sin emojis; íconos de `lucide-react`.
- [ ] El hilo del caso dice dónde estoy y qué sigue, y el siguiente paso no obliga a tipear un monto.
- [ ] INP < 200 ms y CLS < 0,1 en el build de producción; paquete principal ≤ 425 KB.
- [ ] Lighthouse: accesibilidad 100.
