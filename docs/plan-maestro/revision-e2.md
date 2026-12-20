# Etapa 2 · revisión del alcance original

[Plan de documentos](02-documentos.md) · [Relevo E2-05](relevos/2026-12-20-1115-E2-05.md) · [Incidencia #454](https://github.com/TheChosenOneReturns/Iusia/issues/454)

## Corte de integración del 2026-12-20

Se comparó la etapa de documentos del [plan original](https://github.com/TheChosenOneReturns/Iusia/blob/40323f3/docs/plan-maestro/02-documentos.md) con `98198ba`. El alcance de ese archivo sigue intacto. El plan arranca en E1-00. La base incorpora el control de servicios de #453 y la revisión de casos antiguos de #443.

Al abrir un borrador antiguo, el control puede interrumpir la carga si un servicio tiene fechas y aportes pero falta su tipo, o si una fila mensual tiene período sin importe o tipo vacío. El caso debe poder corregirse conservando los datos existentes. El control solo debería contar las filas reconocibles.

## Avance contra los ocho objetivos

| ID | Estado | Qué existe y qué falta para cumplir el plan |
| --- | --- | --- |
| E2-01 | Integrado | El [lector](lector-documentos-e2-01.md) presenta el original y el campo, maneja PDF de varias páginas, fotos giradas, cancelación, reintento y carga manual. Se probó con material ficticio. Queda por medir la lectura de fotos reales con sombras o perspectiva. |
| E2-02 | Integrado con validación pendiente | El [recibo individual](recibo-e2-02.md) permite revisar conceptos, corregir importes y confirmar un mes. Se pudo liquidar un PDF ficticio con FastAPI. Queda contrastar un formato real anonimizado y resolver `HABER_COBRADO_DEL_RECIBO` en [#15](https://github.com/TheChosenOneReturns/Iusia/issues/15). |
| E2-03 | Pendiente con una parte reutilizable | [La detección actual](../../frontend/src/features/recibo/reciboDraft.ts) compara el mes, el haber, el suplemento y los subsidios. El diálogo impide sumar otra vez los mismos valores y avisa antes de reemplazar valores diferentes. Faltan el lote, la grilla de huecos, la comparación entre documentos y el origen persistente de cada decisión al reabrir. |
| E2-04 | Pendiente | Se puede simular o reconstruir el promedio. Falta leer PRPA y detalle del beneficio, conciliarlos por mes y concepto con una diferencia de la API e identificar una conciliación anterior al editar. |
| E2-05 | Parcial | El [control de servicios](control-servicios-e2-05.md) ya distingue cobertura, huecos, aportes, simultaneidad y montos faltantes. En #455 se corrige la recuperación de filas incompletas. Falta guardar la procedencia por servicio y contrastar certificados contradictorios antes de elegir. |
| E2-06 | Pendiente | Hay actividad autónoma y control de rentas pendientes. Falta conciliar situación de revista, pagos, categorías, vigencias, deuda y superposiciones de SICAM. Su prioridad depende de la demanda definida en el plan. |
| E2-07 | Pendiente | La carga manual de tramos y la liquidación están disponibles. Quedan la lectura de la sentencia, la referencia a cada párrafo y la confirmación individual de fechas, tasas, tramos y topes. |
| E2-08 | Parcial | El recibo confirmado llega a Liquidación y Comparativo puede usar los haberes cargados. Faltan el resumen común de lo confirmado, pendiente y estimado y el historial de qué se transfirió a cada destino con su fuente y versión. |

## Corrección y comprobaciones

El [PR #455](https://github.com/TheChosenOneReturns/Iusia/pull/455) conserva las filas al reabrir y deja el tipo sin seleccionar si falta o no se reconoce. El mes con importe incompleto sigue pendiente. El control se actualiza cuando se corrige el dato. No se modificaron contratos ni fórmulas.

- Las [pruebas del control](../../frontend/tests/unit/controlDeServicios.test.tsx) y [de la carga](../../frontend/tests/unit/cargaDelCaso.test.tsx) reprodujeron siete fallos. Tras corregirlos pasaron los 26 casos de ambos archivos.
- En la integración de #453 y #443 pasaron 164 pruebas seleccionadas y 11 recorridos de lectura y privacidad. En la corrección pasaron cinco recorridos con Prism a 360 px y escritorio y tres con FastAPI, incluidos [el recibo que llega a Liquidación y el mes repetido](../../frontend/tests/e2e/recibo.integration.ts). Material ficticio y entorno local.
- #453 incorporó también los cambios de simultaneidad, dictámenes y reclamos. [#441](https://github.com/TheChosenOneReturns/Iusia/issues/441) está cerrado. [#410](https://github.com/TheChosenOneReturns/Iusia/issues/410) y la revisión profesional de #15 siguen abiertos. El registro de esta versión contiene 62 criterios pendientes.

## Siguiente paso con lo disponible

Empezar E2-03 por la persistencia común con E2-05. Usar dos recibos ficticios del mismo mes, un archivo repetido y un mes faltante. Comprobar que cancelar preserve el valor previo y que, después de guardar y reabrir, se puedan identificar el origen del valor elegido y los huecos. El acuerdo de contrato debe preceder a la persistencia de campos nuevos. Las muestras reales anonimizadas quedan para verificar formatos. El plan todavía exige comparar tiempos y errores con la carga manual antes de cerrar la etapa.
