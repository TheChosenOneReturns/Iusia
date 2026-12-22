# E1-06 · Borrador, resultados, sesión y versiones

19 de diciembre de 2026 · [Plan de consolidación](01-consolidacion.md) · [Relevo anterior](relevos/2026-12-19-0639-E1-05.md)

**Criterio de aceptación.** Recargar, cerrar, reabrir y recuperar tras el vencimiento de la sesión preserva el trabajo guardado. Dos sesiones que editan no se pisan en silencio. Se ofrece revisar los cambios antes de reemplazar una versión.

## Qué fallaba en `main` (`7e080b2`)

Cada punto se reprodujo con una prueba antes de corregirlo. El servidor ya rechazaba una escritura sobre una versión vieja (`If-Match`, 409): las pérdidas estaban en la interfaz.

| Nº | Hallazgo | Consecuencia |
| --- | --- | --- |
| 1 | Al salir de la cuenta, el caso quedaba en memoria. | La cuenta que ingresaba después en esa pestaña veía el caso anterior y el autoguardado podía crearlo en su estudio. |
| 2 | Abrir otro caso reemplazaba lo que había en pantalla sin guardar lo pendiente. | Se perdían los cambios de los últimos 1,5 s, los de un autoguardado en pausa y los resultados sin guardar. |
| 3 | «Nuevo caso», en Casos, solo llevaba a la carga, con el caso anterior abierto. | Lo nuevo se escribía encima del caso guardado. |
| 4 | Después de un vencimiento de sesión o de un conflicto, el autoguardado quedaba en pausa hasta abrir otro caso. | Reingresar no alcanzaba: los cambios siguientes no se guardaban. |
| 5 | Ante un conflicto, el único camino era volver a abrir el caso. | Se perdía lo que estaba en pantalla, sin ver qué había cambiado. |
| 6 | Abrir un caso, sin tocar nada, lo guardaba otra vez y subía su versión. | La otra sesión recibía un conflicto inventado. |
| 7 | Un guardado que se cortaba a la mitad dejaba la versión anterior en la pantalla. | El intento siguiente chocaba con uno mismo, o creaba el caso dos veces. |
| 8 | Cerrar o recargar la pestaña no avisaba que había cambios sin guardar. | Pérdida silenciosa. |
| 9 | Sin conexión, el autoguardado esperaba otro cambio para volver a intentar. | Lo último podía no guardarse nunca. |

## Qué hace ahora

**Una sola forma de escribir.** El autoguardado y «Guardar» pasan por la misma función (`sinPisar`, en `frontend/src/lib/casos/autoguardado.ts`). Ante un 409 se pide la versión guardada y se compara por campo con la última que las dos sesiones tenían igual (`contenido.ts`):

| Qué cambió la otra sesión | Qué hace Iusia |
| --- | --- |
| Nada del contenido: renombró o archivó el caso. | Toma la versión nueva y guarda. |
| Lo mismo que se cambió acá. | Igual. |
| Era un envío propio cuya respuesta se perdió. | Igual. |
| Algo que acá es distinto. | No escribe. Muestra los cambios y espera una decisión. |

**La decisión es de la persona.** El diálogo muestra, por sección, el dato en pantalla, el guardado y de qué lado cambió. Guardar lo propio aparte deja los dos casos. Reemplazar escribe sobre la versión que se revisó: si volvió a cambiar, no escribe y muestra los cambios nuevos. Usar la guardada trae la del servidor.

**Cada pausa tiene una salida.** Conflicto, «Revisar cambios». Sesión vencida, «Volver a ingresar», y lo pendiente se guarda solo. Caso borrado en otro lado, o sin permiso para cambiarlo, «Guardar una copia» ([E4-02](permisos-e4-02.md)). Sin conexión vuelve a intentar a los 5 segundos, cada vez más espaciado, y enseguida cuando la conexión vuelve.

**Dejar un caso.** Abrir otro, empezar uno nuevo, archivar el abierto y salir de la cuenta guardan antes el borrador. Si queda un resultado sin guardar o el borrador no se pudo mandar, se pregunta.

**Cambio de cuenta.** Salir vacía el caso de la memoria. Si en el reingreso con Google se elige otra cuenta, esa sesión se cierra y el caso espera a la cuenta que lo abrió.

**Después de recargar.** Nada del caso queda en el navegador (DESIGN.md §17). Junto a «Guardar» se ofrece retomar el último caso propio de las últimas 12 horas, traído del servidor.

## Decisiones y alternativas descartadas

- **No se unen los cambios solos.** Juntar la carga de una sesión con la movilidad de la otra puede dar un caso que nadie revisó. Se muestran y se elige el caso entero. Si en el piloto (E1-09) es frecuente, conviene elegir por sección.
- **No se guarda el id del caso abierto en el navegador** para reabrirlo solo. La regla de confidencialidad no lo permite, y en una computadora compartida el caso aparecería sin pedirlo.
- **El borrador no tiene historial.** Al reemplazar, la versión anterior se pierde; solo quedan los cálculos con constancia. Guardar versiones del borrador pide cambiar el contrato y el backend: queda para E4, si el piloto lo muestra necesario.

## Cómo reproducirlo

Con FastAPI local y `IUSIA_CASOS=api`:

1. Abrir el mismo caso en dos navegadores. Cambiar el sexo en uno y la prestación en el otro. El segundo muestra «Revisar cambios» y no pisa al primero.
2. Cerrar la sesión en otra pestaña, cambiar un dato y tocar «Volver a ingresar». El cambio se guarda solo.
3. Cortar la red, cambiar un dato y volver a conectarla.
4. Recargar y tocar «Retomar».

Las pruebas están en `frontend/tests/unit/guardadoSeguro.test.tsx`: cada una falla en `7e080b2`.
