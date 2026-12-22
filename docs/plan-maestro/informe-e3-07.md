# E3-07 · Resumen para el cliente y expediente técnico

[Issue #523](https://github.com/TheChosenOneReturns/Iusia/issues/523) · [Etapa 3](03-escenarios.md) · [Topes y quitas (E3-04)](topes-e3-04.md) · [Cobros y diferencias (E3-03)](cobros-e3-03.md)

Iusia ya imprimía un expediente técnico. Faltaba una página que el cliente pudiera leer, y los escenarios comparados no entraban en ninguna entrega.

## Recorrido

1. **Entregar → Entregar el expediente**, en cualquier resultado. También está ahora en Comparar escenarios.
2. Se elige **Resumen para el cliente** o **Expediente técnico**. En la pantalla siguiente se puede cambiar, o imprimir los dos juntos.
3. En el resumen, el estudio puede escribir su **recomendación**. Se guarda con el caso.
4. **Imprimir o guardar PDF.** Cada hoja lleva al pie la versión del cálculo.

## Qué lleva cada uno

| | Resumen para el cliente | Expediente técnico |
| --- | --- | --- |
| Extensión | Una hoja A4 | Las que hagan falta |
| Importes | El principal, el haber del último mes y los demás resultados | Todos, con su fórmula, norma y fuente |
| Ajustes | Solo los que cambian el resultado | Todos los parámetros que se mandaron |
| Períodos | El último mes | Mes por mes, y las remuneraciones del promedio |
| Escenarios | Haber y retroactivo de cada uno | Diferencias, topes y pasos de cada uno |
| Advertencias | Todas; los criterios sin validar, contados | Todas, con la ficha de cada criterio |
| Recomendación del estudio | Si se escribió | No |

La planilla del caso suma los escenarios comparados, los parámetros y la versión.

## Cómo se sabe que son del mismo cálculo

Los dos se arman en el mismo momento con los mismos resultados y llevan un código, por ejemplo `KQYS-QAS1`. Sale de las solicitudes y los resultados: si se recalcula algo, cambia; si se reabre el caso sin recalcular, es el mismo. La recomendación no lo cambia.

El código identifica, no prueba. Lo que prueba un cálculo es la constancia sellada, que va en el expediente con su QR cuando el caso está guardado.

## Decisiones y motivo

- **El resumen no calcula.** Cada importe es el texto que devolvió la API. `tests/unit/resumenCliente.test.tsx` toma diez casos y comprueba que cada importe, fecha y advertencia del resumen esté en el expediente.
- **El mayor importe y la recomendación van separados,** como pide la etapa 3. Iusia marca el mayor; cuál conviene lo escribe el profesional.
- **Siempre una hoja.** Si hay mucho para decir baja la letra, hasta 8 puntos, y al final corre las advertencias una detrás de otra. No saca ninguna.
- **La fecha de un diagnóstico no se imprime** entre los parámetros: un expediente pasa por muchas manos.

## Un arreglo para todo lo que se imprime

El lugar de la barra de arriba y el alto mínimo de la pantalla también se imprimían: un blanco de 17 mm en la primera hoja y, a veces, una hoja vacía al final.

## Afuera de esta entrega

- **Recuperar un informe ya emitido.** Se hizo después, en [E4-03](entregas-e4-03.md), para los que se entregan con el caso guardado. Lo que sigue vale para los demás. Se puede volver a imprimir mientras el caso no se recalcule, y el código permite comprobarlo. Una versión anterior a un recálculo solo queda en sus constancias.
- **La comparación con ANSES** (E2-04) se imprime desde su pantalla y no entra en el expediente.
- **Los escritos** (E3-08).

## No verificado

- Con una persona que lea el resumen sin saber del tema. Es la prueba que falta para saber si se entiende.
- Con un caso real.
