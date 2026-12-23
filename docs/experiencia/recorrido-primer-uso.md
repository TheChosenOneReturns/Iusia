# Recorrido de primer uso: qué confundía, qué cambió y qué sigue

Tarea T-247, diciembre de 2026. Se recorrió Iusia entera como lo haría alguien que entra por primera vez: 20 pantallas, en computadora y en teléfono, vacías y con un caso cargado.

## Lo que confundía y ya se corrigió

| Qué pasaba | Qué hace ahora |
| --- | --- |
| Un trabajo cargado a mano empezaba **sin aportes**. 36 años daban «0 años, no cumple», sin ningún aviso | Empieza con aportes. Si se destilda, dice «Sin aportes, no suma años» |
| Inicio mostraba un haber en grande aunque no se cumplieran los requisitos | Lo dice al lado del importe: es una referencia |
| La misma herramienta estaba hasta tres veces en Inicio | Cada una está una sola vez, por la pregunta que responde |
| El caso de ejemplo existía, pero ninguna pantalla lo ofrecía | Es la base de la guía |
| En Liquidación y en Retiro, el nombre del paso pisaba el número | Los pasos se ven igual que en la carga |
| La barra del caso tapaba «Calcular haber inicial» | La barra va a la izquierda y el botón principal, siempre a la derecha |
| En el teléfono, el nombre del caso tapaba el buscador | El buscador y la guía entran siempre |
| Dos cuentas en la misma pantalla: «1 de 4» y «1 de 6» | La barra del caso dice la etapa, sin contar |
| El menú decía una cosa y el título otra («Movilidad» y «Simulador de movilidad previsional») | El título es el nombre del menú |
| La carga pedía el criterio técnico antes que la persona | Primero la persona, después las fechas y al final el criterio |
| Para agregar un trabajo había que pasar por certificados, SICAM y planilla | «Agregar servicio» va primero |
| Movilidad vacía mostraba un aviso ámbar «Por revisar» | Sin datos no hay aviso |
| Un recuadro entero para decir que no había ajustes activos | Un renglón, solo si se lo quiere abrir |
| Textos con «la API», «el motor», «JSON» y «AAAA-MM» | Dicen qué hacer, con las palabras de quien los lee |
| Un mes vacío mostraba «---------- de ----» | Dice «mes y año» |
| La guía explicaba con carteles sobre un caso ya cargado | Una pluma escribe el caso en la pantalla de verdad, y se puede reproducir sola |
| Nada explicaba la papelera, quién ve un caso ni las constancias | Cada pantalla tiene su guía, con un dibujo de lo que no conviene probar con un caso real |
| En el teléfono, el menú de la cuenta salía angosto y con el texto cortado | Usa todo el ancho |
| Una herramienta vacía no decía para qué servía | Se la puede ver funcionando con datos de ejemplo, hasta el resultado |
| Haber inicial terminaba con un hueco en blanco | Termina donde termina el contenido |
| Derecho a jubilarse pedía todo junto, con el botón muy abajo | Dos pasos: la persona y sus trabajos |

## Cómo quedó, medido

- Ninguna de las 20 pantallas se desborda a 390 ni a 1440 px, y ninguna da errores en la consola.
- El recorrido completo de la guía se hace solo en computadora y en teléfono, con la demostración y con el cálculo real.
- El paquete principal bajó de 496 a 491 kB, con la guía incluida: viaja aparte, solo si se abre.

## Lo que sigue

Ordenado por lo que más le cambia el día a quien usa Iusia.

1. **Mirar a tres personas usándolo.** Un abogado con experiencia, uno que recién empieza y alguien que cargue casos por el estudio. Tres tareas: cargar una Historia Laboral y calcular, liquidar una sentencia y entregar el resumen al cliente. Sin ayudar, y anotando dónde se frenan. Ningún recorrido propio lo reemplaza.
2. **Derecho a jubilarse en dos pasos: hecho.** Primero la persona, después sus trabajos. En el teléfono, el botón pasó de más de tres pantallas a menos de dos. Si el caso ya tiene los trabajos, se evalúa desde el primer paso.
3. **Traer los datos sin preguntar.** Movilidad y Liquidación ofrecen «Usar esta base y período» aunque el formulario esté vacío. Se podrían completar solos y decir de dónde vienen, con un botón para vaciarlos. Cambia una decisión de E1-05.
4. **Un solo botón para guardar.** En el haber inicial, «Guardar resultado» y «Guardar caso» hacen lo mismo.
5. **Estilos por pantalla: hecho.** Al abrir se descargan 34 kB de estilos en lugar de 71. Falta mirarlo en Safari y en Firefox.
6. **Partir los archivos más grandes.** La carga tiene 1.421 líneas en un solo componente; Derecho, el haber inicial y los resultados de la liquidación pasan las 1.000. No se nota al usarlo, pero cada cambio cuesta más y se rompe más fácil. Conviene hacerlo de a uno, con las pruebas que ya hay.
7. **Medir en un teléfono de verdad.** Las cuentas de velocidad son de una computadora. Falta uno de gama media con datos móviles.

## Para decidir

- **3 y 4** cambian algo que ya se había elegido: hace falta el visto bueno antes de tocarlos.
