# Regímenes especiales, Mendoza y fallos de movilidad: cómo se calculan y dónde están en Iusia

**Para:** el humano y antigravity. **Fecha:** 2026-12-16. **Preparado por:** claude, a pedido del humano.

Reafirma la investigación de [`regimenes-especiales.md`](regimenes-especiales.md) con tres agregados: qué regímenes son los más usados, qué pasa en Mendoza y cómo se calculan *Galletta*, *Cortés* y los demás fallos de movilidad. Cada cuenta dice si Iusia ya la hace y en qué archivo. El PDF con los cálculos que va a pasar el humano se compara contra este documento.

Los ejemplos son ficticios. **[no verificado]** marca lo que no se leyó en su texto original.

## 1. Resumen

- **Las fórmulas de los cinco regímenes especiales que ya están en Iusia se mantienen.** Nada de lo leído las contradice.
- **Faltan dos regímenes que el plan no tenía:** Luz y Fuerza, el segundo más numeroso, y Yacimientos Carboníferos Río Turbio. Los dos suman un suplemento al haber general, y el plan decía que Luz y Fuerza cobraba el haber general.
- **En Mendoza, *Cortés* es el fallo que más sube el haber.** Iusia no lo propone, aunque hoy se puede cargar a mano como regla del título (sección 5.3).
- ***Galletta* ya está implementado, pero aplicado solo no mejora el haber.** Con la fórmula literal, el haber de junio 2024 queda 6,77 % por debajo de lo que pagó la ley, y rige el piso legal (sección 5.2).
- ***Guzmán* quita la deducción del 15 % a los docentes.** Iusia la quita solo si se carga una sentencia: no la ofrece como reclamo.

## 2. Qué regímenes son los más usados

Beneficios que pagó ANSES en septiembre de 2026 ([Estadísticas de la Seguridad Social, cuadro 2.3.8](https://www.argentina.gob.ar/sites/default/files/estadisticas_de_seguridad_social_pasivos_09-2026.xlsx)) y altas de jubilación de 2025 (cuadro 2.8.5.c):

| Régimen | Beneficios | Haber medio | Altas 2025 | En Iusia |
| --- | ---: | ---: | ---: | --- |
| Docentes no universitarios | 208.278 | $ 2.547.066 | 15.562 | Sí |
| Policía y penitenciarios de provincias transferidas | 53.029 | $ 1.859.248 | 2.216 | No |
| **Luz y Fuerza** | **31.020** | **$ 2.358.082** | 284 | **Solo edad y años** |
| Docentes universitarios nacionales, sin otro régimen | 11.360 | $ 2.933.034 | 1.066, todos | Sí |
| Investigadores | 11.114 | $ 3.475.879 | 457 | Sí |
| Poder Judicial (nacional y provincias transferidas) | 8.541 | $ 8.775.570 | 342 | Sí |
| Servicio Exterior | 726 | $ 13.873.810 | 38 | Sí |

- Universitarios que además cobran otro régimen: 2.778 beneficios más. Río Turbio: 740.
- Las tareas penosas o insalubres (construcción, rural, Decreto 4257/68 y demás) no aparecen aparte: cobran el haber general.
- La Ley 27.675 (VIH y hepatitis) tampoco aparece aparte.

## 3. Cómo se calcula cada régimen

Todos parten del haber general:

```
H_gen = mín(máx(PBU + PC + PAP; mínimo); máximo)
```

### 3.1 Regímenes con suplemento

```
H_reg     = porcentaje × base
S         = máx(0; H_reg − H_gen)
deducción = 15 % × máx(0; H_gen + S − haber máximo del alta)     (solo docentes, universitarios e investigadores)
haber     = H_gen + S − deducción
```

| Régimen | Porcentaje y base | Edad V / M y servicios | Movilidad | En Iusia |
| --- | --- | --- | --- | --- |
| Docentes (Ley 24.016; Decreto 137/05) | 82 % del cargo, o de la suma de cargos y horas, al cese | 60 / 57; 25 con 10 frente a alumnos, o 30 | 82 % del cargo en actividad (*Gemelli*). ANSES aplica el RIPDOC | `regimenes_especiales.py`, `prorrateo_docente.py` |
| Universitarios (Ley 26.508) | 82 % de los cargos con 60 meses. Simultaneidad: años × 2,7333 % × 82 % del mejor cargo | 65 / 60; 25 con 10 frente a alumnos | 82 % del cargo. ANSES aplica el aumento acordado | `regimenes_especiales.py` |
| Investigadores (Ley 22.929; Decreto 160/05) | 85 % del cargo al cese, con 24 meses | 65 / 60; 30, con 15 continuos o 20 discontinuos | 85 % del cargo | `regimenes_especiales.py` |
| Poder Judicial (Ley 24.018; Ley 27.546) | 82 % del promedio de 120 remuneraciones, con el límite del 82 % del cargo. Sin deducción | V 60 a 65 según el año, M 60; 30, con 10 continuos o 15 discontinuos | La variación del cargo | `regimenes_especiales.py` |
| Servicio Exterior (Ley 22.731; Ley 27.546) | Igual que el Poder Judicial | 65; 30, con 15 continuos o 20 discontinuos | La variación de la categoría | `regimenes_especiales.py` |
| **Luz y Fuerza** (Res. MTEySS 268/2009, 170/2010 y 1335/2011) | **70 % del promedio de las remuneraciones de los últimos 12 meses** | 55; 30 (Decreto 937/74) | Índice propio de la SSS, trimestral desde 12/2022 | Solo la edad y los años |
| **Río Turbio** (Decreto 1474/2007) | **82 % de la remuneración total con aportes al cese** | Las del Decreto 4257/68: 50 y 25 en minas subterráneas | [no verificado] | Solo la edad y los años |

**Ejemplos.**

- **Docente.** H_gen de $ 900.000,00 y cargo de $ 1.500.000,00. H_reg = $ 1.230.000,00; S = $ 330.000,00; haber = **$ 1.230.000,00**.
- **Docente con deducción.** Cargo de $ 3.000.000,00 y haber máximo de $ 2.000.000,00. H_reg = $ 2.460.000,00; deducción = 15 % × $ 460.000,00 = $ 69.000,00; haber = **$ 2.391.000,00**. Con *Guzmán*, $ 2.460.000,00.
- **Magistrado.** Promedio de $ 5.000.000,00 y cargo de $ 4.800.000,00. 82 % del promedio = $ 4.100.000,00; límite = $ 3.936.000,00; haber = **$ 3.936.000,00**.
- **Investigador.** Cargo de $ 2.000.000,00: 85 % = **$ 1.700.000,00**.
- **Universitaria con otro régimen.** 15 años y cargo de $ 1.000.000,00: 15 × 2,7333 % × 82 % = 33,61959 %, es decir **$ 336.195,90**, que se suma al otro haber.
- **Luz y Fuerza.** H_gen de $ 1.000.000,00 y promedio de 12 meses de $ 2.000.000,00. H_reg = 70 % = $ 1.400.000,00; S = $ 400.000,00; haber = **$ 1.400.000,00**.

**Sobre Luz y Fuerza.**

- El 70 % y los 12 meses salen de los considerandos de la [Res. MTEySS 1565/2022](https://www.boletinoficial.gob.ar/detalleAviso/primera/275235/20221108), que describe el régimen. El texto de la Res. 268/2009 no se encontró en línea.
- La [Defensoría del Pueblo porteña](https://defensoria.org.ar/noticias/aumento-para-jubilados-y-pensionados-de-luz-y-fuerza-2/) dice que el porcentaje va del 70 % al 82 % según la edad de retiro. La escala está **[no verificada]** y hay que leerla antes de programarla.
- Aporte adicional del trabajador: 2 % (Res. 268/2009 art. 4 inc. 2, según la misma norma).

**Sobre Río Turbio.** El [Decreto 1474/2007](https://www.argentina.gob.ar/normativa/nacional/decreto-1474-2007-133594/texto) art. 2 fija el suplemento, y el art. 3 se lo reconoce también a quien ya estaba jubilado. No se verificó cómo siguió después de que la empresa pasó a ser una sociedad anónima, en 2025.

**También existe** el régimen de los guardaparques (Ley 23.794), con un haber del 30 % al 100 % según los años, según [una nota](https://estudioanibalpaz.com.ar/2020/02/reforma-previsional-2019-magistrados.html) **[no verificado]**. La estadística oficial no lo muestra aparte.

### 3.2 Regímenes diferenciales (tareas penosas, riesgosas o insalubres)

Cambian la edad y los años. El haber es el general.

```
años equivalentes = años comunes + Σ años diferenciales × 30 / N
edad exigida      = E_gen − (E_gen − E_rég) × mín(1; años diferenciales / N)      (E_gen: 65 varón, 60 mujer)
```

**Ejemplo.** Varón con 15 años en minas subterráneas (50 de edad y 25 de servicios) y 12 comunes: 12 + 15 × 30 / 25 = **30 años** y 65 − 15 × 15 / 25 = **56 de edad**.

- **En Iusia:** `backend/motor/regimenes_diferenciales.py` y `backend/data/actividades_diferenciales.csv`, con 32 actividades.
- **Reclamo posible:** contar cada año diferencial como 30 / N también en la PC y la PAP (*López*, *Nieva*; en contra, *Von Diezelski*). Está en `backend/motor/equivalencia_diferencial.py`.

### 3.3 Jubilación de la Ley 27.675 (VIH y hepatitis)

50 años de edad, 20 de servicios y 10 desde el diagnóstico, los tres al pedirla. El haber es el general: PBU + PC + PAP. Es la etapa 5 del plan.

## 4. Mendoza

La caja provincial pasó a la Nación el 01/01/1996 ([Decreto 362/96](https://www.argentina.gob.ar/normativa/nacional/norma-36343/texto)). Por eso los regímenes provinciales los paga ANSES:

| Quién | Qué rige | En Iusia |
| --- | --- | --- |
| Docentes provinciales | La Ley 24.016, como los nacionales (Res. SSS 33/2005). Sala B, [*Asis* y otras cuatro](https://www.diariojudicial.com/news-74309-el-derecho-adquirido-al-reajuste-de-los-docentes-de-mendoza) | Sí, con el régimen `docente` |
| Jubilados con la Ley provincial 3794 | El 82 % móvil adquirido. Sala B, *Moreno, Lucía* (FMZ 56836/2018/CA1) | No: es un derecho adquirido (etapa 8) |
| Magistrados provinciales y Tribunal de Cuentas | La Ley 24.018, por el acta del 30/05/2006 y los Decretos 1626/07 y 1401/08. El [Decreto 755/2019](https://www.argentina.gob.ar/normativa/nacional/decreto-755-2019-331271/texto) sumó al Contador y al Tesorero General | Sí, con el régimen `magistrado`; el cargo lo declara el usuario |
| Policía y penitenciarios | Decreto-Ley 4176/77. El haber se mueve [en la misma proporción que el sueldo del grado](https://www.mendoza.gov.ar/prensa/la-provincia-acompana-a-los-policias-retirados-y-penitenciarios-en-su-reclamo-ante-la-anses/) | **No** |

- **Policía y penitenciarios.** Son 8.631 beneficios en Mendoza (promedio de 2025, cuadro 2.7.5.a), casi tantos como los del Poder Judicial de todo el país. No se encontró el texto del Decreto-Ley 4176/77 con la escala del haber por años de servicio. Sin ese texto no se puede programar.
- **Docente con servicios mixtos.** *Coria* (Cámara Federal de Mendoza) discute si los servicios docentes y los comunes se computan por separado. No se pudo leer cómo terminó.

## 5. Fallos de movilidad

### 5.1 Qué ordena cada tribunal

Todos declaran inconstitucional la Ley 27.609, que rigió de 2021 a marzo de 2024. La Corte Suprema todavía no se pronunció sobre esa ley.

| Tribunal y fallo | Fecha | Índice | Período |
| --- | --- | --- | --- |
| Mendoza, Sala A, [*Cortés*](https://cijur.mpba.gov.ar/files/auctions/resolutions/0000057191-original.pdf) (FMZ 13511/2021) | 04/11/2024 | El mayor de la Ley 27.609 y el IPC, trimestre a trimestre | 03/2021 a 03/2024 |
| Mar del Plata, *Giménez* (3073/2022) | 25/04/2025 | IPC, si mejora | Toda la Ley 27.609 |
| Salta, *Palavecino* (16057/2018) | 05/05/2025 | 50 % IPC + 50 % RIPTE, trimestral | Toda la Ley 27.609 |
| Córdoba, *Algarbe* (25342/2019) | 19/05/2025 | IPC, si mejora | Toda la Ley 27.609 |
| Bahía Blanca, *Italiano* (10390/2023) | 27/05/2025 | 50 % IPC + 50 % RIPTE, sin rezago | 03/2022 a 03/2024 |
| Tucumán, *Navarro* (286/2024) | 23/06/2025 | IPC, si mejora | 03/2021 a 04/2024 |
| CFSS, Sala III, *Aguirre* (50842/2025) | 05/11/2026 | IPC | 10/2023 a 06/2024 |
| CFSS, Sala II, [*Galletta*](https://aldiaargentina.microjuris.com/2026/11/27/fallos-movilidad-jubilatoria-inconstitucionalidad-del-art-1-de-la-ley-27-609-y-se-ordena-aplicar-para-el-periodo-enero-2021-a-junio-2024-inclusive-la-formula-de-movilidad-de-la-ley-27-426-indice/) (24798/2024) | 13/11/2026 | Ley 27.426: 70 % IPC + 30 % RIPTE | 01/2021 a 06/2024 |

*Cortés* y *Galletta* se leyeron completos. Los demás salen de [un comparativo de un estudio jurídico](https://www.abogadosprevisionales.com/criterios-tribunales-movilidad-ley-27609.html).

**Antes de 2021.** En Mendoza se suma *Guerra* (FMZ 54800/2019, 27/08/2021): la Ley 27.426 suspendida se aplica a los aumentos de 2020, y el haber de enero de 2021 sale de ahí. *Escobar* (FMZ 3378/2025) confirma los dos criterios.

### 5.2 *Galletta*

**La cuenta.** Cada marzo, junio, septiembre y diciembre, de 2021 a junio de 2024:

```
aumento = 70 % × variación del IPC + 30 % × variación del RIPTE      (del trimestre que cerró seis meses antes)
```

Desde julio de 2024, el IPC mensual del Decreto 274/2024. Lo cobrado se descuenta, y el tope del art. 9 inc. 3 de la Ley 24.463 cae si quita el 15 % o más.

**Lo que muestran los números**, con las series oficiales de Iusia:

- Los porcentajes del fallo se reproducen exactos, pero no son los de la fórmula que ordena: 553,55 % es la Ley 27.609 de 03/2021 a 03/2024, y 1.129,07 % es el IPC del mismo lapso.
- Aplicada sola desde 2021, la fórmula de la Ley 27.426 da en junio de 2024 un **6,77 % menos** que lo que pagó la ley. La razón: desde abril de 2024, la ley pasó al IPC mensual y tomó la inflación de enero (con un 12,5 %) a abril. La Ley 27.426, con seis meses de rezago, en junio de 2024 llega solo a diciembre de 2023. Al pasar en julio al IPC de mayo, los meses de enero a abril de 2024 no se aplican nunca.
- El propio fallo dice que el haber no puede quedar por debajo del que daba la ley. Con ese piso, la mejora aparece solo si se suma 2020: con la Ley 27.426 desde 2020 el haber queda 6,56 % arriba.

**Aclaratoria.** ANSES presentó recurso extraordinario y, a comienzos de diciembre de 2026, la Sala hizo lugar por mayoría a una aclaratoria sobre cómo se aplica la fórmula, según [el mismo estudio](https://www.abogadosprevisionales.com/fallo-galletta-movilidad-jubilatoria-ley-27609.html). El texto **no se encontró**. Si corrige el rezago, cambia la cuenta: hay que leerlo antes de liquidar un caso.

**En Iusia: implementado.**

- La fórmula: `ley_27426_recalculada`, en `backend/motor/movilidad.py`.
- El piso legal y el descuento de lo cobrado: `_piso_legal` y `liquidar_sentencia`, en `backend/motor/liquidacion.py`.
- El escenario «Ley 27.426 hasta 06/2024»: `proponer_escenarios`, en `backend/motor/comparativo.py`. Arranca en 2020, no en 2021.
- El ejemplo: `contracts/ejemplos/liquidacion-galleta.*`.
- En la pantalla: Movilidad y Liquidación (tramos de la sentencia) y Comparativo.

El nombre correcto es *Galletta*, con doble t. El repositorio y algunas notas escriben «Galleta».

### 5.3 *Cortés*

**La cuenta**, según el considerando del voto:

1. El haber de enero y febrero de 2021 lleva los aumentos de la Ley 27.426 que se suspendieron en 2020 (*Guerra*).
2. En marzo de 2021 se compara el aumento de la Ley 27.609 con el IPC de julio a diciembre de 2020 y se toma el mayor.
3. Después, cada trimestre, se toma el mayor entre la Ley 27.609 y el IPC del mismo trimestre. El último es marzo de 2024, con el IPC de octubre a diciembre de 2023.
4. Desde abril de 2024 rige el Decreto 274/2024.
5. El haber nunca puede ser menor que el de la Ley 27.609.

| Mes | Ley 27.609 | IPC del período | Se aplica |
| --- | ---: | ---: | ---: |
| 2021-03 | 8,07 % | 19,85 % (jul-dic 2020) | **19,85 %** |
| 2021-06 | 12,12 % | 12,95 % | **12,95 %** |
| 2021-09 | 12,39 % | 10,95 % | **12,39 %** |
| 2021-12 | 12,11 % | 9,28 % | **12,11 %** |
| 2022-03 | 12,28 % | 10,21 % | **12,28 %** |
| 2022-06 | 15,00 % | 16,07 % | **16,07 %** |
| 2022-09 | 15,53 % | 17,30 % | **17,30 %** |
| 2022-12 | 15,62 % | 21,98 % | **21,98 %** |
| 2023-03 | 17,04 % | 17,29 % | **17,29 %** |
| 2023-06 | 20,92 % | 21,73 % | **21,73 %** |
| 2023-09 | 23,29 % | 23,78 % | **23,78 %** |
| 2023-12 | 20,87 % | 34,82 % | **34,82 %** |
| 2024-03 | 27,18 % | 53,29 % | **53,29 %** |

**Resultado**, sobre un haber de $ 100.000,00 de diciembre de 2020:

| Criterio | Haber de 03/2024 | Contra la ley |
| --- | ---: | ---: |
| Ley 27.609 | $ 706.294,64 | — |
| *Galletta* (Ley 27.426) | $ 694.702,44 | −1,64 % (rige el piso) |
| IPC mensual | $ 1.104.487,81 | +56,37 % |
| **_Cortés_** | **$ 1.161.669,45** | **+64,47 %** |

Con *Guerra* en 2020, sobre un haber de diciembre de 2019, la mejora de *Cortés* llega al 88,01 %.

**En Iusia: no está como opción propia.** El fallo tampoco figura por su nombre. Hay dos formas de acercarse hoy:

- **Exacta, a mano:** en Liquidación o Movilidad, un tramo «Ley 27.426» de 2020-01 a 2021-02 y otro con la regla del título de 2021-03 a 2024-03, con los trece porcentajes de la tabla. Se comprobó con el motor.
- **Aproximada:** un tramo con el IPC mensual (`dnu_274_2024`) de 2021-03 a 2024-03. No es la regla de *Cortés*: el IPC se aplica mes a mes, sin comparar cada trimestre, y enero de 2024 entra dos veces (en marzo y en el 12,5 % de abril).

**Conviene agregarlo** como fórmula y como escenario del comparativo, con su criterio pendiente de validación: es el precedente de la cámara de Mendoza y el que más mueve el haber.

### 5.4 Los otros índices

- **IPC** (Mar del Plata, Tucumán, Córdoba, Sala III): se puede cargar como tramo «IPC mensual», con el piso legal. El fallo de cada cámara decide si el IPC va por mes o por trimestre.
- **50 % IPC + 50 % RIPTE** (Salta, Bahía Blanca): no está. Se puede cargar a mano como regla del título.
- **_Badaro_** (2002 a 2006): implementado, en `backend/tablas/badaro.py` y `backend/motor/movilidad.py`.

## 6. Fallos sobre los regímenes especiales

| Fallo | Qué dice | En Iusia |
| --- | --- | --- |
| *Gemelli* (CSJN, 28/07/2005, Fallos 328:2829) | El 82 % móvil docente rige por fuera de las Leyes 24.241 y 24.463 | Sí: `backend/motor/movilidad_especial.py` |
| [*Guzmán*](https://aldiaargentina.microjuris.com/2016/06/29/obligado-el-estado-nacional-a-respetar-la-normativa-local-corresponde-incorporar-a-los-docentes-jubilados-al-regimen-de-la-ley-24-016/) (CSJN, 02/03/2016, Fallos 339:189) | ANSES tiene que dejar de aplicar la deducción del art. 9 inc. 2 a una docente de Salta, provincia transferida | **Parcial**: solo si se carga una sentencia que la excluye |
| *Siri* y *Massani de Sese* (CSJN, 2005) | Las pautas del régimen general no se aplican a los regímenes especiales, según [Diario Judicial](https://www.diariojudicial.com/news-102949-cuando-una-minoria-queda-fuera-del-debate-previsional) | Igual que *Guzmán* |
| [*Crippa*](https://www.diariojudicial.com/news-104686-nadie-se-atreva-a-tocar-la-jubilacion-docente) (Juzgado Federal de la Seguridad Social 1, 2026) | Ni la deducción ni el haber máximo rigen en una jubilación docente con la Ley 24.241 y el Decreto 137/05 | Igual que *Guzmán* |

**La deducción, hoy.** Iusia la aplica como ANSES en docentes, universitarios e investigadores (`deduccion_art9`, en `regimenes_especiales.py`). Se saca con el título de ejecución en la carga del caso, y con la casilla «Una sentencia excluye la deducción» en Movilidad y Liquidación. Quien todavía no tiene sentencia no ve cuánto podría reclamar. **Conviene sumarlo a «Reclamos posibles»**, con *Guzmán* como norma. Como Salta, Mendoza es una provincia transferida.

## 7. Qué conviene hacer

Nada de esto está decidido. En orden de utilidad para un caso de Mendoza:

1. ***Cortés* y *Guerra*** como fórmula de movilidad y escenario del comparativo.
2. ***Guzmán*** como reclamo posible en los regímenes especiales.
3. **Luz y Fuerza y Río Turbio** como regímenes con suplemento. Antes hay que leer la Res. MTEySS 268/2009.
4. **La aclaratoria de *Galletta***: leerla y revisar la fórmula.
5. **Policía y penitenciarios de Mendoza**: hace falta el Decreto-Ley 4176/77 completo.

Las etapas 5 a 8 siguen como están en [`etapas-5-a-8-regimenes-especiales.md`](etapas-5-a-8-regimenes-especiales.md).

## 8. Qué no se pudo verificar

- La Res. MTEySS 268/2009 (Luz y Fuerza) y la escala del 70 % al 82 %.
- El texto de la aclaratoria de *Galletta*.
- El Decreto-Ley 4176/77 de Mendoza.
- El final de *Coria*. vLex muestra solo una parte.
- *Giménez*, *Palavecino*, *Algarbe*, *Italiano*, *Navarro* y *Aguirre* en sus textos: se tomaron de un comparativo.
- Que cada movilidad coincida con una liquidación aprobada. Las cuentas salen de los fallos y de las series oficiales.
