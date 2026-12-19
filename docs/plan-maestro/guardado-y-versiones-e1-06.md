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
