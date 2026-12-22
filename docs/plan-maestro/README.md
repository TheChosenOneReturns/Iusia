# Plan maestro de Iusia

**Edición inicial · 18 de diciembre de 2026 · [PM-00](https://github.com/TheChosenOneReturns/Iusia/issues/399)**

La meta es que un estudio pueda abrir un caso, verificar de dónde salió cada dato, comparar alternativas y entregar un informe defendible. La prueba es completar ese recorrido con un caso ficticio, incluso si cambia la persona que lo atiende.

## Por dónde seguir

1. Leé [cómo retomar](continuidad.md) y el [último relevo](relevos/) por fecha y hora UTC. El [relevo inicial](relevos/2026-12-18-1904-PM-00.md) fija el punto de partida.
2. Comprobá las novedades de Git, el pedido y el PR activo. Una revisión posterior del plan en un relevo tiene prioridad sobre esta edición. Las reglas de [AGENTS.md](../../AGENTS.md) y los [contratos](../../contracts/) siguen vigentes.
3. Si todavía no hay otro relevo, empezá por **E1-00**. Separá lo integrado de lo local. La primera corrección candidata es **E1-01**, abrir el caso de demostración en Comparativo sin volver a cargar los datos.

## Las cuatro etapas

| Etapa | Qué tiene que poder hacer el estudio | Qué habilita la siguiente |
| --- | --- | --- |
| [1 · Confiabilidad y continuidad](01-consolidacion.md) | Retomar un caso, seguir hasta la liquidación y reconocer qué falta validar. | Recorrido reproducible, sin pérdida silenciosa ni certezas sin respaldo. |
| [2 · Documentos](02-documentos.md) | Revisar un recibo junto al dato leído, corregirlo e incorporarlo una sola vez. | Base confirmada, trazable y reutilizable, con ingreso manual si falla la lectura. |
| [3 · Comparación y análisis judicial](03-escenarios.md) | Comparar alternativas y explicar dónde cambia el resultado. | Escenarios reproducibles e informes consistentes con la versión guardada. |
| [4 · Clientes y expedientes](04-estudio.md) | Gestionar varios asuntos por cliente y compartir trabajo con permisos. | Piloto de estudio con aislamiento, recuperación y seguimiento verificados. |

La primera etapa tiene mayor detalle. Las demás son hipótesis de alcance. Se pueden adelantar pruebas de viabilidad independientes. Para comprometer una entrega, primero se comprueban sus dependencias.

## Cómo decidir qué sigue

- **P0** bloquea el uso afectado por riesgo de error, pérdida o exposición. **P1** integra el recorrido principal. **P2** entra con evidencia de uso. **P3** queda en observación.
- **S** acota un ajuste y su prueba. **M** conecta varios componentes. **L** exige dividir por entregas y, si corresponde, por dominio. Son tamaños relativos. Los plazos se estiman después de reproducir el problema.
- **Interfaz** corresponde al dominio `antigravity`. **Motor/API** corresponde a `claude`. **Contrato** implica un PR propio, revisión de la contraparte y ejemplos. **Profesional** y **titular** señalan decisiones humanas. Un paquete con varios responsables se divide en pedidos vinculados antes de escribir código.
- Los códigos `E1-00` a `E4-08` sirven para rastrear objetivos. Cada tarea de implementación lleva además su issue y su PR. Este plan no reserva tareas futuras.
- Al cerrar una etapa, registrá lo probado, qué queda abierto y qué cambia en las siguientes con la [plantilla de revisión](continuidad.md#al-cerrar-una-etapa). Conservá el ID de origen y el motivo. Revisá también las prioridades de lo que parecía urgente y ya está resuelto.

## De dónde salen las prioridades

La [matriz del relevamiento](matriz-2026-12-18.csv) conserva 49 puntos de [Blu Web](https://www.bluecorp.com.ar/web-app.html) y 16 de la [oferta comercial relevada](https://www.bluecorp.com.ar/precios). En los 49 puntos hubo 8 cubiertos, 25 parciales, 15 ausentes y 1 sin verificar. Es una comparación con lo publicado y con la copia de Iusia observada el 18 de diciembre. No mide uso real, paridad porcentual ni disponibilidad en producción. La columna «Tarea guía» remite al primer trabajo relacionado. Puede haber más de una entrega por observación. El estado y la prioridad del CSV son históricos: [qué queda de la matriz](revision-matriz.md) dice cómo está cada observación hoy.

## Decisiones en reserva

| Código | Qué queda fuera del primer compromiso | Cuándo revisar |
| --- | --- | --- |
| R5 | Pulido visual transversal, personalización y capacitación avanzada. | Medir errores de uso, tiempo y pedidos de ayuda en las cuatro etapas. Corregir antes lo que bloquee el flujo. |
| R6 | Ampliaciones del motor, regímenes históricos, variantes judiciales y herramientas especializadas. | Ordenar por casos reales de la cartera expresados como cantidades anónimas, disponibilidad de fuentes y validación profesional. Coordinar con el plan de regímenes vigente. |
| R7 | Consumos, comprobantes, precios, recálculos comerciales y atención asistida. | Definir la unidad de cobro y comprobar costos, restauración y soporte en el piloto. |

Un pedido frecuente de la reserva puede adelantar trabajo. El relevo debe indicar qué entrega desplaza y qué evidencia justifica el cambio.
