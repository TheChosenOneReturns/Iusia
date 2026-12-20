# E2-01 · Lector de documentos con la página a la vista

[Pedido #431](https://github.com/TheChosenOneReturns/Iusia/issues/431) · [Etapa 2](02-documentos.md) · [Privacidad de la lectura (E1-03)](historia-laboral-e1-03.md)

Iusia ya leía la Historia Laboral, pero para comparar un dato había que abrir el PDF aparte y buscarlo. Ahora cada dato leído muestra su renglón en el original, al lado. El lector es común: lo usa la Historia Laboral y lo van a usar los recibos (E2-02) y el detalle del beneficio (E2-04).

## Qué cambia en la pantalla

- **«pág. 2» es un botón.** Abre esa página con los renglones del dato resaltados y, debajo, el texto leído. Vale para servicios, remuneraciones y lo que no se incorpora.
- **«Ver el original»** recorre el documento entero, con página anterior, siguiente y tamaño.
- En pantallas de 992 px o más, la página va a la izquierda y los datos a la derecha. En una más angosta ocupa la revisión entera, y «Volver a los datos» regresa al mismo botón.
- **En el teléfono, la revisión usa toda la pantalla.** A 360 × 740, entre el encabezado y el pie quedaban 77 px para la lista. Ahora las pestañas van en una fila y los filtros se desplazan con los datos.
- **Foto girada:** Iusia la endereza, la muestra derecha y lo avisa.
- **Avance:** con más de una página, una barra dice por cuál va. Cancelar sigue en el mismo lugar.
- **Si falla:** «Volver a intentar» usa el mismo archivo sin buscarlo otra vez, y «Cargar los datos a mano» cierra la importación.

## Cómo funciona

| Pieza | Qué hace |
| --- | --- |
| `frontend/src/lib/documentos/leerDocumento.ts` | Lee un PDF o una foto. Devuelve renglones con su lugar en la página, y las páginas con su giro |
| `frontend/src/lib/documentos/original.ts` | Dibuja una página en el momento, desde el archivo elegido |
| `frontend/src/components/documentos/VisorDeDocumento.tsx` | Muestra la página, el resaltado y el texto leído |
| `frontend/src/features/caso/documentHistory.ts` | Cada servicio, remuneración y omitido guarda de qué renglones sale (`lineas`) |

Un servicio sale de varios renglones: los de sus meses con aportes. El visor los resalta todos y dice en qué otras páginas están los demás.

**Páginas giradas.** Tesseract lee igual una página acostada hacia la derecha, pero devuelve las palabras más altas que anchas y los renglones se arman mal. Se midió con la misma hoja en las cuatro posiciones:

| Posición de la hoja | Confianza media | Palabras de pie | Qué se hace |
| --- | --- | --- | --- |
| Derecha | 92 | 0 de 159 | Nada |
| Acostada hacia la derecha | 91 | 159 de 159 | Una lectura más, enderezada |
| Cabeza abajo | 30 | 2 de 165 | Una lectura más, enderezada |
| Acostada hacia la izquierda | 30 | 164 de 165 | Una lectura más, enderezada |

Así alcanza con dos lecturas como máximo. Las cuatro posiciones solo se prueban si la primera no encuentra palabras.

## Decisiones y motivo

- **El original no se guarda ni se sube.** Se dibuja desde el archivo que eligió la persona, y al cerrar la revisión no queda nada. Las posiciones y las páginas tampoco entran al caso. Si se guarda el original, por cuánto tiempo y quién lo ve, lo decide el titular.
- **Por eso un caso guardado no puede volver a mostrar el renglón.** Para eso hay que guardar al menos la procedencia de cada campo, y eso va con E2-03.
- **El texto leído va siempre escrito.** Quien no ve la imagen también puede compararlo.
- **Sin dependencias nuevas.** El modelo de Tesseract que detecta la orientación se descartó: la forma de las palabras alcanza.

## Cómo repetir la prueba

Desde `frontend/`:

```powershell
npx playwright test --config=playwright.historia.config.ts
```

Tarda un minuto y medio. Genera en el momento un PDF de tres páginas y fotos derecha, de costado y cabeza abajo, con los datos ficticios de `tests/unit/historiaFicticia.ts`. Usa el lector de verdad y comprueba que:

- el resaltado caiga sobre el renglón de junio de 2026, con un error menor al 0,5 % de la hoja (los renglones están a 1,9 %);
- un archivo dañado explique qué pasó, se pueda reintentar y se pueda seguir a mano;
- cancelar no deje nada;
- a 360 px quede lugar para los datos y el foco vuelva al botón;
- no salga ningún pedido con el documento.

El CI no la corre. **Hay que correrla al tocar la importación:** la parte de privacidad fallaba en `main` sin que nadie lo viera, porque no conocía «Retomar el caso» (E1-07), las pestañas de la revisión ni el nombre que pide «Guardar caso» (E1-06).

## Límites

- No se probó con una foto real de un teléfono: con sombra, arrugas, perspectiva o unos grados de inclinación. Las fotos de la prueba son capturas nítidas.
- Una foto con poca luz se puede leer mal. Todo lo que sale de una foto avisa que hay que compararlo.
- La Historia Laboral se reconoce por sus títulos: la foto de una página suelta sin ellos queda entera para revisar.

## Lo que sigue: el recibo (E2-02)

### Qué trae un recibo de ANSES

La [página oficial de ANSES sobre el recibo](https://www.argentina.gob.ar/node/38916) define los conceptos. La [app de ANSES](https://www.argentina.gob.ar/node/504450) muestra los recibos desde 2021.

| Grupo | Conceptos que nombra ANSES | Adónde va en Iusia |
| --- | --- | --- |
| Haber | PBU, PC, PAP, complemento al haber mínimo, reparación histórica | Haber ordinario |
| Aguinaldo | Prestación anual complementaria | Aparte: no es el haber del mes |
| Suplementos y bonos | Diferencia hasta el 82 % del SMVM, bono extraordinario | `suplemento` y `subsidios` |
| Otros cobros | Zona austral, asignaciones familiares, retroactivos | Fuera del haber ordinario |
| Descuentos | Obra social, moratoria, créditos, mutuales, Ganancias | No restan del haber |

### Por qué hace falta la API

El haber ordinario no viene en un renglón. Hay que sumar la PBU, la PC, la PAP y el complemento al mínimo, y restar la quita por el haber máximo (Ley 24.463, art. 9). **Eso es calcular un importe, y el frontend no calcula.** Propuesta para el contrato:

- **Entra:** el período, los conceptos (código, descripción, importe y signo) y el neto que dice el recibo.
- **Sale:** el destino de cada concepto y, solo si ninguno quedó sin clasificar, el haber cobrado listo para la liquidación. También si los haberes menos los descuentos dan el neto: si no da, algo se leyó mal.
- **Con trazabilidad** y un criterio pendiente de validar en [#15](https://github.com/TheChosenOneReturns/Iusia/issues/15).

### Qué no está confirmado

- **Los códigos.** No hay una lista oficial publicada. Las dos que se encontraron ([InfoZona](https://www.infozona.com.ar/comprender-recibo-de-sueldo-jubilados-anses/) y [Jubipen](https://jubipen.wordpress.com/anses-listado-de-codigos-de-haberes-y-descuentos/)) no son de ANSES y no coinciden: una usa tres cifras y la otra, seis. Conviene clasificar por la descripción y mostrar el código como dato.
- **La reparación histórica** y el complemento al mínimo: si integran el haber que se compara en una liquidación. Es una consulta para #15.
- **El formato.** No se vio un recibo real. Hace falta uno con los datos personales tachados.
