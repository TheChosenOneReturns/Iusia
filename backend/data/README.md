# backend/data/: tablas fechadas

Series y montos oficiales en CSV versionados, con norma y fuente en cada fila. Los carga y valida el paquete [`tablas/`](../tablas/).

## `montos_mensuales.csv`

Una fila por mes, desde 2024-07: lo que fija cada resolución mensual de ANSES.

| Columna | Contenido |
| --- | --- |
| `periodo` | Mes de vigencia, `AAAA-MM` |
| `movilidad` | Movilidad aplicada en el mes, en puntos porcentuales (`1.93` = 1,93 %) |
| `ipc_referencia` | Mes del IPC que da la movilidad: siempre `periodo` − 2 (DNU 274/2024) |
| `haber_minimo`, `haber_maximo` | Ley 26.417 arts. 8 y 9 |
| `base_imponible_minima`, `base_imponible_maxima` | Ley 24.241 art. 9 |
| `pbu` | Prestación Básica Universal, Ley 24.241 art. 19 |
| `puam` | Pensión Universal para el Adulto Mayor, Ley 27.260 art. 13 |
| `norma` | Resolución de ANSES que fija los valores |
| `publicacion_bo` | Fecha de publicación en el Boletín Oficial |
| `fuente`, `fuente_url` | Dónde se leyó el texto: Boletín Oficial, argentina.gob.ar o una copia de terceros del texto oficial |

Los montos van con punto decimal y dos decimales, sin separador de miles.

## Reglas que controlan los tests

- Los períodos son consecutivos, sin huecos ni repetidos.
- Cada monto, salvo la PUAM, es el del mes anterior multiplicado por (1 + movilidad) y redondeado al centavo. Así se detecta cualquier número mal transcripto.
- La PUAM es el 80 % del haber mínimo del mismo mes, redondeado al centavo. ANSES la calcula así cada mes y no por cadena.
- Noviembre 2026 coincide con la Res. ANSES 304/2026 y con el ejemplo dorado `contracts/ejemplos/montos-2026-11.json`.

## Cómo agregar un mes

1. Tomar la resolución mensual de ANSES del Boletín Oficial (la lista está en [Actos administrativos de ANSES](https://www.anses.gob.ar/transparencia/toda-la-informacion-sobre-transparencia/actos-administrativos)).
2. Agregar la fila al final con los valores de los artículos 1 a 5 y la movilidad de los considerandos.
3. Correr `pytest`: si la cadena no cierra, revisar el número transcripto antes de cambiar nada más.

## `movilidad_historica.csv`

Una fila por mes con ajuste, de marzo 2009 a junio 2024 (46 ajustes). Desde julio 2024 la movilidad está en `montos_mensuales.csv`.

| Columna | Contenido |
| --- | --- |
| `periodo` | Mes del ajuste, `AAAA-MM` |
| `formula` | `ley_26417`, `ley_27426`, `decretos_2020`, `ley_27609` o `dnu_274_2024` (transición de abril a junio 2024) |
| `movilidad` | Porcentaje oficial (`5.71` = 5,71 %) |
| `suma_fija` | Importe fijo sumado al haber; solo en marzo 2020 (Decreto 163/2020: 2,3 % + $ 1.500) |
| `haber_minimo` | Haber mínimo oficial del mes, cuando la norma lo publica; ancla para validar la cadena |
| `haber_maximo` | Haber máximo oficial del mes (Ley 26.417 art. 9), cuando la norma lo publica. Cargado para los 18 ajustes de la Ley 26.417 |
| `norma`, `fuente_url` | Resolución o decreto que fija el porcentaje y dónde se leyó |

Los meses sin fila dentro de cada régimen no tienen ajuste: la Ley 26.417 era semestral (marzo y septiembre) y los regímenes de 2018 a 2024, trimestrales. Los tests verifican que el haber mínimo de cada ancla, encadenado con estos porcentajes, da el ancla siguiente al centavo, y que el mínimo de marzo 2009 llega al mínimo oficial de noviembre 2026.

- **Ley 26.417 (marzo 2009 a septiembre 2017):** los 18 porcentajes y haberes mínimos salen del texto de cada resolución de ANSES (arts. 4 y 5), leído en argentina.gob.ar o en el Boletín Oficial. En los años en que ANSES dictó dos resoluciones el mismo día, la de jubilaciones es la que fija el haber mínimo; la otra es de asignaciones familiares (por ejemplo, 298/2016 y 299/2016, o 34-E/2017 y 33-E/2017).
- **Haber máximo:** el de marzo 2009 ($ 5.646,07, Res. 135/2009 art. 6), encadenado con la misma movilidad, reproduce al centavo los otros 17 máximos de la Ley 26.417 y el de julio 2024 ($ 1.450.654,81). La liquidación de sentencias toma así el máximo de cada mes de 2009 a junio 2024; desde julio 2024 lo lee de `montos_mensuales.csv`.
- **No usar la serie de haber mínimo de datos.gob.ar (`58.1_MP_0_M_24`) para 2009-2017:** tiene meses redondeados a pesos enteros (770, 1.434, 2.477, 4.299) y valores derivados de ellos que no coinciden con las resoluciones. Los mínimos de las resoluciones, en cambio, cierran la cadena al centavo de $ 770,66 (marzo 2009) a $ 7.660,42 (marzo 2018).

## `ipc_nacional.csv` y `ripte.csv`

Series mensuales desde diciembre 2016, con columnas `periodo`, `valor` y `fuente`.

| Serie | Fuente | Unidad |
| --- | --- | --- |
| IPC nivel general nacional | INDEC, serie `148.3_INIVELNAL_DICI_M_26` de [Series de Tiempo](https://apis.datos.gob.ar/series/api/series/?ids=148.3_INIVELNAL_DICI_M_26&format=csv) | Índice dic-2016 = 100 |
| RIPTE | Secretaría de Seguridad Social, serie `158.1_REPTE_0_0_5` de Series de Tiempo, más filas tomadas de la [página oficial del RIPTE](https://www.argentina.gob.ar/trabajo/seguridadsocial/ripte) | Pesos |

- Se actualizan con `python scripts/actualizar_series.py` (desde `backend/`). Las filas cargadas a mano, con fuente que no empieza con `datos.gob.ar`, tienen prioridad sobre la API.
- **RIPTE de agosto 2026:** datos.gob.ar repetía el valor de junio. Agosto y septiembre 2026 se toman de la página de la SSS, que coincide al centavo con la API de enero 2025 a julio 2026.
- **Validación:** con estas series, la fórmula de la Ley 27.426 reproduce los 8 ajustes oficiales de 2018-2019 y la del DNU 274/2024 reproduce los 29 de julio 2024 a noviembre 2026. Además, la Ley 27.609 acumulada de junio 2021 a marzo 2024 da 553,55 %, la misma cifra que cita la sentencia *Galleta*.

## `tasa_pasiva_bcra.csv`

Tasa pasiva promedio del BCRA para uso de la justicia (Comunicado P 14.290), un valor por día desde el 01/12/2008. Es la tasa de *Spitale* (CSJN, 2004) para los intereses de las deudas previsionales.

| Columna | Contenido |
| --- | --- |
| `fecha` | Día, `AAAA-MM-DD` |
| `valor` | Porcentaje acumulado con capitalización desde el 01/04/1991, con 4 decimales, tal como lo publica el BCRA |

- **Fuente:** [API de estadísticas del BCRA](https://api.bcra.gob.ar/estadisticas/v4.0/monetarias/43), variable 43. Se actualiza con `python scripts/actualizar_series.py`.
- **Uso:** el coeficiente de capital más intereses entre dos fechas es (100 + valor final) / (100 + valor inicial). No se restan los porcentajes: el valor es acumulado desde 1991.
- **Controles de carga:** días consecutivos y valores que nunca bajan.

## Pendiente

- Coeficientes de actualización de remuneraciones (disposiciones de la SSSS) y bases imponibles anteriores a 2024-07: sin ellos el haber inicial solo funciona en modo simulación.
- Movilidad anterior a 2009: aumentos por decreto de 2002 a 2008 y el criterio Badaro (ISBIC) que aplican las sentencias.
- Índice de salarios del INDEC e ISBIC: actualización de remuneraciones con criterio judicial (*Elliff*, ISBIC) y movilidad de 2002 a 2006 (*Badaro*, índice de salarios).
