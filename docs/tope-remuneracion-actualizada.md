# El tope a la remuneración actualizada (T-151 a T-153)

Al calcular el promedio de las 120 remuneraciones hay **dos topes**. Hasta el motor 1.4.2, Iusia aplicaba solo el primero.

| | Tope de cada mes | Tope al cese |
| --- | --- | --- |
| Qué limita | La remuneración, antes de actualizarla | La remuneración **ya actualizada** |
| Con qué importe | La base imponible máxima de ese mes | La base imponible máxima del mes en que se adquiere el derecho |
| Norma | Ley 24.241 arts. 9 y 25 | Res. SSS 3/2021 art. 4, ap. 4 y 5; antes, Res. SSS 6/2009 art. 14, ap. 2 y 3 |
| Qué dijo la Justicia | La Corte lo sostuvo en *Gualtieri* (Fallos 340:411) | Dos cámaras lo rechazaron, con alcance distinto |

Las remuneraciones anteriores a 02/1994 no tienen ninguno de los dos.

## Cómo se calcula

Para cada mes desde 02/1994:

1. `tomada` = mín(remuneración sin SAC; base imponible máxima del mes).
2. `actualizada_sin_tope` = `tomada` × coeficiente al cese.
3. `actualizada` = mín(`actualizada_sin_tope`; base imponible máxima del cese).

La base del cese es la del mes del **día siguiente** al cese, el mismo mes que fija el coeficiente: las resoluciones entienden por cesación la fecha en que se adquiere el derecho.

**Ejemplo** (`haber-inicial-detalle`, cese el 31/10/2026). La remuneración de 11/2023, actualizada, da $ 5.382.345,54. La base de noviembre de 2026 es $ 4.861.685,38, y se toma esa. El promedio baja de $ 2.206.902,62 a $ 2.192.439,84 y el haber, de $ 1.394.909,64 a $ 1.387.099,73.

En el **retiro por invalidez y la pensión de un afiliado en actividad**, la regla es la misma para el ingreso base (ap. 9). Se compara la suma del mes, con la renta de autónomo si la hay.

## A quién le cambia el haber

A quien cobraba cerca de la base imponible máxima. Para una persona que **siempre** aportó por el máximo, el promedio baja esto:

| Cese | Baja | Cese | Baja |
| --- | --- | --- | --- |
| 02/2010 | 28,9 % | 12/2022 | 5,6 % |
| 06/2012 | 13,2 % | 12/2023 | 11,9 % |
| 08/2015 | 10,8 % | 06/2024 | 8,1 % |
| 08/2017 | 11,7 % | 12/2024 | 23,7 % |
| 06/2019 | 0 % | 12/2025 | 28,6 % |
| 03/2021 | 4,7 % | 11/2026 | 26,7 % |

Es la baja del promedio. La del haber es menor, porque la PBU no cambia y porque el haber máximo puede acotarlo antes.

## El reclamo

ANSES aplica el tope, así que es el cálculo oficial. El resultado informa aparte el haber **sin** ese tope, en «Reclamos posibles», con lo que hay a favor y en contra:

- **A favor:** CF La Plata, Sala I, [*Scataglini*](https://ar.vlex.com/vid/scataglini-pedro-antonio-c-931709968) (16/05/2023). Es inconstitucional: una resolución agrega un tope que la ley no tiene. Cita en el mismo sentido a CF Rosario, Sala B, *Collomb* (25/02/2020), y a CF General Roca (03/02/2020).
- **Con condiciones:** CFSS, Sala II, [*Torre*](https://ar.vlex.com/vid/torre-felix-c-anses-869604002) (23/06/2021). Solo si la quita **sobre el haber** supera el 15 %.

El tope de cada mes sigue en ese cálculo. El retiro por invalidez y la pensión en actividad informan el mismo reclamo (T-161).

## Qué falta revisar

- **Antes de marzo de 2009** (criterio `TOPE_AL_CESE_ANTES_DE_2009`, [#15](https://github.com/TheChosenOneReturns/Iusia/issues/15)). El Decreto 679/95 art. 24 ap. 3 b) limita la suma de las remuneraciones actualizadas con el máximo del art. 9, sin decir de qué fecha. Iusia toma el del cese, como después.
- **Los fallos** se leyeron en vLex, no en un sitio oficial. *Collomb* y el de General Roca se conocen por la cita de *Scataglini*.
- **Contra una liquidación real de ANSES** de alguien que aportaba por el máximo: sería la mejor confirmación.
- **El último mes cargado.** Un cese el último día de ese mes necesita la base del mes siguiente. Hasta cargarla, responde 404 `SIN_DATOS`, también si el alta se pidió en el mismo mes.
- El informe técnico de `docs/` todavía nombra solo el tope de cada mes.

## Los resultados guardados

Las constancias y los casos calculados con un motor anterior no cambian. Al reproducir una constancia, la comparación muestra el cambio de versión del motor (1.4.2 → 1.5.0) y los meses que difieren.
