# Informe técnico: cálculo del haber inicial, movilidad y casos especiales (Argentina, nov. 2026)

30 de noviembre de 2026 · Santiago

## Resumen ejecutivo y alcance

A noviembre de 2026, el haber inicial del régimen general se calcula con la Ley 24.241 (PBU + PC + PAP) sobre las remuneraciones de los últimos 10 años actualizadas, y los haberes en curso se reajustan **todos los meses por el IPC del INDEC con dos meses de rezago** (DNU 274/2024). Sobre esa base hay tres capas que cambian el resultado de cualquier liquidación: el período del que vienen las remuneraciones, el régimen (general, especial, diferencial, moratoria, PUAM) y la jurisprudencia que el caso puede invocar.

El informe cubre:

- Fórmulas del primer haber y de cada índice de actualización de remuneraciones, por tramo histórico.
- Fórmulas de movilidad desde 2008 hasta hoy, porque un reclamo judicial suele cruzar varias leyes.
- Casos especiales con su norma y su fórmula diferencial.
- Fallos que alteran el cálculo, incluidos los de 2025 y 2026.
- Liquidación de retroactivos e intereses, y las páginas oficiales donde salen los índices cada mes.

**Advertencias de uso.** Los montos son ilustrativos y deben verificarse contra la resolución vigente de ANSES o de la Secretaría de Seguridad Social del mes de cálculo. La movilidad de la Ley 27.609 está en revisión judicial (Cámara Federal de la Seguridad Social, caso *Galleta*, 13/11/2026) sin fallo de fondo de la Corte Suprema a la fecha. Este documento es una herramienta técnica, no reemplaza el análisis del expediente concreto.

## Marco normativo clave

Toda liquidación parte de la Ley 24.241 (SIPA) y se corrige con tres familias de normas: las de actualización de remuneraciones, las de movilidad y las que crean regímenes propios. La tabla ordena las normas por el tipo de caso que resuelven.

| Tipo de caso | Norma clave | Qué fija para el cálculo |
| --- | --- | --- |
| Régimen general (relación de dependencia y autónomos) | [Ley 24.241](https://servicios.infoleg.gob.ar/infolegInternet/anexos/0-4999/639/texact.htm), con Ley 26.425 (fin de las AFJP, 2008) | Requisitos (art. 19), PBU (art. 20), PC (arts. 23-26), PAP (art. 30), edad avanzada, invalidez y pensión |
| Topes y procedimiento judicial | Ley 24.463 de Solidaridad Previsional | Haber máximo (art. 9 inc. 3), juicio de reajuste ante la Cámara Federal de la Seguridad Social |
| Actualización de remuneraciones para el haber inicial | Ley 26.417 (art. 2), Ley 27.609, DNU 274/2024 (art. 4) y disposiciones mensuales de la Subsecretaría de Seguridad Social | Índice con el que se llevan los sueldos históricos a la fecha de cese |
| Movilidad de haberes en curso | Ley 26.417 (2009-2017), Ley 27.426 (2018-2020), Ley 27.609 (2021-mar. 2024), DNU 274/2024 (desde abr. 2024) | Fórmula de reajuste periódico de cada tramo |
| Haber mínimo garantizado | Ley 24.241 art. 125 y resoluciones mensuales de ANSES | Piso del haber y base imponible mínima y máxima |
| Bono previsional | Decretos mensuales del Poder Ejecutivo | Suma fija de $70.000, no integra el haber ni se actualiza desde marzo de 2024 |
| Edad avanzada | Ley 24.241 art. 34 bis | 70 años y 10 de servicios; haber reducido |
| Invalidez y pensión | Ley 24.241 arts. 48, 53, 97 y 98 | Porcentajes sobre el ingreso base o sobre el haber del causante |
| PUAM | Ley 27.260 (Título II) | 80 % del haber mínimo desde los 65 años, sin aportes |
| Moratorias | Leyes 24.476, 26.970 y 27.705 (esta última vencida en marzo de 2025) | Cómputo de servicios sin aportes con plan de pagos descontado del haber |
| Docentes | Ley 24.016 (no universitarios) y Ley 26.508 (universitarios) | 82 % de la remuneración del cargo |
| Investigadores científicos | Ley 22.929 | 85 % de la remuneración del cargo |
| Poder Judicial, Ministerio Público y Servicio Exterior | Leyes 24.018 y 22.731, modificadas por Ley 27.546 (2020) | Requisitos y haber propio, con aporte diferencial |
| Tareas diferenciales (penosas, riesgosas, insalubres) | Decreto 4257/68 y regímenes sectoriales | Menor edad y menos años de servicio |
| Construcción y trabajo rural | Ley 26.494 y Ley 26.727 | Edad reducida (55 y 57 años) con haber del régimen general |
| Personas con discapacidad o ceguera | Ley 20.475 y Ley 20.888 | Edad y servicios reducidos |
| Reajuste por vía administrativa | Ley 27.260 (Título I, Reparación Histórica) | Recomposición con criterios de la Corte, por acuerdo |
| Impuesto a las ganancias sobre haberes | Ley 20.628 y fallo *García* (CSJN, 2019) | Exención por vulnerabilidad, caso por caso |

Las leyes de movilidad no se suceden en limpio: cada cambio dejó un período de empalme que hoy se discute en juicio. Por eso un motor de cálculo debe guardar la fecha de cada tramo y no solo la norma vigente.

## Cálculo del primer haber jubilatorio (régimen general)

El haber inicial es la suma de tres componentes: una suma fija igual para todos (PBU) y dos componentes proporcionales al sueldo promedio y a los años aportados antes (PC) y desde (PAP) el 01/07/1994. El resultado se acota entre el haber mínimo y el haber máximo del mes de alta.

### Requisitos (Ley 24.241, art. 19)

- Edad: 65 años varones, 60 años mujeres (las mujeres pueden optar por seguir hasta los 65).
- Servicios: 30 años con aportes computables en el sistema de reciprocidad.
- Compensación: 2 años de edad por encima del mínimo cubren 1 año de servicio faltante.
- Cómputo por hijos (art. 22 bis, Decreto 475/2021): 1 año por hijo nacido con vida y 2 por hijo adoptado, con adicionales por discapacidad y por AUH, solo para mujeres o personas gestantes.

### Fórmula general

```math
H_0 = \min\Big(H_{max},\ \max\big(H_{min},\ PBU + PC + PAP\big)\Big)
```

```math
PC = 0{,}015 \cdot n_{PC} \cdot \bar{R}, \qquad PAP = 0{,}015 \cdot n_{PAP} \cdot \bar{R}, \qquad n_{PC} + n_{PAP} \le 35
```

Donde:

- PBU: Prestación Básica Universal, monto fijo que ANSES publica cada mes. Noviembre 2026: $203.182,22 ([Res. ANSES 304/2026](https://www.argentina.gob.ar/normativa/nacional/norma-431696/texto), art. 4).
- n\_PC: años con aportes anteriores al 01/07/1994 (fracción mayor de 6 meses = 1 año). El Libro I de la Ley 24.241 rige desde el 15/07/1994 (Decreto 56/94), pero los aportes son mensuales: el Decreto 679/95 art. 30 cuenta la PAP «a partir del mes de julio de 1994 inclusive».
- n\_PAP: años con aportes al régimen público desde esa fecha (art. 30). Si el total supera 35, se toman los 35 más favorables.
- R̄: promedio mensual de las remuneraciones sujetas a aportes, actualizadas, percibidas en los 10 años inmediatamente anteriores al cese (art. 24 inc. a). No se computan el SAC ni lo que exceda la base imponible máxima de cada mes (art. 25), y se excluyen los períodos inactivos.
- H\_min y H\_max: haber mínimo garantizado (art. 125) y haber máximo (Ley 24.463, art. 9 inc. 3). Noviembre 2026: $444.158,46 y $2.988.765,82 (Res. 304/2026, arts. 1 y 2).

### Promedio de remuneraciones según el tipo de servicio (art. 24)

```math
\bar{R}_{dep} = \frac{1}{N} \sum_{m \in \text{últimos 120 meses}} \min\big(R_m,\ B^{max}_m\big) \cdot C_m
```

- Dependencia (inc. a): R\_m es la remuneración del mes m, B^max\_m la base imponible máxima vigente en ese mes, C\_m el coeficiente de actualización al mes de cese (sección siguiente) y N la cantidad de meses con remuneración dentro de los 10 años.
- Autónomos (inc. b): promedio de los montos actualizados de las categorías en que aportó durante **toda** su vida laboral, no solo los últimos 10 años. La Corte lo exige desde *Makler* (2003).
- Servicios mixtos (inc. c): se calcula un haber por cada tipo y se suman en proporción al tiempo de cada uno.

```math
PC_{mixta} = 0{,}015 \cdot \big(n_{dep} \cdot \bar{R}_{dep} + n_{aut} \cdot \bar{R}_{aut}\big)
```

### Ejemplo numérico (alta en noviembre 2026)

Varón de 65 años, en relación de dependencia, con 10 años de aportes antes de julio de 1994 y 25 después, y un promedio actualizado de $2.000.000.

| Componente | Cálculo | Monto ($) |
| --- | --- | --- |
| PBU | Valor fijo noviembre 2026 | 203.182,22 |
| PC | 0,015 × 10 × 2.000.000 | 300.000,00 |
| PAP | 0,015 × 25 × 2.000.000 | 750.000,00 |
| Haber inicial | Suma, dentro de \[444.158,46; 2.988.765,82\] | 1.253.182,22 |

La tasa de sustitución queda en 62,7 % del promedio. Quien empezó a aportar después de julio de 1994 no tiene PC: todo su componente proporcional es PAP.

## Actualización de remuneraciones para el haber inicial

El índice que lleva cada sueldo histórico a la fecha de cese depende de cuándo cesó el afiliado y de qué tramo de remuneraciones se trate. Es la variable que más mueve un haber inicial y la principal fuente de juicios de reajuste.

### Mecánica del coeficiente

```math
C_m = \frac{I_{c}}{I_m}, \qquad R^{act}_m = \min\big(R_m,\ B^{max}_m\big) \cdot C_m
```

- I\_c: valor del índice en el mes (o trimestre) de cese; I\_m: valor en el mes devengado m.
- Cuando el reclamo combina dos índices (por ejemplo ISBIC hasta 02/2009 y otro después), el coeficiente se encadena:

```math
C_m = \frac{ISBIC_{02/2009}}{ISBIC_m} \cdot \frac{I^{26.417}_{c}}{I^{26.417}_{02/2009}} \quad \text{para } m \le 02/2009
```

### Índice aplicable según la fecha de cese

| Fecha de cese | Índice que aplica ANSES | Criterio judicial | Fuente |
| --- | --- | --- | --- |
| 15/07/1994 a 28/02/2009 | Res. ANSES 140/95 (congela la actualización en 03/1991) | ISBIC sin el corte de 1991 hasta la fecha de cese. *Elliff* (2009) y *Blanco* (2018) | CSJN |
| 01/03/2009 a 2017 | Índices de la Ley 26.417, art. 2, aprobados por la Secretaría de Seguridad Social | La Cámara suele ordenar ISBIC hasta 02/2009 y desde allí los índices de la Ley 26.417 | Ley 26.417 y jurisprudencia de la CFSS |
| 2018 a febrero 2021 | Índice combinado del art. 3 de la Ley 27.426 (base Ley 27.260, art. 5, ap. I, inc. b) | Se discute su aplicación retroactiva a sueldos anteriores a 2009 | Ley 27.426 |
| Desde 01/03/2021 | Índice combinado del art. 2 de la Ley 26.417, texto del art. 4 de la Ley 27.609: el índice de la Ley 27.260 combinado con el RIPTE, publicado por trimestre de cese | Vigente, sin cuestionamiento masivo | Ley 27.609 y Res. SSS 3/2021 (metodología) |

*Blanco* (CSJN, 18/12/2018) declaró inconstitucionales la Res. ANSES 56/2018 y la Res. SSS 1/2018, que reemplazaban el ISBIC por el RIPTE para los ceses de 1995-2008, y exhortó al Congreso a fijar el indicador para ese período ([cobertura del fallo](https://www.iprofesional.com/legales/283462-La-Corte-fallo-en-contra-del-Gobierno-y-pidio-al-Congreso-un-indice-para-calcular-el-haber-inicial-de-las-jubilaciones)). El DNU 274/2024 no modificó el índice de remuneraciones: solo cambió la movilidad.

### Calendario de publicación 2026

La Subsecretaría de Seguridad Social aprueba los coeficientes por disposición trimestral y ANSES los ratifica en su resolución mensual de haberes (art. 6).

| Ceses desde | Disposición SSSS | Ratificada en |
| --- | --- | --- |
| 31/10/2026 (pedidos desde 01/11/2026) | DI-2026-10-APN-SSSS#MCH (10/08/2026), anexo IF-2026-73017425-APN-DNPSS#MCH | [Res. ANSES 304/2026](https://www.argentina.gob.ar/normativa/nacional/norma-431696/texto) |
| 31/08/2026 (pedidos desde 01/09/2026) | DI-2026-10-APN-SSSS#MCH | Res. ANSES 257/2026 |
| 31/05/2026 (pedidos desde 01/06/2026) | Disposición SSSS 5/2026 ([nota](https://www.iprofesional.com/economia/454519-anses-oficializo-nuevos-indices-para-calcular-haber-inicial-futuros-jubilados-junio-2026)) | Resolución ANSES de junio 2026 |
| 31/01/2026 (pedidos desde 01/02/2026) | DI-2025-29-APN-SSSS#MCH (07/11/2025), anexo IF-2025-119771134-APN-DNPSS#MCH | [Res. ANSES 21/2026](https://www.boletinoficial.gob.ar/detalleAviso/primera/337725/20260126) |

Los coeficientes numéricos están solo en el anexo de cada disposición, en la edición web del Boletín Oficial. Para los ceses de diciembre 2026 a febrero 2027 corresponde una nueva disposición, que a la fecha de este informe no fue localizada.

## Movilidad y reajuste de haberes

Desde julio de 2024 el haber se reajusta todos los meses por la variación del IPC de dos meses antes: noviembre 2026 subió 1,93 % (IPC de septiembre) y diciembre 2026 subiría 2,17 % (IPC de octubre, según prensa, pendiente de resolución oficial). Para reajustes judiciales hay que encadenar las fórmulas de cada período, porque un mismo haber pudo atravesar cinco regímenes.

### Fórmula vigente: DNU 274/2024

El anexo del decreto define la movilidad del mes t como la variación mensual del IPC nacional del INDEC "correspondiente al mes previo al mes anterior al del pago" ([Anexo IF-2024-30611360-ANSES-DGP](https://biblioteca.afip.gob.ar/dcp/DEC_C_000274_2024_03_22)). El art. 32 nuevo agrega que la aplicación del índice nunca puede reducir el haber.

```math
m_t = \frac{IPC_{t-2}}{IPC_{t-3}} - 1, \qquad H_t = H_{t-1} \cdot \big(1 + \max(0,\ m_t)\big)
```

```math
H_T = H_{t_0} \cdot \prod_{k=t_0+1}^{T} \big(1 + \max(0,\ m_k)\big)
```

**Transición (arts. 2 a 5).** Abril 2024: aumento extraordinario de 12,5 % sobre el haber de marzo, más un adelanto de la movilidad de junio calculado por IPC. Mayo 2024: otro adelanto por IPC. Junio 2024: aumento por IPC. Todo se imputó a cuenta de la movilidad de junio de la Ley 27.609, sin descontar el excedente. La primera actualización plena rigió desde julio de 2024 (IPC de mayo).

### Fórmulas históricas

| Período | Norma | Fórmula | Frecuencia | Estado judicial |
| --- | --- | --- | --- | --- |
| 07/2024 a hoy | DNU 274/2024 | IPC del mes t-2 | Mensual | Vigente; se reclama el empalme de enero-marzo 2024 |
| 04/2024 a 06/2024 | DNU 274/2024, art. 4 | 12,5 % extraordinario + adelantos por IPC | Mensual | Transición |
| 03/2021 a 03/2024 | Ley 27.609 | 50 % recaudación + 50 % salarios, con tope por recursos | Trimestral (mar., jun., sep., dic.) | Inconstitucional en *Galleta* (CFSS Sala II, 13/11/2026) y otras cámaras; Corte sin fallo |
| 2020 | Ley 27.541 (art. 55, suspensión) y Decretos 163/20, 495/20, 692/20 y 899/20 | Aumentos por decreto (suma fija + porcentaje) | Trimestral | Inconstitucionales donde dieron menos que la Ley 27.426 (varias cámaras) |
| 03/2018 a 12/2019 | Ley 27.426 | 70 % IPC + 30 % RIPTE del trimestre cerrado seis meses antes | Trimestral | Válida: *Fernández Pastor* (CSJN, 04/12/2025) |
| 03/2009 a 12/2017 | Ley 26.417 | 50 % recaudación + 50 % salarios, con tope de 1,03 × recursos por beneficio | Semestral (mar. y sep.) | Válida |
| 01/2002 a 12/2006 | Sin fórmula (aumentos por decreto) | Índice de Salarios Nivel General del INDEC | Según sentencia | *Badaro II* (CSJN, 26/11/2007) |
| 04/1991 a 03/1995 | Ley 18.037 (régimen anterior) | Índice de salarios nivel general | Según sentencia | *Sánchez* (CSJN, 2005) |

### Ley 27.609 (03/2021 a 03/2024), transcripta del anexo

Para marzo, junio y septiembre (q = m, j, s) se aplica la media simple de recaudación y salarios. En diciembre opera un tope que limita la movilidad anual a 1,03 veces la variación de los recursos totales por beneficio ([anexo de la ley](https://biblioteca.afip.gob.ar/dcp/LEY_C_027609_2020_12_29)).

```math
m_q = 0{,}50 \cdot RT_q + 0{,}50 \cdot W_q
```

```math
m_d = \begin{cases} a = 0{,}50 \cdot RT_d + 0{,}50 \cdot W_d & \text{si } a \le b \\[4pt] b = \dfrac{1 + 1{,}03 \cdot R}{(1+m_m)(1+m_j)(1+m_s)} - 1 & \text{si } a > b \end{cases}
```

```math
RT_m = \left( \frac{\sum_{oct\,t-1}^{dic\,t-1} RT}{\sum_{oct\,t-2}^{dic\,t-2} RT} \right)^{1/4} - 1 \qquad W_m = \max\left( \frac{RIPTE_{dic\,t-1}}{RIPTE_{sep\,t-1}} - 1;\ \frac{IS_{dic\,t-1}}{IS_{sep\,t-1}} - 1 \right)
```

```math
R = \frac{\sum_{oct\,t-1}^{sep\,t} R}{\sum_{oct\,t-2}^{sep\,t-1} R} - 1
```

- RT: recursos tributarios de ANSES por beneficio, netos de aportes del Tesoro; compara el mismo trimestre de años consecutivos. Junio usa ene-mar, septiembre abr-jun y diciembre jul-sep.
- W: el mayor entre la variación del RIPTE y la del Índice de Salarios del INDEC, en trimestres consecutivos (junio: dic a mar; septiembre: mar a jun; diciembre: jun a sep).
- R: recursos totales por beneficio de ANSES, períodos de 12 meses consecutivos.

### Ley 27.426 (03/2018 a 12/2019)

```math
m_t = 0{,}70 \cdot \left(\frac{IPC_{t-6}}{IPC_{t-9}} - 1\right) + 0{,}30 \cdot \left(\frac{RIPTE_{t-6}}{RIPTE_{t-9}} - 1\right), \quad t \in \{mar, jun, sep, dic\}
```

Ejemplo: la movilidad de marzo usa la variación entre junio y septiembre del año anterior. El primer ajuste (marzo 2018) tomó el tercer trimestre de 2017, y por eso se reclamó la pérdida del empalme que la Corte rechazó en *Fernández Pastor*.

### Valores que se mueven con la movilidad

El haber mínimo, el máximo, la PBU, la PUAM y las bases imponibles se multiplican cada mes por el mismo factor (1 + m\_t).

| Concepto | Noviembre 2026 ($) | Norma |
| --- | --- | --- |
| Haber mínimo garantizado | 444.158,46 | Res. ANSES 304/2026, art. 1 |
| Haber máximo | 2.988.765,82 | Res. 304/2026, art. 2 |
| Base imponible mínima | 149.592,45 | Res. 304/2026, art. 3 |
| Base imponible máxima | 4.861.685,38 | Res. 304/2026, art. 3 |
| PBU | 203.182,22 | Res. 304/2026, art. 4 |
| PUAM (80 % del mínimo) | 355.326,77 | Res. 304/2026, art. 5 |

Fuente: [Res. ANSES 304/2026](https://www.argentina.gob.ar/normativa/nacional/norma-431696/texto). Diciembre 2026 estimado por prensa: haber mínimo de $453.796,70 (× 1,0217).

### Bono, aguinaldo y suplemento del 82 % del SMVM

- **Bono previsional:** $70.000 fijos desde marzo de 2024, por decreto mensual. No integra el haber ni se actualiza. Quien cobra más del mínimo recibe solo la diferencia hasta llegar a mínimo + 70.000.

```math
Bono = \max\big(0,\ \min(70.000,\ H_{min} + 70.000 - H)\big)
```

- **Aguinaldo:** 50 % del haber de junio y de diciembre; el bono no se computa.
- **Suplemento art. 125 bis (Ley 27.426):** garantiza el 82 % del SMVM a quien tenga 30 años de aportes efectivos, sin moratoria. Con un SMVM de unos $398.800 en noviembre 2026 (prensa), el 82 % da unos $327.000, por debajo del haber mínimo: hoy no opera.
- **Leyes de recomposición vetadas:** el Congreso aprobó aumentos compensatorios en 2024 y en 2025 y ambos fueron vetados por el Poder Ejecutivo; los vetos quedaron firmes.

## Casos especiales diferenciados

Los casos especiales cambian una de tres cosas: los requisitos (edad, años), la base del haber (promedio de 10 años, sueldo del cargo, ingreso base de 5 años) o el porcentaje aplicado. Se agrupan en prestaciones del propio régimen general, regímenes especiales de 82 % u 85 % y regímenes diferenciales de edad reducida.

### Prestaciones del régimen general con fórmula propia

| Caso | Requisitos | Fórmula del haber | Norma |
| --- | --- | --- | --- |
| Edad avanzada | 70 años (ambos sexos); 10 años de servicios con aportes, 5 dentro de los 8 previos al cese; autónomos con 5 años de afiliación | 0,70 × PBU + PC + PAP | Ley 24.241, art. 34 bis |
| Retiro por invalidez | Incapacidad de 66 % o más, sin edad jubilatoria; transitorio y luego definitivo | 70 % del ingreso base (aportante regular) o 50 % (irregular con derecho) | Arts. 48, 49 y 97 |
| Pensión por fallecimiento | Cónyuge, conviviente (5 años, o 2 con hijos) e hijos hasta 18 años o incapacitados | Porcentaje sobre el haber del causante (ver fórmula) | Arts. 53 y 98 |
| PUAM | 65 años, sin otro beneficio, con residencia mínima | 80 % del haber mínimo: $355.326,77 en noviembre 2026. No genera pensión | Ley 27.260, art. 13 |
| Moratoria | Edad cumplida y servicios faltantes; evaluación socioeconómica | Haber calculado con los años regularizados, menos la cuota mensual del plan | Ley 24.476 (vigente, períodos hasta 30/09/1993); Ley 27.705 (tramo con edad cumplida vencido el 23/03/2025) |
| Autónomos | Requisitos generales | PC y PAP sobre el promedio de categorías de toda la vida aportada | Art. 24 inc. b; *Makler* (CSJN, 2003) |
| Monotributo | Requisitos generales | Los años computan; la PAP se calcula sobre una renta de referencia baja, por lo que el haber suele quedar en el mínimo | Régimen simplificado |

**Ingreso base para invalidez y pensión de afiliado activo (art. 97).** Es el promedio mensual de remuneraciones o rentas de los últimos 5 años previos a la invalidez o al fallecimiento, actualizadas con el mismo índice del haber inicial, sin SAC y con el tope del art. 9.

```math
IB = \frac{1}{N} \sum_{m \in \text{últimos 60 meses}} \min(R_m, B^{max}_m) \cdot C_m, \qquad H_{inv} = \begin{cases} 0{,}70 \cdot IB & \text{regular} \\ 0{,}50 \cdot IB & \text{irregular con derecho} \end{cases}
```

**Pensión (art. 98).** La base es el haber del jubilado fallecido o, si estaba en actividad, el retiro por invalidez que le habría correspondido. Para un activo regular la pensión sin hijos equivale a 0,70 × 0,70 = 49 % del ingreso base.

```math
P_{c\acute{o}nyuge} = \begin{cases} 0{,}70 \cdot H_{causante} & \text{sin hijos con derecho} \\ 0{,}50 \cdot H_{causante} & \text{con hijos} \end{cases} \qquad P_{hijo} = 0{,}20 \cdot H_{causante}
```

- Sin cónyuge ni conviviente, el 50 % se suma y se reparte en partes iguales entre los hijos.
- La suma de las pensiones no puede superar el 100 % del haber del causante; si lo supera, se reduce a prorrata.
- Cuando un beneficiario pierde el derecho, se recalcula la parte de los demás.

### Regímenes especiales (82 % u 85 %)

En estos regímenes ANSES calcula primero el haber del régimen general y paga un suplemento hasta llegar al porcentaje de la ley especial.

```math
H = H_{gen} + S, \qquad S = \max\big(0,\ p \cdot R_{cargo} - H_{gen}\big)
```

| Régimen | Requisitos | Haber (p × base) | Movilidad | Aporte adicional | Norma |
| --- | --- | --- | --- | --- | --- |
| Docentes no universitarios | 60 años varones, 57 mujeres; 30 años de servicios docentes o 25 si 10 fueron frente a alumnos; sin compensar con edad | 82 % de la suma de cargos y horas asignados al cese | Ley: "82 % móvil"; en la práctica se litiga el mantenimiento del 82 % | 2 puntos | Ley 24.016, Decreto 137/05, Res. SSS 33/2005 |
| Docentes universitarios | 65 años varones, 60 mujeres (opción de seguir hasta 70); 25 años docentes universitarios, 10 frente a alumnos; último cese en la universidad | No menos del 82 % del cargo o suma de cargos ejercidos al cese durante 60 meses | Solo servicios universitarios: la de la Ley 22.929; servicios mixtos: la general | 2 puntos | [Ley 26.508](https://servicios.infoleg.gob.ar/infolegInternet/anexos/155000-159999/157398/norma.htm), art. 1 |
| Investigadores científicos | Edad y servicios propios del régimen, con antigüedad en investigación | 85 % de la remuneración del cargo al cese | Atada al cargo según la ley | Sí | Ley 22.929 |
| Magistrados y Ministerio Público | 65 años (mujeres con escala transitoria), 30 años de servicios y antigüedad mínima en el Poder Judicial | 82 % del promedio de las últimas 120 remuneraciones actualizadas | Según la remuneración del cargo | Sí, superior al general | Ley 24.018, texto Ley 27.546 |
| Servicio Exterior | Requisitos propios del régimen | 82 % del promedio de las últimas 120 remuneraciones actualizadas | Según la remuneración del cargo | Sí | Ley 22.731, texto Ley 27.546 (art. 8) |

Notas de cálculo:

- La Ley 27.609 (art. 3) aplica la movilidad general a los regímenes especiales que no tengan un incremento propio.
- En el régimen docente, la escala de deducción del art. 9, ap. 2, de la Ley 24.463 se aplica sobre el haber total (general + suplemento), según la Res. SSS 33/2005, art. 8.
- Con servicios en dos regímenes especiales, el afiliado queda en el más beneficioso, sin sumar remuneraciones de ambos (Ley 26.508, art. 1 inc. i). Puede renunciar a los servicios especiales si le bajan el haber.
- Docente universitario con dedicación de hasta 20 horas y servicios simultáneos: se adiciona 2,7333 % del 82 % del mejor cargo por cada año simultáneo, hasta ese 82 %.

### Regímenes diferenciales y de edad reducida

Estos regímenes bajan la edad y los años exigidos, pero el haber se calcula con las reglas generales (PBU + PC + PAP).

| Régimen | Qué cambia | Norma |
| --- | --- | --- |
| Tareas penosas, riesgosas, insalubres o de envejecimiento prematuro | Edad y servicios reducidos según la actividad; la insalubridad exige declaración previa de la autoridad laboral (Res. SSS 54/2001) | Decreto 4257/68 y regímenes sectoriales |
| Construcción | 55 años y 300 meses de aportes, la mayor parte en la industria | Ley 26.494 |
| Trabajo rural | 57 años (ambos sexos) y 25 años de servicios con aportes | Ley 26.727 |
| Personas con discapacidad | Edad y servicios reducidos, con incapacidad acreditada durante los servicios | Ley 20.475 |
| Ceguera | Edad y servicios reducidos | Ley 20.888 |

Cuando se mezclan servicios diferenciales y comunes, la práctica administrativa prorratea: cada año diferencial vale N\_gen / N\_dif años comunes.

```math
n_{equiv} = n_{com} + n_{dif} \cdot \frac{N_{gen}}{N_{dif}} \ \ge\ N_{gen}
```

Ejemplo: si el régimen diferencial exige 25 años y el general 30, cada año diferencial computa 1,2 años. La edad se prorratea con la misma proporción.

### Servicios en varias cajas (reciprocidad)

Hay dos sistemas. La Res. MTEySS 833/2006 mantiene los dos hasta que opere el Convenio 49/05.

- **Cajas provinciales y municipales** (Decreto-Ley 9316/46). Otorga una sola, la que tiene más años con aportes; con los mismos años, elige el afiliado (Ley 24.241 art. 168). Liquida con su ley, como si todos los servicios y las remuneraciones fueran suyos (art. 7). Las demás solo reconocen los servicios y transfieren aportes.
- **Cajas profesionales** (Res. SSS 363/81). Cada caja calcula su haber teórico y paga la proporción de los años que reconoce, sin haber mínimo (arts. 5 y 7). Si los requisitos se cumplen en una caja, esa paga el haber completo por su cuenta (art. 13).

## Jurisprudencia clave y casos recientes

El frente judicial abierto a noviembre de 2026 es la movilidad de la Ley 27.609: tres salas de la Cámara Federal de la Seguridad Social la declararon inconstitucional en doce días, mientras la Corte Suprema tiene a estudio un fallo de la Cámara Federal de Mendoza desde hace más de un año. La Ley 27.426, en cambio, quedó convalidada por la Corte en diciembre de 2025.

| Fecha | Caso | Tribunal | Qué resolvió | Efecto en el cálculo |
| --- | --- | --- | --- | --- |
| 13/11/2026 | [*Galleta, Carmen c/ ANSES s/ reajustes varios*](https://www.iprofesional.com/legales/470238-fallo-justicia-formula-movilidad-jubilatoria-recalculo-haber-ipc) | CFSS, Sala II | Inconstitucionalidad sobreviniente de la Ley 27.609; pérdida de 46,83 % frente al IPC (553,55 % contra 1.129,07 %, mar. 2021 a mar. 2024) | Recalcular ene. 2021 a jun. 2024 con la Ley 27.426 (70 % IPC + 30 % RIPTE) y empalmar con el DNU 274/2024 desde jul. 2024; bonos excluidos de la comparación; intereses a tasa pasiva BCRA |
| 10/11/2026 | Causa "CHJRD" (actora con iniciales) | Juzgado Federal N° 2 de Paraná | Recálculo del haber inicial con todos los aportes autónomos; decretos de 2020 inconstitucionales donde dieron menos que la Ley 27.426; Ganancias inaplicable al haber | Prescripción de lo anterior a 2 años; pago en 120 días hábiles; tope del art. 9 rechazado por falta de perjuicio actual ([nota](https://www.apfdigital.com.ar/amp/noticias/2026/11/10/478526-fallo-reconocio-la-movilidad-del-haber-jubilatorio-revoco-un-acto-administrativo-de-anses-y-le-ordeno-reajustarlo)) |
| 04/12/2025 | *Fernández Pastor, Miguel Ángel c/ ANSES* | CSJN | Constitucionalidad de la Ley 27.426 y de su aplicación desde marzo de 2018 (revoca a la CFSS, Sala III) | No hay diferencias por el empalme de 2017-2018; el art. 14 bis no impone un método único de movilidad ([resumen](https://aldiaargentina.microjuris.com/2025/12/05/actualidad-movilidad-jubilatoria-la-csjn-confirma-la-constitucionalidad-de-la-reforma-previsional-de-la-ley-27-426/)) |
| 20/11/2020 | *CRA c/ ANSES s/ reajustes varios* | Cámara Federal de Paraná | Decretos 163/20, 495/20, 692/20 y 899/20 inconstitucionales en cuanto dieron menos que la Ley 27.426 | Comparar mes a mes los aumentos de 2020 con la fórmula de la Ley 27.426 y pagar la diferencia |
| 26/03/2019 | *García, María Isabel c/ AFIP* | CSJN | Inconstitucional aplicar Ganancias a una jubilada vulnerable (edad, salud) | Exención caso por caso; la ley luego elevó el mínimo no imponible de jubilados |
| 18/12/2018 | *Blanco, Lucio Orlando c/ ANSES* | CSJN | ISBIC para actualizar las remuneraciones; inconstitucionales la Res. ANSES 56/2018 y la Res. SSS 1/2018 (RIPTE) | Haber inicial de ceses 1995-2008 con ISBIC; exhorto al Congreso ([nota](https://www.iprofesional.com/legales/283462-La-Corte-fallo-en-contra-del-Gobierno-y-pidio-al-Congreso-un-indice-para-calcular-el-haber-inicial-de-las-jubilaciones)) |
| 11/08/2009 | *Elliff, Alberto José c/ ANSES* | CSJN | Inconstitucional la Res. ANSES 140/95, que congelaba la actualización en 03/1991 | ISBIC hasta el cese |
| 26/11/2007 | *Badaro, Adolfo Valentín* (II) | CSJN | Movilidad nula de 2002-2006 es inconstitucional | Índice de Salarios Nivel General INDEC, 01/2002 a 12/2006 |
| 17/05/2005 | *Sánchez, María del Carmen* | CSJN | Movilidad del régimen anterior (Ley 18.037) | Índice de salarios nivel general, 04/1991 a 03/1995 |
| 14/09/2004 | *Spitale, Josefa Elida* | CSJN | Tasa de interés para deudas previsionales | Tasa pasiva promedio del BCRA |
| 20/05/2003 | *Makler, Simón c/ ANSES* | CSJN | Haber de autónomos debe reflejar todos los aportes | Promedio de categorías de toda la vida aportada |
| Sin fecha en fuentes | *Rapisarda, José León c/ ANSES* | CSJN | Umbral de confiscatoriedad de los topes | Tope del art. 9 inc. 3 Ley 24.463 inválido si la quita llega al 15 % |

**Qué sigue pendiente.**

- Fallo de fondo de la Corte sobre la Ley 27.609 (caso de la Cámara Federal de Mendoza). Hasta entonces, cada jubilado debe iniciar su propio juicio; no hay efecto general.
- Según una columna de opinión del 29/11/2026, cámaras de Mendoza, Mar del Plata, Salta, Tucumán, Córdoba y Bahía Blanca también declararon inconstitucional la Ley 27.609, con parámetros de reemplazo distintos: IPC, o 50 % IPC + 50 % RIPTE trimestral ([Infobae](https://www.infobae.com/opinion/2026/11/29/movilidad-jubilatoria-las-diferencias-judiciales-que-debe-definir-la-corte/)).
- Empalme del DNU 274/2024: se reclama la inflación de enero y febrero de 2024 no trasladada al haber.
- El índice para las remuneraciones de 1995-2008 sigue sin ley, pese al exhorto de *Blanco*.

## Retroactivos, intereses, topes, prescripción y Ganancias

Una sentencia de reajuste se liquida en cinco pasos: recalcular el haber mes a mes, restar lo cobrado, cortar por prescripción, aplicar intereses a tasa pasiva y revisar el tope. Las fórmulas siguen el orden de la liquidación.

### 1. Haber reajustado y diferencia mensual

```math
H^{J}_m = H^{J}_{alta} \cdot \prod_{k=alta+1}^{m} (1 + \mu_k), \qquad D_m = \max\big(0,\ H^{J}_m - H^{cobrado}_m\big)
```

- H^J\_alta: haber inicial recalculado (índice judicial de remuneraciones, aportes autónomos completos, etc.).
- μ\_k: movilidad ordenada en la sentencia para cada mes (por ejemplo, Ley 27.426 entre 01/2021 y 06/2024 en *Galleta*, y DNU 274/2024 después).
- H^cobrado\_m: lo efectivamente percibido como haber, incluidos aumentos, adelantos y recomposiciones a cuenta. Los bonos no integran el haber y quedan fuera de la comparación.
- Se agregan las diferencias de aguinaldo: 50 % de la diferencia de junio y de diciembre.

### 2. Prescripción bienal

Solo se pagan las diferencias devengadas en los 2 años anteriores al reclamo administrativo (art. 82 de la Ley 18.037, aplicado por la CFSS).

```math
m_{desde} = \max\big(m_{alta},\ m_{reclamo} - 24\big)
```

### 3. Intereses (tasa pasiva BCRA, *Spitale*)

Cada diferencia devenga intereses desde el mes en que se debió hasta el pago, con la tasa pasiva promedio del BCRA. El BCRA publica la serie como índice acumulado ("Tasa de interés para uso de la Justicia - Comunicado P 14290", serie 3539).

```math
Retro = \sum_{m = m_{desde}}^{T} D_m \cdot \frac{I^{BCRA}_{T}}{I^{BCRA}_{m}}
```

### 4. Tope del haber máximo (Ley 24.463, art. 9 inc. 3)

```math
q_m = \frac{H^{J}_m - H^{max}_m}{H^{J}_m}, \qquad H^{pago}_m = \begin{cases} H^{max}_m & \text{si } 0 < q_m < 0{,}15 \\ H^{J}_m & \text{si } q_m \ge 0{,}15 \text{ y se declara la inconstitucionalidad} \end{cases}
```

La Cámara no invalida el tope de oficio: lo evalúa en la etapa de liquidación y solo si la quita llega al 15 % (umbral de *Rapisarda* citado en *Galleta*).

### 5. Pago, deducciones y Ganancias

- **Plazo:** ANSES debe pagar en 120 días hábiles desde que la sentencia queda firme (Ley 24.463, art. 22).
- **Deducciones:** se descuenta lo cobrado por Reparación Histórica u otros acuerdos sobre los mismos períodos.
- **Ganancias:** desde *García* (CSJN, 2019) la retención puede declararse inaplicable por vulnerabilidad; algunos juzgados la declaran inconstitucional sobre el haber previsional en general (caso de Paraná, 10/11/2026). La ley fija una deducción especial para jubilados, actualmente equivalente a 8 haberes mínimos (Ley 27.617).
- **Escala del art. 9, ap. 2, Ley 24.463:** deducción sobre haberes altos que también se aplica al haber total de los regímenes especiales.

## Páginas oficiales con publicación mensual de índices

Cada mes se cumple el mismo ciclo: el INDEC publica el IPC del mes t-2 a mediados del mes t-1, ANSES dicta a fin de ese mes la resolución con la movilidad y los nuevos montos, y el haber del mes t se paga con ella. La resolución de ANSES y las disposiciones de índices de remuneraciones salen en el Boletín Oficial, que es la fuente primaria.

| Dato | Organismo y página | Frecuencia | Para qué se usa |
| --- | --- | --- | --- |
| Resolución mensual de movilidad: %, haber mínimo y máximo, PBU, PUAM, bases imponibles e índices de remuneraciones aplicables | ANSES, publicada en el [Boletín Oficial, 1ª sección](https://www.boletinoficial.gob.ar/seccion/primera) | Mensual, a fin del mes anterior (Res. 304/2026 salió el 28/10/2026 para noviembre) | Movilidad, topes, haber inicial |
| Coeficientes de actualización de remuneraciones (anexos) | Subsecretaría de Seguridad Social, disposiciones en el [Boletín Oficial](https://www.boletinoficial.gob.ar/seccion/primera) | Trimestral, por trimestre de cese | Haber inicial (art. 24 inc. a) e ingreso base (art. 97) |
| IPC nacional, nivel general | [INDEC, Precios al consumidor](https://www.indec.gob.ar/indec/web/Nivel4-Tema-3-5-31) y [calendario de difusión](https://www.indec.gob.ar/indec/web/Calendario-Fecha-0) | Mensual | Movilidad del DNU 274/2024 (IPC t-2) y 70 % de la Ley 27.426 |
| RIPTE | [Secretaría de Seguridad Social](https://www.argentina.gob.ar/trabajo/seguridadsocial/ripte) | Mensual, hasta 45 días después del cierre. Último dato visible: septiembre 2026, $2.022.244,09 (+2,0 %) | Leyes 27.426 y 27.609, índice combinado de remuneraciones, reliquidaciones judiciales |
| Índice de salarios | [INDEC, Salarios](https://www.indec.gob.ar/indec/web/Nivel4-Tema-4-31-61) | Mensual | Variable W de la Ley 27.609 y criterio *Badaro* |
| Tasa pasiva para intereses judiciales | [BCRA, Principales variables](https://www.bcra.gob.ar/PublicacionesEstadisticas/Principales_variables.asp), serie 3539 "Tasa de interés para uso de la Justicia - Comunicado P 14290" | Diaria | Intereses de retroactivos (*Spitale*) |
| Salario Mínimo, Vital y Móvil | [Consejo del Salario](https://www.argentina.gob.ar/trabajo/consejodelsalario) | Por resolución; la Res. 4/2026 fija $398.800 (nov. 2026) y $406.400 (desde dic. 2026) | Suplemento del 82 % del art. 125 bis |
| Bono previsional | Decreto mensual en el [Boletín Oficial](https://www.boletinoficial.gob.ar/seccion/primera) (el BO del 30/11/2026 trae el Decreto 1432/2026, Bono Extraordinario Previsional) | Mensual | Bono de hasta $70.000 |
| Estadísticas previsionales | [Boletín Estadístico de la Seguridad Social](https://www.argentina.gob.ar/trabajo/seguridadsocial/bess) | Trimestral (datos a 09/2026) | Haberes medios, beneficiarios, control de series |
| Textos de normas | [Buscador de normativa](https://www.argentina.gob.ar/normativa) e InfoLEG | Según sanción | Texto consolidado de leyes y decretos |
| Jurisprudencia | [CSJN, Secretaría de Jurisprudencia](https://sjconsulta.csjn.gov.ar/sjconsulta/) y [Poder Judicial de la Nación](https://www.pjn.gov.ar/) (CFSS) | Continua | Fallos y criterios de liquidación |
| Consulta del beneficiario | [ANSES](https://www.anses.gob.ar/) (Mi ANSES) | Continua | Recibos, historia laboral, expedientes |

El ISBIC no tiene publicación mensual vigente: es una serie histórica que se usa solo para reliquidar remuneraciones anteriores a 03/2009. Las páginas de ANSES y del PJN no pudieron leerse en la verificación automática de este informe (30/11/2026); el resto se comprobó en línea.

## Lógica de implementación

Un motor de cálculo necesita dos cosas: tablas fechadas de todos los índices y una función por tramo normativo. El mismo recorrido sirve para un alta y para un juicio; la sentencia solo reemplaza el índice del paso 2 y las fórmulas del paso 5.

![Motor de cálculo previsional: 6 pasos, 2 decisiones](img/motor-calculo-previsional.png)

### Tablas que hay que mantener

| Tabla | Clave | Fuente | Actualización |
| --- | --- | --- | --- |
| Montos ANSES: mínimo, máximo, PBU, PUAM, bases imponibles | Mes | Resolución ANSES mensual | Mensual |
| Movilidad aplicada | Mes | Resolución ANSES (guardar el % oficial, no recalcular RT y R, que ANSES no publica en serie) | Mensual |
| Coeficientes de remuneraciones | Trimestre de cese × mes devengado | Anexos de las disposiciones SSSS | Trimestral |
| IPC, Índice de salarios, RIPTE | Mes | INDEC y Secretaría de Seguridad Social | Mensual |
| ISBIC | Mes (histórico) | Serie histórica | Fija |
| Aumentos 2020 y anteriores (decretos, *Badaro*, *Sánchez*) | Mes | Decretos y sentencias | Fija |
| Índice de tasa pasiva | Día | BCRA, serie 3539 | Diaria |
| Bono | Mes | Decreto mensual | Mensual |

### Pseudocódigo

```python
FECHA_SIPA = date(1994, 7, 15)
FEB_2009 = date(2009, 2, 1)

def coeficiente(periodo, cese, criterio):
    # Paso 2: lleva la remuneración del mes 'periodo' al mes de cese
    if criterio == 'judicial' and periodo <= FEB_2009:
        tramo_isbic = ISBIC[min(cese, FEB_2009)] / ISBIC[periodo]   # Elliff / Blanco
        if cese <= FEB_2009:
            return tramo_isbic
        return tramo_isbic * coef_oficial(FEB_2009, cese)
    return coef_oficial(periodo, cese)   # anexo SSSS del trimestre de cese

def haber_inicial(caso, t):
    if caso.prestacion == 'puam':
        return 0.80 * t.minimo[caso.alta]
    verificar_requisitos(caso)   # edad, servicios, 2 años de edad x 1 de servicio, hijos, prorrateo

    # Promedio en dependencia: 120 meses previos al cese, sin SAC, con tope del mes
    meses = meses_con_remuneracion(caso.historia, desde=caso.cese - 120, hasta=caso.cese)
    R_dep = sum(min(m.rem, t.base_max[m.periodo]) * coeficiente(m.periodo, caso.cese, caso.criterio)
                for m in meses) / len(meses)
    R_aut = promedio_categorias(caso.historia.autonomo)   # toda la vida aportada (Makler)

    n_dep, n_aut = anios_por_tipo(caso.historia, tope=35)   # PC antes de FECHA_SIPA, PAP después
    proporcional = 0.015 * (n_dep * R_dep + n_aut * R_aut)
    pbu = t.pbu[caso.alta]
    H = (0.70 * pbu if caso.prestacion == 'edad_avanzada' else pbu) + proporcional

    if caso.regimen_especial:   # 82 % u 85 %
        H += max(0, caso.porcentaje * caso.remuneracion_cargo - H)
    return min(t.maximo[caso.alta], max(t.minimo[caso.alta], H))

def movilidad(mes, sentencia=None):
    if sentencia and mes in sentencia.tramos:   # p. ej. Galleta: Ley 27.426 de 01/2021 a 06/2024
        return sentencia.tramos[mes](mes)
    if mes >= date(2024, 7, 1):
        return max(0, IPC[mes - 2] / IPC[mes - 3] - 1)   # DNU 274/2024
    return MOVILIDAD_OFICIAL.get(mes, 0)   # % publicados: 26.417, 27.426, decretos 2020, 27.609, transición 2024

def liquidar(caso, sentencia, t, pago):
    H = haber_inicial(caso.con_criterio(sentencia), t)
    desde = max(caso.alta, caso.reclamo - 24)   # prescripción bienal
    total = 0
    for mes in meses_entre(caso.alta + 1, pago):
        H *= 1 + movilidad(mes, sentencia)
        if mes < desde:
            continue
        H_pago = H if sentencia.tope_invalido or H <= t.maximo[mes] else t.maximo[mes]
        D = max(0, H_pago - caso.cobrado_sin_bono[mes])
        if mes.month in (6, 12):
            D *= 1.5   # diferencia de aguinaldo
        total += D * BCRA_3539[pago] / BCRA_3539[mes]   # tasa pasiva (Spitale)
    return total
```

### Controles recomendados

- Validar cada haber inicial recalculado contra el haber que liquidó ANSES con los mismos datos; la diferencia debe explicarse solo por el índice o la fórmula en disputa.
- Evaluar `tope_invalido` después de una primera pasada: si la quita del tope llega al 15 % en algún mes, se plantea su inconstitucionalidad.
- Registrar la norma y la fuente de cada valor usado, para que la liquidación pueda impugnarse o defenderse paso a paso.

## Fuentes consultadas

Páginas abiertas el 30/11/2026. Las fechas de los fallos históricos de la Corte (*Badaro*, *Sánchez*, *Spitale*, *García*) provienen del conocimiento previo del autor y deben cotejarse en la base de la CSJN.

**Normas**

- [Ley 24.241, texto actualizado (InfoLEG)](https://servicios.infoleg.gob.ar/infolegInternet/anexos/0-4999/639/texact.htm)
- [DNU 274/2024 y su anexo de fórmula](https://biblioteca.afip.gob.ar/dcp/DEC_C_000274_2024_03_22) · [Boletín Oficial](https://www.boletinoficial.gob.ar/detalleAviso/primera/305089/20240325?anexos=1)
- [Ley 27.609 y su anexo de fórmula](https://biblioteca.afip.gob.ar/dcp/LEY_C_027609_2020_12_29)
- [Resolución ANSES 304/2026 (noviembre 2026)](https://www.argentina.gob.ar/normativa/nacional/norma-431696/texto)
- [Resolución ANSES 21/2026 (febrero 2026)](https://www.boletinoficial.gob.ar/detalleAviso/primera/337725/20260126)
- [Ley 24.016, régimen docente](https://biblioteca.afip.gob.ar/dcp/LEY_C_024016_1991_11_13)
- [Res. SSS 33/2005, reglamentaria del Decreto 137/05](https://www.neuquen.edu.ar/wp-content/uploads/2019/11/D_137_05.pdf)
- [Ley 26.508, docentes universitarios (copia de InfoLEG)](https://unlp.edu.ar/wp-content/uploads/2021/07/Ley-26508.pdf)

**Jurisprudencia y cobertura**

- [*Galleta*, CFSS Sala II, 13/11/2026 (iProfesional)](https://www.iprofesional.com/legales/470238-fallo-justicia-formula-movilidad-jubilatoria-recalculo-haber-ipc) · [Infobae](https://www.infobae.com/judiciales/2026/11/13/la-justicia-declaro-inconstitucional-el-aumento-a-jubilados-durante-el-gobierno-de-alberto-fernandez-y-ordeno-recalcular-los-haberes/)
- [Movilidad jubilatoria: las diferencias judiciales que debe definir la Corte (Infobae, opinión, 29/11/2026)](https://www.infobae.com/opinion/2026/11/29/movilidad-jubilatoria-las-diferencias-judiciales-que-debe-definir-la-corte/)
- [Juzgado Federal N° 2 de Paraná, 10/11/2026 (APF Digital)](https://www.apfdigital.com.ar/amp/noticias/2026/11/10/478526-fallo-reconocio-la-movilidad-del-haber-jubilatorio-revoco-un-acto-administrativo-de-anses-y-le-ordeno-reajustarlo)
- [*Fernández Pastor c/ ANSeS s/ amparos y sumarísimos*, CSJN, 04/12/2025 (Microjuris)](https://aldiaargentina.microjuris.com/2025/12/05/actualidad-movilidad-jubilatoria-la-csjn-confirma-la-constitucionalidad-de-la-reforma-previsional-de-la-ley-27-426/)
- [*Blanco*, CSJN, diciembre 2018, y referencia a *Elliff* (iProfesional)](https://www.iprofesional.com/legales/283462-La-Corte-fallo-en-contra-del-Gobierno-y-pidio-al-Congreso-un-indice-para-calcular-el-haber-inicial-de-las-jubilaciones)
- [Índices de remuneraciones para ceses desde junio 2026 (iProfesional)](https://www.iprofesional.com/economia/454519-anses-oficializo-nuevos-indices-para-calcular-haber-inicial-futuros-jubilados-junio-2026)

**Datos y portales oficiales**

- [RIPTE, Secretaría de Seguridad Social](https://www.argentina.gob.ar/trabajo/seguridadsocial/ripte)
- [Boletín Estadístico de la Seguridad Social](https://www.argentina.gob.ar/trabajo/seguridadsocial/bess)
- [Consejo del Salario Mínimo, Vital y Móvil](https://www.argentina.gob.ar/trabajo/consejodelsalario)
- [BCRA, Principales variables](https://www.bcra.gob.ar/PublicacionesEstadisticas/Principales_variables.asp)
- [Boletín Oficial, primera sección](https://www.boletinoficial.gob.ar/seccion/primera)
- [CSJN, Secretaría de Jurisprudencia](https://sjconsulta.csjn.gov.ar/sjconsulta/)
