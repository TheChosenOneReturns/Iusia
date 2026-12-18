# Etapa 1 · Confiabilidad y continuidad

[Plan maestro](README.md) · [Cómo retomar](continuidad.md) · Siguiente → [Documentos](02-documentos.md)

**Objetivo**. Que un profesional pueda retomar una consulta, ver cómo se obtuvo cada importe y detectar qué necesita confirmación antes de entregar un resultado. La primera prueba parte de un caso ya guardado.

## Orden inicial de trabajo

| ID | Prioridad y tamaño | Alcance y dependencia | Aceptación verificable |
| --- | --- | --- | --- |
| E1-00 | P0 · S | Diagnóstico de solo lectura. Interfaz y revisión del estado de Git. | Inventario por hallazgo con versión, origen, evidencia y destino. Cada uno queda clasificado como integrado, solo local, en PR, resuelto o pendiente de reproducir. |
| E1-01 | P0 · M | Interfaz · Casos, Haber inicial, Revisión y Comparativo. Tras E1-00. | El caso de simulación guardado abre Comparativo con una solicitud coherente. El ejemplo creado desde cero sigue funcionando. Un caso antiguo incompleto indica el campo faltante y ofrece recuperarlo sin perder datos. |
| E1-02 | P0 · M | Interfaz y profesional · Derecho, PUAM y estimación. Tras identificar la rama que contiene Derecho. Pedido de API si falta el estado. | Ante datos pendientes, otra prestación o falta de base, el usuario ve qué debe confirmar y qué consecuencia impide asegurar. No aparece una aprobación categórica. Hay ejemplos de respuesta completa, incompleta y fuera de alcance, revisados por profesional. |
| E1-03 | P0 · S | Interfaz · Historia Laboral, ayuda y privacidad. Tras E1-00. | Texto coherente con el tráfico observado al seleccionar, leer, cancelar y guardar. Se distingue archivo original, datos extraídos y datos enviados después de confirmar. Sin promesa de procesamiento remoto o local sin evidencia. |
| E1-04 | P0 · L | Profesional y motor/API, luego interfaz · criterios, resultados e informes. Coordinar con [#15](https://github.com/TheChosenOneReturns/Iusia/issues/15). | Inventario por alcance con norma y fuente, estado, ejemplo, responsable y fecha si está revisado. En cada caso piloto se ve qué criterio se aplicó y si sigue pendiente. Ningún criterio pendiente se ofrece como avalado. |
| E1-05 | P1 · M | Interfaz · Movilidad, Liquidación, navegación lateral y accesos directos. Tras E1-01. | En ambos accesos se ofrece usar la misma base y período, se informa el origen y se conserva lo escrito si se cancela. Al cambiar la base, se advierte qué resultados quedaron desactualizados. |
| E1-06 | P1 · L | Interfaz y motor/API · borrador, resultados, sesión y versiones. Tras E1-05. | Recargar, cerrar, reabrir y recuperar tras vencimiento de sesión preserva el trabajo guardado. Dos sesiones que editan no se pisan en silencio. Se ofrece revisar cambios antes de reemplazar una versión. |
| E1-07 | P1 · M | Interfaz · Inicio, ayuda de campo, errores y acciones principales. Tras E1-00 y E1-04 para el fundamento. | Cada acción visible funciona o explica qué falta. Un error lleva al campo y conserva la carga. En importes clave se ve «Ver fundamento», con fórmula, fuente, período y estado cuando corresponda. |
| E1-08 | P1 · M | Interfaz · móvil, teclado, impresión y exportación. Tras E1-05 y E1-07. | Sin pérdida de acciones a 360 px, escritorio y zoom al 200 %. Estados reconocibles sin color, foco visible y cifras legibles. En A4 se conservan unidades, período, advertencias y origen sin cortes de columnas. |
| E1-09 | P1 · L | Pruebas por dominio y titular · piloto con API y cuenta de prueba. Tras los recorridos anteriores aplicables. | Se repite un caso en dos sesiones, se compara la versión, se registra la prueba de recuperación y se distingue demo, entorno de prueba y producción. Registro de resultados, tiempos y bloqueos por alcance. |

## Primera sesión de implementación

**E1-00**. Revisá el estado de Git y compará `origin/main` con la copia de trabajo que conserva los cambios del relevamiento. El corte inicial usó `b28717d` y una rama local con cambios sin publicar. Verificá si ya se integraron. Si trabajás en otra PC, marcá como «no disponible en esta copia» lo que no puedas recuperar. No mezcles esos cambios con la corrección de la demo.

| Hallazgo | Dónde mirar | Evidencia a dejar |
| --- | --- | --- |
| Ejemplo guardado | `frontend/src/lib/casos/mock.ts` y `frontend/src/features/comparativo/ComparativoPage.tsx` | Qué conserva la simulación al abrirla y qué espera el comparador. Contrastar con el botón «Probar con un caso de ejemplo». |
| Derecho | `frontend/src/features/derecho/DerechoPage.tsx` y `backend/motor/derecho.py` si existen en esa versión | Respuesta ficticia con `a_confirmar` y mensaje visible. Si solo existe en la rama local, enviar el hallazgo a esa entrega. |
| Documentos | `frontend/src/features/caso/HistoryDocumentInput.tsx`, `readHistoryDocument.ts` y `frontend/src/features/landing/Privacidad.tsx` | En el corte de main se indicaba lectura en el navegador. La copia local mencionaba la nube. Verificar el archivo y los datos por separado antes de editar. |
| Criterios | `GET /v1/criterios`, `backend/tests/test_criterios.py` e issue #15 | Volver a contar por estado y agrupar por recorrido. En la auditoría se observaron 60 pendientes. Es un dato de revisión profesional, no un conteo de cálculos erróneos. |

**E1-01**. Si se reproduce, reservar una tarea de interfaz y abrir el borrador correspondiente. Este es el primer recorte propuesto.

1. Abrir desde **Casos** la simulación guardada con resultado de haber. Entrar en Comparativo y anotar si se ofrece calcular o se vuelve a una revisión vacía.
2. Contrastar `haber.calculo.result` con `haber.calculo.request` y `carga.solicitud`. La pantalla consume las dos últimas fuentes como alternativas. Verificar que el ejemplo represente las entradas que produjeron el resultado.
3. Agregar una prueba de regresión que falle por el motivo observado. Conservar la prueba de `frontend/tests/e2e/comparativo.spec.ts` que entra desde el ejemplo nuevo. Si ya funciona, documentar versión y elegir el siguiente P0 reproducible.
4. Corregir el ejemplo desde una entrada ficticia coherente. Para registros antiguos incompletos, explicar el faltante y recuperar lo disponible. Evitar fabricar una solicitud a partir del importe final.
5. Comprobar el envío de `haber_inicial` a `POST /v1/comparativo`, la reapertura y el pase a Liquidación. Probar por separado el modo simulado y la API real. Dejar el resultado y el primer paso pendiente en el PR.

### Pruebas sugeridas para el próximo turno

Desde `frontend/` con las dependencias y los entornos de prueba preparados. Ajustar a los archivos que cambien. Son comandos propuestos.

```powershell
npm test -- tests/unit/casos.test.tsx tests/unit/comparativo.test.tsx
npm run test:e2e -- tests/e2e/comparativo.spec.ts
npm run test:e2e:integration -- tests/e2e/comparativo.integration.ts
npm run typecheck
npm run lint
```

Para E1-03 agregar `tests/unit/historyDocumentInput.test.tsx` y `tests/unit/readHistoryDocument.test.ts`. Para E1-05 repetir el ejemplo ficticio de movilidad con $450.000,00 en 2025-01 hasta 2025-12 por ambos accesos a Liquidación, primero con destino vacío y después con datos previos. Si interviene el motor, probar los módulos afectados desde `backend/` en su propio pedido.

## Cierre y revisión de la etapa 2

Propuesta de piloto inicial de **20 recorridos ficticios**. Seis de cálculo general, cinco de movilidad y liquidación, tres de casos especiales, tres de datos incompletos y tres de recuperación o conflicto. Ajustar la distribución a la cartera y registrar el cambio antes de comparar resultados. Anotar por recorrido la versión, el resultado esperado, el obtenido, el tiempo, las recargas manuales y los errores. Registrar la validación profesional por separado.

- Para habilitar un recorrido, exigir evidencia de que conserva los datos, distingue las estimaciones y reproduce los importes con la versión guardada. Un P0 reproducible que siga abierto bloquea ese recorrido. Repetir los casos afectados tras la corrección.
- Si falla la recuperación, E2-01 puede avanzar con archivos ficticios en memoria. La incorporación persistente de E2-03 espera a E1-06. Si la privacidad sigue incierta, limitar la investigación a documentos sintéticos y resolver E1-03 antes de admitir originales.
- Si el problema más frecuente es volver a escribir lo cobrado, mantener recibos como primera entrega. Si predomina la conciliación del otorgamiento, adelantar E2-04 sobre los formatos secundarios. Registrar la decisión y su efecto en E3-02 y E4-03.
