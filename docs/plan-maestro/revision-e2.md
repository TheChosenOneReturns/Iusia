# Etapa 2 · revisión del alcance original

[Plan de documentos](02-documentos.md) · [Relevo E2-05](relevos/2026-12-20-1115-E2-05.md) · [Incidencia #454](https://github.com/TheChosenOneReturns/Iusia/issues/454)

## Corte de integración del 2026-12-20

Se comparó la etapa de documentos del [plan original](https://github.com/TheChosenOneReturns/Iusia/blob/40323f3/docs/plan-maestro/02-documentos.md) con `98198ba`. El alcance de ese archivo sigue intacto. El plan arranca en E1-00. La base incorpora el control de servicios de #453 y la revisión de casos antiguos de #443.

Al abrir un borrador antiguo, el control puede interrumpir la carga si un servicio tiene fechas y aportes pero falta su tipo, o si una fila mensual tiene período sin importe o tipo vacío. El caso debe poder corregirse conservando los datos existentes. El control solo debería contar las filas reconocibles.
