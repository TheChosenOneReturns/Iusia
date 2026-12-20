# Revisión de la etapa 1 · Confiabilidad y continuidad

[Plan](01-consolidacion.md) · [Inventario inicial](inventario-e1-00.md) · [Revisión #442](https://github.com/TheChosenOneReturns/Iusia/issues/442)

## E1-00 · Corte del 2026-12-20

La base de revisión es `28611d2`. El conjunto que en `b28717d` existía solo en la PC original ya entró por [#411](https://github.com/TheChosenOneReturns/Iusia/pull/411). Incluye Derecho, la revisión de Historia Laboral y el rediseño de Haber inicial. No volver a aplicar el parche local de E1-03. E1-05 a E1-09 están integrados y [#440](https://github.com/TheChosenOneReturns/Iusia/pull/440) agregó el tope a la remuneración actualizada.

El cálculo mixto de dependencia y autónomo sigue registrado en [#441](https://github.com/TheChosenOneReturns/Iusia/issues/441) y la identificación del profesional en [#410](https://github.com/TheChosenOneReturns/Iusia/issues/410). El piloto verifica el comportamiento técnico. Los dictámenes se siguen en [H-02](https://github.com/TheChosenOneReturns/Iusia/issues/15).

## Qué se comprobó

La revisión abarca E1-00 a E1-09 sobre la base indicada arriba. Código de la revisión en [ab6a6bc](https://github.com/TheChosenOneReturns/Iusia/commit/ab6a6bcdb6f77878da2cd11046f0e06af29a6152), [PR #443](https://github.com/TheChosenOneReturns/Iusia/pull/443). Los casos del piloto son ficticios y se ejecutaron con API local, motor 1.5.0 y datos 2026-12. La demostración con Prism se usó para probar la interfaz por separado.

| ID | Resultado y alcance | Evidencia |
| --- | --- | --- |
| E1-00 | Se contrastó el inventario inicial con la integración de #411 y #440. Quedan identificados los pedidos abiertos arriba. | [Corte inicial](inventario-e1-00.md) y [base de revisión](https://github.com/TheChosenOneReturns/Iusia/tree/28611d251738a4bea658108f489c364636e0f14a) |
| E1-01 | Comparativo identifica el primer dato faltante en la carga antigua y lleva al paso que permite corregirlo. I3 arranca en Revisión, recupera el promedio faltante y completa el recorrido. | [Casos incompletos](../../frontend/tests/piloto/incompletos.piloto.ts) y [Comparativo](../../frontend/tests/unit/comparativo.test.tsx) |
| E1-02 | Se verificaron los estados de Derecho y PUAM, otra prestación, base ausente, respuesta tardía, indicadores contradictorios y evaluación no disponible. La revisión previsional de los ejemplos sigue abierta. | [Derecho](../../frontend/tests/unit/derecho.test.tsx) y [estimación](../../frontend/tests/unit/primerHaber.test.tsx) |
| E1-03 | El recorrido de privacidad verifica la lectura local, la cancelación y la incorporación de los datos confirmados. Al guardar se distinguen esos datos del archivo original. | [Prueba de tráfico](../../frontend/tests/e2e/historia.privacidad.ts) |
| E1-04 | Se contrastaron los 62 identificadores del registro con sus ejemplos o pruebas. La revisión profesional sigue pendiente. | [Inventario al 20 de diciembre](inventario-criterios-e1-04-2026-12-20.csv) y [estados visibles](../../frontend/tests/unit/criteriosAplicados.test.tsx) |
| E1-05 | Al cambiar fechas, origen o haberes se advierte sobre el resultado anterior. Se evita reutilizarlo desde el detalle, el menú lateral o el historial. Si se vacían los haberes elegidos, se pide reponerlos o elegir la estimación. | [Continuidad de la base](../../frontend/tests/unit/continuidadBase.test.tsx), [accesos y nueva comparación](../../frontend/tests/unit/comparativo.test.tsx) y M1–M5 |
| E1-06 | Se probaron reingreso, conflicto entre sesiones, conservación de la versión propia, respaldo y restauración. | [R1–R3](../../frontend/tests/piloto/recuperacion.piloto.ts) y [guardado seguro](../../frontend/tests/unit/guardadoSeguro.test.tsx) |
| E1-07 | Se probó la guía al campo, la conservación de la carga y el acceso al fundamento. El aviso de comparación anterior indica qué cambió y cómo seguir. | [Acciones y fundamento](../../frontend/tests/unit/accionesYFundamento.test.tsx) y [errores con distintos anchos](../../frontend/tests/e2e/avisoDeErrores.spec.ts) |
| E1-08 | Se verificó la presentación en 360 px, escritorio, zoom al 200 % y estilos de impresión. Los avisos se conservan al imprimir y el Excel identifica el resumen afectado, también en el expediente. | [Impresión](../../frontend/tests/e2e/impresion.spec.ts), [aviso al imprimir](../../frontend/tests/e2e/comparativo.spec.ts) y [planillas](../../frontend/tests/unit/entrega.test.tsx) |
| E1-09 | Pasaron 20 recorridos locales, con 74 verificaciones coincidentes y 20 constancias reproducidas de forma idéntica. Los campos que no corresponden no cuentan como coincidencias. | [Resultados, tiempos y versiones](piloto/resultados-e1-2026-12-20.csv) |

## Límites y próximos controles

- El [registro del contrato](../../contracts/ejemplos/criterios.json) tiene 51 criterios con URL y 11 sin ella. Los 62 figuran pendientes. Los campos de profesional y fecha se dejan vacíos. El inventario refleja el registro completo, incluida una ficha de recibos que queda fuera de esta revisión funcional. Se conservan el [corte histórico](criterios-e1-04.md) y el piloto anterior.
- No se cambiaron fórmulas, contratos ni flujos de E2. Cuando se integre #441, repetir las pruebas de servicios simultáneos, el piloto y la comparación de versiones. El aval de Derecho, PUAM y los criterios requiere dictamen en #15.
- La prueba de impresión usa el navegador y sus estilos de papel. Quedan fuera de esta evidencia la impresión en una impresora física y el funcionamiento de cuentas reales de producción.
