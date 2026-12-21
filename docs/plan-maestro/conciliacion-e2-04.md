# E2-04 · Lo que otorgó ANSES contra lo que calcula Iusia

[Issue #505](https://github.com/TheChosenOneReturns/Iusia/issues/505) · [Etapa 2](02-documentos.md) · [Lector de documentos (E2-01)](lector-documentos-e2-01.md) · Guía del backend, B-16 y B-20

Antes de reclamar hay que saber si la cuenta de ANSES está bien y, si no, dónde se aparta. Ahora se carga el detalle del beneficio (PRPA) y Iusia dice en qué difiere, en qué mes empieza y cuánto del haber explica cada causa.

**No se probó con un detalle real.** ANSES no publica el formato y no se encontró uno. Hace falta uno con los datos personales tachados.

## Recorrido

1. **Haber inicial → Comparar con lo que otorgó ANSES**, o **Comparar con ANSES** en el menú. Usa el caso de la carga.
2. Se lee un PDF o una foto, se pegan los meses desde una planilla o se carga a mano. Todo es opcional: se compara lo que haya.
3. **Comparar con ANSES** muestra la diferencia del haber, sus causas, cada dato con su estado y cada mes con su motivo.
4. **Cómo queda esta base**: conciliada, diferencia pendiente o excepción justificada. Para aceptar una diferencia hay que escribir el motivo.
5. Si cambia la carga o un dato del documento, la comparación queda **desactualizada** y la decisión deja de valer.

## Tres promedios que no se mezclan

| Promedio | De dónde sale | Dónde se ve |
| --- | --- | --- |
| Informado | El documento de ANSES | Columna «Documento», con su página o «Cargado a mano» |
| Reconstruido | Las remuneraciones del caso | Columna «Iusia» |
| Simulado | El promedio cargado a mano en el caso | Columna «Iusia», con esa aclaración. No se compara mes por mes |

## Cómo se sabe por qué difiere

**Cada mes.** La API prueba qué regla distinta da el importe del documento, y la informa solo si la cuenta da ese importe:

| Lo que se prueba | Se informa como |
| --- | --- |
| El mes está en una sola de las dos cuentas | Faltantes |
| Con una sola de las filas iguales coinciden | Repetido |
| Sin restar el SAC | SAC |
| Sin la base imponible del mes, sin la del cese o sin el tope a la suma con la renta de autónomo | Topes |
| La remuneración de origen es otra | Importe |
| La remuneración es la misma y cambia el coeficiente | Índice. Si todos cambian en la misma proporción, dice de qué mes es el índice de ANSES |
| Ninguna lo da y el documento trae solo la actualizada | Sin identificar |

**El haber.** Se parte del haber del documento y se cambia un dato por vez hasta llegar al de Iusia: los meses, los años y la PBU. Lo que mueve cada cambio es lo que explica esa causa. Las causas y lo que queda **sin explicar** suman la diferencia al centavo. El reparto depende del orden, que es el de la lista.

**El documento, entre sí.** Iusia controla que la PBU, la PC y la PAP den el haber, que los meses den el promedio y que la remuneración por el coeficiente dé la actualizada. Si algo no cierra, suele ser un dato mal leído o una página que falta.

## Decisiones y motivo

- **La diferencia es Iusia menos el documento.** Una positiva es lo que ANSES dejó de pagar, según Iusia.
- **Se compara con los coeficientes oficiales,** aunque el caso use el criterio judicial. Si no, la diferencia sería el reclamo y no un error de la cuenta.
- **Hasta $ 1,00 o el 0,01 % es redondeo.** El documento puede traer el coeficiente con menos decimales.
- **La lectura no supone columnas fijas.** Junta los renglones con un mes y números, y si en la mitad de los meses o más dos columnas multiplicadas dan una tercera, propone cuál es cada una. La persona lo confirma mirando el original.
- **El archivo no sale del navegador.** Con el caso se guardan los valores y la página de la que salieron, no el nombre del archivo ni el texto.
- **Con un régimen especial o una caja profesional no se reparte por causa:** el haber no es la suma de PBU, PC y PAP. Se comparan los conceptos.

## Cómo repetir las pruebas

Desde `frontend/`, con el lector real y la API simulada:

```powershell
npx playwright test --config=playwright.historia.config.ts conciliacion
```

Contra FastAPI en el puerto 8000. Tiene que dar exacto el ejemplo del contrato:

```powershell
npx playwright test --config=playwright.integration.config.ts conciliacion
```

## Pendiente

- **Un detalle del beneficio real**, para comprobar el formato y los nombres.
- **Un caso ya resuelto** con su detalle, para contrastar las causas.
- **El pase a Movilidad y Liquidación** con lo conciliado y lo pendiente es E2-08.
- **Sellar la comparación en una constancia.** Hoy se guarda con el caso, en el borrador.
