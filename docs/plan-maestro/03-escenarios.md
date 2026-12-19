# Etapa 3 · Comparación y análisis judicial

[Plan maestro](README.md) · Anterior → [Documentos](02-documentos.md) · Siguiente → [Estudio](04-estudio.md)

**Objetivo**. Mostrar qué decisión cambia el resultado, en qué mes y por qué. Empezar con las alternativas que el motor ya admite y distinguir lo estimado de los cobros informados.

## Dos entradas que conviene separar

**Con haber inicial**. `POST /v1/comparativo` exige `haber_inicial` y acepta hasta ocho escenarios con nombres distintos. Al omitirlos, la API ofrece los aplicables. Si se omite `cobrado`, el primer escenario sirve de referencia para la estimación. Hacer explícita esta dependencia al reordenar y recalcular.

**Con recibo o base de movilidad**. Es una ampliación propuesta. Primero definir con el profesional qué pregunta se puede contestar sin reconstruir salarios. Acordar en un PR de contrato la entrada mínima, los conceptos excluidos y el resultado posible. Conservar el flujo anterior y su compatibilidad. Evitar crear una historia salarial ficticia para cumplir el esquema.

| ID | Prioridad y tamaño | Trabajo y dependencias | Aceptación verificable |
| --- | --- | --- | --- |
| E3-01 | P1 · M | Interfaz · `comparativoDraft.ts`, `ComparativoPage.tsx` y `ComparativoResults.tsx`. Requiere E1-01. | Partir de la propuesta automática, duplicar y editar alternativas. Mantener nombres únicos, señalar base y advertir al cambiarla. Probar una, dos, ocho y una novena inválida. Verificar el pedido real y la reapertura. |
| E3-02 | P1 · L | Profesional, contrato, motor/API e interfaz · movilidad desde base confirmada. Tras E2-08 o ingreso manual equivalente. | Comparar dos trayectorias a partir de un mes conocido. Mostrar desde cuándo hay datos y qué queda fuera. Ante base insuficiente ofrecer completar datos. Prueba de compatibilidad con casos anteriores. |
| E3-03 | P1 · M | Interfaz y motor/API · cobros, diferencias y retroactivo. Tras E3-01 y E2-03 o grilla manual. | Cada período identifica cobro informado o estimación. Un faltante impide presentar una serie mixta como íntegramente documentada. Verificar SAC, refuerzos, pagos a cuenta, meses negativos y descuentos sin duplicaciones. |
| E3-04 | P1 · L | Motor/API, contrato si faltan campos e interfaz · topes y quitas. Tras E3-01 y criterios revisados de E1-04. | Por alternativa y componente se ve base, denominador, límite, fecha de aplicación, pérdida, mes máximo y último mes. Un enlace abre el mes exacto. Si la base es cero, se explica por qué no hay porcentaje. |
| E3-05 | P1 · M | Interfaz y motor/API · tramos y excepciones. Tras E3-01. | Línea temporal con vigencias, repeticiones, huecos y solapamientos. El resumen muestra ajustes con efecto y permite revisar los restantes. Al cambiar un supuesto se conserva la versión previa. |
| E3-06 | P2 · L | Profesional, contrato cuando corresponda y motor/API · plantillas de criterios. Tras E1-04 y E3-05. | Cada plantilla identifica alcance, vigencia, fuente, versión, supuestos y caso de control revisado. Priorizar por frecuencia en la cartera. Si falta validación, conservarla fuera de las recomendaciones al cliente. |
| E3-07 | P1 · M | Interfaz y motor/API · resumen e informe. Tras E3-03 y E3-04 en el alcance ofrecido. | Una página para el cliente y un anexo técnico provienen de la misma versión. Ambos coinciden en montos, fechas y advertencias. El anexo incluye fuentes, parámetros, períodos y diferencias, con prueba A4. |
| E3-08 | P2 · M | Profesional e interfaz · borradores de escritos y entrega al expediente. Tras E3-07. | Datos y referencias enlazados a la versión emitida, campos editables y revisión humana antes de usar. Validar el formato solicitado por el destino antes de prometer compatibilidad. Sin presentación automática. |

## Pruebas que deciden el alcance

- En `backend/tests/test_comparativo.py` y las pruebas de integración, contrastar el escenario elegido con Liquidación para el mismo juego de entradas, fechas y opciones. Toda diferencia debe explicarse con una regla o quedar abierta como defecto. Recalcular totales y porcentajes corresponde al motor.
- Repetir con cobrado informado y con estimación. Cambiar el orden de las alternativas en ambos casos. Verificar que el cambio de referencia se entienda en pantalla y en el informe. Separar el mayor importe calculado de la recomendación profesional.
- Para cada variante judicial priorizada de la matriz, preparar un caso ficticio, un límite temporal y un caso donde no aplica. Registrar fuente y validación profesional. No inferir una regla a partir del nombre de un fallo o de la oferta de la competencia.

## Cierre y revisión de la etapa 4

El estudio debe poder abrir una diferencia mensual, rastrear la decisión que la explica, volver al escenario guardado y entregar los dos documentos con valores coincidentes. Conservar una constancia de la versión usada y registrar qué variantes quedaron pendientes.

- Si solo se estabiliza la entrada con haber inicial, E4-01 puede organizar esos casos. E3-02 sigue identificado como pendiente en el próximo relevo.
- Si no se puede reconstruir un informe previo, priorizar versión y recuperación antes de habilitar su circulación entre usuarios en E4-02 y E4-03.
- Si el piloto usa el informe y casi nunca el escrito, desplazar E3-08. Si el principal costo es preparar el anexo, adelantar E3-07 y posponer nuevas plantillas.
