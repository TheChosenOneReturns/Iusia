# E2-02 · Del recibo a la liquidación

[Pedido #433](https://github.com/TheChosenOneReturns/Iusia/issues/433) · [Etapa 2](02-documentos.md) · [Lector de documentos (E2-01)](lector-documentos-e2-01.md)

Para liquidar una sentencia hay que cargar lo que ANSES pagó cada mes. Ahora se puede sumar un mes leyendo su recibo: Iusia muestra la página, separa los conceptos y arma el haber cobrado.

**No se probó con un recibo real.** ANSES no publica el formato y no se consiguió uno. Hace falta uno con los datos personales tachados.

## Recorrido

1. **Inicio → Tengo un recibo**, o **Liquidación → Haberes percibidos → Leer un recibo de ANSES**. Se elige un PDF o una foto, o se carga a mano.
2. A la izquierda queda el original y a la derecha los conceptos. Al pararse en un importe se resalta su renglón.
3. **Clasificar los conceptos** pregunta a la API adónde va cada uno. Desde ahí, cada corrección se controla sola.
4. Abajo se ve el haber cobrado y si los importes dan el neto del recibo.
5. **Sumar a los haberes percibidos** lo agrega a la liquidación. Si ese mes ya estaba, avisa y lo reemplaza: no lo duplica.

## Adónde va cada concepto

| Grupo | Conceptos que [define ANSES](https://www.argentina.gob.ar/node/38916) | En la liquidación |
| --- | --- | --- |
| Haber | PBU, PC, PAP, complemento al haber mínimo, menos la quita de la Ley 24.463 art. 9 | Haber del mes |
| Suplemento | «Retro Suplemento dinerario»: la diferencia hasta el 82 % del SMVM | Columna aparte |
| Bono | Bono extraordinario o ayuda económica previsional | Columna aparte |
| No es el haber del mes | Aguinaldo, zona austral, asignaciones, retroactivos | No entra, y se avisa |
| Descuentos | Obra social, moratoria, créditos, entidades, Ganancias | No bajan el haber |

**Lo que no se reconoce no se adivina.** Queda pendiente y lo decide la persona en estos casos:

- un concepto que ANSES no nombra;
- un concepto con el signo al revés de como lo define ANSES, que suele ser un signo mal leído;
- la Reparación Histórica, porque depende de qué se reclama;
- un renglón que parece un total;
- «sentencia», «reajuste» o «ajuste», que pueden ser el haber ya corregido o una suma de otros meses.

## Decisiones y motivo

- **El haber lo arma la API.** Es una suma de renglones, y el frontend no calcula importes.
- **Se clasifica por la descripción y el signo, no por el código.** No hay una lista oficial de códigos. Las dos que se encontraron ([InfoZona](https://www.infozona.com.ar/comprender-recibo-de-sueldo-jubilados-anses/) y [Jubipen](https://jubipen.wordpress.com/anses-listado-de-codigos-de-haberes-y-descuentos/)) no son de ANSES y no coinciden.
- **Leer no manda nada.** Al servidor van solo los conceptos, el mes y el neto, y recién cuando la persona toca «Clasificar». El archivo, el nombre, el CUIL y el número de beneficio quedan en el navegador.
- **Un importe mal leído se nota.** Los cobros menos los descuentos tienen que dar el neto. Si no da, o si falta el neto, hay que marcar «Comparé los importes con el recibo» para sumar.
- **Tres formas de mostrar un descuento:** en otra columna, en otra sección o con el signo menos. El lector acepta las tres.

## Cómo repetir la prueba

Desde `frontend/`, con el lector real y la API simulada con los ejemplos del contrato:

```powershell
npx playwright test --config=playwright.historia.config.ts recibo
```

Contra FastAPI en el puerto 8000, del PDF a la liquidación calculada:

```powershell
npx playwright test --config=playwright.integration.config.ts recibo
```

## Pendiente

- **Un recibo real**, para comprobar el formato y los nombres.
- **Consulta para [#15](https://github.com/TheChosenOneReturns/Iusia/issues/15):** si la Reparación Histórica y el complemento al mínimo integran el haber que se compara. Criterio `HABER_COBRADO_DEL_RECIBO`.
- **Un recibo por vez.** Varios meses juntos, los huecos y los conflictos entre recibos son E2-03.
- **De dónde salió cada mes no se guarda con el caso.** También es E2-03.
