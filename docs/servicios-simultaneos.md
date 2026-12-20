# Servicios simultáneos en dependencia y como autónomo (#410, punto 2)

Qué hace hoy Iusia, qué dice la norma y cuánto cambia el haber. **La fórmula todavía no se tocó:** el pedido es medir antes de cambiar.

## Qué dice la norma

Res. SSS 3/2021 art. 4 ap. 7 y anexo III, que es la regla del Decreto 679/95 art. 24 ap. 5 y anexo I:

1. Se actualizan las 120 remuneraciones en dependencia y se toman las rentas de autónomo a valores del cese.
2. En los meses en que se trabajó de las dos formas, se suman. Si la suma pasa la base imponible máxima del cese, **el excedente se descuenta de cada una en proporción**.
3. Se promedia cada clase por separado: W, dependencia; R, autónomo.
4. La PC es 1,5 % × N × [(n + p) × W + (m + p) × R] / (n + m + p). Los meses son n solo en dependencia, m solo como autónomo y p de las dos formas. N son los años de la suma n + m + p, **con cada mes contado una vez**.
5. La suma de los meses no pasa de 420; se quitan los menos favorables.

La PAP se calcula «en igual forma y metodología» (Ley 24.241 art. 30), sin el límite de 420.

## Qué hace Iusia

Cuenta los años de cada clase y suma: 1,5 % × (años en dependencia × W + años como autónomo × R). Un mes simultáneo cuenta en las dos clases. **Eso coincide con la fórmula**, porque el mes simultáneo también está en (n + p) y en (m + p). Las diferencias son tres:

| Diferencia | Efecto |
| --- | --- |
| No descuenta el excedente sobre la base máxima del cese | El haber de Iusia queda más alto |
| Redondea los años de cada clase por separado, no los del total | Unos pocos décimos por ciento, para cualquiera de los dos lados |
| Para el tope de 35 años de la PC, cuenta dos veces los meses simultáneos | El haber de Iusia queda más bajo |

## Cuánto cambia

Varón, cese el 31/10/2026, alta en 11/2026, importes a valores del cese. La cuenta de la norma está escrita aparte en [`servicios_simultaneos.py`](servicios_simultaneos.py), sin usar el motor.

| Caso | Dependencia | Autónomo | Iusia | Norma | Diferencia |
| --- | --- | --- | --- | --- | --- |
| Sucesivos, sin meses simultáneos | $ 1.500.000, 07/1990 a 06/2010 | $ 1.000.000, desde 07/2010 | $ 893.182,40 | $ 891.945,11 | −0,14 % |
| Todo simultáneo, la suma no llega a la base | $ 1.500.000, desde 07/1990 | $ 1.000.000, desde 07/1990 | $ 1.553.182,22 | $ 1.553.182,22 | 0 % |
| Todo simultáneo, la suma pasa la base | $ 3.000.000, desde 07/1990 | $ 2.500.000, desde 07/1990 | $ 2.988.765,82 | $ 2.942.047,38 | −1,56 % |
| Autónomo los últimos 5 años, la suma pasa la base | $ 4.000.000, desde 07/1990 | $ 2.000.000, desde 11/2021 | $ 2.513.182,21 | $ 2.278.574,71 | **−9,34 %** |
| Autónomo 6 años y 7 meses, no pasa la base | $ 2.000.000, desde 07/1990 | $ 1.500.000, desde 04/2020 | $ 1.440.682,23 | $ 1.429.780,16 | −0,76 % |
| Autónomo 6 años y 6 meses, no pasa la base | $ 2.000.000, desde 07/1990 | $ 1.500.000, desde 05/2020 | $ 1.418.182,23 | $ 1.427.924,49 | +0,69 % |
| Las dos actividades desde 07/1976 (18 + 18 años en la PC) | $ 600.000 | $ 500.000 | $ 1.020.682,25 | $ 1.028.182,22 | +0,73 % |

En el tercer caso, el haber de Iusia ya está en el haber máximo; sin ese límite, la diferencia sería mayor.

La base imponible máxima de noviembre de 2026 es $ 4.861.685,38. El excedente importa solo si la suma de las dos actividades la pasa, que es un caso de ingresos altos. Ahí el error es grande y **a favor de la persona**: prometería un haber que ANSES no va a reconocer.

## Qué conviene hacer

1. Aplicar la fórmula del anexo III en la PC y la PAP, con los años del total y cada mes una sola vez.
2. Descontar el excedente en proporción, en los meses de dependencia que entran en el promedio.
3. Mostrar el haber sin ese descuento como reclamo posible, si el previsionalista confirma que los fallos del [tope a la remuneración actualizada](tope-remuneracion-actualizada.md) también alcanzan a este caso.

Cambia importes de casos guardados con las dos actividades, así que sube la versión del motor. El criterio sigue pendiente en [#15](https://github.com/TheChosenOneReturns/Iusia/issues/15).

**Para confirmar con un previsionalista:** si la resolución divide por 120 meses o por los que tienen remuneración cuando son menos, y qué meses son «los menos favorables» cuando hay que quitar de los 420.
