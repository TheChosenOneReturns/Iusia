# Criterios de Iusia para revisar

Iusia aplica 72 criterios donde la norma deja algo abierto o hay fallos encontrados. Al 23/12/2026 ninguno está validado por un profesional. Acá están como preguntas de sí o no, de mayor a menor importancia estimada dentro de cada tema.

- **Sí** significa que Iusia queda como está.
- **Importes:** son de casos ficticios calculados con el motor 1.16.0, con alta en noviembre de 2026 salvo que se diga otra fecha.
- **Regla completa:** la pregunta apunta a la parte dudosa. Debajo de cada una está la regla entera, tal como figura en [`backend/data/criterios.csv`](../backend/data/criterios.csv), con el código del criterio.
- **Dónde se responde:** el dictamen de un profesional va en el [issue #15](https://github.com/TheChosenOneReturns/Iusia/issues/15). La opinión de una IA sirve para encontrar fuentes y contradicciones, y no valida un criterio.

## Si lo analiza otra IA

Se le puede pasar este archivo con el pedido siguiente:

> Sos especialista en derecho previsional argentino. Para cada pregunta numerada, respondé «sí», «no», «depende» o «falta fuente», con el motivo en dos frases y la norma o el fallo que lo respalda, con su enlace. Citá solo textos que hayas podido leer y decí cuáles no. Marcá las reglas que contradigan una norma vigente a la fecha del caso. Empezá por las preguntas 1 a 10. No inventes fallos, circulares ni números de expediente: si no encontrás la fuente, respondé «falta fuente».

## Las diez que conviene mirar primero

Son las que más cambian el haber, deciden si hay derecho o tienen una norma en contra.

### 1. Si la sentencia manda otra fórmula de movilidad y en un mes da menos que la ley, ¿ese mes se paga la ley?

- **Si la respuesta es no:** En un caso como *Galleta*, el total de la liquidación baja de $ 532.751,21 a $ 251.412,25.
- **Normas de la pregunta:** Sin norma expresa: alcance de la sentencia
- **Regla que aplica Iusia** (`PISO_LEGAL_DE_LA_SENTENCIA`): Desde el primer tramo recalculado, cada mes se paga el mayor entre la curva de la sentencia y la movilidad legal aplicada al haber de la sentencia del mes anterior al tramo.
- **Fuente del registro:** Sin norma expresa: alcance de la sentencia, como en Galleta (sin enlace: no se encontró una publicación para citar)

### 2. ¿El haber mínimo y el máximo se aplican también al retiro por invalidez y a la pensión, sobre el total del grupo?

- **Si la respuesta es no:** El cónyuge de quien cobraba el mínimo pasa de $ 444.158,46 a $ 310.910,92, el 70 %.
- **Normas de la pregunta:** Ley 24.241 art. 125; Ley 24.463 art. 9 inc. 3
- **Regla que aplica Iusia** (`TOPES_EN_RETIRO_Y_PENSION`): El retiro por invalidez y la pensión se acotan con el haber mínimo y el máximo del alta, igual que la jubilación.
- **Fuente del registro:** [Ley 24.241 art. 125 · Ley 24.463 art. 9 inc. 3](https://www.argentina.gob.ar/normativa/nacional/ley-24241-639/actualizacion)

### 3. Un docente que se jubila por el prorrateo con otros servicios, ¿cobra el 82 % entero?

- **Si la respuesta es no:** Con 15 de los 25 años docentes y un cargo de $ 1.600.000,00, el 82 % en proporción baja de $ 1.312.000,00 a $ 787.200,00.
- **Normas de la pregunta:** Ley 24.016 arts. 3 y 4; Res. SSS 98/2006
- **Regla que aplica Iusia** (`PRORRATEO_DOCENTE_MIXTO`): Si los años docentes no alcanzan y son 10 o más, se suman a los comunes como 30 / N años cada uno (N: 25 con 10 frente a alumnos, o 30) y la edad baja en la misma proporción. El exceso de edad compensa servicios (2 × 1) y el 82 % no se reduce.
- **Fuente del registro:** [Ley 24.016 arts. 3 y 4 · Res. SSS 33/2005 art. 4 (texto Res. SSS 98/2006) · Decreto 8525/68 art. 16 (t.o. 1975)](https://www.argentina.gob.ar/normativa/nacional/norma-105932/actualizacion)

### 4. Si a un docente le falta un año de servicios, ¿lo compensa con dos años de edad por encima de los 60 o 57?

- **Si la respuesta es no:** Con 24 años docentes y 62 de edad todavía no se jubila. Hoy Iusia le da $ 1.558.000,00.
- **Normas de la pregunta:** Ley 24.016 art. 2; Ley 24.241 art. 19; Res. SSS 98/2006
- **Regla que aplica Iusia** (`COMPENSACION_DOCENTE_POR_EDAD`): Si a un docente le faltan años y no tiene otros servicios que alcancen para el prorrateo, el exceso sobre los 60 o 57 años de edad compensa 1 año de servicios por cada 2. La Ley 24.016 no lo dice: remite al régimen general, y los considerandos de la Res. SSS 98/2006 afirman que la ley lo permite. No compensa los 10 años frente a alumnos.
- **Fuente del registro:** [Ley 24.016 art. 2 · Ley 24.241 art. 19 · Res. SSS 98/2006](https://www.argentina.gob.ar/normativa/nacional/norma-120052/texto)

### 5. Si el cargo docente al cese tiene menos de 12 meses, ¿igual se toma para el 82 %?

- **Si la respuesta es no:** Con un cargo de 8 meses, el haber baja de $ 1.558.000,00 a $ 1.230.000,00. Es lo que pide la circular PREV-11-51 de ANSES.
- **Normas de la pregunta:** Ley 24.016 art. 4; Res. SSS 33/2005 art. 7
- **Regla que aplica Iusia** (`DOCENTE_12_MESES_EN_EL_CARGO`): El 82 % se toma sobre los cargos y horas al cese, aunque tengan menos de 12 meses. La circular PREV-11-51 de ANSES pide 12 continuos y, si no, toma el cargo inmediato anterior que los tenga: el resultado avisa qué base saldría.
- **Fuente del registro:** [Ley 24.016 art. 4 · Res. SSS 33/2005 art. 7](https://www.argentina.gob.ar/normativa/nacional/norma-105932/actualizacion)

### 6. ¿Los meses regularizados por la Ley 24.476 cuentan solo para los 30 años de servicios, y no para la PC?

- **Si la respuesta es no:** La PC sube con esos años. El art. 5 los trata como aportes, así que hoy Iusia puede estar calculando de menos.
- **Normas de la pregunta:** Ley 24.476 art. 5
- **Regla que aplica Iusia** (`LEY_24476_SOLO_REQUISITO`): Los meses de la Ley 24.476 cuentan para el requisito de servicios y no para la PC ni la PAP, hasta cargar la renta de la categoría mínima de autónomos. Según su art. 5 son aportes y deberían sumar.
- **Fuente del registro:** [Ley 24.476 art. 5](https://www.argentina.gob.ar/normativa/nacional/ley-24476-30341/actualizacion)

### 7. En la invalidez y la pensión de un juez, un diplomático, un investigador o un universitario, ¿se paga la diferencia hasta el haber del régimen, como en los docentes?

- **Si la respuesta es no:** El retiro de un juez baja de $ 4.610.923,07 a $ 2.380.000,00.
- **Normas de la pregunta:** Circular PREV-11-51 (solo docentes); la ley de cada régimen
- **Regla que aplica Iusia** (`SUPLEMENTO_EN_INVALIDEZ_Y_PENSION`): En los docentes, la circular PREV-11-51 de ANSES suma a la prestación de la Ley 24.241 la diferencia hasta el 82 %. La misma cuenta se usa en los demás regímenes, que no la detallan: el total es el que fija cada ley.
- **Fuente del registro:** Circular ANSES PREV-11-51 · Ley 26.508 art. 1 · Ley 22.929 art. 8 · Ley 24.018 arts. 30 y 32 · Ley 22.731 arts. 5 y 5 bis (sin enlace: no se encontró una publicación para citar)

### 8. ¿La pensión que deja un juez o un diplomático queda fuera del haber máximo?

- **Si la respuesta es no:** Una pensión de $ 4.200.000,00 baja a $ 2.988.765,82.
- **Normas de la pregunta:** Ley 24.018 art. 32; Ley 22.731 art. 5 bis
- **Regla que aplica Iusia** (`PENSION_ESPECIAL_SIN_MAXIMO`): La pensión que deja un magistrado o un funcionario del Servicio Exterior no se recorta con el haber máximo: ninguna norma leída lo aplica a estos regímenes.
- **Fuente del registro:** [Ley 24.018 art. 32 · Ley 22.731 art. 5 bis · Res. SSS 10/2020 anexo I pt. 8 y anexo II pt. 3](https://www.argentina.gob.ar/normativa/nacional/ley-24018-417/actualizacion)

### 9. Quien se jubila por la Ley 27.675 (VIH o hepatitis) y tiene los años de un régimen especial, ¿cobra el suplemento sin la edad de ese régimen?

- **Si la respuesta es no:** Un docente de 52 años baja de $ 1.312.000,00 a $ 671.182,22.
- **Normas de la pregunta:** Res. SSS 42/2022 art. 3; Ley 27.675 art. 25
- **Regla que aplica Iusia** (`LEY_27675_CON_SUPLEMENTO_ESPECIAL`): Con la jubilación de la Ley 27.675 y un régimen especial, el suplemento del régimen es procedente con los requisitos de la ley y los del régimen salvo la edad. La norma lo hace compatible «cuando ello sea procedente», sin decir con qué requisitos: exigir también la edad del régimen lo dejaría sin efecto, porque quien la tiene se jubila por el régimen.
- **Fuente del registro:** [Res. SSS 42/2022 art. 3 · Ley 27.675 art. 25](https://www.argentina.gob.ar/normativa/nacional/norma-376498/texto)

### 10. A quien fue a la vez docente universitario e investigador y cumple los dos regímenes, ¿corresponde plantearle como reclamo la suma de los dos haberes?

- **Si la respuesta es no:** Se quita un reclamo de $ 902.214,87 por mes. La ley lo niega y la resolución lo admite.
- **Normas de la pregunta:** En contra, Ley 26.508 art. 1 incs. b e i; a favor, Res. SSS 33/2009
- **Regla que aplica Iusia** (`INTEGRACION_DE_REGIMENES_ESPECIALES`): Si el docente universitario trabajó a la vez en otro régimen especial y cumple los dos, el encuadre informa aparte el reclamo por la suma de los dos haberes, con la deducción del art. 9 de la Ley 24.463. No cambia ninguna vía: la Ley 26.508 lo niega, la Res. SSS 33/2009 lo admite y dos cámaras federales lo reconocieron a investigadores.
- **Fuente del registro:** [Res. SSS 33/2009 anexo art. 1 inc. b · Ley 26.508 art. 1 incs. b e i](https://www.argentina.gob.ar/normativa/nacional/resoluci%C3%B3n-33-2009-160604/actualizacion)

## Regímenes especiales

Docentes, universitarios, investigadores, jueces y diplomáticos.

### 11. Un cargo universitario al cese con menos de 60 meses, ¿queda afuera de la base si hay otro que los tiene?

- **Si la respuesta es no:** Con un cargo de $ 1.000.000,00 y otro de $ 1.500.000,00 con 36 meses, el 82 % sube de $ 820.000,00 a $ 2.050.000,00.
- **Normas de la pregunta:** Circular ANSES GP 11/11, leída en una copia
- **Regla que aplica Iusia** (`CARGOS_CON_60_MESES`): Con cargos al cese de menos de 60 meses, la base suma solo los que los tienen, como indica la Circular GP 11/11 de ANSES, leída en una copia pública.
- **Fuente del registro:** Circular ANSES GP 11/11 (sin enlace: no se encontró una publicación para citar)

### 12. Si hay menos de 120 meses con cargo del régimen, ¿se promedian solo los meses que hay?

- **Si la respuesta es no:** Dividido por 120, el suplemento de un juez con 6 años baja de $ 1.199.469,63 a $ 598.136,30.
- **Normas de la pregunta:** Res. SSS 10/2020 anexo I pt. 6.c, que lo prevé solo en la invalidez
- **Regla que aplica Iusia** (`ESPECIAL_MENOS_DE_120_MESES`): Si hay menos de 120 meses con cargo del régimen, el promedio usa esos meses. La Res. SSS 10/2020 solo prevé un período menor en la invalidez.
- **Fuente del registro:** [Res. SSS 10/2020 anexo I pt. 6.c](https://www.argentina.gob.ar/normativa/nacional/resoluci%C3%B3n-10-2020-337512/actualizacion)

### 13. ¿El haber docente se mueve con el sueldo del cargo, y no con el índice que usa ANSES?

- **Si la respuesta es no:** Cambia todo el reclamo por movilidad. En el ejemplo son $ 532.740,36 por 15 meses.
- **Normas de la pregunta:** Ley 24.016 art. 4 y CSJN, *Gemelli*; ANSES, Res. SSS 30/2011 art. 5
- **Regla que aplica Iusia** (`MOVILIDAD_DOCENTE_POR_EL_CARGO`): El haber docente sigue al 82 % de la remuneración del cargo en actividad, como dice la ley y confirmó la CSJN en Gemelli. ANSES lo mueve con un índice promedio del sector: el RIPDOC en la Ley 24.016 y el aumento salarial acordado en la Ley 26.508. Con servicios generales y universitarios no simultáneos, la Ley 26.508 manda la movilidad general: ese caso no va con esta regla.
- **Fuente del registro:** [Ley 24.016 art. 4 · CSJN, Gemelli (2005) · Ley 26.508 art. 1 inc. c · Res. SSS 30/2011 art. 5 · Res. SSS 33/2009 art. 2](https://www.argentina.gob.ar/normativa/nacional/norma-190862/actualizacion)

### 14. ¿El adicional por simultaneidad universitaria es el 2,7333 % del 82 % por año, y no 2,7333 puntos del cargo?

- **Si la respuesta es no:** Con 27 años y un cargo de $ 700.000,00, sube de $ 423.606,83 a $ 516.593,70.
- **Normas de la pregunta:** Ley 26.508 art. 1 inc. b; Res. SSS 33/2009
- **Regla que aplica Iusia** (`SIMULTANEIDAD_UNIVERSITARIA`): El adicional por servicios simultáneos es el 2,7333 % del 82 % del mejor cargo por cada año, con tope en el 82 %, como dice la letra de la ley.
- **Fuente del registro:** [Ley 26.508 art. 1 inc. b · Res. SSS 33/2009](https://www.argentina.gob.ar/normativa/nacional/ley-26508-157398/texto)

### 15. Para que un juez sin los 10 años en el cargo cobre la proporción, ¿el último cese tiene que ser en el cargo?

- **Si la respuesta es no:** También la cobra quien ya había dejado el cargo. En el ejemplo son $ 1.199.469,63 por mes.
- **Normas de la pregunta:** Ley 24.018 arts. 9 y 10 bis; Res. SSS 10/2020 anexo I pt. 4
- **Regla que aplica Iusia** (`PRORRATA_TEMPORE_MAGISTRADOS`): Un magistrado sin los 10 años continuos o 15 discontinuos en el cargo cobra el suplemento en proporción al tiempo en cargos del régimen. La reglamentación da la proporción, la edad ponderada y el reparto por mitades de los servicios simultáneos. Iusia agrega: la edad exigida se redondea hacia arriba al mes, con los años declarados los del régimen general son los demás servicios con aportes, y el suplemento nunca resta del haber general. El haber máximo se aplica al haber general entero, antes de prorratear, y se sigue exigiendo el último cese en el cargo (art. 9).
- **Fuente del registro:** [Ley 24.018 art. 10 bis · Res. SSS 10/2020 anexo I pt. 4](https://www.argentina.gob.ar/normativa/nacional/resoluci%C3%B3n-10-2020-337512/actualizacion)

### 16. ¿Alcanza con avisar que la movilidad del régimen supone hechos los aportes diferenciales?

- **Si la respuesta es no:** Iusia tiene que pedir ese dato y, si faltan los aportes, mover el haber por la ley general.
- **Normas de la pregunta:** Ley 24.016 art. 8; Ley 24.018 art. 31; Ley 22.731 art. 7 bis
- **Regla que aplica Iusia** (`APORTES_DIFERENCIALES_NO_VERIFICADOS`): La movilidad del régimen especial supone que se hicieron los aportes diferenciales: 2 puntos en docentes y 7 en magistrados y Servicio Exterior. Según una nota de 2011, la CFSS, Sala II, exigió los aportes del art. 8 de la Ley 24.016 para la movilidad docente; el fallo no se leyó.
- **Fuente del registro:** [Ley 24.016 art. 8 · Ley 24.018 art. 31 · Ley 22.731 art. 7 bis](https://www.argentina.gob.ar/normativa/nacional/ley-24016-415/texto)

### 17. En la pensión de un docente, ¿la deducción por lo que pasa del haber máximo se calcula sobre la pensión de todo el grupo?

- **Si la respuesta es no:** La pensión de $ 3.271.164,87 baja a $ 3.226.333,39 si se calcula sobre el haber del causante, o sube a $ 3.321.000,00 si se calcula por beneficiario.
- **Normas de la pregunta:** Res. SSS 33/2005 art. 8; Res. SSS 33/2009 art. 3; Res. SSS 41/2005 art. 5
- **Regla que aplica Iusia** (`DEDUCCION_EN_LA_PENSION_DEL_GRUPO`): En la pensión de un docente, un docente universitario o un investigador, la deducción del art. 9 ap. 2 de la Ley 24.463 se calcula sobre la pensión de todo el grupo: no sobre cada beneficiario ni sobre el haber del causante.
- **Fuente del registro:** [Res. SSS 33/2005 art. 8 · Res. SSS 33/2009 art. 3 · Res. SSS 41/2005 art. 5](https://www.argentina.gob.ar/normativa/nacional/resoluci%C3%B3n-33-2005-105932/actualizacion)

### 18. ¿El suplemento se recalcula cada mes, contra el haber general ya movido?

- **Si la respuesta es no:** Cambia cada mes de la liquidación de un régimen especial.
- **Normas de la pregunta:** Decreto 137/05 art. 2; Res. SSS 6/2009 art. 9
- **Regla que aplica Iusia** (`SUPLEMENTO_MENSUAL_CONTRA_HABER_GENERAL_MOVIL`): Cada mes, el suplemento es el haber del régimen menos el haber general con la movilidad general, y la deducción del art. 9 ap. 2 usa el haber máximo de ese mes. Ninguna norma leída dice cómo lo recalcula ANSES: el Decreto 137/05 art. 2 define el suplemento como la diferencia entre los dos haberes. En magistrados y Servicio Exterior, el límite del cargo no se vuelve a aplicar: el haber sigue la variación porcentual del cargo.
- **Fuente del registro:** [Decreto 137/05 art. 2 · Res. SSS 6/2009 art. 9 · Res. SSS 10/2020 anexo I pt. 9](https://www.argentina.gob.ar/normativa/nacional/103976/texto)

### 19. Con servicios docentes, diferenciales y comunes, ¿cada clase entra al prorrateo con la edad y los años de su régimen?

- **Si la respuesta es no:** Si lo diferencial cuenta como común, la edad exigida del ejemplo sube de 54 años y 6 meses a 58 años y 6 meses.
- **Normas de la pregunta:** Res. SSS 98/2006; Decreto 8525/68 art. 16
- **Regla que aplica Iusia** (`PRORRATEO_DOCENTE_CON_DIFERENCIALES`): Si hay también servicios diferenciales, cada clase entra con los límites de edad y de años de su régimen, como manda la Res. SSS 98/2006. Los años de cada una se llevan a 30 y la edad baja por cada una; lo que pasa de 30 se descuenta del régimen que exige más años, como con varias actividades diferenciales. Ningún caso resuelto leído combina las tres clases.
- **Fuente del registro:** [Res. SSS 33/2005 art. 4 (texto Res. SSS 98/2006) · Decreto 8525/68 art. 16 (t.o. 1975)](https://www.argentina.gob.ar/normativa/nacional/norma-105932/actualizacion)

### 20. Los años en escuelas muy desfavorables o de educación especial, que valen 4 por cada 3, ¿cuentan solo para los requisitos?

- **Si la respuesta es no:** La PC y la PAP suman 1,5 % del promedio por cada año de bonificación.
- **Normas de la pregunta:** Ley 24.016 art. 3
- **Regla que aplica Iusia** (`BONIFICACION_DOCENTE_4_POR_3`): Los años en escuelas muy desfavorables o de educación especial cuentan 4 por cada 3 en los requisitos docentes: los 25 o 30 años, los 10 frente a alumnos (solo los que seguro lo fueron) y los 10 del prorrateo. No suman años a la PC ni a la PAP.
- **Fuente del registro:** [Ley 24.016 art. 3, último párrafo · Res. SSS 33/2005 art. 4 (texto Res. SSS 98/2006)](https://www.argentina.gob.ar/normativa/nacional/norma-105932/actualizacion)

### 21. En jueces y diplomáticos, ¿el límite del sueldo neto del cargo rige solo en la jubilación ordinaria?

- **Si la respuesta es no:** Un retiro por invalidez o una pensión que pase el 82 % del último sueldo baja a ese importe.
- **Normas de la pregunta:** Ley 24.018 arts. 10 y 30; Ley 22.731 arts. 4 y 5
- **Regla que aplica Iusia** (`LIMITE_DEL_CARGO_SOLO_EN_LA_ORDINARIA`): En magistrados y en el Servicio Exterior, la ley dice que el haber de la jubilación ordinaria no puede superar la remuneración del cargo neta del aporte. Para la invalidez no lo dice: ahí, y en la pensión de quien estaba en actividad, no se aplica.
- **Fuente del registro:** [Ley 24.018 arts. 10 y 30 · Ley 22.731 arts. 4 y 5 · Res. SSS 10/2020 anexo I pts. 3.c y 6.c](https://www.argentina.gob.ar/normativa/nacional/ley-24018-417/actualizacion)

### 22. Si un investigador se incapacita o muere sin 24 meses en ningún cargo, ¿la base es la del último?

- **Si la respuesta es no:** No hay base para el 85 % y queda el haber general.
- **Normas de la pregunta:** Ley 22.929 arts. 5 y 8
- **Regla que aplica Iusia** (`INVESTIGADOR_SIN_24_MESES`): Si un investigador se incapacita o muere sin 24 meses consecutivos en ningún cargo, la base es la del último. La ley remite al cargo con 24 meses, pero para la invalidez no exige antigüedad.
- **Fuente del registro:** [Ley 22.929 arts. 5 y 8](https://www.argentina.gob.ar/normativa/nacional/ley-22929-47999/actualizacion)

### 23. Como no hay una tabla oficial de sueldos por cargo, ¿alcanza con la serie que carga el abogado?

- **Si la respuesta es no:** Hay que pedir un certificado o una fuente para cada mes.
- **Normas de la pregunta:** Ley 24.016 art. 4 y normas equivalentes
- **Regla que aplica Iusia** (`MOVILIDAD_ESPECIAL_SERIE_DEL_USUARIO`): No hay una tabla oficial de la remuneración de cada cargo en actividad: la movilidad del régimen especial usa la serie que carga el usuario, con el valor de cada mes en que cambia.
- **Fuente del registro:** [Ley 24.016 art. 4 · Ley 22.929 art. 7 · Ley 26.508 art. 1 inc. c · Ley 24.018 art. 27 · Ley 22.731 art. 6](https://www.argentina.gob.ar/normativa/nacional/ley-24016-415/texto)

### 24. Si no se cargan los cargos de un diplomático, ¿se puede suponer que lo designaron antes del 07/04/2020?

- **Si la respuesta es no:** Hay que pedir la fecha: los designados desde ese día van al régimen general.
- **Normas de la pregunta:** Ley 27.546 art. 13
- **Regla que aplica Iusia** (`SERVICIO_EXTERIOR_DESIGNACION`): Sin los cargos cargados, se supone una designación anterior al 07/04/2020. Los designados desde esa fecha van al régimen general.
- **Fuente del registro:** [Ley 27.546 art. 13](https://www.argentina.gob.ar/normativa/nacional/ley-27546-336081/texto)

## Regímenes diferenciales

Tareas penosas, construcción, trabajo rural, discapacidad y ceguera.

### 25. Con servicios comunes y diferenciales, ¿la edad exigida baja en proporción a los años diferenciales?

- **Si la respuesta es no:** Con 15 de los 25 años rurales, un varón vuelve de 60,20 a 65 años.
- **Normas de la pregunta:** Ley 24.241 art. 19; instructivo ANSES PREV-11-32
- **Regla que aplica Iusia** (`EDAD_PRORRATEADA`): Con servicios comunes y diferenciales, la edad exigida baja en proporción a los años diferenciales: E = E_gen − (E_gen − E_dif) × mín(1; años diferenciales / años del régimen), como el instructivo PREV-11-32 de ANSES.
- **Fuente del registro:** Ley 24.241 art. 19 · instructivo ANSES PREV-11-32 (sin enlace: no se encontró una publicación para citar)

### 26. En tareas penosas de 25 años, ¿corresponde plantear como reclamo que cada año vale 1,2 en la PC y la PAP?

- **Si la respuesta es no:** Se quita el reclamo: $ 90.000,00 por mes con 30 años en boca de pozo y un promedio de $ 1.000.000,00.
- **Normas de la pregunta:** A favor, CFSS, *López* y *Nieva*; en contra, *Von Diezelski*
- **Regla que aplica Iusia** (`EQUIVALENCIA_DIFERENCIAL_PC_PAP`): Reclamo posible: en tareas penosas, cada año diferencial vale 30 / N años comunes para la PC y la PAP (1,2 con 25 años de servicios), no uno. Se informan dos lecturas: todos los años diferenciales, como la CFSS en López (Sala I, 2022) y Nieva (Sala II, 2019), o solo los que pasan de los que exige el régimen, como la disidencia de Von Diezelski (Sala I, 2011), cuya mayoría rechazó la equivalencia. Los años de más son los últimos trabajados. No es el haber que paga ANSES.
- **Fuente del registro:** [Ley 24.241 art. 156 · Ley 18.037 art. 32 · Decreto 8525/68 art. 16 inc. c)](https://ar.vlex.com/vid/lopez-lorenzo-c-anses-904579967)

### 27. ¿Los años anteriores a la declaración de insalubridad cuentan como insalubres?

- **Si la respuesta es no:** En el ejemplo no llega a la edad: tiene 54 años y 7 meses, y le exigen 55,56.
- **Normas de la pregunta:** Decreto 4257/68 art. 1 inc. f; CSJN, *Moyano*; CFSS, *Cabral*
- **Regla que aplica Iusia** (`INSALUBRIDAD_ANTERIOR_A_LA_DECLARACION`): Los servicios en un lugar declarado insalubre se computan en el régimen diferencial también antes de la fecha de la declaración, como resolvieron la CSJN en Moyano (la falta de declaración previa no impide el régimen) y la CFSS, Sala I, en Cabral. En sede administrativa pueden computarse solo desde la declaración.
- **Fuente del registro:** [Decreto 4257/68 art. 1 inc. f) · Res. MTEySS 434/2002](https://www.argentina.gob.ar/normativa/nacional/norma-75332/texto)

### 28. En la construcción, ¿los 144 meses se buscan en los 180 meses calendario anteriores al cese o a la solicitud, lo que dé más?

- **Si la respuesta es no:** Cambia quién se jubila a los 55 sin prorratear.
- **Normas de la pregunta:** Ley 26.494 art. 1; Res. SSS 18/2009
- **Regla que aplica Iusia** (`CONSTRUCCION_144_DE_180`): Los 144 meses en la industria se cuentan sobre los 180 meses calendario que terminan en el cese o en la solicitud, la fecha que dé más. Si no llegan, rige el prorrateo subsidiario.
- **Fuente del registro:** [Ley 26.494 art. 1 · Res. SSS 18/2009](https://www.argentina.gob.ar/normativa/nacional/ley-26494-152510/texto)

### 29. En la ceguera, ¿alcanza con 45 años de edad o con 20 de servicios?

- **Si la respuesta es no:** Hay que cumplir las dos cosas.
- **Normas de la pregunta:** Ley 20.888 art. 1, que dice «y/o»
- **Regla que aplica Iusia** (`CEGUERA_EDAD_O_SERVICIOS`): Alcanza con 45 años de edad o 20 de servicios, además de los servicios con aportes, como dicen la Ley 20.888 («y/o») y el trámite de ANSES.
- **Fuente del registro:** [Ley 20.888 art. 1](https://www.argentina.gob.ar/normativa/nacional/ley-20888-109620/texto)

### 30. ¿Los meses de moratoria cuentan siempre como servicios comunes?

- **Si la respuesta es no:** Podrían bajar la edad exigida por un régimen diferencial.
- **Normas de la pregunta:** Ley 27.705 arts. 7 y 17
- **Regla que aplica Iusia** (`MORATORIA_SIN_TAREAS_DIFERENCIALES`): Los meses de moratoria cuentan como servicios comunes: no acreditan actividad en un régimen diferencial.
- **Fuente del registro:** [Ley 27.705 arts. 7 y 17](https://www.argentina.gob.ar/normativa/nacional/ley-27705-380615/texto)

### 31. Con varias actividades diferenciales, ¿lo que pasa de 30 años se descuenta de la que exige más años y, si empatan, de la que exige más edad?

- **Si la respuesta es no:** Cambia la edad exigida en esos casos.
- **Normas de la pregunta:** Decreto 8525/68 art. 16; Decreto 55.211/35 art. 65
- **Regla que aplica Iusia** (`DOS_REGIMENES_DIFERENCIALES`): Con servicios en varias actividades diferenciales, los años de cada una se llevan a 30 y la edad baja en proporción a los años de cada una. Lo que pasa de 30 se descuenta del régimen que exige más años; a igual cantidad, la norma no dice de cuál, y se descuenta del que exige más edad. En construcción, con 144 de los últimos 180 meses rigen sus requisitos propios.
- **Fuente del registro:** [Decreto 8525/68 art. 16 · Decreto 55.211/35 art. 65](https://archive.org/details/Boletin_Oficial_Republica_Argentina_1ra_seccion_1969-01-10)

### 32. En los aeronavegantes, ¿el tope del 50 % por horas de vuelo se calcula como en el ejemplo de la circular GP 62/93?

- **Si la respuesta es no:** Con la letra del decreto el tope es menor y se suman menos años.
- **Normas de la pregunta:** Decreto 4257/68 arts. 3 y 6; circular leída en una copia
- **Regla que aplica Iusia** (`BONIFICACION_HORAS_DE_VUELO`): Las horas de vuelo suman años para la edad y los servicios, no para la PC ni la PAP. Las fracciones valen como tales. El tope del 50 % se calcula como en el ejemplo de la Circular ANSeS (GP) 62/93, leída en una copia no oficial: la bonificación queda en la mitad de la suma del tiempo simple y las horas. Con la letra del decreto no pasaría del tiempo simple.
- **Fuente del registro:** [Decreto 4257/68 arts. 3 y 6](https://www.argentina.gob.ar/normativa/nacional/decreto-4257-1968-170834/actualizacion)

### 33. El tiempo en la Antártida, que vale doble, ¿también vale doble para bajar la edad cuando hay servicios comunes?

- **Si la respuesta es no:** En el ejemplo, la edad exigida sube de 61 a 63 años.
- **Normas de la pregunta:** Decreto 4257/68 arts. 4 y 6
- **Regla que aplica Iusia** (`ANTARTIDA_CON_SERVICIOS_COMUNES`): El tiempo en la Antártida y las Islas del Atlántico Sur vale doble para llegar a los 30 años y también para prorratear la edad con servicios comunes. No suma a la PC ni a la PAP, porque el haber es el del régimen común. El decreto no lo aclara.
- **Fuente del registro:** [Decreto 4257/68 arts. 4 y 6](https://www.argentina.gob.ar/normativa/nacional/decreto-4257-1968-170834/actualizacion)

## Haber inicial, promedio y topes

### 34. Si en un mes el sueldo y la renta de autónomo pasan juntos la base máxima, ¿se recortan los dos en proporción?

- **Si la respuesta es no:** Sin ese recorte, el haber del ejemplo sube de $ 2.171.269,74 a $ 2.385.171,76.
- **Normas de la pregunta:** Decreto 679/95 art. 24 ap. 5 y anexo I; Res. SSS 3/2021
- **Regla que aplica Iusia** (`SIMULTANEOS_DEPENDENCIA_Y_AUTONOMO`): Un período con servicios en relación de dependencia y como autónomo a la vez cuenta una sola vez para los años, y el promedio de cada clase pesa según el tiempo trabajado en ella, como en la fórmula del anexo. La PAP usa la misma fórmula. Si en un mes la remuneración y la renta suman más que la base imponible máxima del cese, el excedente se descuenta de las dos en proporción. El tiempo se mide en días, y si la PC pasa de 35 años salen primero los meses de la clase de menor promedio y al final los simultáneos.
- **Fuente del registro:** [Res. SSS 3/2021 art. 4 (ap. 7) y anexo III · Decreto 679/95 art. 24 (ap. 5) y anexo I](https://www.boletinoficial.gob.ar/detalleAviso/primera/241052/20210222)

### 35. En el criterio judicial, ¿el ISBIC rige hasta 02/2009 y desde ahí los índices oficiales?

- **Si la respuesta es no:** Con los índices oficiales en todo el período, el haber de un cese en 2015 baja de $ 7.854,64 a $ 7.106,29.
- **Normas de la pregunta:** CSJN, *Elliff* y *Blanco*
- **Regla que aplica Iusia** (`ISBIC_HASTA_FEBRERO_2009`): Con el criterio judicial, las remuneraciones hasta 02/2009 se actualizan con el índice de salarios básicos de la industria y la construcción (personal no calificado) y desde ahí con los índices oficiales.
- **Fuente del registro:** [CSJN, Elliff y Blanco](https://repositorio.mpd.gov.ar/documentos/Elliff%20Alberto%20Jos%C3%A9%20c.%20Anses%20s.%20reajustes%20varios.pdf)

### 36. ¿La prestación por edad avanzada se eleva al haber mínimo?

- **Si la respuesta es no:** Un haber de $ 157.227,55 no sube a $ 444.158,46.
- **Normas de la pregunta:** Ley 24.241 arts. 34 bis y 125
- **Regla que aplica Iusia** (`MINIMO_EN_EDAD_AVANZADA`): La prestación por edad avanzada se eleva al haber mínimo, igual que la jubilación ordinaria.
- **Fuente del registro:** [Ley 24.241 arts. 34 bis y 125](https://servicios.infoleg.gob.ar/infolegInternet/anexos/0-4999/639/texact.htm)

### 37. ¿Los años por hijos cuentan para los 20 que pide la Ley 27.675?

- **Si la respuesta es no:** La mujer del ejemplo no llega a los 20 años y no accede. Hoy Iusia le da $ 527.182,22.
- **Normas de la pregunta:** Ley 24.241 art. 22 bis; Ley 27.675 arts. 25 y 28
- **Regla que aplica Iusia** (`HIJOS_EN_LA_LEY_27675`): Los años por hijos cuentan para los 20 años de servicios de la Ley 27.675. El art. 22 bis los admite para llegar a la PBU, que integra esta jubilación, y la Ley 24.241 rige en lo no previsto. Ninguna norma leída lo dice en forma expresa.
- **Fuente del registro:** [Ley 24.241 art. 22 bis (Decreto 475/2021) · Ley 27.675 arts. 25 y 28](https://www.argentina.gob.ar/normativa/nacional/norma-368130/texto)

### 38. ¿Una quita del 15 % es el umbral para plantear que el haber máximo es confiscatorio?

- **Si la respuesta es no:** Cambia cuándo Iusia avisa. En el ejemplo, el máximo recorta un 24,13 %: de $ 3.939.531,82 a $ 2.988.765,82.
- **Normas de la pregunta:** Ley 24.463 art. 9 inc. 3; CSJN, *Rapisarda*
- **Regla que aplica Iusia** (`TOPE_MAXIMO_RAPISARDA`): Cuando el haber máximo recorta el haber, se informa la quita y se avisa si llega al 15 %, el umbral de confiscatoriedad del fallo Rapisarda. El tope se aplica salvo que la sentencia lo haya invalidado.
- **Fuente del registro:** [Ley 24.463 art. 9 inc. 3 · CSJN, Rapisarda](https://www.argentina.gob.ar/normativa/nacional/ley-24463-16102/actualizacion)

### 39. ¿El aguinaldo informado aparte se resta antes de topear y promediar?

- **Si la respuesta es no:** El haber del ejemplo sube de $ 1.387.099,73 a $ 1.457.811,10.
- **Normas de la pregunta:** Ley 24.241 art. 25
- **Regla que aplica Iusia** (`SAC_FUERA_DEL_PROMEDIO`): El aguinaldo informado aparte en cada remuneración se resta antes de topear, actualizar y promediar: la ley dice que para establecer el promedio no se considera el sueldo anual complementario. Si viene dentro del importe sin informarlo, Iusia no lo puede separar.
- **Fuente del registro:** [Ley 24.241 art. 25](https://www.argentina.gob.ar/normativa/nacional/ley-24241-639/actualizacion)

### 40. En altas de 04/1995 a 02/2009, ¿se parte de los montos que pagaba ANSES, con la PBU sin actualizar?

- **Si la respuesta es no:** Cambian la PBU, el mínimo y el máximo de esas altas.
- **Normas de la pregunta:** Decretos de cada período; Res. ANSES 135/2009
- **Regla que aplica Iusia** (`MONTOS_DEL_ALTA_ANSES_1995_2009`): Para altas de 04/1995 a 02/2009, la PBU y los haberes mínimo y máximo son los que liquidaba ANSES: PBU de 2,5 AMPO/MOPRE sin actualizar, sin el suplemento del Decreto 1199/2004 ni los complementos de 2006 a 2008.
- **Fuente del registro:** [Decretos de cada período · Res. ANSES 135/2009](https://www.argentina.gob.ar/normativa/nacional/norma-151401/texto)

### 41. En ceses anteriores a 2009, ¿las remuneraciones ya actualizadas se topean con la base máxima vigente al cese?

- **Si la respuesta es no:** Sin ese tope, el haber de un cese en 12/2003 sube de $ 2.046,08 a $ 2.173,77.
- **Normas de la pregunta:** Decreto 679/95 art. 24 ap. 3
- **Regla que aplica Iusia** (`TOPE_AL_CESE_ANTES_DE_2009`): El Decreto 679/95 topea la suma de las remuneraciones actualizadas con el máximo del art. 9, sin decir de qué fecha. Se toma el vigente al cese, como fijan después la Res. SSS 6/2009 y la Res. SSS 3/2021.
- **Fuente del registro:** [Decreto 679/95 art. 24 (ap. 3)](https://www.argentina.gob.ar/normativa/nacional/decreto-679-1995-19348/texto)

### 42. ¿Julio de 1994 entero va a la PAP, aunque la ley rige desde el 15?

- **Si la respuesta es no:** Por el redondeo de los años, puede cambiar un año de la PC o de la PAP.
- **Normas de la pregunta:** Decreto 679/95 art. 30; Res. SSS 3/2021 anexo III
- **Regla que aplica Iusia** (`PAP_DESDE_JULIO_1994`): Los servicios hasta el 30/06/1994 cuentan para la PC y desde el 01/07/1994 para la PAP, aunque el Libro I de la Ley 24.241 rige desde el 15/07/1994: los aportes son mensuales y el Decreto 679/95 cuenta la PAP desde el mes de julio de 1994 inclusive.
- **Fuente del registro:** [Decreto 679/95 art. 30 · Res. SSS 3/2021 anexo III](https://www.boletinoficial.gob.ar/detalleAviso/primera/241052/20210222)

### 43. En la edad avanzada de un autónomo, ¿los 5 años de afiliación se pueden contar desde el primer servicio cargado?

- **Si la respuesta es no:** Hay que pedir la fecha de alta en ARCA.
- **Normas de la pregunta:** Ley 24.241 art. 34 bis ap. 2 inc. c
- **Regla que aplica Iusia** (`AFILIACION_AUTONOMO`): En la edad avanzada de autónomos, los 5 años de afiliación se cuentan desde el primer servicio como autónomo con aportes que se cargó. La afiliación se acredita ante ARCA.
- **Fuente del registro:** [Ley 24.241 art. 34 bis ap. 2 inc. c](https://servicios.infoleg.gob.ar/infolegInternet/anexos/0-4999/639/texact.htm)

### 44. Para comparar fechas de cese, ¿está bien llevar cada haber, con la movilidad legal, al mes de la más tardía?

- **Si la respuesta es no:** Cambia qué fecha aparece como la mejor.
- **Normas de la pregunta:** Ley 24.241 art. 24 inc. a
- **Regla que aplica Iusia** (`FECHA_DE_CESE_A_UN_MISMO_MES`): Cada fecha de cese se compara con su haber llevado con la movilidad legal al alta de la fecha más tardía, sin suplemento, bono ni zona austral.
- **Fuente del registro:** [Ley 24.241 art. 24 inc. a · movilidad legal de cada mes](https://www.argentina.gob.ar/normativa/nacional/ley-24241-639/actualizacion)

### 45. ¿El suplemento del 82 % del salario mínimo queda fuera del aporte al PAMI?

- **Si la respuesta es no:** El neto estimado descuenta también ese aporte.
- **Normas de la pregunta:** Ley 19.032 art. 8 inc. a
- **Regla que aplica Iusia** (`INSSJP_SIN_SUPLEMENTO`): El neto estimado descuenta el aporte al INSSJP sobre el haber y la bonificación por zona austral, sin el suplemento del art. 125 bis: no se encontró una regla que lo incluya.
- **Fuente del registro:** [Ley 19.032 art. 8 inc. a](https://www.argentina.gob.ar/normativa/nacional/16081/actualizacion)

## Movilidad, liquidación e intereses

### 46. Si la sentencia aplica la Ley 27.426 después de 2020, ¿se recalcula con el IPC y el RIPTE oficiales y el mismo rezago de la ley?

- **Si la respuesta es no:** Hay que cargar los porcentajes que fije cada sentencia.
- **Normas de la pregunta:** Ley 27.426 art. 1
- **Regla que aplica Iusia** (`FORMULA_FUERA_DE_VIGENCIA`): Un tramo de sentencia que aplica la Ley 27.426 o el DNU 274/2024 fuera de su período se recalcula con las series oficiales de IPC y RIPTE, con el mismo rezago y la misma periodicidad que la norma.
- **Fuente del registro:** [Ley 27.426 art. 1 · DNU 274/2024, aplicados por sentencia](https://www.argentina.gob.ar/normativa/nacional/ley-27426-305214/texto)

### 47. ¿El haber cobrado de un recibo es PBU + PC + PAP + complemento al mínimo, menos la quita por el máximo, sin suplementos, bonos ni zona austral?

- **Si la respuesta es no:** Cambia lo que se resta en cada mes de la liquidación.
- **Normas de la pregunta:** Ley 24.241 arts. 17 y 125; Ley 24.463 art. 9
- **Regla que aplica Iusia** (`HABER_COBRADO_DEL_RECIBO`): El haber cobrado de un mes suma la PBU, la PC, la PAP y el complemento al haber mínimo, y resta la quita por el haber máximo (Ley 24.463 art. 9). Quedan afuera el suplemento del 82 %, los bonos, el aguinaldo, la zona austral, las asignaciones, los retroactivos y los descuentos. La Reparación Histórica la ubica la persona.
- **Fuente del registro:** [Ley 24.241 arts. 17 y 125 · Ley 24.463 art. 9](https://www.argentina.gob.ar/node/38916)

### 48. ¿El haber mínimo se compara mes a mes, sin que pase a ser la base del mes siguiente?

- **Si la respuesta es no:** Los haberes posteriores son mayores, porque la movilidad sigue sobre el mínimo.
- **Normas de la pregunta:** Ley 24.241 art. 125
- **Regla que aplica Iusia** (`MINIMO_GARANTIZADO`): Cada mes se compara el haber con el mínimo del mes y se paga el mayor; la movilidad sigue sobre el haber, sin arrastrar el mínimo. El derecho al mínimo lo declara el usuario.
- **Fuente del registro:** [Ley 24.241 art. 125](https://servicios.infoleg.gob.ar/infolegInternet/anexos/0-4999/639/texact.htm)

### 49. Si la sentencia no fija la tasa, ¿los intereses van a la pasiva promedio del BCRA?

- **Si la respuesta es no:** La misma deuda de $ 175.000,00 llega a $ 295.964,03 con la pasiva y a $ 353.175,42 con la resarcitoria de ARCA.
- **Normas de la pregunta:** CSJN, *Spitale*
- **Regla que aplica Iusia** (`TASA_PASIVA_BCRA`): Los intereses usan la tasa pasiva promedio del BCRA: el índice a la fecha de liquidación sobre el índice del día en que vence cada importe.
- **Fuente del registro:** [CSJN, Spitale (2004) · BCRA, Comunicado P 14.290](https://www.bcra.gob.ar/archivos/Pdfs/comytexord/P14290.pdf)

### 50. El porcentaje mensual que se suma a la tasa pasiva, ¿va solo si lo ordena la sentencia?

- **Si la respuesta es no:** Con un 1 % mensual desde enero de 2025, esa deuda llega a $ 330.055,63.
- **Normas de la pregunta:** Cám. Fed. Córdoba, *Wortley*, que lo revocó
- **Regla que aplica Iusia** (`ADICIONAL_DE_LA_SENTENCIA`): El porcentaje mensual que ordena la sentencia se suma como interés simple al coeficiente de la tasa pasiva, desde la fecha de cada importe o desde la que fije la sentencia. Iusia no lo ofrece como criterio propio: la Cámara Federal de Córdoba lo revocó en Wortley.
- **Fuente del registro:** Sentencia del caso · Cám. Fed. Córdoba, Sala B, Wortley (2018) (sin enlace: no se encontró una publicación para citar)

### 51. ¿Cada diferencia da intereses desde el último día de su mes?

- **Si la respuesta es no:** Con otra fecha de inicio cambian los intereses de todos los meses.
- **Normas de la pregunta:** Sin norma expresa
- **Regla que aplica Iusia** (`INTERES_DESDE_FIN_DE_MES`): Cada diferencia mensual genera intereses desde el último día de su mes hasta la fecha de liquidación.
- **Fuente del registro:** Sin norma expresa: el haber se devenga por mes vencido (sin enlace: no se encontró una publicación para citar)

### 52. ¿Cada pago a cuenta va primero a los intereses y después al capital?

- **Si la respuesta es no:** Si va primero al capital, la deuda que queda da menos intereses.
- **Normas de la pregunta:** Código Civil y Comercial art. 903
- **Regla que aplica Iusia** (`IMPUTACION_DE_PAGOS_A_CUENTA`): Cada pago a cuenta se imputa primero a los intereses devengados a su fecha y después al capital, a prorrata de cada diferencia.
- **Fuente del registro:** [Código Civil y Comercial art. 903](https://www.argentina.gob.ar/normativa/nacional/c%C3%B3digo-civil-y-comercial-de-la-naci%C3%B3n-235975/actualizacion)

### 53. Lo que ANSES ya reconoció por un mes, ¿se resta del capital de ese mes sin recalcular los intereses a la fecha del pago?

- **Si la respuesta es no:** Hay que pedir la fecha de cada pago.
- **Normas de la pregunta:** Sin norma expresa
- **Regla que aplica Iusia** (`PAGOS_RECONOCIDOS_SIN_INTERESES`): Los pagos que ANSES ya reconoció por un mes se restan del capital de ese mes; los intereses no se recalculan a la fecha del pago.
- **Fuente del registro:** Sin norma expresa (sin enlace: no se encontró una publicación para citar)

### 54. ¿La prescripción se cuenta por meses enteros, 24 antes del mes del reclamo?

- **Si la respuesta es no:** Contada por día, el primer mes entra solo en parte.
- **Normas de la pregunta:** Ley 18.037 art. 82
- **Regla que aplica Iusia** (`PRESCRIPCION_POR_MES`): Se pagan los meses desde el mayor entre el mes del alta y el mes del reclamo administrativo menos 24.
- **Fuente del registro:** [Ley 18.037 art. 82](https://www.argentina.gob.ar/normativa/nacional/resoluci%C3%B3n-522-1976-154617/actualizacion)

### 55. En junio y diciembre, ¿se suma la mitad de la diferencia del mes, en proporción a los meses del semestre desde el alta?

- **Si la respuesta es no:** Cambia el aguinaldo de la liquidación, sobre todo en el primer semestre.
- **Normas de la pregunta:** Ley 23.041
- **Regla que aplica Iusia** (`AGUINALDO_PROPORCIONAL`): En junio y diciembre se suma el 50 % de la diferencia del mes, proporcional a los meses del semestre desde el alta.
- **Fuente del registro:** [Ley 23.041 (sueldo anual complementario)](https://www.argentina.gob.ar/normativa/nacional/ley-23041-28165/texto)

### 56. En *Badaro*, ¿la variación salarial de cada año se aplica en enero del año siguiente?

- **Si la respuesta es no:** Cambia el haber de cada mes de 2002 a 2006.
- **Normas de la pregunta:** CSJN, *Badaro*; pauta ANSES Prev-24-25/10
- **Regla que aplica Iusia** (`BADARO_EN_ENERO`): Dentro del tramo, cada enero aplica la variación salarial del año anterior y los demás meses quedan sin ajuste. La del último año va en el enero siguiente, antes del ajuste legal de ese mes, como la pauta de ANSES Prev-24-25/10.
- **Fuente del registro:** CSJN, Badaro (2007) · pauta ANSES Prev-24-25/10 (sin enlace: no se encontró una publicación para citar)

### 57. En *Badaro*, ¿se usa el índice de la pauta de ANSES (88,30 %) y no el exacto del INDEC (88,57 %)?

- **Si la respuesta es no:** El haber sube un 0,14 %.
- **Normas de la pregunta:** CSJN, *Badaro*; pauta ANSES Prev-24-25/10
- **Regla que aplica Iusia** (`BADARO_PAUTA_ANSES`): El índice de salarios va con un decimal, como en la pauta de ANSES: da 88,30 % de 2002 a 2006, contra el 88,57 % del índice exacto del INDEC que cita el fallo.
- **Fuente del registro:** pauta ANSES Prev-24-25/10 · CSJN, Badaro (2007) (sin enlace: no se encontró una publicación para citar)

### 58. Con una tasa de ARCA, ¿el interés es simple, por meses y días, como en su calculadora?

- **Si la respuesta es no:** Cambian los intereses de las liquidaciones con esa tasa.
- **Normas de la pregunta:** Res. MH 598/2019 arts. 7 y 8
- **Regla que aplica Iusia** (`TASAS_DE_ARCA`): Con una tasa de ARCA, el interés es simple, por tramos de tasa, en meses calendario más días sobre 30, al centavo por tramo, como la calculadora oficial de ARCA.
- **Fuente del registro:** [Res. MH 598/2019 arts. 7 y 8](https://www.argentina.gob.ar/normativa/nacional/resoluci%C3%B3n-598-2019-325290/texto)

### 59. En la liquidación, ¿el aporte al PAMI se calcula también sobre la bonificación por zona austral?

- **Si la respuesta es no:** El neto de esas liquidaciones es mayor.
- **Normas de la pregunta:** Ley 19.032 art. 8
- **Regla que aplica Iusia** (`INSSJP_CON_ZONA_AUSTRAL`): En la liquidación, el aporte al INSSJP se calcula sobre la diferencia con la bonificación por zona austral.
- **Fuente del registro:** [Ley 19.032 art. 8](https://www.argentina.gob.ar/normativa/nacional/16081/actualizacion)

## Garantías, otras cajas y moratoria

### 60. ¿La bonificación del 40 % por zona austral rige también en el retiro por invalidez?

- **Si la respuesta es no:** Un retiro de $ 1.585.741,86 en Santa Cruz pierde $ 634.296,74 por mes.
- **Normas de la pregunta:** Ley 19.485 art. 1, que nombra jubilaciones y pensiones
- **Regla que aplica Iusia** (`ZONA_AUSTRAL_EN_RETIRO`): La Ley 19.485 nombra las jubilaciones y las pensiones; la bonificación se aplica también al retiro por invalidez, otra prestación del SIPA.
- **Fuente del registro:** [Ley 19.485 art. 1 (texto del Decreto 1472/2008 art. 15)](https://www.argentina.gob.ar/normativa/nacional/ley-19485-144653/actualizacion)

### 61. En la invalidez con una caja profesional, ¿ANSES paga sus meses sobre el total, aunque juntos no lleguen a 30 años?

- **Si la respuesta es no:** Con 10 años en ANSES y 5 en la caja, paga un tercio del haber y no dos tercios.
- **Normas de la pregunta:** Res. SSS 363/81 arts. 1 y 7
- **Regla que aplica Iusia** (`PRORRATA_EN_INVALIDEZ_Y_PENSION`): Con una caja profesional, en el retiro por invalidez y en la pensión de un afiliado en actividad, ANSES paga la proporción de sus meses sobre el total, aunque no lleguen a los años de la jubilación ordinaria. El art. 7 inc. a) habla de la antigüedad necesaria para la jubilación ordinaria: leído al pie de la letra, con menos de 30 años cada caja pagaría su parte de 30. La pensión de un jubilado que cobraba en proporción sigue el mismo porcentaje.
- **Fuente del registro:** [Res. SSS 363/81 arts. 1 y 7](https://www.argentina.gob.ar/normativa/nacional/norma-61660/texto)

### 62. En la jubilación con una caja profesional, ¿la PBU de ANSES también va en proporción?

- **Si la respuesta es no:** Con la PBU entera, el haber del ejemplo sube de $ 516.988,89 a $ 593.182,22.
- **Normas de la pregunta:** Res. SSS 363/81 arts. 5 y 7
- **Regla que aplica Iusia** (`PRORRATA_CAJA_PROFESIONAL`): El haber teórico de ANSES cuenta todos los años como propios, y ANSES paga la proporción de los suyos: la PBU en proporción más la PC y la PAP de los años en ANSES. No rige el haber mínimo y el máximo va en proporción. La norma, de 1981, no nombra la PBU, la PC ni la PAP.
- **Fuente del registro:** [Res. SSS 363/81 arts. 5 y 7](https://www.argentina.gob.ar/normativa/nacional/norma-61660/texto)

### 63. ¿El bono se calcula sin contar la bonificación por zona austral?

- **Si la respuesta es no:** Quien cobra el mínimo en Chubut pierde los $ 70.000,00 del bono.
- **Normas de la pregunta:** Ley 19.485 art. 1; decreto del bono de cada mes
- **Regla que aplica Iusia** (`BONO_SIN_ZONA_AUSTRAL`): El bono previsional se calcula sin la bonificación de la Ley 19.485: el decreto mira el haber previsional y la bonificación compensa la residencia.
- **Fuente del registro:** [Ley 19.485 art. 1 · decreto del bono de cada mes](https://www.argentina.gob.ar/normativa/nacional/ley-19485-144653/actualizacion)

### 64. ¿El bono se mide sobre todo lo que cobra la persona, incluidos el suplemento del 82 % y otras prestaciones?

- **Si la respuesta es no:** En abril de 2024, con un suplemento de $ 9.979,33, el bono sube de $ 60.020,67 a $ 70.000,00.
- **Normas de la pregunta:** Decreto del bono de cada mes
- **Regla que aplica Iusia** (`BONO_SOBRE_HABER_CON_SUPLEMENTO`): El bono previsional se calcula sobre todo lo que cobra el titular: el haber, el suplemento del 82 % del SMVM y sus otras prestaciones.
- **Fuente del registro:** Decreto del bono de cada mes (sin enlace: no se encontró una publicación para citar)

### 65. Quien llega a los 30 años solo gracias a los años por hijos, ¿queda sin el suplemento del 82 % del salario mínimo?

- **Si la respuesta es no:** Lo cobra en los meses en que ese 82 % supera su haber.
- **Normas de la pregunta:** Ley 24.241 art. 125 bis; Res. SSS 17/2021
- **Regla que aplica Iusia** (`HIJOS_NO_SON_APORTES_EFECTIVOS`): Para el suplemento del 82 % del SMVM, quien cumple los años de servicio solo con el cómputo por hijos del Decreto 475/2021 no tiene aportes efectivos: la Res. SSS 17/2021 lo trata como un cómputo ficto.
- **Fuente del registro:** [Ley 24.241 art. 125 bis · Res. SSS 17/2021](https://servicios.infoleg.gob.ar/infolegInternet/anexos/0-4999/639/texact.htm)

### 66. ¿El suplemento y el bono de una pensión se reparten en proporción a la parte de cada beneficiario?

- **Si la respuesta es no:** Cambia cuánto cobra cada uno; el total es el mismo.
- **Normas de la pregunta:** Res. SSS 25-E/2017 art. 2 inc. g
- **Regla que aplica Iusia** (`REPARTO_DE_GARANTIAS_EN_PENSION`): El suplemento del 82 % del SMVM y el bono de la pensión son del grupo y se reparten en proporción a la parte de cada beneficiario, al centavo: el decreto no fija el reparto.
- **Fuente del registro:** [Res. SSS 25-E/2017 art. 2 inc. g · decreto del bono de cada mes](https://www.argentina.gob.ar/normativa/nacional/resoluci%C3%B3n-25-2017-305749/actualizacion)

### 67. Con servicios en una caja provincial, ¿otorga la que tiene más tiempo en meses y días, aunque los años enteros empaten?

- **Si la respuesta es no:** Con los mismos años enteros, elige el afiliado.
- **Normas de la pregunta:** Ley 24.241 art. 168; Decreto-Ley 9316/46
- **Regla que aplica Iusia** (`CAJA_OTORGANTE_POR_TIEMPO`): Con servicios en una caja provincial o municipal otorga la que tiene más tiempo con aportes, en meses y días; solo con el mismo tiempo elige el afiliado. Los meses de la Ley 24.476 cuentan en ANSES (Res. SSS 16/2010 art. 2) y los de la Ley 27.705 no. La norma habla de «cantidad de años».
- **Fuente del registro:** [Ley 24.241 art. 168 · Decreto-Ley 9316/46 · Decreto 78/94 ap. 3](https://www.argentina.gob.ar/normativa/nacional/norma-639/actualizacion)

### 68. ¿El plan de moratoria usa primero la Ley 24.476, después la Unidad de Pago y al final la UCAP?

- **Si la respuesta es no:** Cambian la deuda y la cuota del plan.
- **Normas de la pregunta:** Sin norma expresa
- **Regla que aplica Iusia** (`MORATORIA_ORDEN_DE_REGIMENES`): Cada régimen disponible toma, del mes más reciente hacia atrás, los meses libres que dejó el anterior, en este orden: Ley 24.476, Unidad de Pago y UCAP.
- **Fuente del registro:** Sin norma expresa: orden que elige Iusia (sin enlace: no se encontró una publicación para citar)

### 69. ¿Se pueden regularizar meses desde los 18 años también en la Ley 24.476 y en la Unidad de Pago?

- **Si la respuesta es no:** Cambia cuántos meses ofrece el plan.
- **Normas de la pregunta:** Ley 27.705 art. 16 inc. c, que lo dice solo de la UCAP
- **Regla que aplica Iusia** (`MORATORIA_DESDE_LOS_18`): Los meses que se pueden regularizar empiezan en el primer mes con 18 años cumplidos, también en la Ley 24.476 y en la Unidad de Pago, que no lo fijan.
- **Fuente del registro:** [Ley 27.705 art. 16 inc. c](https://www.argentina.gob.ar/normativa/nacional/ley-27705-380615/texto)

### 70. ¿La Unidad de Pago dejó de estar vigente el 23/03/2025?

- **Si la respuesta es no:** Iusia tiene que volver a ofrecerla.
- **Normas de la pregunta:** Ley 27.705 art. 4; Decreto 534/2025, que vetó la prórroga
- **Regla que aplica Iusia** (`UNIDAD_DE_PAGO_VENCIDA`): La Unidad de Pago se ofrece solo para solicitudes del 23/03/2023 al 23/03/2025: la prórroga de la Ley 27.792 fue vetada por el Decreto 534/2025. No se leyó si hubo insistencia del Congreso.
- **Fuente del registro:** [Ley 27.705 art. 4 · Decreto 534/2025](https://www.argentina.gob.ar/normativa/nacional/ley-27705-380615/texto)

### 71. En la UCAP, ¿«mayor de 50» se cumple el día de los 50 años (55 el varón)?

- **Si la respuesta es no:** La ventana empieza más tarde.
- **Normas de la pregunta:** Ley 27.705 art. 16 inc. a
- **Regla que aplica Iusia** (`UCAP_EDAD_CUMPLIDA`): La ventana de la UCAP se cuenta con la edad cumplida: desde los 50 años la mujer y los 55 el varón, hasta antes de los 60 o los 65.
- **Fuente del registro:** [Ley 27.705 art. 16 inc. a](https://www.argentina.gob.ar/normativa/nacional/ley-27705-380615/texto)

## Agregado el 23/12/2026

### 72. Si falta el recibo de un mes, ¿se puede estimar lo cobrado con la movilidad legal desde el recibo más cercano?

- **Si la respuesta es no:** Hay que pedir a ANSES cada mes cobrado, y Iusia no completa ninguno.
- **Normas de la pregunta:** Ley 24.241 arts. 32 y 125
- **Regla que aplica Iusia** (`HABER_COBRADO_RECONSTRUIDO`): Lo cobrado en un mes sin recibo sale del recibo más cercano: para adelante se aplica la movilidad oficial y para atrás se deshace, al centavo en cada mes. Se paga el mínimo si el haber propio queda debajo. Dos recibos coinciden si, llevados al mismo mes, difieren hasta un centavo por cada ajuste; si no, los meses del medio no se completan.
- **Fuente del registro:** [Ley 24.241 arts. 32 y 125](https://servicios.infoleg.gob.ar/infolegInternet/anexos/0-4999/639/texact.htm)

## Casos reales que hacen falta

Iusia se probó solo con casos ficticios. Un expediente ya resuelto por ANSES, sin nombre, DNI, CUIL ni número de beneficio, confirma varias respuestas a la vez:

- un docente que se jubiló por el prorrateo, con el detalle del suplemento (3, 5 y 19);
- una pensión o un retiro por invalidez de un régimen especial (7, 8, 17 y 21);
- una liquidación de sentencia aprobada, con los intereses y los pagos de ANSES (1, 49 a 55);
- una jubilación con moratoria de la Ley 24.476, con los años que ANSES computó en la PC (6);
- un investigador que también fue docente universitario, y la circular DP 54/15 de ANSES si alguien la tiene (10).
