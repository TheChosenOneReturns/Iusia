# Guía de usuario de Iusia

Esta guía explica qué hace cada pantalla de Iusia, cuándo conviene usarla y cómo se recorre paso a paso. Está escrita para el profesional que usa la herramienta (abogado previsionalista, gestor o perito contable) y para quien diseña o prueba la interfaz.

Describe la interfaz v5 «Valores» (rama `humano/frontend-v5-color`), al día con `main` hasta T-56. El análisis de experiencia que acompaña esta guía, con los problemas encontrados y las mejoras, está en [`analisis-ux-v5.md`](analisis-ux-v5.md).

## Cómo pensar Iusia

Iusia no es un conjunto de calculadoras sueltas: es un **expediente**. Cargás el caso una vez y cada cálculo cuelga de él.

```mermaid
flowchart LR
    A[Ingresar] --> B[Inicio]
    B --> C[Carga del caso]
    C --> D[Haber inicial]
    D -->|Comparar criterios| D
    D -->|Falta tiempo de servicio| M[Moratoria]
    M -->|Sumar los meses al caso| C
    D -->|Proyectar con movilidad| E[Movilidad]
    E -->|Liquidar la sentencia| F[Liquidación]
    D & E & F -->|Entregar| G[Expediente PDF o Excel]
```

Tres reglas valen en todas las pantallas:

1. **Los montos los calcula el servidor.** La pantalla muestra lo que devuelve el motor de cálculo, con su fórmula, su norma y su fuente oficial. Nada se redondea ni se suma en el navegador.
2. **Volver nunca borra.** Lo que cargaste sobrevive a la navegación, a un error y a una sesión vencida. Si salís de una pantalla y volvés, la encontrás como la dejaste.
3. **Se tipea una sola vez.** Un monto que ya calculaste viaja al paso siguiente con un botón («Proyectar con movilidad», «Liquidar la sentencia»).

## Mapa de pantallas

| Ruta | Pantalla | Para qué sirve | Módulo (color) |
| --- | --- | --- | --- |
| `/ingresar`, `/crear-cuenta`, `/recuperar` | Acceso | Entrar, crear la cuenta o recuperar la contraseña | — |
| `/verificar`, `/invitacion` | Enlaces del correo | Verificar el correo y sumarse a un estudio | — |
| `/verificacion` | Verificar una constancia | Comprobar un expediente de Iusia sin cuenta | — |
| `/inicio` | Inicio | Seguir un caso o empezar por lo que tenés a mano | Pizarra violácea |
| `/guia` | Guía de herramientas | Ver qué responde cada herramienta y aprender a usarla | Pizarra violácea |
| `/agenda` | Agenda | Ver qué hay que hacer, para cuándo y quién se ocupa | Azul acero |
| `/clientes` | Clientes | Reunir los casos de cada persona, con sus datos de contacto | Azul acero |
| `/clientes/:id` | Ficha del cliente | Ver y cambiar sus datos, y abrir, sumar o quitar casos | Azul acero |
| `/casos` | Casos guardados | Buscar, abrir y archivar los casos del estudio | Azul acero |
| `/casos/:id` | Portada del caso | Ver en qué etapa está un caso y seguir | Azul acero |
| `/caso` | Carga del caso | Cargar afiliado, servicios y remuneraciones | Cian |
| `/derecho` | Derecho a jubilarse | Saber si puede jubilarse, por qué vía y cuánto cobraría | Verde azulado |
| `/encuadre` | En qué régimen encuadra | Ver todas las vías de una persona con trabajos de más de un régimen | Verde azulado |
| `/haber-inicial` | Haber inicial | Ver el haber calculado, su cobro del mes, los requisitos y la trazabilidad | Jade |
| `/conciliacion` | Comparar con ANSES | Ver en qué difiere lo que otorgó ANSES de lo que calcula Iusia, y por qué | Jade |
| `/retiro-invalidez` | Retiro por invalidez | Calcular el retiro con el ingreso base de 60 meses | Naranja |
| `/pension` | Pensión por fallecimiento | Calcular la pensión y su reparto entre beneficiarios | Magenta |
| `/moratoria` | Moratoria | Ver qué meses faltan y cómo regularizarlos | Oliva |
| `/movilidad` | Movilidad | Llevar un haber mes a mes con la ley o con los tramos de un fallo | Orquídea |
| `/comparativo` | Comparar escenarios | Ver qué paga cada criterio y cada fallo para el mismo caso | Azul |
| `/liquidacion` | Liquidación de sentencias | Calcular diferencias, intereses y prescripción mes a mes | Rosa lacre |
| `/calculadoras` | Calculadoras | Intereses, actualización, importes en australes y otras monedas anteriores, y montos de un mes, sin armar un caso | Ocre |
| `/indices` | Índices oficiales | Ver las series oficiales que usa el motor, con su fuente | Índigo |
| `/entrega` | Entrega del expediente | Imprimir el resumen para el cliente y el expediente técnico | — |
| `/casos/…/entregas/…` | Lo entregado | Volver a leer o imprimir un documento como salió, aunque el caso haya cambiado | — |
| `/cuenta` | Cuenta | Perfil, estudio, suscripción, preferencias y sesión | — |

El color de cada módulo es una ayuda para ubicarse: aparece en el ícono de la pantalla actual en el menú, en el encabezado de la pantalla y en los atajos de Inicio. **Nunca** indica un estado ni un criterio: para eso están los colores de la sección «Colores que significan algo».

## Lo que está en todas las pantallas

### El menú lateral (riel)

A la izquierda, sobre fondo violeta noche, con la marca arriba: la «I» de *ius* (el derecho) dibujada como una columna dentro del sello morado. Agrupa las pantallas por etapa del trabajo: **Caso**, **Cálculo inicial** y **Reajuste y cobro**. Los íconos son neutros y solo la pantalla actual toma el color de su módulo. La manija del borde del menú lo reduce a íconos (y lo vuelve a abrir): la flecha gira y el menú se cierra con una animación. La preferencia se recuerda en ese equipo. Al pie del menú, una columna grabada.

En el celular, el riel se reemplaza por una barra inferior con los accesos más usados y un botón «Más» que abre el menú completo.

### La barra superior

- **Dónde estás:** el grupo y la pantalla (por ejemplo, «Cálculo inicial / Haber inicial»). Si hay un caso abierto o un haber calculado, aparece un chip con el caso o el período de alta; tocarlo lleva a ese caso.
- **Buscar (Ctrl K):** lleva a cualquier pantalla. Escribí su nombre o lo que querés saber, por ejemplo «cuánto le deben».
- **Guía:** la ayuda, en cualquier pantalla. Mirá «La guía», más abajo.
- **Tema:** junto a tu nombre, tres botones: claro (sol), oscuro (luna) y como el equipo (pantalla). En el celular es un solo botón que pasa al siguiente.
- **Tu cuenta:** tu nombre, con tus iniciales, abre el **menú de la cuenta**:
  - arriba, tu tarjeta con el estudio y **Ver mi cuenta**;
  - **Perfil y contraseña** y **Estudio y suscripción** llevan a esas secciones de `/cuenta`;
  - **Pantalla y sonido** abre, dentro del mismo menú, el tema, los **sonidos de la sala** y el **modo privado** (con «Volver» para regresar);
  - **Buscar en Iusia** y **Salir**, que te lleva de vuelta afuera del palacio.

  Escape vuelve atrás o cierra el menú; un clic afuera también lo cierra.
- **Estado del servidor:** un punto verde indica que Iusia está conectado al servidor de cálculo real. Si estás en el servidor de demostración, dice «Modo Mock» en ámbar: los resultados son ejemplos fijos, no cálculos. En el celular, el punto verde no aparece.

### La guía

Tocá **Guía**, arriba, y elegí:

- **Cómo se usa esta pantalla:** un recorrido corto sobre la pantalla que estás viendo. Todas tienen el suyo.
  - Si no tenés nada cargado, las doce herramientas **se ven funcionando**: una pluma carga datos de ejemplo, se calcula y se recorre el resultado. Al final, **Usarla con lo mío** los saca y deja la pantalla vacía.
  - En casos, clientes, agenda y cuenta señala lo que tenés, sin cambiar nada. Lo que no conviene probar con un caso tuyo, como mandarlo a la papelera y recuperarlo, lo muestra en un dibujo.
  - Si tenés abierta la papelera, empieza por ella: **Cómo funciona la papelera**. Los botones de abajo van directo a una parte.
  - Si ya cargaste algo, no se toca: ilumina cada parte y dice para qué sirve.
- **Recorrer un caso completo:** doce pasos, de la carga a la entrega. Una pluma escribe un caso de ejemplo delante tuyo, en la pantalla de verdad. En el medio podés **cambiar un dato** (doble sueldo, diez años menos) y ver cómo cambia el haber. No se guarda nada. Al final podés empezar un caso tuyo. Si lo cerrás antes, **Todas las herramientas** te ofrece seguir desde donde quedaste.
- **Todas las herramientas:** qué responde cada una, qué necesita y qué te da. Elegí qué tenés a mano (la Historia Laboral, una sentencia, un recibo) y quedan solo las que sirven. Al final están casos, clientes, agenda y tu cuenta.

En el menú de tu nombre también está **Cómo funciona tu cuenta**.

**Reproducir** pasa los pasos solo, para mirarlo sin tocar nada; **Pausar** lo detiene. También podés avanzar con las flechas del teclado o, en el celular, deslizando la tarjeta. Si preferís menos animación, elegí «Livianas» en Cuenta → Preferencias → Animaciones: la guía muestra lo mismo, sin movimiento.

La guía no bloquea la pantalla: podés tocar cualquier cosa mientras está abierta. Si te vas a otra pantalla queda en pausa: podés volver o ver la guía de donde estás. Tocá un tramo ya hecho de la barra para volver a ese paso. Escape la termina.

### El hilo del caso

Abajo a la izquierda, en las pantallas del caso, un botón con la etapa en la que estás. Al tocarlo se ven todas: **Carga, Haber inicial, Comparación, Movilidad, Liquidación y Entrega**. **Derecho** se suma adelante si hiciste esa consulta. Cada etapa terminada lleva una tilde; la siguiente sugerida dice «Siguiente». Si los datos oficiales cambiaron después de calcular, el hilo marca el caso como **Desactualizado**: Iusia nunca recalcula solo, te avisa para que decidas. También lo dice si después de una consulta de derecho cambiaron los servicios o los datos de la persona.

Al lado, **Guardar caso** guarda el borrador y los resultados en la cuenta del estudio, y sella cada resultado con su constancia. Mientras cargás, el borrador se guarda solo (sin sellar): al lado del botón dice **Borrador guardado**, o **Borrador sin guardar** si algo lo impidió.

### Colores que significan algo

| Color | Significa | Dónde lo vas a ver |
| --- | --- | --- |
| Morado Iusia | La marca y lo que se toca: acción principal, enlaces, paso actual, selección | Botones principales, enlaces, el hilo del caso, las casillas |
| Jade | Criterio oficial (ANSES), requisito cumplido | Chips «Oficial ANSES», «Cumple», la línea legal de los gráficos |
| Azul de sello | Criterio judicial (ISBIC, Badaro, tramos de sentencia) | Chips «Judicial ISBIC», líneas punteadas en los gráficos, tramos de sentencia y título de ejecución |
| Ámbar | Advertencia: tope aplicado, *Rapisarda*, dato que conviene revisar | Avisos del cálculo, filas para revisar |
| Bermellón | Error o requisito incumplido | Campos con error, «No cumple», rechazos del motor |
| Gris | Prescripto o no aplica | Meses prescriptos en la liquidación |

El color nunca es la única señal: siempre va con un ícono, una palabra o un patrón.

### Avisos y errores

- Los **avisos** aparecen abajo a la derecha y se cierran solos o con la cruz.
- Si un formulario tiene errores, arriba aparece un **resumen** con un enlace a cada campo. Tocá el enlace para ir directo.
- Si el motor responde que **faltan datos oficiales** para ese período, la pantalla lo dice con un aviso ámbar y propone qué hacer (por ejemplo, usar el modo simulación).
- Debajo de un error del motor aparece el **código de la consulta** (una serie de letras y números). Si escribís a soporte, copialo con un clic y pegalo en el mensaje: así encuentran tu consulta sin que mandes datos del caso.
- Si alguna tabla oficial no está al día, arriba de cada pantalla aparece una **franja ámbar**: Iusia sigue calculando con los últimos datos publicados y te pide revisar los montos antes de entregarlos.

### Las viñetas

Cada pantalla de trabajo tiene, detrás del título, un grabado propio en el color de su sección, como las viñetas de los billetes: la pluma y el tintero en la carga, el ábaco en las calculadoras y los índices, la balanza en el haber inicial, el faro en el retiro, el árbol en la pensión, el reloj de arena en la moratoria, el reloj en la movilidad, las monedas en la liquidación, los legajos en los casos y el sello de lacre en la entrega. Son solo decoración: no llevan información y no salen al imprimir.

---

## Acceso

### Ingresar (`/ingresar`)

**Para qué:** entrar a Iusia. La plataforma se usa siempre con una cuenta.

La pantalla es una sala de noche, con el palacio de justicia grabado de lado a lado. A la izquierda, sobre el templo, van la marca y tres carteles que pasan; en el medio, un mazo alzado; a la derecha, el formulario. En el celular, el nombre y el mazo van arriba del formulario. Los botones de arriba a la derecha apagan los sonidos y cambian el tema.

1. Escribí tu correo y tu contraseña. El ojo muestra la contraseña.
2. Tocá **Ingresar**. El mazo golpea, la tarjeta queda sellada con «Ha lugar», la puerta del palacio se ilumina y entrás por su luz. Si venías de una pantalla, volvés a ella. Si el correo o la contraseña no coinciden, el mazo llama al orden y el aviso queda debajo de los campos.
3. Si la cuenta todavía no verificó el correo, Iusia lo avisa y ofrece reenviar el enlace.
4. Después de varios intentos fallidos, la cuenta se bloquea unos minutos (protección contra accesos indebidos).

### Crear una cuenta (`/crear-cuenta`)

1. Completá nombre, correo y contraseña. Los requisitos de la contraseña se tildan a medida que los cumplís.
2. Iusia siempre responde lo mismo, exista o no la cuenta (para no revelar qué correos están registrados), y sigue por correo.
3. Abrí el enlace que llega por correo (`/verificar`) para activar la cuenta. Ese enlace abre la sesión.

### Recuperar la contraseña (`/recuperar`)

1. Pedí el enlace con tu correo.
2. El enlace del correo abre `/recuperar` con un token y te deja elegir la contraseña nueva.

### Sumarse a un estudio (`/invitacion`)

El titular de un estudio invita por correo. El enlace muestra el estudio, quién invita y el vencimiento (7 días). Si no tenés cuenta, la creás ahí con el correo fijo. Si ya tenés una, ingresás y aceptás; se puede solo si tu estudio actual no tiene casos ni otros integrantes.

---

## Inicio (`/inicio`)

**Para qué:** empezar un caso o seguir con el que dejaste.

1. **Arriba,** la fecha y tus tareas vencidas o para hoy. Si ya calculaste, el importe y **Ver resultado**. Si no se cumplen los requisitos, lo dice al lado: ese importe es una referencia.
2. **¿Con qué empezás?** Elegí lo que te trajeron:
   - **Tengo la Historia Laboral:** abre la carga con la importación lista. Es lo más rápido.
   - **Tengo solo los datos:** abre la carga para completar a mano. Con un promedio alcanza para estimar.
   - **Tengo una sentencia** y **Tengo un recibo:** abren la liquidación. Con el recibo, directo en su lectura.
   - **Abrir solicitud descargada:** el archivo que bajaste en la revisión de un caso. Se calcula al abrirlo.
3. **Casos recientes:** los cuatro últimos del estudio. Si todavía no tenés ninguno, vas a ver los cuatro pasos del primero y **Practicar con un ejemplo**.
4. **¿Qué necesitás saber?** Todas las herramientas, por la pregunta que responden. Las que dicen «con un caso cargado» usan lo que ya cargaste.

Los **montos publicados** (haber mínimo, máximo, movilidad y la tabla completa con sus normas) están en la carga del caso.

---

## Un haber en un minuto, frente al cliente

Si ya tenés el promedio de remuneraciones actualizado, usá la **carga del caso** en modo simulación: completás la persona, los servicios y el promedio, y calculás. Lo cargado queda para la movilidad, la liquidación y el expediente. La dirección vieja `/calculo-rapido` lleva a la carga.

---

## Agenda (`/agenda`)

**Para qué:** saber qué hay que hacer en los casos del estudio, para cuándo y quién se ocupa.

- Las tareas van en grupos: **Vencidas**, **Para hoy**, **En los próximos 7 días**, **Más adelante** y **Sin fecha**.
- **Responsable** muestra las de una persona, las tuyas o las que no tienen a nadie. Si hay alguna sin responsable, un botón las junta.
- **La casilla** la marca como hecha. Queda tachada en su lugar, por si fue un error. **Hechas** muestra las anteriores, con quién y cuándo.
- **Nueva tarea** pide el caso y qué hay que hacer. La fecha, la nota y el responsable se pueden completar después.
- **Editar o reasignar** y **Borrar** están en el menú de cada tarea, si podés cambiar el caso.

**Las fechas las ponés vos: Iusia no calcula plazos legales.** Al poner una, elegís de dónde sale: una notificación o cédula, el expediente, un turno o una audiencia, o que la eligió el estudio. Cada fecha muestra quién la puso y cuándo.

Ves las tareas de los casos que podés ver. Si alguien deja de ver un caso, lo que tenía pendiente ahí queda sin responsable.

## Clientes (`/clientes`)

**Para qué:** tener juntos todos los casos de una misma persona. Por ejemplo, su jubilación, el reajuste y la liquidación de la sentencia.

- **Nuevo cliente** pide solo el nombre. El CUIL, el teléfono, el correo y la nota son opcionales y se guardan cifrados.
- **Buscar** por nombre, sin importar los acentos, o por CUIL.
- **Dos personas pueden llamarse igual.** Iusia avisa y te deja seguir. Con el CUIL se distinguen: no puede repetirse en el estudio.

En la ficha (`/clientes/:id`):

- **Nuevo caso** empieza uno a nombre de ese cliente.
- **Vincular un caso** suma los que ya tenías guardados, sin volver a cargarlos.
- **Quitar de este cliente**, en el menú de cada caso, lo deja sin cliente. Ofrece **Deshacer**.
- **Borrar cliente** lo hace solo el titular del estudio. Sus casos, resultados y constancias quedan como estaban.

Los casos que guardaste antes de esta versión aparecen **sin cliente**: Iusia no los agrupa por su cuenta.

## Casos guardados (`/casos`)

**Para qué:** encontrar y retomar los casos del estudio, y ver qué quedó parado.

- **Los números de arriba** dicen cuántos casos hay en cada situación. Tocá uno para ver cuáles son, y **Ver todos** para volver:
  - **Borradores detenidos:** sin resultados y sin cambios desde hace siete días o más.
  - **En revisión:** alguien pidió que otra persona los revise y falta hacerlo.
  - **Sin entregar:** tienen resultados y no se imprimió ni se descargó nada después del último cálculo. Lo que se imprimió antes de que Iusia lo anotara no cuenta.
  - **Con datos anteriores:** se calcularon con datos anteriores a los vigentes.
  - **Entregados en 30 días.**
- Los números siguen a los demás filtros: si elegís un responsable, son los suyos. Cada persona cuenta solo los casos que puede ver.
- **Buscar por caso o cliente** y filtrar por **estado** (Calculado, Borrador, Desactualizado), por **cliente** y por **responsable**. Los casos que todavía no tienen cliente se encuentran con **Sin cliente**.
- La tabla muestra el caso, su cliente, la etapa a la que llegó, el estado, el responsable y cuándo se modificó.
- Un **candado** junto al nombre marca los casos reservados.
- **Abrir** carga el caso en memoria y lo deja como caso abierto (lo nombra el chip de la barra superior).
- **Cliente y responsable**, en el menú de cada caso, cambia de quién es y quién lo lleva, sin tocar lo cargado.
- En un caso que lleva otra persona, esas acciones aparecen solo si te dio permiso para cambiarlo.
- **Archivar** lo saca de la lista; el aviso ofrece **Deshacer**.
- **Nuevo caso** empieza uno en blanco.

Con la suscripción vencida se puede leer y archivar, pero no crear ni guardar.

**La papelera no es una copia de seguridad.** Sirve para recuperar un caso que alguien archivó, y lo hacés desde acá. Un caso eliminado de la papelera no se puede recuperar desde Iusia. Si se perdiera el servidor entero, quien lo administra restaura la última copia: todos vuelven a ingresar, y lo guardado después de esa copia hay que cargarlo de nuevo.

## Portada del caso (`/casos/:id`)

**Para qué:** ver de un vistazo en qué etapa está un caso.

- Encabezado: nombre del caso, trámite, cliente, responsable, última modificación y estado. **Asignar cliente** lo vincula; si no lo cargaste todavía, propone crearlo con el nombre del caso.
- **Etapas del expediente:** cada una dice si está hecha, cuándo y con qué versión de datos, o si está pendiente. La consulta de derecho aparece primera, si la hiciste.
- **Abrir y continuar** abre el caso en su última etapa; **Ir a la carga** abre el formulario.
- Si el caso está desactualizado, ofrece **Recalcular desde la revisión**.
- **Tareas y vencimientos:** lo que falta en este caso, con su fecha y su responsable, y lo que ya se hizo. **Nueva tarea** suma una. También están en la agenda.
  - **Pedir una revisión** le deja a otra persona la tarea de mirar el cálculo. Al completarla queda quién lo revisó y cuándo. No bloquea el caso ni valida el cálculo.
- **Entregas:** qué se imprimió o se descargó, quién, cuándo y con qué versión, y si es del último cálculo. Lo anota Iusia cuando usás sus botones con un resultado ya guardado. Dice que el documento se generó, no que llegó.
  - **Abrir** muestra lo que se entregó ese día, aunque después hayas recalculado, y lo compara con lo que dice hoy el caso.
  - El botón con la cadena **copia el enlace** a esa entrega. Lo abre quien tenga cuenta en el estudio y pueda ver el caso: no sirve para mandárselo al cliente.
- **Quién puede verlo y cambiarlo:** aparece si en el estudio trabajan dos personas o más.
  - Un caso lo ve todo el estudio. Lo cambian quien lo lleva, el titular y las personas que ellos elijan.
  - Si lo llevás vos, o sos titular, elegís para cada persona **Lo ve** o **Lo ve y lo cambia**.
  - **Reservar** hace que solo lo vean las personas con acceso y el titular. A las demás no les aparece en ningún lado. El nombre y los datos del cliente los sigue viendo el estudio, y lo que alguien ya descargó no se puede retirar.
- **Solo lectura:** un caso que no podés cambiar se abre y se recorre igual, y podés descargar sus constancias. Lo que cambies se guarda con **Guardar una copia**, que pasa a ser un caso tuyo. Si te quitan el permiso mientras lo tenés abierto, lo que cargaste sigue en pantalla y se guarda de la misma forma.
- **«No encontramos ese caso»:** se borró o no tenés acceso. Pedíselo a quien lo lleva o al titular; **Volver a los casos** te lleva a los tuyos.
- **Constancias de cálculo:** la cuenta corriente del caso. Cada vez que guardás, el servidor vuelve a hacer cada cálculo y lo sella: queda qué se calculó, quién, cuándo y con qué datos, y un **código de verificación**. Las constancias no se borran ni se cambian. Una etapa sellada dice **Con constancia**. Cada una se descarga en **PDF** o **Excel**. Si pegaste un texto con signos que el PDF no puede escribir, como un emoji, en su lugar dice **[?]** y la primera hoja lo avisa: el texto completo está en el archivo adjunto al PDF.
- **Reproducir** una constancia vuelve a hacer el cálculo sellado con el motor y las tablas oficiales de hoy, sin crear otra constancia. Si da lo mismo, la pantalla dice **Da idéntico**; si no, **Hoy da distinto** y qué cambió: la versión del motor, las tablas oficiales (cuáles) y cada número del resultado.
- **Comparar** dos constancias del mismo cálculo explica por qué dan distinto. Elegís la constancia A y la B, y la pantalla muestra el total de cada una con la diferencia, qué dato de la solicitud cambió (por ejemplo, el fin de un tramo de la sentencia), si cambiaron las tablas o el motor, y el resultado paso por paso y mes por mes. Las diferencias las calcula el servidor: son B menos A.

---

## Carga del caso (`/caso`)

**Para qué:** cargar una sola vez todo lo que necesita el cálculo del haber inicial. Es la pantalla más larga, por eso va en cuatro pasos.

Arriba, **¿Es otra prestación?** lleva directo al retiro por invalidez o a la pensión, que tienen su propio formulario.

A la derecha, la **ficha en carga** resume lo cargado (prestación, criterio, período de alta, servicios y base remuneratoria) y los **montos publicados** del mes.

**Se guarda solo.** Con tu cuenta abierta, en cuanto cargás datos el caso se guarda como borrador y aparece en Casos guardados. Si importaste la Historia Laboral y elegiste usar el nombre, se llama así; si no, «Borrador del» y la fecha. Los resultados se guardan y se sellan cuando tocás **Guardar**.

**Caso nuevo** (arriba a la derecha) deja la carga vacía para empezar otro. Si el caso estaba guardado, queda en Casos guardados; podés tildar **Archivarlo también** para que no aparezca en la lista. Si no estaba guardado, se descarta.

### Paso 1 · Datos del caso

1. **Importar la Historia Laboral** (opcional): soltá el PDF de Mi ANSES o fotos de sus páginas. Se lee en tu navegador: el archivo no sale de tu equipo.
   - Iusia propone servicios y remuneraciones sacados de la evidencia de aportes, cada uno marcado como **listo**, **para revisar** (con su motivo) u **omitido**.
   - Revisá la lista, elegí qué incorporar y tocá **Agregar al caso**: los servicios y las remuneraciones entran directo, sin bajar ni subir ningún CSV. Nada entra solo si está para revisar.
   - **Compará con el original sin salir:** tocá **pág. 2** al lado de un dato y vas a ver esa página con el renglón resaltado. **Ver el original** recorre el documento entero. En el teléfono, **Volver a los datos** te devuelve a la lista. El archivo no se guarda: al cerrar la revisión deja de verse.
   - Una foto girada se endereza sola y Iusia te lo avisa. Si un archivo no se puede leer, tocá **Volver a intentar** o **Cargar los datos a mano**.
   - Iusia propone el **nombre del caso** (el apellido y nombre del documento) y la **fecha de cese** (el fin del último servicio con aportes). Destildá lo que no quieras usar. El DNI y el CUIL no se guardan.
   - Un plan de pagos (moratoria) aparece como un aviso, no como cientos de filas.
   - Después, la importación queda como una línea con lo que agregaste y **Importar otra**.
   - Si al calcular el motor dice que no hay remuneraciones en los 120 meses anteriores al cese, **Corregir la fecha de cese** te lleva al campo. Pasa cuando la fecha de cese es la de hoy y la persona dejó de trabajar antes.
2. **Datos del afiliado:** sexo a efectos del régimen y fecha de nacimiento.
3. **Prestación y fechas:** prestación (jubilación ordinaria, prestación por edad avanzada o jubilación especial de la Ley 27.675), fecha de cese, período de alta y criterio de actualización (**Coeficientes oficiales** o **ISBIC judicial**).
   - Con la **jubilación especial (Ley 27.675)** se piden también la **fecha de la solicitud** y la **fecha del diagnóstico**. Exige 50 años de edad y 10 desde el diagnóstico, contados a la solicitud, y 20 de servicios. El haber es el general.
   - Con un **régimen especial** (docente, investigador, magistrado o Servicio Exterior), elegilo en **Régimen de jubilación**: Iusia suma su suplemento, como en la jubilación ordinaria de ese régimen. Pide los requisitos del régimen salvo la edad, que es la de la Ley 27.675. Ninguna norma dice con qué requisitos corresponde el suplemento: es un criterio que todavía no validó un previsionalista, y el resultado lo avisa. Si no se cumplen, «Otras vías de acceso» muestra primero la jubilación ordinaria del mismo régimen.
   - No hace falta decir cuál es la enfermedad. La fecha del diagnóstico queda en la solicitud del caso: la llevan el archivo que descargás y el PDF sellado, como adjunto. Tenelo en cuenta antes de mandarlos a otra persona.
   - No se combina con un régimen especial. Los servicios diferenciales cuentan como cualquier otro con aportes.
4. **Régimen de jubilación:** general o especial (docente, docente universitario, investigador, Magistratura y Ministerio Público, Servicio Exterior). Un régimen especial pide sus datos propios:
   - la **base del haber del régimen**: la remuneración del cargo al cese (docente, universitario, investigador) o el promedio de las últimas 120 remuneraciones (magistratura y servicio exterior), con la remuneración del cargo al cese como límite opcional;
   - los **cargos del régimen**, uno por fila, con su nombre, desde y hasta (**Agregar cargo**). La ayuda dice la regla del régimen;
   - en el docente universitario, la **simultaneidad**: el mejor cargo, su remuneración actual, las horas semanales del cargo simultáneo y los períodos simultáneos;
   - los **requisitos propios**: años de servicios en el régimen, años frente a alumnos (docentes), años continuos, último cese y si los cinco años previos al cese fueron en el país (investigador). Los opcionales que dejes vacíos no viajan;
   - en el docente, los **años en escuelas muy desfavorables o de educación especial**, opcionales y sin bonificar: cuentan 4 por cada 3. Si los años docentes no alcanzan y son 10 o más, se **prorratean con los demás servicios** que cargues en el paso siguiente: el resultado muestra los años equivalentes y la edad exigida. El 82 % no cambia;
   - si el docente no tiene otros servicios, o el prorrateo no alcanza, **la edad compensa los años que faltan**: 1 por cada 2 sobre los 60 (varón) o 57 (mujer). No suple los 10 años frente a alumnos. Es un criterio que todavía no validó un previsionalista;
   - si el docente tiene **menos de 12 meses en el cargo del cese**, cargá los cargos con sus períodos, también el anterior. El haber sale con el cargo al cese, como dice la ley, y un aviso muestra qué base tomaría ANSES por su circular PREV-11-51;
   - en la magistratura, si no llega a **10 años continuos o 15 discontinuos** en el cargo, el suplemento va **a prorrata tempore** (Ley 24.018 art. 10 bis): en proporción a los años en el cargo sobre el total, y con la edad exigida promediada entre la del régimen y la del régimen general. Cargá los años continuos: con 10 o más en el cargo, sin ese dato Iusia no prorratea. El resultado muestra los años en cada régimen, la parte del tiempo y el suplemento con y sin la prorrata. Es un criterio que todavía no validó un previsionalista;
   - si **hay una sentencia firme que fija el haber** (título de ejecución), tildá la casilla y completá tribunal, autos (carátula y número de expediente), fecha de la sentencia, fecha en que quedó firme, alcance y dónde lo dispone (considerando o punto resolutivo). Iusia aplica solo lo que excluye la sentencia; el resto sigue la ley.

   Si cambiás de base o de régimen y volvés, lo cargado sigue ahí: solo viaja la modalidad elegida. Antes de calcular, Iusia marca lo que el motor rechazaría (importes en cero, cargos que se superponen o terminan después del cese, años parciales mayores que los totales).
5. **Hijos** (en «Solo si corresponde»): para el cómputo por hijos y las tareas de cuidado.
6. **Cobra otras jubilaciones o pensiones** (en «Solo si corresponde»): solo si cobra otra prestación. Cambia únicamente el bono previsional.

### Paso 2 · Servicios

- Lo más rápido es la **Historia Laboral**. Si no la tenés, tocá **Agregar servicio** y completá cada trabajo. Más abajo están la certificación de servicios, SICAM y la planilla.
- Un servicio nuevo empieza **con aportes**. Si lo destildás queda cargado, pero no suma años: la pantalla lo dice.
- Cada servicio tiene desde, hasta, tipo (relación de dependencia, autónomo, casas particulares), si tiene aportes y, si corresponde, un **régimen diferencial** (tareas penosas, construcción, rural, discapacidad, ceguera) o la marca **por moratoria**.
- **Régimen del servicio** también tiene los regímenes especiales: docente, docente universitario, investigador, Magistratura y Ministerio Público, y Servicio Exterior. Marcalo aunque todavía no sepas qué régimen conviene. En los docentes, indicá si fue **frente a alumnos**.
- Con servicios de **tareas penosas, discapacidad o ceguera**, elegí la **actividad del régimen** del catálogo oficial. La tarjeta de la actividad muestra la edad, los años, el método, la modalidad de los servicios y cada regla con su norma y su fuente. Si la actividad no está, **Otra actividad** te deja cargar la edad y los años de su norma. Si el catálogo no responde, queda «Otra actividad» y **Volver a consultar el catálogo**.
- Si la persona trabajó en **dos tareas penosas distintas**, por ejemplo como camionero y después en una mina, marcá **Los servicios son de actividades distintas** y elegí la de cada servicio. También podés mezclar regímenes, por ejemplo construcción y tareas penosas. La edad y los años se prorratean entre todas. Discapacidad y ceguera no se combinan con otra.
- **Aeronavegantes:** cargá las horas de vuelo que certifica la ANAC, en la función que correspondió. Suman años para llegar a los requisitos, no para el haber.
- **Antártida e Islas del Atlántico Sur:** el tiempo vale doble para los requisitos. No hay que cargar nada más.
- **Construcción** y **rural** muestran las reglas de su única actividad, sin elegir.
- En construcción y discapacidad aparece la **fecha de la solicitud** (opcional), porque la ventana de servicios puede terminar en el cese o en la solicitud.
- Los servicios simultáneos se cargan tal cual: el motor cuenta cada día una sola vez.
- **Servicios diferenciales en otras prestaciones.** Marcalos igual:
  - en la **edad avanzada**, la **Ley 27.675** y los regímenes de **universitarios, investigadores, magistrados y Servicio Exterior**, cuentan como cualquier otro servicio con aportes;
  - en el **docente**, si los años docentes no alcanzan, se prorratean con ellos: cada régimen entra con su edad y sus años. En «Años de servicios en el régimen» poné solo los docentes, sin los diferenciales.
- **Qué cubren los servicios** muestra, antes de calcular, los meses con aportes, los huecos, los meses con más de un trabajo y los importes que faltan. Un hueco puede ser un trabajo sin cargar: revisalo, o mirá en Moratoria si se puede regularizar. Cuenta meses cargados; si alcanzan para jubilarse lo dice el cálculo.
- **Importar servicios desde CSV** suma filas desde un archivo con columnas `desde`, `hasta`, `tipo` y `con_aportes` (sí o no); `regimen_diferencial` y `moratoria` son opcionales.

#### Aportes en otra caja

Si una parte de los servicios fue en una caja que no es ANSES, elegí la **caja** en cada servicio.

- **Provincial o municipal.** Otorga una sola caja: la que tiene más tiempo con aportes. Si es ANSES, computa todos los años, así que cargá también las remuneraciones de la otra caja. Si es la provincia, el haber de Iusia es solo una referencia. Si la provincia le transfirió su caja a la Nación, elegí ANSES.
- **De una profesión,** como abogados o médicos. Cada caja paga su parte. Iusia calcula la de ANSES y dice qué porcentaje es. Si los años de ANSES alcanzan solos, ANSES paga el haber completo y esos servicios no se cuentan.

El resultado lo explica en **Servicios en más de una caja**.

En el **retiro por invalidez** y la **pensión de un afiliado en actividad**, abrí **Aportes en otra caja** y cargá los meses con aportes en ANSES y en cada caja. En la **pensión de un jubilado** que cobraba en proporción con la caja de una profesión, cargá en **Parte que pagaba ANSES** el porcentaje de su resolución.

### Paso 3 · Remuneraciones

Elegí el **origen de los importes**:

- **Remuneraciones mensuales:** las 120 últimas, mes a mes, con su SAC aparte si el documento lo informa. Se pueden importar por CSV. El libro muestra 12 filas y el resto a pedido. Las anteriores a 1992 van como están en el recibo, y cada fila dice su moneda: se completa sola con el mes, salvo en junio de 1985, que tuvo dos. Si las pegás desde una planilla sin esa columna, la carga pregunta si están en la moneda de su época o ya en pesos.
- **Simular con promedio ya actualizado:** el importe del promedio, sin cargar los meses. El resultado avisa que es una simulación.
  - Si la persona trabajó en dependencia y como autónomo, aparece un segundo importe, el **promedio de autónomo**. Cada promedio se usa para el tiempo de su clase, igual que con los meses cargados. Si lo dejás vacío, el primero vale para todos los años.
  - Si en algún mes trabajó de las dos formas a la vez, los dos promedios tienen que venir sin lo que la suma pasa de la base imponible máxima. Con los meses cargados, Iusia lo descuenta solo.

### Paso 4 · Revisión

Muestra todo lo cargado antes de calcular. Desde ahí podés tocar **Descargar solicitud**, para guardarla y abrirla después desde Inicio, y **Calcular haber inicial**.

**Si algo falla:** el resumen de errores te lleva al campo. Si el motor rechaza la solicitud, el formulario queda como estaba y muestra el motivo.

---

## Derecho a jubilarse (`/derecho`)

Para la primera consulta: responde si puede jubilarse y cuánto cobraría, antes de cargar el caso completo.

1. **La persona:** la **fecha** en que querés evaluarlo, el sexo y la fecha de nacimiento. Tocá **Continuar**.
2. **Sus trabajos:** con la Historia Laboral, desde una planilla o a mano. También podés seguir sin ninguno: dice cuántos años faltan.
3. Tocá **Evaluar derecho**. Si el caso ya tiene los trabajos, el botón está desde el primer paso.

El resultado dice si cumple, qué le falta y qué otras vías tiene.

**Haber estimado.** Si cumple una vía, debajo aparece cuánto cobraría el primer mes y cuánto le quedaría en mano.

- Si importaste la Historia Laboral o cargaste remuneraciones, sale solo.
- Si no, escribí el **promedio actualizado** ahí mismo. Podés probar con otros: el último queda en el caso. Con trabajo en dependencia y como autónomo, podés escribir uno de cada clase.
- **Qué tener en cuenta** junta las advertencias del cálculo.
- Es el mismo importe que da el paso siguiente, **Calcular primer haber con estos datos**, que además trae cada cuenta con su norma.
- Si no cumple ninguna vía, no hay importe. La PUAM tiene un valor fijo, que se muestra en su tarjeta.
- Con un régimen especial cargado en el caso no estima: esta consulta evalúa el general.

**Queda en el caso.** La consulta se guarda con él y vuelve como estaba, aunque hayas seguido por otra vía. Para otra persona, tocá **Caso nuevo**: así no pisás los datos del caso abierto.

Es orientativo: ANSES verifica los servicios y resuelve.

## En qué régimen encuadra (`/encuadre`)

Sirve cuando no sabés qué régimen conviene, o cuando la persona trabajó en más de uno.

1. En la carga, marcá el **régimen del servicio** en cada servicio y dejá **Régimen general** en los datos del caso.
2. Llegá hasta la **revisión** y tocá **Compará todas las vías con estos mismos datos**. También está en el menú.
3. Si hay servicios docentes, judiciales u otros especiales, Iusia pide la **remuneración del cargo** o el **promedio**. Es opcional: sin ese importe evalúa los requisitos, pero no el haber.
4. Tocá **Comparar regímenes**.

Si hubo servicios a la vez en la universidad y en otro régimen especial, y se cumplen los dos, debajo de las tarjetas aparece un **reclamo posible**: la suma de los dos haberes, con la deducción, lo que tiene a favor y lo que tiene en contra. No es el haber de ninguna vía. Hay fallos de cámara que lo reconocieron a investigadores, y la Ley 26.508 lo niega.

Cada tarjeta es una vía: el régimen general (con los límites de los servicios diferenciales, si hay), cada régimen especial, la Ley 27.675 si cargaste un diagnóstico, la edad avanzada y la PUAM.

- **La que más paga** es la de mayor haber entre las que se cumplen. Es un dato, no una recomendación: ninguna norma que leímos obliga a ANSES a otorgarla, y las notas dicen con qué es incompatible cada una.
- **Falta un dato** no quiere decir que no cumpla: cargalo y volvé a comparar.
- **Los años de cada régimen** salen de los servicios marcados, enteros y hacia abajo. La tarjeta dice cuántos contó.
- **Ver el cálculo completo** abre el haber de esa vía con toda su trazabilidad y deja la carga en ese régimen.

## Haber inicial (`/haber-inicial`)

**Para qué:** el resultado del cálculo y la prueba de cada número. Se lee en tres capas: veredicto (3 segundos), análisis (30 segundos) y auditoría (5 minutos).

### El veredicto

En el bloque noche: el **haber inicial bruto** como cifra principal, el sello con la versión de datos, el período de alta, los años computados y el cobro del mes de alta con suplemento y bono. A la derecha, si se aplicó un tope (mínimo o máximo), un chip lo dice.

Con un cálculo nuevo, **el mazo golpea** a la derecha del veredicto y con el golpe aparece la cifra: es la sentencia del motor. Suena una vez, breve; se apaga en Cuenta › Preferencias. Lo mismo pasa en el retiro, la pensión y la liquidación.

**Siguiente paso:** **Proyectar con movilidad** lleva el haber y el período a Movilidad, sin tipear.

Debajo, **Componentes y topes:** PBU, PC y PAP con sus años y su importe, el haber sin topes y los topes de referencia.

### Las anclas

Una fila para saltar a cada parte: Veredicto, Cobro del mes, Requisitos y avisos (con su cantidad) y Trazabilidad (con la cantidad de pasos).

### El detalle, por partes

Debajo de la conclusión hay una **ficha** para cada tema: los requisitos, el cobro del mes, los reclamos, la fecha de cese, los topes, la trazabilidad y las remuneraciones. Cada una ya muestra algo: cuánto queda en la mano, qué requisitos se cumplen, dónde cae el haber entre el mínimo y el máximo.

- **Tocá una** y ocupa el lugar. Las demás quedan arriba, en una tira, para pasar de una a otra. **Fichas** vuelve al comienzo.
- **Ver todo junto** las pone una debajo de la otra. Iusia recuerda cómo preferís leer.
- Al imprimir y en el expediente van todas completas.

Los resultados de las demás pantallas (retiro, pensión, moratoria, regímenes, movilidad, escenarios, liquidación y comparación con ANSES) se leen igual.

### Cobro del mes de alta

El haber, el **suplemento del 82 % del SMVM** (si aplica) y el **bono previsional**, y el **total del mes** que informa el motor. Cada fila tiene **Cómo se calcula**, que lo explica al lado: la vía de acceso, los meses con aportes efectivos, la fórmula y la norma. El bono no integra el haber: no entra en la movilidad, el aguinaldo ni la liquidación.

### Régimen especial o diferencial

- **Régimen especial:** el porcentaje, la base, el haber general otorgado, el suplemento, el límite del cargo y, si corresponde, la **deducción del art. 9 ap. 2** con su escala. Con simultaneidad universitaria, los años, el porcentaje y el adicional. Si cargaste un título de ejecución, un aviso dice su alcance.
  - **Si no cumple su régimen, pero sí el general,** el veredicto lo dice con ese haber. Tocá **Calcular por el régimen general** para rehacer el caso por esa vía: usa los mismos datos, y los del régimen especial no se borran. El importe del régimen que no se cumple es solo de referencia.
- **Régimen diferencial:** la actividad, el método, los años equivalentes, la edad exigida, los años compensados (rural) y los meses dentro de la ventana («108 de 180»). Con más de una actividad, o con horas de vuelo o tiempo doble, una tabla muestra los meses trabajados, los bonificados y los años equivalentes de cada una. Si no se cumplen los requisitos propios y se aplican los del régimen general, un aviso lo dice y la sección se llama «Requisitos del régimen general (art. 19)».

### Requisitos y advertencias

Cada requisito (edad, servicios con aportes y los propios del régimen) dice qué se exige y si **cumple** o **no cumple**. Si no se cumplen los servicios, el resultado ofrece **Ver qué meses se pueden regularizar con moratoria**. Las advertencias (simulación, criterio ANSES anterior a 2009, topes pendientes) van en un recuadro ámbar.

### Reclamos posibles

Aparece cuando un tope le bajó el haber y hay fallos que lo cuestionaron. Cada tarjeta muestra el haber sin ese tope, la diferencia por mes, la quita y el fallo. No es lo que paga ANSES: sirve para evaluar un reclamo.

Si el fallo no es de la Corte Suprema, la tarjeta dice **Fallos de cámara**. Si otro tribunal lo admite con alguna condición, la agrega como **Con condiciones** y dice si el caso la cumple. Es lo que pasa con **Sin el tope a la remuneración actualizada**: ANSES no deja que una remuneración, ya actualizada, pase la base imponible máxima del cese.

**Sin el tope a la suma de trabajos simultáneos** aparece cuando en un mismo mes hubo dos empleos, o un empleo y aportes como autónomo, y ANSES limita la suma. La Corte Suprema lo rechazó para quien aportó por cada trabajo. Antes de usarlo, juntá los aportes de cada uno.

**En el retiro por invalidez y la pensión** también aparecen los reclamos posibles, si cargaste las remuneraciones mes a mes. En la pensión, el importe es el del grupo, antes de repartirlo. Cargá cada trabajo de un mismo mes en su propia fila: si los sumás, Iusia no puede separarlos.

### Trazabilidad del cálculo

Los pasos normativos, numerados, con su nombre y su valor. **Tocá uno** y al lado se lee su fórmula, la norma, el enlace a la fuente oficial y los valores que usó. **Ver todas las cuentas** los muestra todos juntos. Al imprimir, salen todos.

### Comparar criterios

Si cargaste remuneraciones mes a mes en relación de dependencia, podés comparar **oficial** (coeficientes de ANSES) y **judicial** (ISBIC) sobre la misma historia: las dos cifras lado a lado y el paso a paso con la marca «Cambia» donde difieren.

### Exportar

- **Imprimir / Guardar PDF:** este resultado, en A4.
- **Descargar Excel:** la planilla de este resultado (los montos muy largos van como texto para no perder precisión).
- **Entregar el expediente:** abre el panel de entrega (ver más abajo).

---

## Comparar con ANSES (`/conciliacion`)

**Para qué:** saber si la cuenta de ANSES está bien y, si no, dónde se aparta. Compara el detalle del beneficio (PRPA) con el caso.

1. Cargá el caso con las remuneraciones y llegá hasta la revisión. Con el promedio cargado a mano también se puede, pero no mes por mes.
2. En el resultado del haber tocá **Comparar con lo que otorgó ANSES**. También está en el menú.
3. Completá lo que diga el documento. Tenés tres maneras:
   - **Leer el detalle del beneficio:** elegí el PDF o una foto. A la izquierda ves el original y a la derecha lo que se leyó. Decí qué es cada columna y tocá **Usar estos datos**.
   - **Los meses, desde una planilla:** pegá las filas de Excel o Google Sheets.
   - **A mano.** No hace falta cargar todo.
4. Tocá **Comparar con ANSES**.

**Cómo leer el resultado**

- **La diferencia** es lo que calcula Iusia menos lo que dice el documento.
- **De dónde sale la diferencia** reparte ese importe por causa: un mes que falta, el SAC sin restar, un tope, otro índice, un año de menos. Suman la diferencia.
- **Sin explicar** es lo que el haber del documento no saca de sus propios datos. Si es grande, revisá la carga o buscá qué falta.
- **Dato por dato** muestra también lo que el documento no informa: eso no se comparó.
- **Mes por mes** empieza por los que difieren. Podés filtrar por faltantes, repetidos, SAC, topes, importes o índice.
- **Los datos del documento, entre sí** avisa si algo no cierra. Suele ser un dígito mal leído o una página que falta.

**Cómo queda esta base** la decidís vos: conciliada, diferencia pendiente o excepción justificada. Si aceptás una diferencia, escribí el motivo. Si después cambiás un dato del caso o del documento, la comparación queda **desactualizada** y hay que repetirla.

El archivo no sale de tu navegador. Con el caso se guardan los valores y la página de la que salieron.

## Retiro por invalidez (`/retiro-invalidez`)

**Para qué:** calcular el retiro según el art. 97 de la Ley 24.241.

1. **Afiliado y fecha de invalidez:** período de alta, fecha de invalidez, sexo, fecha de nacimiento, **incapacidad dictaminada** (%) y **régimen del cargo**: general, docente, docente universitario, investigador, magistratura o Servicio Exterior.
2. **Ingreso base:** la **condición del aportante** (regular o irregular con derecho), tal como surge del caso. Iusia no la deduce de los servicios. En la Ley 27.675 la regla es otra, y la ayuda del campo la explica.
3. **Origen de los importes:** las remuneraciones de los 60 meses anteriores a la invalidez (a mano o por CSV) o **simular con un ingreso base informado**.
4. **Cobra otras jubilaciones o pensiones** (en «Solo si corresponde»), solo para el bono.
5. **Calcular retiro.**

El resultado muestra el ingreso base, los meses computados, el porcentaje aplicado, el haber con sus topes, el cobro del mes y la trazabilidad. **Proyectar con movilidad** lleva el haber a Movilidad.

**Con un régimen especial**, el segundo paso empieza con los datos del régimen:

- **¿Se incapacitó en funciones?** Es lo que da derecho al haber del régimen (82 % u 85 % del cargo), aunque no llegue a la edad ni a los años. Con «No», el cálculo es el general.
- **Base del haber del régimen:** la remuneración del cargo al cese (o el promedio, en magistrados y Servicio Exterior) o los **cargos con sus períodos**.
- **Último día en que cobró el sueldo** (opcional, con los cargos): si siguió cobrando después de la invalidez, por ejemplo con una licencia paga.
- **Título de ejecución**, si una sentencia firme excluye la deducción o el haber máximo.

El resultado suma el bloque **Régimen especial**, con el haber general, el del régimen y el suplemento que los iguala. La cuenta sigue una circular de ANSES leída en una copia del gremio docente, y usa criterios que todavía no revisó un previsionalista: el resultado dice cuáles. Comprobalo antes de presentarlo.

## Pensión por fallecimiento (`/pension`)

**Para qué:** calcular la pensión y repartirla entre los beneficiarios.

1. **Causante y fechas:** situación del causante (**jubilado**, con su haber al fallecimiento, o **en actividad**, con su ingreso base), fecha de fallecimiento y período de alta.
2. **Beneficiarios** (hasta 20): vínculo (cónyuge, conviviente, hijo), fecha de nacimiento, años de convivencia o incapacidad cuando corresponde, y otras prestaciones del beneficiario.
3. **Calcular pensión.**

El resultado muestra la **pensión del grupo**, si hubo **prorrata** (cuando la suma de partes legales supera el 100 %), y por beneficiario: si tiene derecho y por qué, su parte legal, la parte aplicada y el importe. **Ver la parte de cada uno** despliega el detalle. El cobro del mes suma suplemento y bono por beneficiario.

**Con un régimen especial**, elegí el **régimen del causante**:

- **En actividad:** si falleció en funciones y la base del haber, igual que en el retiro.
- **Jubilado:** el **suplemento del régimen** que cobraba. En docentes, universitarios e investigadores es obligatorio, porque en el recibo va aparte del haber. En magistrados y Servicio Exterior, cargalo solo si el recibo lo separa.

El bloque **Régimen especial** es de todo el grupo. Iusia todavía no proyecta la movilidad de estas pensiones, y el resultado lo avisa.

---

## Moratoria (`/moratoria`)

**Para qué:** cuando faltan años de servicio, ver qué meses se pueden regularizar y con qué ley.

Toma de la carga del caso la fecha de nacimiento, el sexo y los servicios. Pedí:

1. **Fecha de la solicitud** (define qué regímenes están vigentes).
2. **Cuotas de la Unidad de Pago** (1 a 120).

Muestra:

- **Meses que se pueden regularizar:** una barra con lo que ya tiene y lo que cubriría el plan.
- **Regímenes:** una tarjeta por cada uno (**Ley 24.476**, **Unidad de Pago de Deuda Previsional** de la Ley 27.705 y **UCAP**), con si está disponible y por qué, los meses, el valor de cada mes, la deuda, las cuotas, lo que Iusia no puede comprobar y el enlace al texto oficial.
- **Sumar los meses del plan al caso:** agrega los meses propuestos como servicios por moratoria y vuelve a la carga para recalcular el haber.

---

## Movilidad (`/movilidad`)

**Para qué:** llevar un haber mes a mes desde 1995 hasta hoy, con la ley vigente en cada período o con los tramos que fija una sentencia.

1. **Haber de partida**, **período base** (el mes al que pertenece ese haber) y **período final**. Si venís del haber inicial, ya viene cargado.
2. **Acredita 30 años o más de aportes efectivos:** si la tildás, cada mes informa el suplemento hasta el 82 % del SMVM.
3. **Tramos de sentencia** (opcional): agregá cada período con la fórmula que ordena el fallo (por ejemplo Ley 27.426, Badaro o el DNU 274/2024). Un tramo fuera de la vigencia de su fórmula se marca antes de calcular.
4. **Calcular movilidad.**

El resultado compara el **criterio legal** con el **escenario de la sentencia**: un gráfico (la línea judicial va punteada), el haber final de cada uno, y el **detalle mensual** con la movilidad, la fórmula, la norma, el bono y el suplemento de cada mes. Los filtros cambian la vista sin recalcular. **Liquidar la sentencia** lleva el haber y los tramos a la liquidación.

**Si el haber es de un régimen especial** (docentes, docentes universitarios, investigadores, magistrados o Servicio Exterior), abrí **Movilidad de un régimen especial** y elegí el régimen: el haber sigue la remuneración del cargo, no la movilidad general. Hacen falta el **haber general** del período base y la **remuneración del cargo** en cada mes en que cambió, a mano o pegada desde una planilla. No hay una tabla oficial por cargo: sale de la grilla salarial, de los recibos de alguien en actividad o de un informe del empleador. El resultado compara las dos movilidades y muestra **cómo sale el haber de cada mes**. No se combina con tramos de sentencia.

---

## Comparar escenarios (`/comparativo`)

**Para qué:** decidir si conviene reclamar y con qué criterio. Usa el caso ya cargado y muestra, para cada escenario, el haber, la diferencia por mes con lo que paga ANSES y el retroactivo con intereses.

1. **Fechas** (opcionales): la del reclamo y la de liquidación. Vacías, es lo que se reclamaría hoy.
2. **Lo que pagó ANSES:** estimado con el cálculo legal, o los haberes que cargaste en Liquidación.
3. **Comparar escenarios.** Iusia propone los que aplican al caso; **Duplicar o editar estos escenarios** deja armar los tuyos.

**El bono en las dos partes.** El bono baja cuando el haber sube. Para quien cobra cerca del haber mínimo, una parte del aumento, o todo, puede no notarse en lo que cobra. Esta sección muestra:

- el bono de los meses que se reclaman, con lo que pagó ANSES y con el haber de cada escenario;
- lo que se cobra en el último mes en cada caso, con el haber, el suplemento y el bono, y cuánto cambia;
- dentro del detalle de cada escenario, **El bono, mes por mes**, con el decreto de cada uno.

El bono **no entra** en la diferencia por mes ni en el retroactivo, porque cada decreto dice que no se computa para ningún otro concepto. Si la sentencia manda descontar los bonos ya cobrados, eso se carga en Liquidación. El bono que se muestra es el que corresponde por decreto: el que pagó ANSES está en el recibo. No se compara si el caso informa otras prestaciones o si el haber va en proporción con otra caja, y el resultado lo dice.

---

## Liquidación de sentencias (`/liquidacion`)

**Para qué:** calcular lo que ANSES debe pagar por una sentencia de reajuste: diferencias mensuales, aguinaldo, intereses y prescripción.

1. **Datos de la sentencia:** período de alta, **haber inicial judicial**, fecha del reclamo administrativo (fija la prescripción bienal) y **fecha de liquidación** (último día de intereses). Tildá si se incluye el aguinaldo y si el fallo declaró inconstitucional el tope del haber máximo.
2. **Haberes percibidos:** lo que cobró cada mes, sin suplemento ni bonos. A mano o **importados desde CSV**. Si además cobró el suplemento del art. 125 bis o subsidios y bonos, tildalo y aparecen las columnas.
   - **Desde el recibo:** tocá **Elegir el recibo** y soltá el PDF o la foto de un mes. También llegás desde Inicio, con **Tengo un recibo**.
   - Compará cada concepto con el original y tocá **Clasificar los conceptos**. Iusia arma el haber cobrado (PBU, PC, PAP y complemento, menos la quita por el máximo) y pone aparte el suplemento, el bono, el aguinaldo y los descuentos.
   - Si no reconoce un concepto, te pide que elijas adónde va. Si los importes no dan el neto del recibo, te avisa.
   - **Sumar a los haberes percibidos** agrega el mes. Si ya estaba, lo reemplaza y te lo dice antes.
   - El archivo, el nombre y el CUIL no salen de tu navegador. A Iusia le llegan solo los conceptos, el mes y el neto.
   - **Completar con lo que pagó ANSES** arma los meses que faltan, sin cargarlos uno por uno. Con un solo recibo va para atrás hasta el alta y para adelante hasta la liquidación, con la movilidad legal y el haber mínimo de cada mes. Sin recibos, parte del haber del alta.
   - Esos meses quedan marcados como estimación: suponen que no hubo otro cambio. Con más de un recibo, Iusia controla que coincidan. Si no, te dice cuánto difieren y deja sin cargar los meses del medio, porque pudo haber un reajuste. Con otro recibo de esas fechas se encuentra desde cuándo.
   - Si el recibo está en el haber mínimo, algunos meses pueden quedar sin cargar: te dice por qué y entre qué importes está.
3. **Tramos de sentencia** (opcional), igual que en Movilidad.
4. **Pagos ya reconocidos** (opcional): lo que ANSES ya pagó a cuenta de la diferencia de un mes.
5. **Calcular liquidación.**

El resultado muestra el **total de la liquidación**, el **capital retroactivo**, los **intereses acumulados** (tasa pasiva del BCRA), el corte de prescripción y si se aplicó el tope. La tabla mes a mes trae percibido, reajustado, diferencia, coeficiente de interés, intereses y condición (vigente, prescripto, tope aplicado). Si la quita por tope llega al 15 %, una advertencia cita *Rapisarda*. **Ver ese mes en Movilidad** marca el período en la otra pantalla.

**En un régimen especial**, el primer paso pide los mismos datos que Movilidad; lo que ya cargaste ahí o en el comparativo no se tipea de nuevo. En un docente cargá lo que dicen los recibos: ANSES mueve su haber con el RIPDOC, un índice del sector, y lo cobrado no se puede estimar con la movilidad general.

---

## Índices oficiales (`/indices`)

**Para qué:** ver las series con que calcula Iusia y de dónde salen, para explicar un coeficiente o una movilidad.

- Elegí la serie: **IPC**, **RIPTE**, **Tasa pasiva** (BCRA), **ISBIC**, **Salarios** (INDEC), **Salarios 2001-2015** o **Remuneraciones**. Cada una dice para qué se usa.
- El índice de salarios del INDEC son dos series, porque el organismo no publicó un empalme entre octubre de 2015 y octubre de 2016. La anterior es la de *Badaro*. Debajo del título, una nota dice dónde se corta y qué años pide tomar con reservas.
- Elegí el **período**: los últimos 12 meses, 24, cinco años o toda la serie.
- Arriba, el último dato, la variación del mes, la cobertura, la unidad y la **fuente oficial**, con su enlace.
- Abajo, un gráfico y la tabla **mes por mes**, con el valor y la variación mensual tal como los publica la fuente.

---

## Entrega del expediente

Desde cualquier resultado, **Entregar el expediente** abre el panel:

1. **Formato:** PDF (para imprimir o guardar) o planilla Excel.
2. **Alcance:** este resultado, el resumen para el cliente o el expediente técnico. El resumen es solo PDF.
3. La **vista previa de la portada** muestra el caso, la fecha y la versión de datos.
4. **Ver el resumen** o **Ver el expediente para imprimir** abre `/entrega`. Ahí se puede cambiar de documento o elegir **Los dos**. **Descargar la planilla** arma un libro con las hojas de cada resultado y los parámetros.

**El resumen para el cliente** es una hoja A4 para leer sin saber de cálculo previsional: el importe principal, lo que cobró y lo que da el cálculo, qué se tuvo en cuenta, los escenarios comparados y las advertencias. En **Recomendación del estudio** podés escribir qué conviene hacer: sale en la hoja, separada de lo que calcula Iusia, y se guarda con el caso.

**El expediente técnico** lleva portada, índice y cada resultado con sus parámetros y su trazabilidad abierta (la liquidación, apaisada). También las remuneraciones del promedio mes por mes.

Los dos llevan la misma **versión del cálculo**, por ejemplo `KQYS-QAS1`, al pie de cada hoja. Si recalculás algo, cambia: sirve para saber si dos papeles son del mismo cálculo.

Si el caso está guardado, lo que imprimís o descargás queda en la portada, en **Entregas**. Desde ahí se vuelve a abrir como salió.

Si el caso está guardado, cada resultado lleva el **código de su constancia**, un **QR** y la dirección para verificarla: quien recibe el papel escanea el QR con el teléfono y llega a la verificación. Si recalculaste algo después de guardar, ese resultado sale sin código hasta que vuelvas a guardar: la pantalla te lo avisa.

## Verificar una constancia (`/verificacion`)

**Para qué:** que quien recibe un expediente (un juzgado, un perito, la contraparte) compruebe que el cálculo es de Iusia y que nadie lo cambió. **No hace falta cuenta.**

- Escribí el código tal como figura en el expediente: no importan las mayúsculas ni los espacios.
- La respuesta dice si **la constancia es auténtica**, qué cálculo es, cuándo se hizo, con qué datos oficiales y con qué versión del motor. La firma se comprueba en el servidor y, si el navegador puede, también en tu equipo con la clave pública.
- **Detalles técnicos** muestra las huellas y la firma, para quien quiera comprobarlas por su cuenta.
- Nunca muestra datos de la persona ni importes.

---

## Cuenta (`/cuenta`)

Arriba, tu portada: tus iniciales, tu nombre, tu correo, el estudio y tu rol, la suscripción con su vencimiento y **Salir**. A la izquierda (arriba, en el celular), tres secciones: **Perfil**, **Estudio** y **Preferencias**. También se llega a cada una desde el menú de la cuenta.

- **Perfil:** cambiar tu nombre y tu contraseña (cierra tus otras sesiones), ver cuándo vence la sesión y **dar de baja la cuenta**, que pide la contraseña y una confirmación y no se puede deshacer. Si sos titular, antes podés descargar una copia de todo.
- **Estudio:** la **suscripción** (estado, fecha y, en el período de prueba, los días que quedan); el nombre del estudio y sus integrantes; **invitar** por correo (la invitación dura 7 días), cancelar invitaciones y quitar integrantes (sus casos pasan al titular).
  - **Descargar todo lo del estudio**, solo para el titular. Pide tu contraseña y baja un ZIP. Adentro hay una planilla con los casos y los clientes, y un archivo por caso con lo que cargaste, los resultados, las constancias, las tareas y las entregas. Trae también los casos reservados y los de la papelera. Tiene datos personales de tus clientes: guardalo en un lugar seguro.
- **Preferencias:** el **tema** (claro, oscuro o como el equipo, con una muestra de cada uno), los **sonidos de la sala** (el mazo con cada resultado, el sello cuando algo se guarda, el llamado al orden cuando hay algo para corregir), con un botón **Probar** para escucharlos, y el **modo privado**, que desenfoca los nombres de los otros casos para compartir pantalla con un cliente.

---

**Tu retrato.** En la pestaña Perfil, la sección **Retrato** te deja elegir tu foto: uno de seis retratos grabados (bustos sin rasgos, como los de los billetes) o tus iniciales. Se ve arriba, junto a tu nombre, en el menú de la cuenta y en la lista del estudio. La elección se recuerda en este equipo.

## Preguntas frecuentes

**¿Por qué el resultado dice «Datos de 12/2026»?** Es la versión de las tablas oficiales con que se calculó. Si cambia, el caso queda desactualizado y Iusia te lo avisa.

**¿Puedo trabajar sin conexión?** No: cada cálculo lo hace el servidor. Si se corta la conexión, lo cargado no se pierde y podés reintentar.

**¿Qué prueba una constancia?** Que el servidor de Iusia hizo ese cálculo, en esa fecha, con esa versión del motor y de las tablas oficiales, y que nada cambió desde entonces: cambiar una sola constancia rompe las huellas de todas las que siguen en el estudio.

**¿Por qué una constancia vieja da distinto si la reproduzco?** Porque desde que se selló cambió el motor de cálculo o se actualizaron las tablas oficiales. La constancia sigue valiendo por lo que selló; **Reproducir** te muestra qué tabla cambió y cuánto mueve cada número. Con el mismo motor y las mismas tablas, tiene que dar idéntico.

**¿Dónde quedan mis datos?** Los casos guardados se cifran en el servidor del estudio. En el navegador no queda nada del caso: solo preferencias del equipo, como el tema.

**¿Puedo llevarme mis casos?** Sí. El titular descarga todo lo del estudio desde Cuenta › Estudio, también con la suscripción vencida. Los PDF y Excel sellados se bajan de a uno, desde cada caso.

**¿Qué hago si un período no tiene datos oficiales?** La pantalla lo dice con un aviso ámbar. Para fechas muy antiguas o muy recientes, el modo simulación (promedio o ingreso base informado) suele resolverlo.
