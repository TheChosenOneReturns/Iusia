# Etapa 4 · Clientes, expedientes y operación del estudio

[Plan maestro](README.md) · Anterior → [Escenarios](03-escenarios.md) · [Revisión y relevo](continuidad.md#al-cerrar-una-etapa)

**Objetivo**. Que el estudio identifique a quién pertenece cada caso, qué versión se entregó, quién debe seguir y cuándo. Reutilizar el guardado de casos, archivo, resultados y constancias de `/v1/casos`. Validar sus límites antes de introducir entidades nuevas.

## Primer recorrido

Crear un cliente ficticio con dos asuntos, vincular un caso existente sin reconstruirlo, asignar responsable y vencimiento, retomar desde la agenda y abrir el informe exacto entregado. Verificar el recorrido con un segundo usuario autorizado y con un usuario de otro estudio que no debe acceder.

| ID | Prioridad y tamaño | Trabajo y dependencias | Aceptación verificable |
| --- | --- | --- | --- |
| E4-01 | P1 · L | Titular, contrato, motor/API e interfaz · clientes, asuntos y casos. Requiere E1-06. | Múltiples casos por cliente, búsqueda y filtros por estado y responsable. Vincular y desvincular sin perder resultados. Migración probada con casos sin cliente, duplicados y homónimos. |
| E4-02 | P0 · L | Contrato, motor/API e interfaz · permisos. Antes de compartir información. | Matriz explícita por estudio, usuario y caso para leer, editar, emitir y archivar. El servidor verifica también enlaces, historial, adjuntos y exportaciones. Probar acceso revocado, sesión vencida y aislamiento entre estudios. |
| E4-03 | P1 · L | Motor/API e interfaz · [documentos, constancias y enlaces](entregas-e4-03.md). Tras E4-02, E2-08 y E3-07 para los respectivos formatos. | Un enlace autenticado abre etapa y versión precisas. Si existe una nueva, se distingue de la emitida. Registrar autor, fecha y alcance. Aplicar la decisión de conservación y borrado de originales. |
| E4-04 | P1 · M | Interfaz y motor/API · trámites, tareas, agenda y vencimientos. Tras E4-01 y E4-02 en equipo. | La vista de hoy distingue vencidos, próximos y sin responsable. Reasignar y completar actualiza el expediente. Las fechas manuales muestran autor y origen. No suponer plazos legales automáticos. |
| E4-05 | P2 · M | Interfaz y motor/API · actividad del estudio. Tras E4-04. | Cada cifra abre la lista que la explica. Borradores detenidos, pendientes de revisión y entregas se filtran según permisos. Una prueba compara contadores con casos visibles. |
| E4-06 | P2 · L | Titular, profesional, contrato y motor/API, luego interfaz · honorarios y cobros. Tras E4-01 y E4-02. | Separar honorarios del cliente, pagos registrados y costo de usar Iusia. Acuerdos, pagos parciales, anulación e historial visibles solo para roles autorizados. Saldos calculados por el servidor. |
| E4-07 | P0 · L | Operación a cargo del titular y motor/API, con validación de interfaz · continuidad. Tras E1-09 y antes del piloto compartido. | Ensayo de restauración en entorno aislado, responsables y tiempos registrados. Verificar casos, permisos, versiones y constancias. Distinguir restauración de un caso archivado de recuperación ante pérdida de datos. |
| E4-08 | P1 · M | Titular y profesionales · [piloto de estudio](piloto-estudio-e4-08.md). Tras E4-01, E4-02, E4-04 y E4-07. | Dos personas habilitadas completan el recorrido de punta a punta. Una tercera sin autorización no accede a datos. Registrar errores, tiempo, retrabajo y pedidos de ayuda. Probar E4-03 si se ofrece compartir informes. |

## Cómo evaluar la primera versión para estudios

| Pregunta | Qué medir en la misma muestra antes y después |
| --- | --- |
| ¿Encuentran el asunto correcto? | Tiempo hasta abrir la versión solicitada y cantidad de expedientes confundidos. |
| ¿Pueden continuar el trabajo de otra persona? | Tareas retomadas sin pedir contexto adicional, campos recargados y conflictos de edición. |
| ¿Se puede entregar con confianza? | Informes reproducidos, diferencias sin explicación, accesos indebidos y fallas de recuperación. |
| ¿Conviene ampliar el producto? | Tiempo hasta el primer informe, consultas de soporte y regreso semanal de los participantes. |

Usar datos ficticios y cuentas de prueba. Un acceso indebido o una pérdida de datos bloquea el uso compartido hasta que se corrija y se vuelva a probar. Si el piloto es individual, habilitar organización personal y dejar la colaboración explícitamente fuera de ese alcance.

## Qué decidir después

Consolidar el piloto en un relevo y elegir la siguiente inversión por evidencia. Si los usuarios se traban con herramientas ya disponibles, priorizar **R5**. Si se pierden asuntos por cálculos fuera de alcance, clasificar frecuencia, fuentes y casos de control para **R6**. Si los estudios vuelven y la operación es recuperable, probar costos y soporte de **R7**. Registrar qué se descartó, qué sigue abierto y cuándo volver a revisarlo.
