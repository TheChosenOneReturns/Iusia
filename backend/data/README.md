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

## Pendiente

- Movilidad de julio 2024: la Res. ANSES 320/2024 no la menciona en su articulado. Esa fila queda sin movilidad hasta citar la norma que la fija.
- Coeficientes de actualización de remuneraciones (disposiciones de la SSSS) y series históricas de índices: se suman cuando las necesite el motor (T-04 y T-05).
