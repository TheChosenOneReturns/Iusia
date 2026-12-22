# E3-04 · Topes y quitas de cada alternativa

[Issue #519](https://github.com/TheChosenOneReturns/Iusia/issues/519) · [Etapa 3](03-escenarios.md) · [Editor de escenarios (E3-01)](comparativo-e3-01.md) · [Cobros y diferencias (E3-03)](cobros-e3-03.md)

Al comparar escenarios, Iusia mostraba una sola cifra del tope: la mayor quita mensual del haber máximo. Un haber que ya nacía recortado por ese tope daba 0,00 %, como si no perdiera nada. Ahora cada alternativa dice qué tope la recorta, cuánto pierde, en qué mes y si llega al 15 %.

## Recorrido

1. **Comparar escenarios** muestra «Topes y quitas»: la quita del haber inicial, la del peor mes, la del último y los meses que llegan al 15 %.
2. **El detalle de una alternativa** abre los topes del haber inicial, con el importe antes y después de cada uno. Los que no bajan el haber van plegados, con el motivo.
3. **Liquidar y abrir 06/2024** lleva la alternativa a Liquidación. Después de calcular, abre ese mes.
4. **En Liquidación**, el resumen nombra el mes de mayor quita y el último, y cada uno se abre. El detalle del mes trae el haber antes del tope, el haber máximo y la pérdida.
5. **La planilla** suma esos datos al resumen y, por mes, cuatro columnas. Si ningún mes pasa el máximo, no agrega nada.

## Los cinco topes

| Tope | Sobre qué se mide | Norma |
| --- | --- | --- |
| 35 años en la PC | La PC | Ley 24.241 art. 24 |
| 0,208 haberes mínimos por año | La PC | Ley 24.241 art. 26 |
| Remuneración actualizada | El haber | Base imponible máxima del cese |
| Suma de trabajos simultáneos | El haber | Base imponible máxima del mes |
| Haber máximo | El haber | Ley 24.463 art. 9 inc. 3 |

Cada uno puede estar **aplicado**, **invalidado** por la alternativa, **sin efecto** o **no regir**. En los dos últimos casos, el motivo explica por qué. Si la base es cero, no hay porcentaje y el motivo lo dice.

## Decisiones y motivo

- **Cada tope se mide sacándolo y dejando los demás,** igual que en los reclamos posibles del haber. Por eso las pérdidas no se suman entre sí.
- **La medida depende de la alternativa.** Sin el haber máximo, un tope que no se notaba puede pasar a bajar el haber. En el ejemplo, la suma de trabajos simultáneos quita el 15,01 % solo cuando el máximo está invalidado.
- **Los meses prescriptos no cuentan** para la mayor quita ni para la cantidad de meses: no se pagan.
- **Una sola cuenta.** Los reclamos del haber y los topes del comparativo salen de la misma medida del motor (`motor/topes_del_haber.py`).

## Comparativo contra Liquidación (E3-03)

La etapa 3 pedía contrastar el comparativo con Liquidación. `backend/tests/test_comparativo_contra_liquidacion.py` liquida cada escenario con `/v1/liquidacion` y compara los importes, con lo cobrado informado y estimado, y con las alternativas en otro orden. No hay diferencias. El orden cambia los importes solo si lo cobrado se estima, porque la estimación sale del primer escenario con la movilidad legal.

## Afuera de esta entrega

- **Invalidar el tope solo en los meses que llegan al 15 %** (B17 de la matriz). Es un criterio sin dictamen ([#15](https://github.com/TheChosenOneReturns/Iusia/issues/15)). Iusia dice cuántos meses llegan y no lo aplica.
- **Los regímenes especiales, la prorrata tempore y el haber en proporción** con una caja profesional: su haber no se forma con estos topes, y la pantalla lo dice.
- **La planilla del comparativo**, que va con el informe para el cliente (E3-07).

## No verificado

Contra una liquidación real en la que haya regido el haber máximo.
