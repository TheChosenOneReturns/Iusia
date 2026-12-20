# Trabajo en dependencia y como autónomo (T-154 a T-156)

Cómo se calcula el haber cuando la persona trabajó de las dos formas, una después de la otra o a la vez. Hasta el motor 1.5.0, Iusia sumaba los años de cada clase por separado y no descontaba el excedente. Sale de [#410](https://github.com/TheChosenOneReturns/Iusia/issues/410), punto 2.

## La regla

Ley 24.241 art. 24 inc. c), Decreto 679/95 art. 24 ap. 5 y anexo I. La repiten la Res. SSS 6/2009 (art. 14 ap. 5) y la [Res. SSS 3/2021](https://www.boletinoficial.gob.ar/detalleAviso/primera/241052/20210222) (art. 4 ap. 7 y anexo III). Es la misma para todos los ceses.

1. Se actualizan las 120 remuneraciones en dependencia y se toman las rentas de autónomo a valores del cese.
2. En los meses de esas 120 en que también aportó como autónomo, se suman las dos. Si pasan la base imponible máxima del cese, **el excedente se descuenta de cada una en proporción**. Los meses anteriores a 02/1994 no tienen tope.
3. Se promedia cada clase por separado: W, dependencia; R, autónomo.
4. **PC = 1,5 % × N × [(n + p) × W + (m + p) × R] / (n + m + p)**. Los meses son n solo en dependencia, m solo como autónomo y p de las dos formas. N son los años de n + m + p: **cada mes cuenta una vez**.
5. Los meses de la PC no pasan de 420. Salen primero los menos favorables.

La PAP se calcula «en igual forma y metodología» (art. 30), sin el límite de 420.

## Cuánto cambió

Varón, cese el 31/10/2026, alta en 11/2026, importes a valores del cese. La cuenta de la norma está escrita aparte en [`servicios_simultaneos.py`](servicios_simultaneos.py), sin usar el motor. El motor actual da esos importes.

| Caso | Dependencia | Autónomo | Motor 1.5.0 | Norma y motor 1.6.0 | Cambio |
| --- | --- | --- | --- | --- | --- |
| Sucesivos, sin meses simultáneos | $ 1.500.000, 07/1990 a 06/2010 | $ 1.000.000, desde 07/2010 | $ 893.182,40 | $ 891.945,11 | −0,14 % |
| Todo simultáneo, la suma no llega a la base | $ 1.500.000, desde 07/1990 | $ 1.000.000, desde 07/1990 | $ 1.553.182,22 | $ 1.553.182,22 | 0 % |
| Todo simultáneo, la suma pasa la base | $ 3.000.000, desde 07/1990 | $ 2.500.000, desde 07/1990 | $ 2.988.765,82 | $ 2.942.047,38 | −1,56 % |
| Autónomo los últimos 5 años, la suma pasa la base | $ 4.000.000, desde 07/1990 | $ 2.000.000, desde 11/2021 | $ 2.513.182,21 | $ 2.278.574,71 | **−9,34 %** |
| Autónomo 6 años y 7 meses, no pasa la base | $ 2.000.000, desde 07/1990 | $ 1.500.000, desde 04/2020 | $ 1.440.682,23 | $ 1.429.780,16 | −0,76 % |
| Autónomo 6 años y 6 meses, no pasa la base | $ 2.000.000, desde 07/1990 | $ 1.500.000, desde 05/2020 | $ 1.418.182,23 | $ 1.427.924,49 | +0,69 % |
| Las dos actividades desde 07/1976 (18 + 18 años en la PC) | $ 600.000 | $ 500.000 | $ 1.020.682,25 | $ 1.028.182,22 | +0,73 % |

En el tercer caso, el motor anterior ya llegaba al haber máximo; sin ese límite, la diferencia era mayor.

Con una sola clase de servicio **no cambia nada**.

## El reclamo: *Lohle*

El 15/10/2015, la Corte Suprema confirmó en [*Lohle*](https://repositorio.mpd.gov.ar/documentos/Lohle%2C%20Mar%C3%ADa%20Teresa%20In%C3%A9s%20c.%20ANSES.pdf) que **no se puede limitar la suma de trabajos simultáneos a quien aportó por cada uno por separado**. Para aportar, cada trabajo se miró solo; para el haber, se sumaron. Los aportes que quedaron afuera no dieron ninguna prestación, y eso los convierte en un impuesto.

El causante tenía dos empleos en dependencia y, unos años, aportes como autónomo. Por eso el reclamo vale para los dos casos:

- dependencia y autónomo a la vez;
- dos o más empleos en dependencia a la vez.

Iusia lo informa en «Reclamos posibles»: cada remuneración y cada renta con su propio tope, sin limitar la suma. Los demás topes siguen. No es lo que paga ANSES. **Hay que acreditar que se aportó por cada trabajo.**

Cada remuneración cargada se toma como un trabajo. La importación de la Historia Laboral ya separa a los empleadores de un mismo mes.

## Decisiones de cálculo

- **El tiempo se mide en días**, con meses de 30, como el resto del cómputo. La norma habla de meses. Con períodos de meses enteros da lo mismo.
- **Los meses menos favorables** de la PC: primero los de la clase de menor promedio, después los de la otra y al final los simultáneos, que valen la suma de las dos.
- **El tope a la remuneración actualizada** ([documento](tope-remuneracion-actualizada.md)) se aplica antes de sumar la renta.
- **Unos meses sueltos sin importe.** Si una clase tiene menos de siete meses y no hay ningún importe cargado, no entra en el haber y el resultado lo avisa. Con siete meses o más, el importe es obligatorio.
- **En el retiro y la pensión en actividad**, la suma del mes se limita a la base máxima de la invalidez o del fallecimiento. El reclamo de *Lohle* también se informa ahí (T-161): en la pensión, sobre la pensión del grupo.

## Qué falta confirmar

El criterio `SIMULTANEOS_DEPENDENCIA_Y_AUTONOMO` sigue pendiente en [#15](https://github.com/TheChosenOneReturns/Iusia/issues/15). Para el previsionalista:

- El ap. 5 c) de la Res. SSS 3/2021 divide «por 120 meses». Iusia divide por los meses con remuneración cuando son menos, como la ley (art. 24 inc. a).
- Si *Lohle* alcanza también al tope del cese sobre cada trabajo, que Iusia mantiene.
- Contra una liquidación real de ANSES con las dos actividades. No hay ninguna verificada.
