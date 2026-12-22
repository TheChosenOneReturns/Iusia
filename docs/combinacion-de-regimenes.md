# Cómo se combinan los regímenes: investigación y plan del encuadre por servicios

Investigación del 18/12/2026, pedida por el humano: ver cómo se afectan entre sí todos los regímenes y mejorar el primer haber para que Iusia encuadre el caso según los servicios y muestre el cálculo de cada vía.

**Estado al 21/12/2026.** Las seis etapas del plan están en `main`. La última combinación, la simultaneidad universitaria con otro régimen especial, se resolvió como reclamo posible (T-187 a T-189): la ley la niega y hay fallos que la reconocen. Los casos del documento se volvieron a probar ese día contra `main` (`8d4f84a`, motor 1.15.0). Faltan la validación de un previsionalista ([#15](https://github.com/TheChosenOneReturns/Iusia/issues/15)) y la comparación con casos reales.

Complementa [regimenes-especiales.md](regimenes-especiales.md), que estudia cada régimen por separado, y [etapas-5-a-8-regimenes-especiales.md](etapas-5-a-8-regimenes-especiales.md). Las fórmulas del prorrateo están en la sección 3.2 del primero y no se repiten acá.

## Índice

1. [Resumen](#1-resumen)
2. [Fuentes y marcas](#2-fuentes-y-marcas)
3. [Las clases de servicio](#3-las-clases-de-servicio)
4. [Cómo se combina cada par](#4-cómo-se-combina-cada-par)
5. [El encuadre por servicios](#5-el-encuadre-por-servicios)
6. [Contrato propuesto](#6-contrato-propuesto)
7. [Plan por etapas](#7-plan-por-etapas)
8. [Lo que no se verificó](#8-lo-que-no-se-verificó)
9. [Fuentes](#9-fuentes)

## 1. Resumen

- **El problema de fondo.** `POST /v1/haber-inicial` pide el régimen antes de calcular (`regimen`, `prestacion`) y calcula una sola vía. Las normas encuadran por servicios: cada clase de servicio tiene sus propios límites de edad y años, y casi todas se pueden mezclar. Hay tres maneras de mezclarlas:
  - el **prorrateo** entre clases (diferenciales entre sí, docentes con comunes y con diferenciales);
  - un **mínimo de años en el cargo** dentro de 30 años computados en cualquier régimen (investigadores, magistrados y Servicio Exterior);
  - el **régimen general** con todos los servicios como comunes, cuando no se cumple el régimen propio.
- **Cuatro errores,** probados el 18/12/2026 contra `main` (`b28717d`). Los cuatro están corregidos:
  1. **Un docente o un universitario que no cumple su régimen** recibe «no cumple», el 82 % «solo como referencia» y la PUAM como única alternativa, aunque cumpla el régimen general. El Decreto 473/92 art. 2 inc. 3 y la Res. SSS 33/2009 lo mandan al régimen general. Ejemplo: varón de 66 años con 30 años comunes y 5 docentes. El régimen general le da $ 885.682,22 e Iusia no lo decía. **Corregido** en T-163 a T-165 (#459).
  2. **Un docente con servicios diferenciales** recibe 422: «Los servicios diferenciales no se combinan con un régimen especial». La Res. SSS 98/2006 los prorratea, cada uno con sus propios límites. **Corregido** en T-166 a T-168 (#463).
  3. **Un magistrado, un diplomático o un investigador con servicios diferenciales** recibe el mismo 422. Sus leyes piden 30 años «en uno o más regímenes» de la reciprocidad: los diferenciales cuentan. **Corregido** en T-166 a T-168 (#463).
  4. **La Ley 27.675 o la edad avanzada con un régimen especial o con servicios diferenciales** reciben 422. La Res. SSS 42/2022 hace compatible la Ley 27.675 con los suplementos especiales. La edad avanzada pide 10 años «en uno o más regímenes» (Ley 24.241 art. 34 bis). **Corregido:** los diferenciales en T-166 a T-168 (#463) y la Ley 27.675 con un régimen especial en T-178 a T-180 (#479). La edad avanzada con un régimen especial sigue en 422: no hay un suplemento que sumarle (PREV-11-51, acápite c).
- **Lo que se propuso y se hizo.** El usuario marca la clase de cada servicio y no elige el régimen. Iusia calcula cada vía posible con su detalle, dice cuáles se cumplen y cuál paga más, y deja la elección al profesional: es `POST /v1/encuadre` y la pantalla «Comparar regímenes» (T-169 a T-171, #467).

## 2. Fuentes y marcas

- Las normas se leyeron el 18/12/2026 en el portal de normativa de argentina.gob.ar y en InfoLEG. Las que ya estaban leídas en [regimenes-especiales.md](regimenes-especiales.md) se citan por su sección.
- Las normas de las etapas 4 a 6 se leyeron el 20 y el 21/12/2026, al hacer cada una (sección 9).
- Las pruebas contra Iusia se hicieron con el backend de `main` en memoria (TestClient), con datos ficticios y en modo simulación (promedio de $ 1.300.000,00, alta 2026-11).
- Marcas, como en el documento anterior:
  - **[no verificado]**: no se leyó en una fuente oficial;
  - **[criterio]**: ninguna norma leída lo resuelve; Iusia tiene que decidir, avisarlo y registrarlo como criterio pendiente.
- Todos los ejemplos son ficticios.

## 3. Las clases de servicio

Un caso es una lista de servicios. Cada uno pertenece a una clase, y la clase decide para qué cuenta.

| Clase | Qué cambia | Haber | Norma |
| --- | --- | --- | --- |
| Común (dependencia, autónomo, monotributo) | Nada: 65 o 60 años y 30 de servicios | PBU + PC + PAP | Ley 24.241 art. 19 |
| Diferencial (34 actividades del catálogo, construcción y rural) | Menos edad y menos años | El general | Decreto 4257/68 arts. 6 y 7; Leyes 26.494 y 26.727 |
| Condición de la persona (discapacidad, ceguera, VIH o hepatitis) | Requisitos propios sobre todos los servicios, sin prorrateo | El general | Leyes 20.475, 20.888 y 27.675 |
| Docente | 60 o 57 años y 25 o 30 docentes; prorratea desde 10 | General más un suplemento hasta el 82 % del cargo | Ley 24.016; Res. SSS 33/2005 y 98/2006 |
| Docente universitario | 65 o 60 años y 25 universitarios con 10 frente a alumnos; no prorratea | General más suplemento hasta el 82 %; o un adicional por simultaneidad | Ley 26.508; Res. SSS 33/2009 |
| Investigador | 30 años en cualquier régimen, con 15 continuos o 20 discontinuos en investigación | General más suplemento hasta el 85 % | Ley 22.929 arts. 3 y 4 |
| Judicial y Ministerio Público | 30 años en cualquier régimen, con 10 continuos o 15 discontinuos en el cargo | General más suplemento hasta el 82 % del promedio, con el límite del cargo | Ley 24.018 arts. 9, 10 y 10 bis |
| Servicio Exterior | 30 años, con 15 continuos o 20 discontinuos en el Servicio Exterior | General más suplemento hasta el 82 % | Ley 22.731 art. 3 |
| Moratoria | Cuenta para el requisito de servicios, no como tarea diferencial | Según el régimen de regularización | Ley 27.705 arts. 7 y 17 |
| Caja provincial o municipal | Cuenta en la reciprocidad; otorga la caja con más años | Lo fija la caja otorgante, como si todos los servicios fueran suyos | Ley 24.241 arts. 19 inc. c y 168; Decreto-Ley 9316/46 |
| Caja profesional | Cuenta para los requisitos; con 10 años, cualquiera de las cajas puede otorgar | Cada caja paga su parte, sin haber mínimo | Res. SSS 363/81 |

## 4. Cómo se combina cada par

«Al empezar» es lo que respondía `POST /v1/haber-inicial` el 18/12/2026, y «Ahora», lo que hace `main` al 21/12/2026. Las filas en negrita eran errores o combinaciones que no se podían calcular.

| Combinación | Qué dice la norma | Al empezar | Ahora |
| --- | --- | --- | --- |
| Común + una actividad diferencial | Prorrateo; si no alcanza, el régimen general con los diferenciales como comunes (Decreto 4257/68 art. 7; Decreto 8525/68 art. 16) | Lo calculaba, con la vía general de respaldo | Igual |
| Dos o más actividades diferenciales | Cada tiempo se lleva a 30 años y la edad baja por cada una (Decreto 8525/68 art. 16; Decreto 55.211/35 art. 65) | Lo calculaba (T-139 a T-141) | Igual |
| Construcción + comunes | 144 de los últimos 180 meses o, si no, el prorrateo subsidiario (Res. SSS 18/2009, texto de la Res. SSS 37/2009) | Lo calculaba | Igual |
| Discapacidad o ceguera + otros servicios | Requisitos propios sobre todos los servicios con aportes, sin prorrateo con otra actividad | Lo calculaba | Igual. El encuadre lo compara con las demás vías |
| Común + docente, con 10 años docentes o más | Prorrateo «a los fines del otorgamiento» (Ley 24.016 art. 3; Res. SSS 98/2006) | Lo calculaba (T-130 a T-132) | Igual. Si el prorrateo no alcanza, la edad compensa años docentes (T-184 a T-186, criterio `COMPENSACION_DOCENTE_POR_EDAD`) |
| **Común + docente que no cumple** (menos de 10 años, o sin edad) | «El derecho a la jubilación ordinaria y el haber de la misma se regirán por las normas del régimen general» (Decreto 473/92 art. 2 inc. 3) | **«No cumple», el 82 % como referencia y solo la PUAM** | Hecho: `alternativas` trae la jubilación ordinaria del régimen general (T-163 a T-165) |
| **Docente + diferencial (con o sin comunes)** | Prorrateo con «los límites de edad y servicios» de cada régimen diferencial (Res. SSS 98/2006, art. 4 inc. 2 de la Res. SSS 33/2005) | **422** | Hecho: prorrateo de tres clases (T-166 a T-168, criterio `PRORRATEO_DOCENTE_CON_DIFERENCIALES`) |
| **Común + universitario que no cumple** | Los servicios universitarios incompletos «serán considerados servicios comunes» y rige el régimen general (Res. SSS 33/2009, art. 1 inc. a ap. 1) | **«No cumple», el 82 % como referencia y solo la PUAM** | Hecho: la vía general en `alternativas` (T-163 a T-165) |
| Universitario simultáneo con otro trabajo | Adicional de 2,7333 % del 82 % del mejor cargo por año simultáneo, con hasta 20 horas; la PC y la PAP excluyen esas remuneraciones (Res. SSS 33/2009, art. 1 inc. b párr. 2) | Lo calculaba sobre el régimen general (`simultaneidad`) | Igual |
| **Universitario simultáneo con otro régimen especial** | Se liquida «conforme los requisitos y pautas de cada régimen», con la deducción sobre el haber integrado y la movilidad del régimen de mayor haber (Res. SSS 33/2009, art. 1 inc. b párr. 3) | No se podía: un régimen por solicitud | Hecho como reclamo (T-187 a T-189, criterio `INTEGRACION_DE_REGIMENES_ESPECIALES`). La Ley 26.508 art. 1 inc. b dice lo contrario: con servicios simultáneos en otro régimen especial la prestación «no corresponderá». El encuadre calcula una vía por régimen y, aparte, informa la suma de los dos haberes con la deducción, a favor y en contra |
| Común + investigador, magistrado o Servicio Exterior | 30 años en cualquier régimen de la reciprocidad, con un mínimo en el cargo (Ley 22.929 arts. 3 y 4; Ley 24.018 art. 9; Ley 22.731 art. 3) | Lo calculaba, con los años en el cargo declarados | Hecho: los años salen de los servicios marcados, y lo declarado tiene prioridad (T-169 a T-171) |
| Magistrado sin los años en el cargo | La diferencia entre el haber del art. 10 y el de la Ley 24.241, a prorrata del tiempo en el cargo (Ley 24.018 art. 10 bis) | No lo calculaba | Hecho: el suplemento va en proporción, con la edad ponderada (T-181 a T-183, criterio `PRORRATA_TEMPORE_MAGISTRADOS`) |
| **Investigador, magistrado o Servicio Exterior + diferencial** | Los diferenciales cuentan para los 30 años de cualquier régimen. Aparte, puede convenir la vía diferencial | **422** | Hecho: cuentan para los 30 años (T-166 a T-168). El encuadre lo compara con la vía general, que usa los límites diferenciales |
| Dos regímenes especiales sucesivos (por ejemplo, docente y después magistrado) | Cada régimen mira sus propios años. Para el prorrateo docente, los otros servicios son «de cualquier naturaleza» (Ley 24.016 art. 3) | Uno por solicitud; los otros se cargaban como comunes | Hecho: el encuadre evalúa una vía por régimen, cada una con un solo suplemento (T-169 a T-171). Para los universitarios lo dice la Ley 26.508 art. 1 inc. i; entre los demás, ninguna norma leída, y un aviso lo cuenta [criterio] |
| **Ley 27.675 + régimen especial** | 20 años en la reciprocidad y haber general; compatible con los suplementos de los regímenes especiales (Res. SSS 42/2022) | **422** | Hecho: suma el suplemento si se cumplen los requisitos de la ley y los del régimen salvo la edad (T-178 a T-180, criterio `LEY_27675_CON_SUPLEMENTO_ESPECIAL`) |
| **Ley 27.675 o edad avanzada + diferencial** | Las dos piden años computables en la reciprocidad (Ley 27.675 arts. 24 y 25; Ley 24.241 art. 34 bis, «en uno o más regímenes»): los diferenciales cuentan como servicios | **422** | Hecho: cuentan como comunes (T-166 a T-168) |
| Moratoria + diferencial o docente | La moratoria no acredita tareas diferenciales (Ley 27.705 arts. 7 y 17). Para el prorrateo docente cuenta como común [criterio ya registrado] | Lo calculaba | Igual |
| Servicios en una caja provincial o municipal | Cuentan para los 30 años (Ley 24.241 art. 19 inc. c). Otorga la caja con más años con aportes; con empate, elige la persona (Ley 24.241 art. 168). La caja otorgante liquida con su propia ley, como si todos los servicios fueran suyos (Decreto-Ley 9316/46 art. 7) | No distinguía cajas: trataba todo como ANSES | Hecho: `Servicio.caja` y el requisito «Caja otorgante», que no se cumple si otorga la provincia (T-172 a T-174, criterio `CAJA_OTORGANTE_POR_TIEMPO`) |
| Servicios en una caja profesional | Cada caja calcula el haber teórico y paga la proporción de su tiempo, sin haber mínimo. Si alcanza sin ella, ANSES paga entero (Res. SSS 363/81 arts. 5, 7 y 13) | No distinguía cajas | Hecho, solo la parte de ANSES (T-172 a T-174, criterio `PRORRATA_CAJA_PROFESIONAL`). Con un régimen especial o la edad avanzada no se cuentan esos servicios |
| Servicios simultáneos en cajas distintas | No se suma el tiempo, pero sí las remuneraciones para el promedio (Decreto-Ley 9316/46 art. 2) | Unía los períodos (#96) y sumaba las remuneraciones del mes | Igual |
| Retiro por invalidez y pensión | No piden la edad ni los años del régimen; los especiales pagan su suplemento | Lo calculaba (T-136 a T-138) | Igual. Con otras cajas se cargan los meses de cada una (T-175 a T-177, criterio `PRORRATA_EN_INVALIDEZ_Y_PENSION`); con un régimen especial, eso da 422 |

**Lo que se probó contra `main`** (varón nacido el 10/03/1960, cese el 31/10/2026, 35 años con aportes, promedio de $ 1.300.000,00):

| Solicitud | 18/12/2026 | 21/12/2026 |
| --- | --- | --- |
| Régimen general | 200: cumple, $ 885.682,22 | Igual |
| Docente con 5 años docentes | 200: «Servicios docentes» no se cumple; $ 1.312.000,00 como referencia; solo la PUAM ($ 355.326,77) | Suma la vía general, que se cumple: $ 885.682,22 |
| Universitario con 10 años universitarios | 200: no se cumple; $ 1.312.000,00 como referencia; solo la PUAM | Suma la vía general, que se cumple: $ 885.682,22 |
| Docente con servicios en el Decreto 4257/68 art. 1 inc. a (10 y 10 años) | 422: «no se combinan» | 200: cumple por el prorrateo, $ 1.312.000,00 |
| Magistrado con servicios diferenciales (10 años en el cargo) | 422: «no se combinan» | 200: cumple, $ 2.460.000,00 |
| Ley 27.675 con régimen docente (nacido en 1974, 26 años docentes) | 422: «Un régimen especial exige prestacion jubilacion_ordinaria» | 200: cumple, $ 1.312.000,00 |
| Edad avanzada con servicios diferenciales (nacido en 1955) | 422: «Un régimen diferencial exige prestacion jubilacion_ordinaria» | 200: cumple, $ 824.727,55 |

Donde la columna de la derecha agrega datos entre paréntesis, el caso los necesitaba para cumplir. El magistrado usa un promedio de $ 3.000.000,00.

## 5. El encuadre por servicios

Hecho en T-169 a T-171 (#467), con las cajas desde T-172. Lo que sigue es el diseño; donde quedó distinto, lo dice.

### 5.1 Principio

El usuario carga los servicios como en la Historia Laboral y marca la clase de cada uno. Iusia calcula cada vía y muestra por qué se cumple o no. La elección es del profesional. No se encontró una norma que obligue a ANSES a otorgar la vía que más paga [no verificado], así que Iusia dice cuál paga más, sin decir que corresponde.

### 5.2 Pasos del cálculo

1. **Cómputo por clase.** Meses con aportes de cada clase, cada día una sola vez. Un período simultáneo cuenta en la clase con requisitos propios, como ya hace el motor con los diferenciales. Entre cajas distintas, el tiempo no se suma (Decreto-Ley 9316/46 art. 2). Docente y universitario a la vez: cada uno en su régimen [criterio], y una vía por cada uno. La suma va aparte, como reclamo (sección 4).
2. **Caja otorgante.** La que tiene más años con aportes; con empate, la que elija la persona (Ley 24.241 art. 168). Si no es ANSES, Iusia lo avisa y sigue con el cálculo como referencia.
3. **Vías posibles.** Iusia arma las que los servicios hacen posibles:
   - jubilación ordinaria del régimen general, con todos los servicios como comunes y la compensación de 2 años de edad por 1 de servicio (art. 19);
   - una por cada régimen diferencial presente: puro, prorrateo o subsidiario. **Quedó distinto:** van dentro de la vía general, que usa los límites diferenciales si convienen;
   - una por cada régimen especial presente: puro, prorrateo docente (también con diferenciales) o mínimo en el cargo dentro de los 30 años;
   - la Ley 27.675, si hay fecha de diagnóstico. Con un régimen especial, una nota dice que puede sumar su suplemento y manda a la carga;
   - discapacidad o ceguera, si se declaran, dentro de la vía general;
   - la edad avanzada y la PUAM.
4. **Haber de cada vía.** El haber general (PBU + PC + PAP con todos los servicios) es el mismo en todas las vías ordinarias. Cambian:
   - el suplemento del régimen especial;
   - el adicional por simultaneidad universitaria, que se suma a la vía que corresponda;
   - el 70 % de la PBU en la edad avanzada;
   - la deducción del art. 9 ap. 2 de la Ley 24.463, sobre el haber integrado.

   Después se aplican igual que siempre el bono, el suplemento del 82 % del SMVM y la zona austral.
5. **Comparación.** Una tabla con cada vía: si se cumple, qué requisito falta y el haber. Las vías que se cumplen se ordenan de mayor a menor haber. Cada vía trae su solicitud lista para pedir el resultado completo, con toda la trazabilidad.
6. **Avisos que pesan en la elección.** Por ejemplo:
   - el suplemento docente es incompatible con trabajar en relación de dependencia, salvo en la universidad o en investigación (Res. SSS 33/2005 art. 11);
   - la Ley 27.675 es incompatible con la relación de dependencia (art. 27);
   - el universitario exige el último cese en la universidad;
   - ANSES toma el cargo docente anterior si el del cese tiene menos de 12 meses (PREV-11-51/16, acápite d, en una copia sindical). No es un requisito, como decía la primera versión de este documento: el haber no cambia y el resultado avisa la otra base (T-184 a T-186, criterio `DOCENTE_12_MESES_EN_EL_CARGO`).

### 5.3 Ejemplos ficticios

**A. Comercio y después docencia, con pocos años docentes.** Varón de 66 años, 30 años en un comercio y 5 docentes, cargo de $ 1.600.000,00.

| Vía | ¿Se cumple? | Haber |
| --- | --- | --- |
| Docente | No: menos de 10 años docentes, así que no hay prorrateo (Decreto 473/92 art. 2 inc. 4) | — |
| Régimen general | Sí: 66 años y 35 de servicios | **$ 885.682,22** |
| PUAM | Sí | $ 355.326,77 |

Al empezar, Iusia mostraba la primera fila como si fuera el resultado y no mostraba la segunda. Ahora muestra las tres.

**B. Comercio y después docencia, con prorrateo.** Es el dorado `haber-inicial-docente-prorrateo`: mujer de 59 años y 5 meses, 14 años en un comercio y 15 docentes (12 frente a alumnos), cargo de $ 1.600.000,00.

| Vía | ¿Se cumple? | Haber |
| --- | --- | --- |
| Docente con prorrateo | Sí: 14 + 15 × 30 / 25 = 32 años equivalentes; edad exigida de 58 años y 2 meses | **$ 1.312.000,00** (82 % del cargo) |
| Régimen general | No: tiene 59 años y se exigen 60 | $ 768.682,22, como referencia |

**C. Docencia, minería y comercio** (daba 422; ahora cumple, con $ 1.312.000,00). Mujer de 56 años con 12 años docentes (10 frente a alumnos), 10 en una mina subterránea (Decreto 4257/68 art. 2: 50 años y 25 de servicios) y 8 comunes.

- Años equivalentes: 8 + 12 × 30 / 25 + 10 × 30 / 25 = 8 + 14,4 + 12 = 34,4. Se exigen 30, así que cumple.
- Edad exigida: 60 − (60 − 57) × 12 / 25 − (60 − 50) × 10 / 25 = 60 − 1,44 − 4 = 54,56, es decir 54 años y 6 meses sin la fracción de mes. Cumple.
- Vías para comparar:
  - el docente con prorrateo de tres clases, que paga el 82 % del cargo;
  - la diferencial de minería con los demás servicios, que paga el haber general;
  - el régimen general, que no se cumple por la edad.
- La edad con tres clases aplica a la vez la regla de los docentes (Res. SSS 98/2006) y la de varias actividades del Decreto 8525/68 art. 16. Ningún caso resuelto leído la usa: es el criterio `PRORRATEO_DOCENTE_CON_DIFERENCIALES`.

## 6. Contrato propuesto

Todo aditivo en v1. El contrato vigente es `contracts/openapi.yaml`; esto es lo que se propuso. Las diferencias con lo que se hizo:

- lo declarado en `regimen_especial` tiene prioridad sobre los servicios marcados, en lugar de responder 422 si no coinciden;
- `Servicio.caja` es `anses`, `provincial` (también las municipales) o `profesional`;
- `POST /v1/encuadre` responde `clases`, `vias`, `no_aplican`, `mayor_haber`, `resumen` y `advertencias`. Los datos de cada régimen van en `regimenes`, y la caja otorgante sale como un requisito de cada vía;
- `AlternativaPrestacion.regimen` solo vale `general`. Sin el campo, la alternativa es del mismo régimen de la solicitud.

**Etapa 1, sin campos nuevos de entrada.**

- `AlternativaPrestacion` suma un campo opcional `regimen` (`general` o el de la solicitud). Con un régimen especial o servicios diferenciales que no se cumplen, `alternativas` trae la jubilación ordinaria del régimen general.
- La descripción de la edad avanzada y de la Ley 27.675 deja de rechazar los servicios diferenciales: cuentan como comunes.

**Etapa 2, la clase de cada servicio.**

- `Servicio.regimen_especial`, opcional: `docente`, `docente_universitario`, `investigador`, `magistrado` o `servicio_exterior`.
- `Servicio.frente_a_alumnos` y `Servicio.escuela_desfavorable`, opcionales, solo con los docentes.
- Con servicios marcados, los años del régimen (`anios_servicios_regimen`, `anios_frente_a_alumnos`, `anios_continuos_regimen`) salen de los servicios. Si además se declaran y no coinciden, 422.
- `Servicio.caja`, opcional: `anses` (por defecto), `provincial`, `municipal` o `profesional`, con `caja_nombre` libre.

**Etapa 3, el encuadre.**

- `POST /v1/encuadre` (`encuadrarCaso`) recibe la solicitud del haber inicial sin `prestacion` ni `regimen`, más los datos de cargo de cada régimen marcado y la fecha de diagnóstico si la hay. Responde:
  - `computo`: los meses de cada clase y de cada caja;
  - `caja_otorgante`: la caja otorgante y por qué;
  - `vias`: cada una con `via`, `prestacion`, `regimen`, `cumple`, `requisitos`, `haber_inicial`, `total_mensual`, `notas`, `norma` y la `solicitud` lista para `POST /v1/haber-inicial`;
  - `mayor_haber`: la vía que se cumple y paga más, o ninguna;
  - `avisos` y `criterios`.
- Por qué un endpoint aparte y no un campo de `/v1/haber-inicial`:
  - el resultado del haber sigue siendo de una vía, con su trazabilidad completa;
  - los dorados que existen no cambian;
  - la pantalla pide el detalle de la vía elegida con la solicitud que trae el encuadre, como ya hace la moratoria con `servicios_propuestos`.

## 7. Plan por etapas

Cada etapa lleva sus tres PR, como las anteriores: contrato, backend y pantalla.

| Etapa | Qué | Corrige | Estado |
| --- | --- | --- | --- |
| 1 | La vía general como alternativa cuando no se cumple el régimen especial o diferencial. La edad avanzada y la Ley 27.675 aceptan servicios diferenciales como comunes | Errores 1 y parte del 4 | Hecha: T-163 a T-165 (#459) y T-166 a T-168 (#463) |
| 2 | La clase de cada servicio y los años del régimen contados desde los servicios. En la pantalla, una columna «Clase» en Servicios | Prepara el 3 | Hecha: T-169 a T-171 (#467) |
| 3 | `POST /v1/encuadre` y la pantalla «En qué régimen encuadra», con la tabla de vías y el detalle de cada una | El pedido del humano | Hecha: T-169 a T-171 (#467) |
| 4 | Las combinaciones que daban 422: docente con diferenciales (Res. SSS 98/2006), especiales con diferenciales, Ley 27.675 con suplemento especial, simultaneidad universitaria con otro especial | Errores 2, 3 y 4 | Hecha: T-166 a T-168 (#463), T-178 a T-180 (#479) y T-187 a T-189 |
| 5 | Reciprocidad: la caja de cada servicio, la caja otorgante y el aviso cuando no es ANSES | Filas de otras cajas | Hecha: T-172 a T-174 (#471), y en el retiro y la pensión, T-175 a T-177 (#475) |
| 6 | Pendientes de los regímenes: art. 10 bis de los magistrados, el docente sin comunes que compensa con la edad (Res. SSS 98/2006), los 12 meses en el cargo docente | Sección 7 de las etapas | Hecha: T-181 a T-186 (#487) |

**Casos que tenían que andar** (ficticios), además de los tres de 5.3. Los cuatro andan:

- un diplomático con 18 años en el Servicio Exterior y 12 en una actividad diferencial: los 30 se cumplen;
- un docente con VIH, 52 años, 22 de servicios y 12 desde el diagnóstico: vía de la Ley 27.675 y, si cumple el régimen docente, con suplemento;
- dos cajas, 20 años en ANSES y 12 en una caja provincial: otorga ANSES y cuenta los 32;
- dos cajas, 12 años en ANSES y 20 en una provincial: Iusia avisa que otorga la provincial.

**Criterios registrados** en `backend/data/criterios.csv`, todos pendientes de validar en el [#15](https://github.com/TheChosenOneReturns/Iusia/issues/15) o, los docentes de T-166, en el #88:

- `PRORRATEO_DOCENTE_CON_DIFERENCIALES`, que incluye la edad con tres clases (Res. SSS 98/2006);
- `LEY_27675_CON_SUPLEMENTO_ESPECIAL` (Res. SSS 42/2022 art. 3);
- `CAJA_OTORGANTE_POR_TIEMPO`, `PRORRATA_CAJA_PROFESIONAL` y `PRORRATA_EN_INVALIDEZ_Y_PENSION` (Decreto-Ley 9316/46 y Res. SSS 363/81);
- `PRORRATA_TEMPORE_MAGISTRADOS` (Ley 24.018 art. 10 bis);
- `COMPENSACION_DOCENTE_POR_EDAD` y `DOCENTE_12_MESES_EN_EL_CARGO` (Ley 24.016 arts. 2 y 4).

De los que se propusieron, tres no se registraron porque no cambian una cuenta: la vía general sale de una norma expresa (Decreto 473/92 art. 2 inc. 3), y el suplemento único y que la vía que más paga no es obligatoria van como avisos del encuadre. `SIMULTANEIDAD_DOCENTE_Y_UNIVERSITARIA` quedó en `INTEGRACION_DE_REGIMENES_ESPECIALES`, que alcanza a cualquier par con la universidad.

**Lo que queda por hacer**

- [x] La simultaneidad universitaria con otro régimen especial (Res. SSS 33/2009, art. 1 inc. b párr. 3): T-187 a T-189, como reclamo.
- [ ] Que un previsionalista valide los criterios (#15).
- [ ] Comparar con expedientes y liquidaciones reales, sin datos personales.

## 8. Lo que no se verificó

- En el supuesto de dos regímenes especiales del [art. 1 inc. i de la Ley 26.508](https://www.argentina.gob.ar/normativa/nacional/ley-26508-157398/texto) hay una regla de encuadre más beneficioso. Falta verificar el alcance de esa regla en cada caso. La marca de mayor haber compara importes y por sí sola no acredita un derecho.
- La edad prorrateada con tres clases (ejemplo C). La fórmula sale del Decreto 8525/68 art. 16, que se leyó en su texto original y no en el ordenado de 1975.
- Si quien dejó la docencia y terminó en otra actividad cobra el suplemento sobre el cargo docente de cuando la dejó. La Res. SSS 98/2006 (inc. 3) pide el cese en el cargo docente, no que sea el último trabajo. La Res. SSS 33/2005 art. 7 habla del cargo «al cese».
- Cómo combina ANSES los requisitos de la Ley 27.675 con los de un régimen especial para pagar el suplemento. La Res. SSS 42/2022 art. 3 dice «cuando ello sea procedente» y nada más.
- Los convenios con cajas no adheridas. La reglamentación de la reciprocidad sí se leyó después: la Res. MTEySS 833/2006 mantiene el Decreto-Ley 9316/46 y la Res. SSS 363/81 hasta que opere el Convenio 49/05. La primera versión de este documento la citaba como 883/2006.
- Qué instrucción aplica ANSES a la simultaneidad de investigadores y docentes universitarios. Falta una fuente oficial que acredite la vigencia y el alcance de la Circular DP 54/15 para estos casos. También faltan los fallos completos. De *Chambouleyron* se leyó la parte abierta en vLex y de *Menegotto*, el resumen de un estudio jurídico.
- Si al magistrado a prorrata se le exige el último cese en el cargo, y si el haber máximo va antes de prorratear. Iusia hace las dos cosas y lo registra en su criterio.
- Si un período docente y universitario simultáneo cuenta en los dos regímenes.
- Todo se probó con casos ficticios. Hace falta compararlo con expedientes reales y que un previsionalista valide los criterios de la sección 7.

## 9. Fuentes

Leídas el 20 y el 21/12/2026, para las etapas 4 a 6:

- [Res. SSS 363/81](https://www.argentina.gob.ar/normativa/nacional/norma-61660/texto), Res. SSS 16/2010, Res. MTEySS 833/2006 y Decreto 78/94 ap. 3: las otras cajas.
- [Res. SSS 42/2022](https://www.argentina.gob.ar/normativa/nacional/norma-376498/texto): arts. 1 a 4.
- [Res. SSS 10/2020](https://www.argentina.gob.ar/normativa/nacional/resoluci%C3%B3n-10-2020-337512/actualizacion): anexo I pt. 4, la prorrata tempore.
- [Ley 24.016](https://www.argentina.gob.ar/normativa/nacional/norma-415/texto): arts. 2 a 4.
- [Ley 26.508](https://www.argentina.gob.ar/normativa/nacional/ley-26508-157398/texto) art. 1 incs. b e i, y el Decreto 1175/2009, que no observó esas frases.
- CF Mendoza, Sala B, [*Chambouleyron, Jorge Luis c/ ANSES*](https://ar.vlex.com/vid/chambouleyron-jorge-luis-c-916020559), FMZ 6142/2020, 05/12/2022; CF Mar del Plata, [*Menegotto, Andrea Cecilia c/ ANSeS*](https://www.estudioalvarezg.com/2026/07/Juris-2026-Menegotto-Andrea-Cecilia.html), 19670/2023, 03/03/2026. Copias no oficiales.
- Circular PREV-11-51/16 de ANSES, en una [copia archivada](https://web.archive.org/web/2024id_/http://www.unterseccionalroca.org.ar/imagenes/documentos/leg/Circular%20%20prev%2011-51-16%20%28ANSES%20-%20DECRETO%20137-05%29.pdf) del sindicato UNTER, que ya no tiene el original en línea.

Leídas el 18/12/2026:

- [Ley 24.241](https://www.argentina.gob.ar/normativa/nacional/norma-639/actualizacion), texto actualizado: arts. 19, 34 bis, 37, 38, 156, 157 y 168.
- [Decreto-Ley 9316/46](https://www.argentina.gob.ar/normativa/nacional/norma-233426/texto), reciprocidad: arts. 2, 6 y 7.
- [Res. SSS 98/2006](https://www.argentina.gob.ar/normativa/nacional/norma-120052/texto): texto del art. 4 de la Res. SSS 33/2005.
- [Res. SSS 33/2005](https://www.argentina.gob.ar/normativa/nacional/norma-105932/actualizacion): arts. 7 y 11.
- [Decreto 473/92](https://www.argentina.gob.ar/normativa/nacional/norma-8511/texto): art. 2.
- [Res. SSS 33/2009](https://www.argentina.gob.ar/normativa/nacional/resoluci%C3%B3n-33-2009-160604/actualizacion): reglamentación del art. 1 de la Ley 26.508.
- [Ley 22.929](https://www.argentina.gob.ar/normativa/nacional/norma-47999/actualizacion): arts. 3 y 4.
- [Ley 24.018](https://servicios.infoleg.gob.ar/infolegInternet/anexos/0-4999/417/texact.htm), texto actualizado: arts. 9, 10 y 10 bis.
- [Ley 22.731](https://www.argentina.gob.ar/normativa/nacional/ley-22731-79746/actualizacion): art. 3.

Leídas antes, citadas desde [regimenes-especiales.md](regimenes-especiales.md):

- Ley 24.016 y Decreto 8525/68 art. 16 (secciones 3.2 y 6.1);
- Decreto 4257/68 y Decreto 55.211/35 art. 65 (secciones 3.2 y 5.2);
- Leyes 20.475 y 20.888 (sección 5.8);
- Ley 27.675 y Res. SSS 42/2022 (sección 5.9);
- Ley 27.705 (moratoria; entrada de T-39 en `MEMORY.md`).
