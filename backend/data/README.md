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
- Diciembre 2026 coincide con la Res. ANSES 327/2026 (B.O. 01/12/2026): movilidad de 2,17 % (IPC de octubre).

## Cómo agregar un mes

1. Tomar la resolución mensual de ANSES del Boletín Oficial (la lista está en [Actos administrativos de ANSES](https://www.anses.gob.ar/transparencia/toda-la-informacion-sobre-transparencia/actos-administrativos)).
2. Cargarla con `python -m scripts.datos_del_mes montos --haber-minimo … --norma … --publicacion … --fuente-url …`. El script calcula la fila con el IPC de dos meses antes y la cadena, y solo la escribe si el haber mínimo del artículo 1 coincide. Sin el script: agregar la fila al final con los valores de los artículos 1 a 5 y la movilidad de los considerandos.
3. Correr `pytest`: si la cadena no cierra, revisar el número transcripto antes de cambiar nada más.

Los tests no fijan el último mes cargado: la API responde con `version_datos` de la configuración, que los tests fijan en `VERSION_DATOS_DORADA` (`tests/contrato.py`). Sumar un mes no cambia los ejemplos de `contracts/`.

## Actualización mensual

`python -m scripts.datos_del_mes` (desde `backend/`) dice qué tablas faltan y propone la fila de cada una:

| Tabla | Quién la publica | Cómo se carga |
| --- | --- | --- |
| `tasa_pasiva_bcra.csv` | BCRA, cada día hábil | Sola: `scripts/actualizar_series.py` |
| `ipc_nacional.csv` | INDEC, a mediados del mes siguiente | Sola: `scripts/actualizar_series.py` |
| `salarios_indec.csv` | INDEC, unos dos meses y medio después | Sola: `scripts/actualizar_series.py` |
| `ripte.csv` | SSS, con unos dos meses de rezago | Sola, o una fila a mano con la publicación de la SSS si datos.gob.ar se atrasa |
| `montos_mensuales.csv` | ANSES, una resolución por mes | `datos_del_mes montos`, con la fila calculada antes de que salga |
| `bono_previsional.csv` | Un decreto por mes | `datos_del_mes bono` (repite el máximo anterior, o `--maximo`) |
| `indice_remuneraciones.csv` y `disposiciones_indice.csv` | SSSS, una disposición por trimestre | `importar_indice_remuneraciones.py` y `datos_del_mes disposicion`. El informe calcula el valor del escalón con el RIPTE para controlarla |
| `smvm.csv` | Consejo del Salario, cuando resuelve | A mano; el informe dice hasta qué mes cubre |

El job `datos` de `.github/workflows/backend-ci.yml` corre los días hábiles a las 10:30 de Argentina (y a mano desde Actions):

- baja las cuatro series, corre `pytest` y abre un PR desde `claude/datos-al-dia-AAAA-MM-DD-HHMM` (o suma un commit al que ya está abierto), que mergea el humano;
- si GitHub no deja que Actions abra el PR, deja el issue «Datos: series para revisar» (etiqueta `datos`) con el enlace para abrirlo a mano y cómo habilitarlo. La corrida siguiente suma los datos a la misma rama, en lugar de empezar otra, y el issue se cierra cuando el PR existe. La lógica está en `scripts/pr_de_datos.sh`;
- si una API no responde, esa tabla queda como estaba, las demás se actualizan igual, el PR lo avisa y la corrida queda en rojo;
- abre el issue «Datos para cargar a mano», con la etiqueta `datos` y el informe de `datos_del_mes`, y lo cierra cuando todas las tablas quedan al día.

Las tablas se leen al arrancar: después de mergear, hay que construir la imagen y reiniciar el servicio.

## `movilidad_historica.csv`

Una fila por mes con ajuste, de septiembre 2004 a junio 2024 (52 ajustes). De abril 1995 a agosto 2004 no hubo ninguno (Ley 24.463 art. 7 inc. 2). Desde julio 2024 la movilidad está en `montos_mensuales.csv`.

| Columna | Contenido |
| --- | --- |
| `periodo` | Mes del ajuste, `AAAA-MM` |
| `formula` | `ley_24463`, `ley_26417`, `ley_27426`, `decretos_2020`, `ley_27609` o `dnu_274_2024` (transición de abril a junio 2024) |
| `movilidad` | Porcentaje oficial (`5.71` = 5,71 %) |
| `suma_fija` | Importe fijo sumado al haber; solo en marzo 2020 (Decreto 163/2020: 2,3 % + $ 1.500) |
| `tope_aumento` | El aumento no lleva el haber por encima de este monto, y quien ya lo supera no lo recibe. Solo en septiembre 2004 (Decreto 1199/2004 art. 2: $ 1.000) |
| `haber_minimo` | Haber mínimo oficial del mes, cuando sale de la cadena (desde 2009); ancla para validarla |
| `haber_maximo` | Haber máximo oficial del mes (Ley 24.463 art. 9 inc. 3 y Ley 26.417 art. 9). Cargado para los 6 aumentos de 2004 a 2008 y los 18 de la Ley 26.417 |
| `norma`, `fuente_url` | Resolución o decreto que fija el porcentaje y dónde se leyó |

Los meses sin fila dentro de cada régimen no tienen ajuste: la Ley 26.417 era semestral (marzo y septiembre) y los regímenes de 2018 a 2024, trimestrales. Los tests verifican que el haber mínimo de cada ancla, encadenado con estos porcentajes, da el ancla siguiente al centavo, y que el mínimo de marzo 2009 llega al mínimo oficial de noviembre 2026.

- **Ley 24.463 (septiembre 2004 a julio 2008):** seis aumentos generales leídos en su texto oficial.
  - Decreto 1199/2004 art. 2: suplemento del 10 % que no puede superar la diferencia entre $ 1.000 y el haber. Con $ 500 da $ 550, con $ 950 llega a $ 1.000 y con $ 1.200 no suma nada.
  - Decreto 764/2006 art. 1: 11 %. Ley 26.198 art. 45: 13 %. Decreto 1346/2007 art. 1: 12,5 %. Decreto 279/2008 art. 1: 7,5 % en marzo y 7,5 % en julio 2008. Cada uno se aplica sobre el haber del mes anterior, con el suplemento incluido.
  - Los aumentos del haber mínimo de 2003 a 2008 (Decretos 391/2003 a 279/2008) no son movilidad: fijan el mínimo, que está en `montos_1995_2009.csv`. Por eso `haber_minimo` va vacío en estas filas.
  - **Haber máximo:** $ 3.100 (Ley 24.463 art. 9 inc. 3) encadenado con estos aumentos da $ 3.441,00, $ 3.888,33, $ 4.374,37, $ 4.702,45 y $ 5.055,13, y con el 11,69 % de marzo 2009, los $ 5.646,07 de la Res. ANSES 135/2009. La liquidación toma el máximo de cada mes desde septiembre 2004; de abril 1995 a agosto 2004, sin movilidad, usa los mismos $ 3.100.
- **Ley 26.417 (marzo 2009 a septiembre 2017):** los 18 porcentajes y haberes mínimos salen del texto de cada resolución de ANSES (arts. 4 y 5), leído en argentina.gob.ar o en el Boletín Oficial. En los años en que ANSES dictó dos resoluciones el mismo día, la de jubilaciones es la que fija el haber mínimo; la otra es de asignaciones familiares (por ejemplo, 298/2016 y 299/2016, o 34-E/2017 y 33-E/2017).
- **Haber máximo:** el de marzo 2009 ($ 5.646,07, Res. 135/2009 art. 6), encadenado con la misma movilidad, reproduce al centavo los otros 17 máximos de la Ley 26.417 y el de julio 2024 ($ 1.450.654,81). La liquidación de sentencias toma así el máximo de cada mes de 2009 a junio 2024; desde julio 2024 lo lee de `montos_mensuales.csv`.
- **No usar la serie de haber mínimo de datos.gob.ar (`58.1_MP_0_M_24`) para 2009-2017:** tiene meses redondeados a pesos enteros (770, 1.434, 2.477, 4.299) y valores derivados de ellos que no coinciden con las resoluciones. Los mínimos de las resoluciones, en cambio, cierran la cadena al centavo de $ 770,66 (marzo 2009) a $ 7.660,42 (marzo 2018).

## `badaro.csv`

Variaciones anuales del índice de salarios, nivel general (INDEC), para el criterio Badaro: una fila por año, de 2002 a 2006, en el mes en que se aplica.

| Columna | Contenido |
| --- | --- |
| `periodo` | Enero del año siguiente al de la variación |
| `anio` | Año de la variación |
| `indice_inicial`, `indice_final` | Índice de diciembre del año anterior y del año, a un decimal (base IV trimestre 2001 = 100), como en la pauta de ANSES. Para 2002 parte de la base 100 |
| `indec_inicial`, `indec_final` | El mismo índice exacto del INDEC, a dos decimales. Para 2002 parte de diciembre 2001 (99,87) |
| `nota` | Aclaración |

Un tramo Badaro usa la pauta por defecto (`indice_badaro: pauta_anses`) o el índice exacto (`indec`). Los dos aplican cada variación en el mismo mes.

- **Fallo:** CSJN, "Badaro" (26/11/2007), parte resolutiva. El haber se ajusta "a partir del 1° de enero de 2002 y hasta el 31 de diciembre de 2006, según las variaciones anuales del índice de salarios, nivel general" del INDEC. Se autoriza a deducir lo pagado por el Decreto 764/06. El considerando 17 cita una variación salarial del 88,57 % en el período.
- **Pauta de ANSES Prev-24-25/10** (vigente desde el 25/01/2010, leída en una copia pública):
  - cada variación va en enero del año siguiente: 107,5 / 100 en 2003, 120,4 / 107,5 en 2004, 131,7 / 120,4 en 2005, 158,4 / 131,7 en 2006 y 188,3 / 158,4 en 2007;
  - en enero 2007 suma además el 13 % de la Ley 26.198 "sobre el haber del 01/2007".
  - El motor sigue esa pauta. Los aumentos oficiales del tramo (suplemento del Decreto 1199/2004 y 11 % del Decreto 764/2006) no se suman, y la norma de esos meses dice qué reemplaza.
- **Contraste con el INDEC:**
  - El informe de prensa del INDEC del 07/02/2005 ([`salarios_02_05.pdf`](https://biblioteca.indec.gob.ar/bases/minde/salarios_02_05.pdf)) publica el nivel general al último día de cada mes, con base IV trimestre 2001 = 100: diciembre 2001 = 99,87, 2002 = 107,45, 2003 = 120,42 y 2004 = 131,65. Diciembre 2005 (158,39) y 2006 (188,32) salen de la serie empalmada ([`serie_is_2012.xls`](https://www.indec.gob.ar/ftp/cuadros/sociedad/serie_is_2012.xls)).
  - Redondeados a un decimal, los diciembres de 2002 a 2006 dan los de la pauta. Los tests lo controlan.
  - De 99,87 a 188,32 hay 88,57 %, la cifra del fallo. La pauta de ANSES, que parte de 100 y usa un decimal, da 88,30 %.

## `bono_previsional.csv`

Un decreto por mes con bono previsional, desde abril 2020. Tuvo varios nombres: "subsidio extraordinario" (2020-2022), "refuerzo de ingreso previsional" (2022-2023), "ayuda económica previsional" (enero a junio 2024) y "bono extraordinario previsional" (desde julio 2024).

| Columna | Contenido |
| --- | --- |
| `periodo` | Mes en que se paga |
| `maximo`, `umbral` | Monto máximo del decreto (art. 1) y umbral del primer tramo. El umbral es obligatorio hasta junio 2024; desde julio 2024 el decreto remite al haber mínimo del art. 125 de la Ley 24.241, que sale de `montos_mensuales.csv` |
| `maximo_2`, `umbral_2` | Segundo tramo, solo de septiembre 2022 a agosto 2023: monto menor hasta dos haberes mínimos |
| `decreto`, `articulos`, `modificado_por` | Número del decreto, artículos que fijan los montos y los topes, y el decreto que cambió los arts. 3 y 4 (abril 2024: Decreto 282/2024) |
| `fuente_url`, `nota` | Texto oficial y aclaración |

- **Fórmula:** cada tramo da máx(0; mín(B; U + B − H)), con H el haber más el suplemento del art. 125 bis, y el bono es el mayor de los tramos.
  - Con un tramo: completo hasta U y, por encima, hasta U + B.
  - Con dos tramos se reproduce exacto cada decreto: monto pleno, franja de compensación, segundo monto y segunda franja.
  - No integra el haber ni se computa para ningún otro concepto.
- **Decretos leídos en su texto oficial:**
  - 309/2020, 218/2021, 481/2021, 855/2021, 180/2022 y 215/2022;
  - los de dos tramos, 532/2022, 788/2022, 105/2023 y 282/2023;
  - 442/2023, 626/2023, 116/2023, 81/2024 y los 34 de marzo 2024 a diciembre 2026, cuyos números y enlaces salen de los informes mensuales de [Indicadores Monetarios de la Seguridad Social](https://www.argentina.gob.ar/trabajo/seguridadsocial/imss) (SSS). El informe de febrero 2026 enlaza otro aviso: el Decreto 65/2026 está en el Boletín Oficial del 29/01/2026.
- **Validación (test):**
  - cada umbral es el haber mínimo del mes, salvo abril y mayo 2021 (1,5 mínimos) y agosto 2021 y mayo 2022 (2 mínimos);
  - cada umbral del segundo tramo es dos mínimos.
- **Abril 2020:** era solo para quien cobraba un único beneficio (art. 2 del Decreto 309/2020).
- **Cobertura:** son todos los decretos de bono previsional que se encontraron desde abril 2020, en el Boletín Oficial y en los informes de la SSS. Si aparece otro, se suma con su texto oficial.

## `smvm.csv`

Salario mínimo, vital y móvil mensual (jornada completa, Ley 24.013 art. 140), una fila por cambio. Cada fila rige hasta la siguiente. Lo usa el suplemento del art. 125 bis de la Ley 24.241.

| Columna | Contenido |
| --- | --- |
| `periodo` | Primer mes en que rige |
| `smvm` | Monto mensual |
| `norma`, `fuente_url`, `nota` | Resolución del Consejo Nacional del Empleo, la Productividad y el Salario Mínimo, Vital y Móvil, con el inciso del art. 1 |

- **Desde julio 2017:** el valor de diciembre 2017, cuando entró en vigor el art. 125 bis (29/12/2017), y cada cambio hasta abril 2027. Son 74 filas.
- **Resoluciones leídas en su texto oficial:**
  - de 2017 a 2023: 3-E/2017, 3/2018, 1/2019, 6/2019, 4/2020, 4/2021 (texto según las Res. 5/2021 y 6/2021), 11/2021, 4/2022 (incisos b y c según la Res. 6/2022), 11/2022, 15/2022, 5/2023, 10/2023 y 15/2023;
  - desde 2024: 4/2024, 9/2024, 13/2024, 17/2024, 5/2025, 9/2025 y 4/2026, las que citan los informes de la SSS en cada mes.
- **Contraste:** los 118 meses de julio 2017 a abril 2027 coinciden con la serie de la Secretaría de Trabajo en datos.gob.ar (`57.1_SMVMM_0_M_34`).
- **Citas:** las filas anteriores a 2024 citan el art. 1, sin el inciso cuando no se verificó.
- **Res. 1/2019:** adelantó a marzo 2019 los $ 12.500 que la Res. 3/2018 fijaba para junio, en lugar de los $ 11.900 de marzo.
- **Meses sin resolución nueva:** junio 2024, noviembre 2024, y septiembre y octubre 2025 siguen con el valor anterior.
- **Res. 4/2024 inc. b:** el texto dice "marzo de 2023"; es marzo 2024, porque la resolución es de febrero 2024 y la SSS lo aplica en marzo 2024.
- **Res. 9/2025:** rige desde noviembre 2025, aunque se publicó el 3/12/2025.

## `zona_austral.csv`

Coeficiente de la bonificación por zona austral (Ley 19.485 art. 1), una fila por cambio del coeficiente o de las zonas. Cada fila rige hasta la siguiente. Lo usan el haber inicial y la movilidad cuando la solicitud informa `zona_austral` (T-67).

| Columna | Contenido |
| --- | --- |
| `periodo` | Primer mes en que rige |
| `coeficiente` | 1.20 o 1.40 |
| `zonas` | Las zonas del contrato (`ZonaAustral`), separadas por `\|` |
| `norma`, `fuente_url`, `nota` | La norma que fija el coeficiente o suma la zona, y por qué la fila empieza ese mes |

- **Textos leídos:** InfoLEG y el portal de normativa no respondían el 06/12/2026 (502 y 500), así que se leyeron sus copias de archive.org:
  - Ley 19.485, texto actualizado de InfoLEG: art. 1 sustituido por el Decreto 1472/2008 art. 15 (B.O. 16/9/2008), con coeficiente 1,40 en Río Negro, Neuquén, Chubut, Santa Cruz, La Pampa, Tierra del Fuego e Islas del Atlántico Sur y el partido de Carmen de Patagones;
  - Decreto 1472/2008, art. 15 y sin artículo de vigencia;
  - Res. ANSES 637/2006: el texto original fijaba 1,20, y La Pampa y Patagones la tienen desde el 30/11/2004 (Ley 25.955).
- **Leídas en el Boletín Oficial:** Res. ANSES 918/2024 art. 4 (más de 90 días fuera del país hacen perder la bonificación) y el anexo de la Res. SSS 25-E/2017, punto 5 (con el suplemento del art. 125 bis, el 82 % del SMVM se incrementa antes en el porcentaje de la zona).
- **Meses de inicio:** la tabla toma el primer mes completo de vigencia. La Pampa y Patagones, diciembre 2004. El 1,40, octubre 2008: el decreto no fija vigencia, así que rige a los ocho días de publicado (Código Civil art. 2). No se verificó en qué mes lo liquidó ANSES.
- **Fuera de la tabla:** la bonificación en el retiro por invalidez, la pensión y la liquidación de sentencias.

## `monedas.csv`

Las monedas de curso legal desde 1881, una fila por moneda. Con ellas el conversor (`POST /v1/conversion-moneda`, T-235) lleva un importe viejo a pesos, y el haber inicial, el retiro y la pensión pasan cada remuneración desde la moneda en que se cargó (`Remuneracion.moneda`, T-238).

| Columna | Contenido |
| --- | --- |
| `desde` | Primer día en que rige |
| `moneda` | El código del contrato (`Moneda`) |
| `unidades_anterior` | Cuántas unidades de la moneda anterior hacen una de esta; vacío en la primera |
| `norma`, `fuente_url`, `nota` | La norma del cambio, su texto y de dónde sale la fecha |

- **Textos leídos el 22/12/2026, en argentina.gob.ar:** Ley 18.188, Ley 22.707, Decreto 1096/85 y Decreto 2128/91.
- **Fechas:** las leyes 18.188 y 22.707 dejaron la fecha a un decreto, cuyo texto no se leyó. Las que rigieron, 01/01/1970 y 01/06/1983, son las de la [historia de los billetes del BCRA](https://www.bcra.gob.ar/billetes-y-monedas-emisiones-anteriores/). Los dos decretos fijan la suya.
- **Junio de 1985:** rigieron dos monedas, pesos argentinos hasta el 14 y australes desde el 15. La API pide que se diga cuál.
- **Fuera de la tabla:** la escala de conversión del Decreto 1096/85 (arts. 4 a 6), para deudas a plazo. El art. 7 dejó afuera de ella a las remuneraciones y las prestaciones previsionales de junio de 1985.
- **Los índices ya están en pesos:** el de remuneraciones y el ISBIC no saltan en los cambios de moneda. Por eso una remuneración anterior a 1992 se pasa a pesos antes de actualizarla, y sin redondear: $a 27.000 de 1984 son $ 0,0027.
- **Regla de frescura:** `por_norma`: cambia solo con una norma nueva.

## `actividades_diferenciales.csv`

Actividades del régimen de tareas penosas que no son del Decreto 4257/68: una fila por actividad, con la edad y los años de su norma (`docs/regimenes-especiales.md`, 5.4). Todas usan prorrateo y el haber general. Las lee `tablas/actividades_diferenciales.py` y el motor las suma al catálogo después del Decreto 4257/68 (T-122). Las del Decreto 4257/68, construcción, rural, discapacidad y ceguera tienen reglas propias y siguen en `motor/regimenes_diferenciales.py`.

| Columna | Contenido |
| --- | --- |
| `codigo` | El código del contrato (`ActividadDiferencial`); uno nuevo se suma también a `motor/tipos.py` y al enum del contrato, en el mismo orden |
| `actividad` | Descripción para la pantalla |
| `edad_varon`, `edad_mujer`, `anios_varon`, `anios_mujer` | Los límites de la norma, en años |
| `sexos` | Vacío para los dos; `mujer` o `varon` si la norma es para uno solo (con el otro, 422) |
| `modalidad` | `dependencia` o `autonomo`; el camionero tiene una fila por modalidad |
| `norma`, `norma_prorrateo`, `fuente_url` | La norma, el artículo que prorratea y el texto en el portal de normativa |
| `contribucion`, `contribucion_norma`, `contribucion_url` | La contribución adicional, informativa; vacías si la norma no la prevé o no se verificó |

- **Textos leídos:** los decretos, en el portal de normativa de argentina.gob.ar (`norma-N/texto`), y el anexo del Decreto 633/2018 en el Boletín Oficial, que restablece en 2 puntos las contribuciones de las actividades que lista.
- **Afuera por ahora:** el Decreto 5912/72 (estibadores) y las normas sin leer. Van con `requisitos_diferenciales`.
- **Regla de frescura:** `por_norma`: cambia solo con una norma nueva.

## `ipc_nacional.csv` y `ripte.csv`

Series mensuales desde diciembre 2016, con columnas `periodo`, `valor` y `fuente`.

| Serie | Fuente | Unidad |
| --- | --- | --- |
| IPC nivel general nacional | INDEC, serie `148.3_INIVELNAL_DICI_M_26` de [Series de Tiempo](https://apis.datos.gob.ar/series/api/series/?ids=148.3_INIVELNAL_DICI_M_26&format=csv) | Índice dic-2016 = 100 |
| RIPTE | Secretaría de Seguridad Social, serie `158.1_REPTE_0_0_5` de Series de Tiempo, más filas tomadas de la [página oficial del RIPTE](https://www.argentina.gob.ar/trabajo/seguridadsocial/ripte) | Pesos |

- Se actualizan con `python scripts/actualizar_series.py` (desde `backend/`). Las filas cargadas a mano, con fuente que no empieza con `datos.gob.ar`, tienen prioridad sobre la API.
- **RIPTE de agosto 2026:** datos.gob.ar repetía el valor de junio. Agosto y septiembre 2026 se toman de la página de la SSS, que coincide al centavo con la API de enero 2025 a julio 2026.
- **Validación:** con estas series, la fórmula de la Ley 27.426 reproduce los 8 ajustes oficiales de 2018-2019 y la del DNU 274/2024 reproduce los 30 de julio 2024 a diciembre 2026. Además, la Ley 27.609 acumulada de junio 2021 a marzo 2024 da 553,55 %, la misma cifra que cita la sentencia *Galleta*.

## `salarios_indec.csv` y `salarios_indec_2001.csv`

Índice de salarios del INDEC, nivel general, con columnas `periodo`, `valor` y `fuente`. Son dos series y no se unen.

| Serie | Meses | Fuente | Unidad |
| --- | --- | --- | --- |
| `salarios_indec` (actual) | Desde octubre 2016 | [`indice_salarios.csv`](https://www.indec.gob.ar/ftp/cuadros/sociedad/indice_salarios.csv), columna `IS_indice_total` | Índice octubre 2016 = 100 |
| `salarios_indec_2001` (anterior) | De octubre 2001 a octubre 2015 | [`serie_is_2012.xls`](https://www.indec.gob.ar/ftp/cuadros/sociedad/serie_is_2012.xls), hoja «Serie histórica IS», columna «Nivel general» | Índice cuarto trimestre de 2001 = 100 |

- **Por qué no se unen:** el INDEC no publicó el nivel general entre noviembre 2015 y septiembre 2016, porque faltaba el sector no registrado. Tampoco hay un empalme: no está en las planillas, en el informe de prensa de diciembre 2026 ni en la [metodología](https://www.indec.gob.ar/ftp/cuadros/sociedad/cvs_metodologia.pdf). El total del sector registrado sí cubre ese año, pero encadenarlo sería un criterio de Iusia.
- **Con reservas:** el informe de prensa dice que las series publicadas después del primer trimestre de 2007 y hasta fin de 2015 hay que tomarlas con reservas. La API lo dice en la `nota` de la serie anterior, y el actualizador, si la cuenta usa meses desde enero 2007. El INDEC habla de la fecha de publicación; tomar los meses desde enero es la lectura prudente.
- **Serie actual:** se actualiza con `scripts/actualizar_series.py`. Si el INDEC no responde, sale de datos.gob.ar (`149.1_TL_INDIIOS_OCTU_0_21`), que trae los mismos valores unos dos meses después. El 23/12/2026 coincidían los 119 meses en común.
- **Serie anterior:** está cerrada. El archivo la trae con todos los decimales y base abril 2012 = 100. Cada valor se dividió por su coeficiente de empalme (0,17339436815092246) y se redondeó a dos decimales, que es como el INDEC la publicaba mes a mes. Archivo leído el 23/12/2026, SHA-256 `edbacc4257884e9c74c28e25c7f3b615b7fe215c73281cbf1e0dd57831e2e7bc`.
- **Validación:** los diciembres de 2001 a 2006 son los de `badaro.csv`, y de punta a punta suben el 88,57 % que cita el fallo. Diciembre 2004 da el 31,65 % del [informe de prensa del 07/02/2005](https://biblioteca.indec.gob.ar/bases/minde/salarios_02_05.pdf).

## `tasa_pasiva_bcra.csv`

Tasa pasiva promedio del BCRA para uso de la justicia (Comunicado P 14.290), un valor por día desde el 01/04/1995 (primer mes con movilidad cargada). Es la tasa de *Spitale* (CSJN, 2004) para los intereses de las deudas previsionales.

| Columna | Contenido |
| --- | --- |
| `fecha` | Día, `AAAA-MM-DD` |
| `valor` | Porcentaje acumulado con capitalización desde el 01/04/1991, con 4 decimales, tal como lo publica el BCRA |

- **Fuente:** [API de estadísticas del BCRA](https://api.bcra.gob.ar/estadisticas/v4.0/monetarias/43), variable 43. Se actualiza con `python scripts/actualizar_series.py`.
- **Uso:** el coeficiente de capital más intereses entre dos fechas es (100 + valor final) / (100 + valor inicial). No se restan los porcentajes: el valor es acumulado desde 1991.
- **Controles de carga:** días consecutivos y valores que nunca bajan.

## `tasas_arca.csv`

Tasas de interés resarcitorio (Ley 11.683 art. 37) y punitorio (art. 52) de ARCA, una fila por período desde el 02/04/1991, el primer período del régimen actual de la tabla de ARCA. Las usan `/v1/intereses` y `/v1/liquidacion` con `tasa` `arca_resarcitorio` o `arca_punitorio` (T-100).

| Columna | Contenido |
| --- | --- |
| `desde` | Primer día en que rige, `AAAA-MM-DD`. Cada fila rige hasta el día anterior a la siguiente; la última, hasta que una norma la cambie |
| `resarcitorio`, `punitorio` | Tasa mensual en porcentaje, con 2 decimales. La diaria es la mensual / 30 |
| `norma` | La resolución del período, como la nombra la tabla de ARCA |
| `fuente_url` | La tabla oficial de ARCA |
| `nota` | Observaciones |

- **Fuente:** [ARCA, cálculo de intereses: evolución de tasas de intereses](https://serviciosweb.afip.gob.ar/genericos/calculoInteres/punitorios.aspx). Las 38 filas coinciden con esa tabla, leída el 12/12/2026.
- **Normas leídas en el Boletín Oficial:**
  - [Res. MH 598/2019](https://www.boletinoficial.gob.ar/detalleAviso/primera/211626/20190718): tasa del trimestre según la del Banco Nación (arts. 1 y 2), publicada por la AFIP (art. 6); tasa diaria = mensual / 30 (art. 7); cada régimen en su período (art. 8). BlueCorp la cita como «Res. 589/2019».
  - [Res. ME 559/2022](https://www.boletinoficial.gob.ar/detalleAviso/primera/270211/20220825): 5,91 % y 7,37 % desde el 01/09/2022.
  - [Res. ME 3/2024](https://www.boletinoficial.gob.ar/detalleAviso/primera/301982/20240122): tasa del bimestre según la del Banco Nación, desde el 01/02/2024.
  - [Res. ME 199/2025](https://www.boletinoficial.gob.ar/detalleAviso/primera/322057/20250228): 4 % y 5 % desde el 01/03/2025.
  - [Res. ME 823/2025](https://www.boletinoficial.gob.ar/detalleAviso/primera/327432/20250625): 2,75 % y 3,50 % desde el 01/07/2025.
- **Las demás normas** (de la Res. SIP 25/1991 a la Res. MH 50/2019) y las tasas variables de cada trimestre o bimestre salen de la tabla de ARCA, que cita la norma de cada período.
- **Cuenta:** la de la calculadora oficial de ARCA (`motor/criterios_interes.py`). En 12.024 casos al azar dio lo mismo que su JavaScript, salvo en los tramos cuyo interés termina justo en medio centavo: ARCA redondea en coma flotante y la API, mitad hacia arriba.
- **Cuándo actualizar:** cuando una resolución nueva cambie las tasas. ARCA publica las tasas vigentes en la misma página.
- **Controles de carga:** fechas crecientes, dos decimales, norma y fuente en cada fila.

## `indice_remuneraciones.csv`

Índice combinado para actualizar las remuneraciones del haber inicial (Ley 26.417 art. 2, en los textos de la Ley 27.426 art. 3 y de la Ley 27.609 art. 4), tal como lo publica la Subsecretaría de Seguridad Social.

| Columna | Contenido |
| --- | --- |
| `periodo` | `AAAA` de 1950 a 1969 (valor anual) y `AAAA-MM` desde 1970-01 |
| `indice` | Valor del anexo, con punto decimal y sin ceros finales |

- **Fuente:** [anexo IF-2026-104938317-APN-DNPSS#MCH](https://servicios.infoleg.gob.ar/infolegInternet/anexos/430000-434999/431952/disp15-1.pdf) de la Disposición SSSS 15/2026, para altas desde diciembre 2026 (Res. ANSES 327/2026 art. 6). Llega hasta 2027-02.
  - Repite, valor por valor, la serie del [anexo de la Disposición SSSS 10/2026](https://servicios.infoleg.gob.ar/infolegInternet/anexos/425000-429999/428831/disp10ss.pdf) (Res. ANSES 304/2026 art. 6) y suma diciembre 2026 a febrero 2027.
  - Cada alta cita la disposición que rige para su mes: hasta noviembre 2026, la 10/2026; desde diciembre, la 15/2026. Están en `disposiciones_indice.csv` (`desde`, `disposicion`, `anexo`, `fuente_url`): la primera fila va sin `desde` y rige para los meses anteriores a la segunda.
  - Errata: el anexo de la 15/2026 dice "dic-2027" entre nov-2026 y ene-2027. El importador la corrige y lo avisa.
- **Coeficiente:** índice del mes de adquisición del derecho (el que sigue al cese) dividido por el índice del mes devengado (Res. SSS 2-E/2018 art. 3). Un cese el 31/08 toma septiembre; uno el 29/11, noviembre; uno el 30/11, diciembre.
- **Publicación:** `GET /v1/indices/remuneraciones` y `POST /v1/actualizacion` con `serie: remuneraciones` (T-91) sirven los meses desde 1970-01, sin los valores anuales, y citan la disposición: la serie, la última; el actualizador, la que rige para el mes de destino (`IndiceRemuneraciones.serie`).
- **Ceses cubiertos:** del 28/02/2009 (primeros índices de la Ley 26.417, Res. ANSES 135/2009 art. 2) al 27/02/2027. Los ceses anteriores usaban los coeficientes de la Res. ANSES 140/95 y sus empalmes, que no están cargados.
- **Tramos de la serie:**
  - 2009-03 a 2017-09: sube exactamente por los 18 porcentajes de movilidad de la Ley 26.417 y queda quieta entre ajustes.
  - 2018 a 2020: RIPTE del trimestre cerrado seis meses antes (anexo III de la Res. SSS 2-E/2018).
  - Marzo 2021: ajuste único por el RIPTE de junio a diciembre 2020.
  - Desde junio 2021: RIPTE del trimestre anterior.
- **Validación:**
  - La serie coincide valor por valor con cinco anexos oficiales:
    - Res. ANSES 176-E/2017 (ceses desde el 31/08/2017, 597 períodos);
    - Res. SSS 27/2019 (622 períodos);
    - Res. SSS 27/2020 (634 períodos);
    - Res. SSS 3/2021 (636 períodos);
    - Disp. SSSS 10/2026.

    Los anexos no revisan valores anteriores.
  - Los anexos de la Res. ANSES 135/2009 están escaneados y cifrados y no se pudieron leer. Los de 2010-2016 tampoco se contrastaron. Para esos ceses se apoya en el anexo de 2017 y en que la serie sube exactamente por la movilidad de la Ley 26.417.
  - De 2018 a 2020, cada salto trimestral es el RIPTE con seis meses de rezago. El anexo I de la Res. SSS 2-E/2018 no se leyó: solo está en la edición web del Boletín Oficial.
  - Desde junio 2021, cada salto trimestral es la variación del RIPTE del trimestre anterior (metodología del anexo I de la Res. SSS 3/2021).
- **Importación:** `pdftotext -raw anexo.pdf anexo.txt` y después `python scripts/importar_indice_remuneraciones.py anexo.txt`. El PDF trae una segunda capa de texto sin período, que el script descarta. En enero 2019 pdftotext separa la etiqueta del valor, y el script la recupera.

## `montos_historicos.csv`

Montos de cada resolución de ANSES de marzo 2009 a junio 2024, una fila por resolución. Cada fila rige hasta la siguiente. Desde julio 2024 los montos están en `montos_mensuales.csv`. Es la fuente de los montos del mes de alta del haber inicial y de las bases imponibles máximas del promedio.

| Columna | Contenido |
| --- | --- |
| `periodo` | Primer mes en que rige la resolución |
| `haber_minimo`, `haber_maximo` | Ley 26.417 arts. 8 y 9 |
| `base_imponible_minima`, `base_imponible_maxima` | Ley 24.241 art. 9 |
| `pbu` | Prestación Básica Universal, Ley 24.241 art. 19 |
| `norma`, `nota`, `fuente_url` | Resolución, aclaración si el texto tiene erratas, y dónde se leyó |

- **Fuente:** las 46 resoluciones, leídas en argentina.gob.ar o en el Boletín Oficial. Son las mismas que fijan la movilidad de 2009-2017 y, desde 2018, las resoluciones de montos que acompañan a cada movilidad.
- **Validación:**
  - Cada haber mínimo y máximo sale al centavo de encadenar el anterior con la movilidad, incluida la suma fija de marzo 2020.
  - Bases y PBU: cada salto coincide con la movilidad del mes, con diferencias menores que el redondeo al centavo. Hay dos excepciones documentadas:
    - marzo 2020: las bases subieron 9,38 % por RIPTE (Res. MTEySS 139/2020, citada en la Res. ANSES 76/2020);
    - marzo 2021: el Decreto 104/2021 fijó la PBU al integrar la suma fija de $ 1.500 de 2020.
  - Junio 2024 × 1,0418 da los montos de julio 2024 de `montos_mensuales.csv`.
- **Erratas de los textos oficiales:**
  - La Res. 135/2009 escribe la PBU como $ 364,10 en números y "con once centavos" en letras. Se toman los números, que son los que siguen la movilidad.
  - La Res. 58/2011 enumera las bases mínima y máxima en orden inverso.
- **No se encadenan:** las bases y la PBU no salen de encadenar la movilidad redondeada (en 2020-2021 se apartan). Por eso se cargan las 46 resoluciones.

## `montos_1995_2009.csv`

Haber mínimo, haber máximo y PBU del mes de alta de abril 1995 (Ley 24.463) a febrero 2009, **tal como los liquidaba ANSES**. Una fila por cambio; cada una rige hasta la siguiente. Las bases imponibles de la misma época salen de `bases_imponibles_1994_2009.csv`.

| Columna | Contenido |
| --- | --- |
| `periodo` | Primer mes en que rige |
| `haber_minimo`, `haber_maximo`, `pbu` | Montos |
| `cita_haberes`, `cita_pbu` | Normas que se citan en la trazabilidad |
| `nota`, `fuente_url` | Aclaración y enlace a la norma que cambió en esa fila |

- **Normas leídas en su texto oficial:**
  - mínimo de $ 150: Decreto 525/1995 art. 1;
  - máximo de $ 3.100: Ley 24.463 art. 9 inc. 3;
  - mínimos de 2003 a 2008: Decretos 391/2003, 1194/2003, 683/2004, 1199/2004 (art. 3, el suplemento integra el mínimo: $ 308), 748/2005, 764/2006, 1346/2007 y 279/2008, y Ley 26.198 art. 46;
  - aumentos del máximo: Decreto 764/2006 (+11 %), Decreto 1346/2007 (+12,5 %) y Decreto 279/2008 (+7,5 % y +7,5 %).
- **PBU:**
  - Es 2,5 AMPO hasta 1997 (AMPO de cada semestre: base máxima de la época / 60) y 2,5 MOPRE de $ 80 = $ 200 después.
  - La Ley 26.417 art. 4 la fija en $ 326, pero la Res. SSS 6/2009 art. 5 la hace efectiva recién en marzo 2009, con la movilidad. Por eso la Res. ANSES 135/2009 publica $ 364,10, que son los $ 326 × 1,1169 truncados al centavo.
- **Valor derivado:** el máximo de enero 2007 ($ 3.888,33) aplica el 13 % de la Ley 26.198 art. 45, que el texto no enuncia para el máximo. Sin ese aumento, la cadena $ 3.100 → $ 5.646,07 (Res. ANSES 135/2009) no cierra; con él cierra al centavo.
- **Criterio ANSES y advertencia:** cada alta anterior a marzo 2009 devuelve una advertencia, por tres motivos que quedan pendientes de revisión jurídica:
  - la PBU va sin actualizar;
  - el resultado no incluye el suplemento por movilidad del Decreto 1199/2004 (10 % del haber, hasta $ 1.000);
  - no incluye los aumentos de 2006 a 2008 que ANSES pagaba como complemento del haber inicial (Decreto 1346/2007 art. 1).
- **Mínimo de septiembre 2005 a mayo 2006:** el legal, $ 350. Los $ 390 de la serie de datos.gob.ar suman el subsidio de $ 40 del Decreto 1273/2005.

## `bases_imponibles_1994_2009.csv`

Bases imponibles mínima y máxima (Ley 24.241 art. 9) de febrero 1994, cuando empezó el tope, a febrero 2009. Desde marzo 2009 están en `montos_historicos.csv`. Una fila por norma; cada una rige hasta la siguiente.

| Columna | Contenido |
| --- | --- |
| `periodo` | Primer mes devengado en que rigen |
| `base_imponible_minima` | Vacía en febrero y marzo 1994, antes de que existiera la base mínima |
| `base_imponible_maxima`, `norma`, `fuente_url` | Tope, norma y dónde se leyó |

- **Fuente:** la tabla de la Circular ANSES DPA 26/21, reproducida por [un sitio de terceros](https://ejbombellisuarez.com.ar/ok/index.php/es/normativa/240-circular-26-21-anses-dpa-sistema-integrado-previsional-argentino-sipa-base-imponible-relacion-de-dependencia-reemplaza-a-la-circular-dpa-n-07-21). Sus filas de 2009 a 2021 coinciden con las 46 resoluciones verificadas de `montos_historicos.csv`.
- **Topes leídos en la norma oficial:**
  - Ley 26.222 art. 9: 75 MOPRE desde abril 2007.
  - Decreto 1346/2007 art. 5: 84,375 MOPRE desde septiembre 2007.
  - Decreto 279/2008 art. 5: 90,70 y 97,50 MOPRE desde marzo y julio 2008.
  - Las resoluciones SSS de 1995 se leyeron en su resumen de argentina.gob.ar. Los textos de los años 90 no están publicados ahí.
- **Validación:**
  - Hasta marzo 2007 el máximo es 60 AMPO (o MOPRE) y el mínimo 3, así que el máximo es siempre 20 veces el mínimo.
  - Desde 1997 el MOPRE vale $ 80, y los topes de 2007-2008 son las veces de MOPRE de cada norma.
  - Las bases de julio 2008, por 1,1169, dan las de la Res. ANSES 135/2009.

## `isbic.csv`

Índice de Salarios Básicos de la Industria y la Construcción, personal no calificado: el índice que fijaron *Elliff* (CSJN, 2009) y *Blanco* (CSJN, 2018) para actualizar las remuneraciones hasta febrero 2009.

| Columna | Contenido |
| --- | --- |
| `periodo` | `AAAA-MM`, de 1988-01 a 2016-09 |
| `indice` | Base 1988 = 100, como lo publica la Secretaría de Seguridad Social |
| `provisorio` | `si` desde septiembre 2015 |

- **Fuente:** [serie oficial](https://www.argentina.gob.ar/sites/default/files/indice_isbic.pdf) de la [página del ISBIC](https://www.argentina.gob.ar/trabajo/seguridadsocial/isbic), informe de septiembre 2016.
- **Por qué la columna de personal no calificado:** es la que usaron las resoluciones ANSES 63/94 y 140/95, según el informe metodológico de la misma Secretaría.
- **Importación:** `pdftotext -raw indice_isbic.pdf isbic.txt` y después `python scripts/importar_isbic.py isbic.txt`. El documento escribe "Setiembre" en 1993 y 1999, y el script lo acepta.
- **Validación:** el script verifica que las variaciones mensuales publicadas coincidan con los índices. Todas coinciden de 1988 a 2009. Después, el documento publica 0,1 % en marzo 2015 cuando los índices suben 0,25 %; queda informado, y ese mes no lo usa el criterio judicial.
- **Uso en el motor:** coeficiente = ISBIC del mes de cese (o de 02/2009, si el cese es posterior) / ISBIC del mes. Con cese posterior a 02/2009 se multiplica por índice oficial del cese / índice oficial de 02/2009.
- **Magnitud:** hasta febrero 2009, el ISBIC multiplica un sueldo de enero 1995 por 5,37, y el índice oficial por 2,58. Para 2005 la relación es 2,99 contra 2,18.

## Pendiente

- Coeficientes para ceses anteriores al 28/02/2009 (Res. ANSES 140/95 y empalmes) y la disposición SSSS para ceses desde el 30/11/2026, que todavía no se publicó.
- Movilidad anterior a abril 1995 (Ley 18.037, Ley 24.241 y criterios Chocobar y Sánchez).
- Criterio de la movilidad anterior a 2009 (#105): índice de Badaro de la pauta de ANSES o exacto del INDEC, mes de cada variación, suplemento del Decreto 1199/2004 dentro del tramo y haber mínimo garantizado.
- Haber máximo de abril 1995 a agosto 2004 ($ 3.100) en la liquidación, que hoy empieza en septiembre 2004.
- ISBIC anterior a 1988, para ceses de 1995 a 1997 (su promedio empieza antes de 1988).
- Revisión jurídica de los montos de 1995 a 2009 (PBU actualizada o no, suplementos y complementos de 2004-2008) y montos de altas de julio 1994 a marzo 1995, antes de la Ley 24.463.
