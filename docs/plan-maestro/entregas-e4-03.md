# E4-03 · Abrir lo que se entregó

[Issue #545](https://github.com/TheChosenOneReturns/Iusia/issues/545) · [Etapa 4](04-estudio.md) · [Actividad (E4-05)](actividad-e4-05.md) · [Permisos por caso (E4-02)](permisos-e4-02.md) · [Informe (E3-07)](informe-e3-07.md) · [Guía de la API](../guia-frontend-casos.md)

Iusia anotaba quién imprimió o descargó cada documento, pero después de recalcular ya no se podía saber qué decía. Si un cliente llamaba con el papel en la mano, había que pedirle que lo leyera.

## Cómo funciona

En la portada del caso, cada entrega tiene **Abrir** y un botón para **copiar su enlace**. El enlace abre esa versión, no el caso como está hoy:

- **Lo entregado**, con los mismos importes, la misma recomendación y la misma versión del cálculo.
- Quién lo generó, qué día, a qué hora y en qué formato.
- Si después se volvió a calcular, **lo entregado al lado de lo que dice hoy el caso**, y el enlace a la entrega más nueva si ya se hizo.
- **Volver a imprimir** y, si salió en Excel, **Descargar en Excel**. El margen de cada hoja dice que es una copia y de qué día. No suma otra entrega.

Dentro de un expediente, cada resultado tiene además su propio enlace, que abre directamente ahí.

## Quién lo abre

| Quién | Qué pasa |
| --- | --- |
| Alguien del estudio que puede ver el caso | Se abre |
| La misma persona, sin haber ingresado | Le pide la cuenta y después lo abre, en el mismo resultado |
| Alguien a quien le quitaron el acceso, u otra persona del estudio en un caso reservado | Lo mismo que si no existiera |
| Alguien de otro estudio, o con el enlace de un caso borrado | Lo mismo que si no existiera |

El enlace no da permiso: solo dice dónde está. No sirve para mandárselo al cliente, que recibe el PDF.

## Qué se guarda

El servidor copia lo que el caso tenía guardado en ese momento: los datos, los resultados, el nombre del caso, el del cliente y el del estudio. Va cifrado, como el caso.

- **No se guarda el archivo**, sino los datos con que se arma. La pantalla tampoco manda nada de eso: no podría guardar otra cosa.
- **La copia se borra con el caso.** Un caso en la papelera la conserva.
- **Los documentos originales del cliente quedan afuera.** Iusia los lee en el navegador y no los guarda, así que la decisión de cuánto conservarlos no cambia nada de esto.

## Lo que no se anota

- Un cálculo sin guardar: el papel no sería el del caso.
- Un cálculo que cambió en otra sesión mientras se imprimía. El documento sale igual y Iusia avisa que no quedó anotado.
- **Una calculadora o la comparación con ANSES.** Descargar su planilla con un caso abierto quedaba anotado como entrega de ese caso, y no es parte del expediente. Se corrigió en esta entrega.

## Pruebas

- `npm run test:clientes`, en `frontend/`, con tres cuentas en tres navegadores. Imprime los dos documentos, recalcula y abre el enlace desde otra cuenta: **el texto que sale en el papel es idéntico, palabra por palabra, y con la misma cantidad de hojas.** También comprueba el ingreso, el acceso que se quita y el caso borrado.
- `backend/tests/test_entregas.py`: qué se copia, cuándo se repite, permisos, cifrado, rotación de la clave y restauración.
- `tests/unit/entregada.test.tsx` y `tests/e2e/entregada.spec.ts`: la comparación, los enlaces, el teléfono y el papel. Diez errores puestos a propósito en la pantalla hacen fallar alguna.

## Límites

- **Las entregas anteriores a este cambio no se pueden abrir.** Figuran en la lista y dicen por qué.
- **La copia usa las pantallas de hoy.** Los importes, las normas y los textos del cálculo son los de ese día. Si más adelante cambia un título o el orden de una hoja, la copia lo muestra con el diseño nuevo. Si lo que cambia es la versión del cálculo, avisa.
- **La planilla se vuelve a armar.** Trae los mismos importes, con el formato del libro del caso.
- **Lo que se imprime con el menú del navegador no se anota**, como en E4-05.

## Afuera de esta entrega

- **Un enlace para el cliente**, sin cuenta. Necesita decidir cuánto dura, quién lo corta y qué muestra.
- **Guardar los documentos originales del cliente.** Ahí sí hace falta la decisión de conservación y borrado.

## No verificado

- Con un estudio real.
- Con expedientes más grandes que una liquidación de 213 meses, cuya copia ocupa 13 KB.
