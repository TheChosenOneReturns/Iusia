# E1-00 · Inventario antes de corregir la simulación

18 de diciembre de 2026 · [Plan y relevo inicial](https://github.com/TheChosenOneReturns/Iusia/pull/400) · [E1-01](https://github.com/TheChosenOneReturns/Iusia/issues/401)

Se comparó `origin/main` en `b28717d` con la rama local `antigravity/desplegables-y-calendario` en el mismo commit. En la segunda hay 73 entradas locales, 66 de interfaz, 4 de motor y 3 de contrato. Para reproducir el inventario, consultar `git status --short`, `git diff origin/main -- <ruta>` y `git ls-tree -r --name-only origin/main`. Los archivos nuevos sin seguimiento no viajan en el diff.

| ID | Evidencia al inicio | Estado y destino |
| --- | --- | --- |
| E1-01 | En ambas copias, `frontend/src/lib/casos/mock.ts` abre el resultado sin su solicitud. La prueba existente de Comparativo entra desde un ejemplo nuevo. | Corregir en esta entrega desde main. Los cambios locales de autoguardado en el mismo archivo quedan separados. |
| E1-02 | `backend/motor/derecho.py`, su prueba, los ejemplos y la pantalla de Derecho figuran como nuevos solo en la copia local. Hay cambios en OpenAPI sin integrar. | Revisar los textos de PUAM y las condiciones pendientes junto a esa entrega. No se transporta código de esa rama. |
| E1-03 | `HistoryDocumentInput.tsx` en main indica lectura en el navegador. El diff local sustituye ese mensaje por procesamiento en la nube. | Verificar por separado archivo y campos transmitidos en la versión que incorpore el cambio. |
| E1-04 | La validación profesional de los casos dorados sigue abierta en [#15](https://github.com/TheChosenOneReturns/Iusia/issues/15). | Registrar dudas allí y conservar la distinción entre prueba técnica y dictamen profesional. |
| E1-05 | La auditoría observó diferencias entre el acceso lateral y el pase guiado a Liquidación. Hay cambios locales en resultados y navegación. | Pendiente de reproducir ambos accesos en el alcance de E1-05. |
| E1-06 | Cambios locales en `autoguardado.ts`, `resultados.ts`, `api.ts` y `useSaveCaseAction.ts`. | Separar la recuperación del caso antiguo de las políticas de conflicto y autoguardado. |
| E1-07 y E1-08 | Cambios locales en la carga, gráficos, fechas y resumen de errores. | Verificar la vista de esta entrega. La revisión global corresponde a los dos paquetes de interfaz. |
| E1-09 | No hay constancia de piloto de veinte recorridos en el plan. | Pendiente de preparar la muestra con los recorridos habilitados. |

Al iniciar, los PR abiertos eran #397 sobre regímenes, #398 sobre series y #400 sobre el plan. Ninguno reservaba esta corrección. La referencia para la implementación es el contrato de main.
