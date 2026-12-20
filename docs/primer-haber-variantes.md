# Primer haber: todas las variantes y cómo las calcula Iusia

Investigación del 08/12/2026 para la tarea T-82 (#248). Reúne cada forma en que se determina hoy el primer haber de una prestación del SIPA, con su norma y su fuente, y dice qué cubre Iusia y qué falta. Complementa el [informe técnico](informe-tecnico-haber-jubilatorio.md), que sigue siendo la especificación de las fórmulas.

**Fuentes.** Se leyeron:

- el texto vigente de la Ley 24.241 en argentina.gob.ar;
- las Leyes 27.260 (PUAM) y 26.565 (monotributo) y el Decreto 90/2023 (casas particulares), en la Biblioteca Electrónica de ARCA;
- el *Marco Conceptual del SIPA* de ANSES (edición 2023);
- los fallos *Barrios* y *Argento* de la Corte Suprema, y notas de prensa especializada.

No se encontró un video verificable de un especialista que explique el cálculo: los resultados eran simuladores genéricos o videos sobre el sistema español. Por eso el documento se apoya en las fuentes escritas.

## 1. La fórmula del régimen general

```math
H_0 = \min\Big(H_{max},\ \max\big(H_{min},\ PBU + PC + PAP\big)\Big)
```

| Componente | Cómo se calcula | Norma |
| --- | --- | --- |
| PBU | Monto fijo igual para todos, que se mueve con la movilidad | Ley 24.241 art. 20, texto de la Ley 26.417 art. 4 |
| PC | 1,5 % por año con aportes hasta el 30/06/1994 (fracción de más de 6 meses = 1 año), hasta 35 años, sobre el promedio. Tope: 1 AMPO por año, hoy 0,208 haberes mínimos por año | Arts. 23, 24 y 26; Res. SSS 3/2021 ap. 8 |
| PAP | 1,5 % por año con aportes desde el 01/07/1994, con la misma metodología que la PC. No tiene tope de años propio | Art. 30, texto de la Ley 26.222 art. 2; Decreto 679/95 art. 30 |
| Promedio | Dependencia: las remuneraciones de los últimos 10 años, actualizadas, sin el SAC y con el tope de la base imponible. Autónomos y monotributo: el promedio de las rentas de referencia de toda la vida aportada. Mixtos: cada promedio por sus propios años | Arts. 24 y 25; CSJN, *Makler* (2003) |
| Topes | Haber mínimo garantizado y haber máximo | Art. 125; Ley 24.463 art. 9 inc. 3 |

ANSES, en el *Marco Conceptual*, ubica la PC hasta el 30/06/1994 y la PAP desde el 30/06/1994 en adelante. Desde la Ley 26.222 (2007), las dos usan el 1,5 % sobre el promedio de las últimas 120 remuneraciones o sobre el promedio de las rentas de referencia de autónomo o monotributo. Iusia usa el mismo corte (01/07/1994).

## 2. Las vías de acceso

| Prestación | Requisitos | Haber | Norma |
| --- | --- | --- | --- |
| Jubilación ordinaria | 60 años (mujeres) o 65 (varones) y 30 años con aportes. Se compensan 2 años de edad excedente por 1 de servicios. Las mujeres suman 1 año por hijo, 2 por adopción, 1 más por discapacidad y 2 más con AUH | PBU + PC + PAP | Arts. 19 y 22 bis (DNU 475/2021) |
| Edad avanzada | 70 años, 10 años con aportes, 5 de ellos en los 8 previos al cese. Autónomos: además, 5 años de antigüedad en la afiliación | 70 % de la PBU + PC + PAP. Incompatible con otra jubilación, pensión o retiro, salvo opción | Art. 34 bis |
| PUAM | 65 años. Residencia: los naturalizados, 10 años antes de la solicitud; los extranjeros, 20 años, 10 de ellos inmediatamente anteriores. Sin otra jubilación, pensión o retiro ni prestación por desempleo. Evaluación socioeconómica | 80 % del haber mínimo, con movilidad. No genera pensión. Incompatible con trabajar, salvo el monotributo social | Ley 27.260 arts. 13 a 16, texto de la Ley 27.467 |
| Con moratoria | Los años que faltan se regularizan con la Ley 24.476 (meses hasta el 30/09/1993) o la Ley 27.705 | El haber con esos años, menos la cuota del plan, que se descuenta del haber | Leyes 24.476 y 27.705 |

La PUAM siempre es menor que una jubilación, que garantiza el haber mínimo. Conviene cuando no hay ninguna otra vía.

## 3. Lo que se cobra: garantías y descuentos

| Concepto | Regla | Norma o fuente |
| --- | --- | --- |
| Suplemento del 82 % del SMVM | Con 30 años con aportes sin moratoria, lo que falta para llegar al 82 % del SMVM | Art. 125 bis; Res. SSS 25-E/2017 |
| Bono previsional | Monto fijo por decreto, mes a mes; no integra el haber | Decretos mensuales |
| Zona austral | Bonificación de la Ley 19.485 (coeficiente 1,40 desde 2008-10) | Ley 19.485 |
| Aporte al INSSJP | 3 % hasta el haber mínimo y 6 % sobre lo que lo excede | Ley 19.032 art. 8; ANSES, *Marco Conceptual*, p. 61 |
| Ganancias | Deducción específica de 8 haberes mínimos; por encima puede haber retención | ARCA, deducciones específicas |
| Cuota de moratoria | Descuento mensual del haber | Leyes 24.476 y 27.705 |
| Cargo de casas particulares | Los meses con menos de 16 horas semanales computan con un cargo del 20 % mensual del haber | Decreto 90/2023 art. 12; Res. MTEySS 670/2023 |

## 4. Según cómo se trabajó

- **Relación de dependencia.** Las 120 remuneraciones con el índice que corresponde a la fecha de cese (informe técnico, sección de actualización).
- **Autónomos.** El promedio de las rentas de referencia de las categorías de toda la vida aportada, a valores del cese (*Makler*).
- **Monotributo.** La Ley 26.565 (art. 42 del anexo) da derecho a la PBU, al retiro, a la pensión y a la cobertura de salud. ANSES calcula la PC y la PAP sobre el promedio de las rentas de referencia de autónomo y monotributo. No se encontró publicada la tabla de rentas de referencia por categoría de monotributo. En Iusia se carga como autónomo, con su renta.
- **Casas particulares.** El Decreto 90/2023 (art. 7) da derecho a la PBU y a la PAP. Los meses anteriores con menos de 16 horas semanales computan con el cargo del punto 3. No se encontró publicado cómo se calcula esa PAP.
- **Servicios simultáneos.** Cada día cuenta una vez para los años; las remuneraciones del mismo mes se suman (Decreto 679/95 art. 24 ap. 3).

## 5. Regímenes especiales y diferenciales

- Los regímenes especiales (docentes, universitarios, investigadores, magistrados y servicio exterior) suman un suplemento hasta el 82 % u 85 % de la base del régimen. Ver la [guía de regímenes especiales](guia-frontend-regimenes-especiales.md).
- Los regímenes diferenciales (tareas penosas, construcción, rural, discapacidad y ceguera) cambian la edad y los años, no el haber. Ver la [guía de regímenes diferenciales](guia-frontend-regimenes-diferenciales.md).

## 6. Varias cajas y otros países

- **Cajas provinciales y municipales (Decreto-Ley 9316/46).** Otorga la caja con más años con aportes y computa todos los servicios como propios (Ley 24.241 art. 168).
- **Cajas profesionales (Res. SSS 363/81).** Cada caja paga su parte, según los años que reconoce. La edad y los años se prorratean entre las cajas.
- **Convenios internacionales.** Argentina tiene convenios bilaterales con:
  - Bélgica, Chile, Colombia, Ecuador, Eslovenia, España, Francia, Grecia, Italia, Luxemburgo, Portugal y Perú;
  - el Acuerdo Multilateral del Mercosur;
  - el Convenio Multilateral Iberoamericano.

  Cada país totaliza los períodos para el derecho y paga a prorrata. Por ejemplo, el convenio con España (art. 9) aplica a la pensión teórica la proporción entre los años en el país que paga y el total.

## 7. Criterios judiciales que cambian el primer haber

| Precedente | Qué resolvió | Efecto en el cálculo |
| --- | --- | --- |
| CSJN, *Elliff* (11/08/2009) y *Blanco* (18/12/2018) | Las remuneraciones se actualizan con el ISBIC | Criterio `judicial_isbic`, que se compara con el oficial |
| CSJN, *Barrios, Idilio Anelio c/ ANSES* (21/08/2013) | Inconstitucional el tope de 35 años de la PC para quien tenía casi 45 años de servicios: «castiga» a quien más aportó | La PC con todos los años anteriores a julio de 1994 |
| CSJN, *Argento, Federico Ernesto c/ ANSeS* (26/03/2013) | Inconstitucional el tope de la PC del art. 26: la quita superaba el 70 % y la desvinculaba del salario | La PC sin el tope del art. 26 |
| CSJN, *Rapisarda* | El tope del haber máximo es confiscatorio si la quita llega al 15 % | El haber sin el máximo, con la quita |
| CSJN, *Makler* (20/05/2003) | El haber de los autónomos refleja todos sus aportes | El promedio de toda la vida aportada |

Cada uno se plantea caso por caso; ninguno cambia el haber que paga ANSES sin una sentencia. iProfesional informó (26/06/2026) que la Corte dejó sin efecto, en la causa *Hartmann*, un fallo de cámara que garantizaba un haber del 70 % del salario. No se leyó el fallo.

## 8. Datos que circulan desactualizados

- **La PBU sube 1 % por año arriba de 30.** Era el texto original del art. 20, que la Ley 26.417 (art. 4) reemplazó en 2008 por un monto fijo. Notas actuales todavía lo repiten.
- **PC y PAP suman hasta 35 años.** El tope de 35 años es de la PC (art. 24). La PAP no tiene tope propio (art. 30 y Decreto 679/95).
- **La jubilación es el 82 % del sueldo.** Solo en los regímenes especiales.

## 9. Qué cubre Iusia

| Variante | Estado | Dónde |
| --- | --- | --- |
| Jubilación ordinaria (PBU + PC + PAP, topes, cómputo por hijos, compensación) | Cubierta | `POST /v1/haber-inicial` |
| Edad avanzada | Cubierta; desde T-83 suma la afiliación de autónomos | `prestacion: edad_avanzada` |
| PUAM | Como otra vía, cuando no se cumple la prestación pedida (T-83) | `alternativas` |
| Moratoria | Planificador | `POST /v1/moratoria` |
| Autónomos y monotributo | Con la renta de referencia cargada | `remuneraciones` con `tipo: autonomo` |
| Casas particulares | No: falta el método de la PAP | — |
| Regímenes especiales y diferenciales | Cubiertos | `regimen`, `regimen_diferencial` |
| Servicios en cajas provinciales, municipales o profesionales | Sí: quién otorga y la parte de ANSES, no lo que paga la otra caja | T-172 |
| Convenios internacionales | No | — |
| ISBIC (*Elliff*, *Blanco*) | Cubierto | `criterio_actualizacion` |
| *Barrios*, *Argento* y *Rapisarda* | Desde T-83 | `criterios_judiciales` |
| Neto con el aporte al INSSJP | Desde T-83; Ganancias y la cuota de moratoria solo se avisan | `neto_estimado` |
| Tasa de sustitución | Desde T-83 | `tasa_sustitucion` |
| Suplemento del 82 %, bono y zona austral | Cubiertos | `suplemento_smvm`, `bono_previsional`, `bonificacion_zona_austral` |

## 10. Pendientes

**Datos que hay que encontrar:**

- la tabla de rentas de referencia del monotributo por categoría;
- el método de la PAP de casas particulares y el cargo de la Res. MTEySS 670/2023.

**Criterios jurídicos:**

- si el suplemento del art. 125 bis integra la base del aporte al INSSJP (hoy no se suma);
- cómo aplica ANSES la PBU y el haber mínimo a una prestación prorrateada por convenio internacional.

**Funciones nuevas:**

- calcular la retención de Ganancias.

## Fuentes consultadas

- [Ley 24.241, texto actualizado](https://www.argentina.gob.ar/normativa/nacional/ley-24241-639/actualizacion) (arts. 17, 19, 20, 23 a 30, 34 bis y 125).
- [Ley 27.260](https://biblioteca.arca.gob.ar/dcp/LEY_C_027260_2016_06_29), título III (PUAM), texto según la Ley 27.467.
- [Ley 26.565](https://biblioteca.arca.gob.ar/dcp/LEY_C_026565_2009_11_25), anexo (monotributo).
- [Decreto 90/2023](https://biblioteca.afip.gob.ar/dcp/DEC_C_000090_2023_02_23) (casas particulares).
- [Ley 19.032](https://biblioteca.afip.gob.ar/dcp/LEY_C_019032_1971_05_13), art. 8 (aporte al INSSJP).
- [ANSES, *Marco Conceptual del SIPA*, edición 2023](https://www.anses.gob.ar/sites/default/files/2023-11/Marco%20Conceptual%20del%20SIPA_Edici%C3%B3n%202023_V%20Digital.pdf).
- [CSJN, *Barrios*](https://www.csjn.gov.ar/archivo-cij/nota-12034-La-Corte-declara-la-inconstitucionalidad-de-la-norma-que-establece-un-tope-de-35-a-os-de-aportes-para-el-c-lculo-de-la-Prestaci-n-Compensatoria.html) (Centro de Información Judicial).
- [CSJN, *Argento*](https://aldiaargentina.microjuris.com/2013/06/18/el-art-26-de-la-ley-24241-es-inconstitucional-dado-que-produce-una-merma-en-el-haber-previsional-que-resulta-confiscatoria/) (Microjuris).
- [ARCA, deducciones específicas de Ganancias](https://www.arca.gob.ar/gananciasYBienes/ganancias/personas-humanas-sucesiones-indivisas/deducciones/deducciones-especificas.asp).
- [Convenio de seguridad social Argentina-España](https://www.anses.gob.ar/sites/default/files/archivo/2018-07/1%20Convenio%20Argentina-Espana.pdf) (ANSES).
- [iProfesional, 26/06/2026](https://www.iprofesional.com/economia/412338-anses-corte-suprema-rechazo-piso-70-por-ciento-sueldo-para-jubilaciones), sobre *Hartmann*.
