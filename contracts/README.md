# contracts/: interfaz entre frontend y backend

Zona compartida. Acá vive el contrato que ambos módulos respetan: [`openapi.yaml`](openapi.yaml) (OpenAPI 3.1) y sus ejemplos en [`ejemplos/`](ejemplos/).

## Reglas

- Se cambia solo en un PR propio, con entrada en `MEMORY.md` y la tabla "Contratos vigentes" actualizada.
- claude redacta; antigravity revisa el PR antes del merge.
- Dentro de v1, solo cambios aditivos (campos nuevos opcionales, endpoints nuevos). Un cambio incompatible crea una versión nueva sin borrar la anterior hasta que ambos lados migren.

## Convenciones de datos

| Tipo | Formato | Ejemplo |
| --- | --- | --- |
| `Monto` | Texto decimal con dos decimales y punto | `"1253182.22"` |
| `Porcentaje` | Texto decimal en puntos porcentuales | `"1.93"` = 1,93 % |
| `Decimal` | Texto decimal exacto (coeficientes, índices) | `"1.0193"` |
| `Periodo` | `AAAA-MM` | `"2026-11"` |
| `Fecha` | `AAAA-MM-DD` | `"2026-10-31"` |

Los montos viajan como texto para no perder exactitud en JSON. Todo cálculo devuelve `trazabilidad`: pasos con `paso`, `valor`, `unidad`, `formula`, `norma` y, si corresponde, `fuente` y `fuente_url`.

Cada resultado de cálculo lista además en `criterios` los criterios de interpretación que usó, con su norma y su estado (`validado` o `pendiente`); `GET /v1/criterios` devuelve el registro completo (B-12).

Los cálculos son públicos. Las cuentas, el estudio y los casos usan la cookie de sesión `iusia_sesion` y, en los métodos que escriben, el encabezado `X-CSRF-Token` con el `csrf` de la sesión. El cliente llama con `credentials: 'include'` y no guarda nada en `localStorage`.

El ingreso con Google (T-88) no se llama con `fetch`: el navegador abre `GET /v1/cuentas/google?volver=…`, va a Google y vuelve a `GET /v1/cuentas/google/retorno`, que deja la misma cookie de sesión y redirige al frontend. `GET /v1/cuentas/metodos` dice si el servidor lo tiene configurado.

## Ejemplos

Cada archivo de `ejemplos/` es un Example Object de OpenAPI (`summary` + `value`). Prism los sirve como respuestas del mock y el backend los usa en sus tests de contrato.

| Archivo | Tipo | Qué garantiza |
| --- | --- | --- |
| `haber-inicial.solicitud.json` / `.resultado.json` | Dorado | El backend debe devolver exactamente estos valores: el caso de la sección 3 del informe técnico ($ 1.253.182,22) |
| `haber-inicial-docente.solicitud.json` / `.resultado.json` | Dorado | Régimen docente: haber general $ 807.682,22 (el del backend actual) más suplemento $ 504.317,78 hasta el 82 % del cargo, $ 1.312.000,00 |
| `haber-inicial-rural.solicitud.json` / `.resultado.json` | Dorado | Régimen rural con servicios comunes: 12 + 15 × 30 / 25 = 30 años equivalentes y edad exigida de 60,20 años; el haber sigue las reglas generales, $ 608.182,22 |
| `haber-inicial-otra-prestacion.solicitud.json` / `.resultado.json` | Dorado | Concurrencia de haberes: haber elevado al mínimo ($ 444.158,46) más una pensión de $ 30.000,00. H = $ 474.158,46 y el bono es $ 70.000 + $ 444.158,46 − H = $ 40.000,00 |
| `haber-inicial-construccion.solicitud.json` / `.resultado.json` | Dorado | Construcción sin los 144 meses: 108 de los 180 meses calendario previos al cese. Por la regla subsidiaria de la Res. SSS 18/2009 (ap. 4, Res. SSS 37/2009), 18 + 12 × 30 / 25 = 32,40 años equivalentes y edad exigida de 65 − 10 × 12 / 25 = 60,20 años; haber $ 653.182,22 |
| `haber-inicial-tareas-penosas.solicitud.json` / `.resultado.json` | Dorado | Minas subterráneas (Decreto 4257/68 art. 2 inc. b): 15 + 12 × 30 / 25 = 29,40 años equivalentes, que no llegan a 30. Cumple el régimen general (Ley 24.241 art. 19) con 27 años y 3 por exceso de edad a los 71; haber $ 608.182,22. Con los años equivalentes en la PAP (T-127), 29 en lugar de 27: $ 638.182,22 |
| `haber-inicial-equivalencia-diferencial.solicitud.json` / `.resultado.json` | Dorado | Equivalencia del servicio diferencial (T-127): 30 años en boca de pozo, todos desde 07/1994. ANSES paga $ 653.182,22, con una PAP de 30 años. En `criterios_judiciales`, con 36 años equivalentes (*López*, *Nieva*), $ 743.182,22; solo con los 5 que pasan de 25 (disidencia de *Von Diezelski*), 31 años y $ 668.182,22 |
| `haber-inicial-aeronavegante.solicitud.json` / `.resultado.json` | Dorado | Aeronavegantes (T-139; Decreto 4257/68 art. 3): 22 años y 7.750 horas con pilotos que se alternan. 7.750 / 775 = 10 años de bonificación y 32 en total; se exigen 50 años de edad. Esos 10 años no suman al haber, $ 698.182,22 |
| `haber-inicial-antartida.solicitud.json` / `.resultado.json` | Dorado | Antártida (T-139; Decreto 4257/68 art. 4): 18 años comunes y 6 que valen doble, 30 en total; edad exigida de 65 − 10 × 12 / 30 = 61 años; haber $ 743.182,22, con 24 años en la PAP |
| `haber-inicial-dos-diferenciales.solicitud.json` / `.resultado.json` | Dorado | Dos actividades (T-139; Decreto 8525/68 art. 16): 6 años comunes, 10 como camionero y 10 en minas subterráneas, 6 + 12 + 12 = 30 años equivalentes; edad exigida de 65 − 4 − 6 = 55 años; haber $ 788.182,22 |
| `regimenes-diferenciales.json` | Dorado | Catálogo de 34 actividades, con la norma y la fuente oficial de cada regla |
| `haber-inicial-docente-deduccion.solicitud.json` / `.resultado.json` | Dorado | Docente con `cargos`: dirección y horas al cese por $ 4.000.000. El 82 %, $ 3.280.000, supera el máximo de $ 2.988.765,82: se deduce el 15 % del excedente (Res. SSS 6/2009 art. 9), $ 43.685,13; haber $ 3.236.314,87 |
| `haber-inicial-docente-titulo.solicitud.json` / `.resultado.json` | Dorado | El mismo caso con un título de ejecución (ficticio) que excluye la deducción; haber $ 3.280.000,00 |
| `haber-inicial-docente-prorrateo.solicitud.json` / `.resultado.json` | Dorado | Prorrateo docente con servicios comunes (T-130): mujer de 59 años, 15 docentes (12 frente a alumnos) y 14 en un comercio. 14 + 15 × 30 / 25 = 32 años equivalentes, y la edad exigida baja a 58 años y 2 meses. Cumple, y el 82 % no se reduce: $ 1.312.000,00 |
| `haber-inicial-docente-bonificacion.solicitud.json` / `.resultado.json` | Dorado | Bonificación de 4 por 3 (T-130): mujer de 57 años con 23 docentes, 6 de ellos en educación especial, que cuentan 8. Llega a 25 y cumple sin prorratear; la PAP sigue en 23 años |
| `haber-inicial-docente-general.solicitud.json` / `.resultado.json` | Dorado | Sin los requisitos del régimen docente (T-163): varón de 66 años con 36 años en total y solo 5 docentes. El 82 % del cargo, $ 1.312.000,00, es solo de referencia. `alternativas` trae la jubilación ordinaria del régimen general, que sí se cumple: $ 203.182,22 + 36 × 1,5 % × $ 1.300.000 = $ 905.182,22 |
| `haber-inicial-docente-diferencial.solicitud.json` / `.resultado.json` | Dorado | Docente con servicios diferenciales y comunes (T-166): mujer de 56 años con 12 docentes (10 frente a alumnos), 10 en una mina (50 años y 25 de servicios) y 8 en un comercio. 8 + 12 × 30 / 25 + 10 × 30 / 25 = 34 años y 4 meses, y la edad exigida baja a 54 años y 6 meses. Cumple: 82 % del cargo, $ 1.312.000,00 |
| `encuadre.solicitud.json` / `.resultado.json` | Dorado | En qué régimen encuadra (T-169): 8 años comunes, 10 en una mina y 12 docentes, marcados en cada servicio. Se cumplen el régimen docente, con $ 1.312.000,00, y el general con los límites de la minería, con $ 788.182,22. Cada vía trae su solicitud para `/v1/haber-inicial` |
| `haber-inicial-magistrado.solicitud.json` / `.resultado.json` | Dorado | Magistrado por `cargos`: (48 × $ 9.000.000 + 72 × $ 11.000.000) / 120 = $ 10.200.000, cada mes al salario de su cargo vigente al cese; 82 % = $ 8.364.000, debajo del límite de $ 9.020.000 (82 % del cargo al cese) |
| `haber-inicial-universitaria-simultanea.solicitud.json` / `.resultado.json` | Dorado | Simultaneidad universitaria: 27 × 2,7333 % × 82 % = 60,515262 % del mejor cargo de $ 700.000, $ 423.606,83, sumados al haber general de $ 1.013.182,22 (4 años de PC y 32 de PAP); haber $ 1.436.789,05 |
| `haber-inicial-ley-27675.solicitud.json` / `.resultado.json` | Dorado | Jubilación especial de la Ley 27.675 (T-133): varón de 52 años con 22 de servicios y 12 desde el diagnóstico, al pedirla. Cumple los 50, 20 y 10, y el haber es el general: $ 599.182,22 |
| `haber-inicial-ley-27675-hijos.solicitud.json` / `.resultado.json` | Dorado | La misma jubilación con años por hijos (T-133): mujer de 53 años con 18 de servicios y dos hijos, que llegan a 20. Suma un aviso y el criterio `HIJOS_EN_LA_LEY_27675`; haber $ 527.182,22 |
| `haber-inicial-caja-provincial.solicitud.json` / `.resultado.json` | Dorado | Dos cajas (T-172): 12 años en una caja provincial y 20 en ANSES. Otorga ANSES, que tiene más, y computa los 32: $ 203.182,22 + 0,015 × 32 × $ 1.300.000 = $ 827.182,22 |
| `haber-inicial-caja-profesional.solicitud.json` / `.resultado.json` | Dorado | Los mismos años, con 12 en la caja de una profesión (T-172). ANSES paga su parte, 240 de 384 meses: $ 203.182,22 × 62,50 % + 0,015 × 20 × $ 1.300.000 = $ 516.988,89. Sin bono, suplemento ni reclamos |
| `retiro-invalidez-caja-profesional.solicitud.json` / `.resultado.json` | Dorado | El retiro de `retiro-invalidez` con 240 meses en ANSES y 144 en la caja de una profesión (T-175): ANSES paga el 62,50 % de la prestación de referencia, $ 1.585.741,86 × 240 / 384 = $ 991.088,66, sin bono ni suplemento |
| `pension-jubilado-en-proporcion.solicitud.json` / `.resultado.json` | Dorado | Jubilado que cobraba $ 600.000 de ANSES, el 62,50 % de su jubilación, y su cónyuge (T-175): la pensión es el 70 %, $ 420.000,00, sin llevarla al haber mínimo |
| `haber-inicial-ley-27675-docente.solicitud.json` / `.resultado.json` | Dorado | La jubilación de la Ley 27.675 de un docente (T-178): varón de 52 años con 26 años frente a alumnos y 12 desde el diagnóstico. No tiene los 60 del docente, y suma igual el suplemento hasta el 82 % del cargo: $ 1.312.000,00 |
| `haber-inicial-vias.solicitud.json` / `.resultado.json` | Dorado | Otras vías (T-82): varón de 71 años con 18 años y 10 meses de aportes. La jubilación ordinaria no se cumple (18 + 3 por exceso de edad); la edad avanzada sí, con la PBU al 70 %: $ 484.227,55. La PUAM es el 80 % del mínimo: $ 355.326,77 |
| `haber-inicial-topes.solicitud.json` / `.resultado.json` | Dorado | Reclamos (T-82): con un promedio de $ 7.500.000, el haber sin topes es $ 3.939.531,82 y el máximo lo deja en $ 2.988.765,82. La quita, 24,13 %, llega al 15 % de *Rapisarda*. Sin el tope de la PC del art. 26 el haber seguiría en el máximo, así que *Argento* no viene. Neto: $ 2.988.765,82 − $ 166.001,20 de aporte al INSSJP = $ 2.822.764,62 |
| `haber-inicial-detalle.solicitud.json` / `.resultado.json` | Dorado | Detalle del promedio (T-85): 36 remuneraciones de 11/2023 a 10/2026, con el SAC informado en junio y diciembre y 03/2026 por encima del tope. Los 120 meses del período: 84 sin remuneración, 36 computados, 6 con SAC y 1 topeado ($ 9.500.000 a $ 4.045.590,45). Noviembre de 2023, ya actualizado, pasa la base imponible máxima del cese: $ 5.382.345,54 queda en $ 4.861.685,38 (T-151). Suma actualizada $ 78.927.834,17 / 36 = $ 2.192.439,84, el `promedio_actualizado` |
| `haber-inicial-simultaneos.solicitud.json` / `.resultado.json` | Dorado | Dependencia desde 07/1990 y, los últimos 24 meses, también autónomo (T-154): la PAP sale de la fórmula del anexo III de la Res. SSS 3/2021, con 32 años y cada mes una vez. En esos 24 meses la suma pasa la base imponible máxima del cese ($ 4.861.685,38) y el excedente se descuenta de las dos. Haber de $ 2.171.269,74 y, sin ese tope (CSJN, *Lohle*), $ 2.385.171,76 |
| `movilidad.solicitud.json` / `.resultado.json` | Dorado | Noviembre 2026: +1,93 % (Res. ANSES 304/2026) |
| `movilidad-haber-minimo.solicitud.json` / `.resultado.json` | Dorado | El mínimo de octubre 2026 llega a $ 444.158,46 en noviembre y cobra el bono completo de $ 70.000; con 30 años efectivos, el 82 % del SMVM ($ 327.016,00) queda por debajo y el suplemento es $ 0 |
| `movilidad-minimo-garantizado.solicitud.json` / `.resultado.json` | Dorado | Mínimo garantizado (T-106): $ 300,00 de enero 2004 a diciembre 2008; la cadena llega a $ 538,12 y el mes paga el mínimo en 42 meses (diciembre 2008: $ 690,00) |
| `movilidad-badaro.solicitud.json` / `.resultado.json` | Dorado | Tramo Badaro: $ 1.500,00 × 158,4 / 131,7 = $ 1.804,10 en enero 2006, sin el 11 % de junio 2006, y × 188,3 / 158,4 × 1,13 = $ 2.423,45 en enero 2007 |
| `movilidad-titulo.solicitud.json` / `.resultado.json` | Dorado | Alta anterior a abril 1995 con la regla del título: $ 450,00 × 1,0328 = $ 464,76 en abril 1994, con la norma y la fuente de la sentencia en cada mes; desde abril 1995, la Ley 24.463 |
| `liquidacion-badaro.solicitud.json` / `.resultado.json` | Dorado | Badaro con el índice exacto del INDEC, 188,32 / 99,87 = 88,57 %: $ 800,00 llega a $ 1.268,78 en enero 2006 y a $ 1.704,64 en enero 2007. Los Decretos 1199/2004 y 764/2006 se descuentan una sola vez, a través de lo cobrado, y el pago reconocido de $ 150,00 deja diciembre 2006 en $ 287,97 |
| `liquidacion-galleta.solicitud.json` / `.resultado.json` | Dorado | Galleta con el alcance del título: Ley 27.426 de 2021-01 a 2024-06. La curva queda debajo de la movilidad legal en cada mes y rige el piso (marzo 2024: $ 216.787,81 contra $ 220.405,22). El suplemento cobrado de febrero ($ 15.129,03) va aparte del haber ordinario y se descuenta de su mes. Los subsidios se descuentan de enero 2021 a junio 2024; el de julio solo se informa |
| `liquidacion-ley-27426.solicitud.json` / `.resultado.json` | Dorado | Sintético, no es el alcance de Galleta: Ley 27.426 desde 2020-01. La curva gobierna en marzo, junio y julio 2024 y el piso en abril y mayo ($ 280.796,25 en abril). El subsidio de julio, fuera del tramo, no se descuenta |
| `liquidacion-pagos.solicitud.json` / `.resultado.json` | Dorado | Pagos a cuenta y aporte al INSSJP (T-73): ANSES pagó el haber mínimo de enero a agosto 2026 contra un haber judicial de $ 500.000,00. El pago de $ 400.000,00 del 15/07/2026 va $ 44.091,70 a intereses y $ 355.908,30 a capital; el de $ 250.000,00 del 01/10/2026, $ 35.109,44 y $ 214.890,56. Saldo $ 873.858,46; el aporte es el 6 % de cada diferencia ($ 85.124,00) y el neto, $ 788.734,46 |
| `liquidacion-arca.solicitud.json` / `.resultado.json` | Dorado | Tasa resarcitoria de ARCA en la liquidación (T-100): haber judicial de $ 400.000,00 contra el haber mínimo de enero a agosto 2025, al 30/11/2026. La diferencia de enero (vence el 31/01/2025) lleva 28 días al 7,26 %, 4 meses y 2 días al 4 % y 17 meses al 2,75 %: coeficiente 1,697927 y $ 93.587,07 de interés. Capital $ 1.251.184,08 e intereses $ 659.623,93. Cada mes coincide con la calculadora oficial de ARCA |
| `retiro-invalidez-zona-austral.solicitud.json` / `.resultado.json` | Dorado | Zona austral en el retiro (T-76): el retiro del ejemplo con residencia en Santa Cruz. Bonificación $ 1.585.741,86 × 0,40 = $ 634.296,74 y total mensual $ 2.220.038,60. La ley nombra jubilaciones y pensiones; aplicarla al retiro es un criterio que la respuesta advierte |
| `pension-zona-austral.solicitud.json` / `.resultado.json` | Dorado | Zona austral en la pensión (T-76): la cónyuge y el hijo 1 viven en Neuquén y cobran la bonificación sobre su parte ($ 272.727,27 y $ 109.090,91); el hijo 2 vive fuera de la zona, y el hijo 4 no tiene derecho. Total mensual $ 1.881.818,18 |
| `liquidacion-zona-austral.solicitud.json` / `.resultado.json` | Dorado | Zona austral en la liquidación (T-76): el caso de `liquidacion-pagos` sin pagos ni aporte, con residencia en Chubut. Cada diferencia, también la del aguinaldo de junio, suma el 40 %: $ 567.493,37 en total, dentro de un capital de $ 1.986.226,79 |
| `intereses.solicitud.json` / `.resultado.json` | Dorado | Calculadora de intereses (T-79): tres importes llevados al 30/11/2026 con la tasa pasiva del BCRA. $ 100.000,00 del 31/03/2024 tienen un coeficiente de 1,970911 y $ 97.091,10 de interés. Total $ 295.964,03 |
| `intereses-arca.solicitud.json` / `.resultado.json` | Dorado | Tasa resarcitoria de ARCA en la calculadora (T-100): los mismos tres importes, con interés simple a la tasa de cada período. $ 25.000,00 del 15/01/2026 al 30/11/2026: 10 meses y 15 días al 2,75 % mensual, $ 7.218,75. Total $ 353.175,42. Los tres importes coinciden con la calculadora oficial de ARCA |
| `intereses-adicional-titulo.solicitud.json` / `.resultado.json` | Dorado | Tasa pasiva más el adicional que ordena una sentencia (T-109, issue #290): los mismos tres importes con el 1 % mensual simple desde el 01/01/2025. $ 25.000,00 del 15/01/2026 al 30/11/2026: coeficiente de la pasiva 1,180539 más 10 meses y 15 días al 1 % (0,105), 1,285539 e interés de $ 7.138,48. Total $ 330.055,63 |
| `actualizacion.solicitud.json` / `.resultado.json` | Dorado | Actualizador de importes (T-79): dos importes llevados a octubre 2026 con el IPC. $ 10.000,00 de enero 2020 × 44,115297 = $ 441.152,97 |
| `actualizacion-remuneraciones.solicitud.json` / `.resultado.json` | Dorado | Actualizador con el índice de remuneraciones (T-91): tres remuneraciones llevadas a diciembre 2026, el mes de adquisición de un cese el 30/11/2026. $ 25.000,00 de diciembre 2016 × 110,294055 = $ 2.757.351,38, el coeficiente del haber inicial a seis decimales. Mayo 2021 repite el índice de marzo. Cita la Disposición SSSS 15/2026 |
| `recibo.solicitud.json` / `.resultado.json` | Dorado | Recibo de noviembre de 2026 (T-148): PBU $ 203.182,22 + PC $ 250.000,00 + PAP $ 155.000,00 dan un haber cobrado de $ 608.182,22. Con la obra social y un crédito, el neto de $ 565.016,04 coincide |
| `recibo-para-revisar.solicitud.json` / `.resultado.json` | Dorado | Recibo de junio de 2026 que todavía no se puede usar (T-148): la quita de la Ley 24.463 art. 9 baja el haber a $ 2.670.000,00, el aguinaldo va aparte, la Reparación Histórica y una entidad desconocida quedan sin clasificar y el neto difiere en $ 7.000,00. Sin `cobrado` |
| `indice-remuneraciones.json` | Dorado | Índice de remuneraciones de agosto 2026 a febrero 2027 (T-91): sube en septiembre (7,90 %) y diciembre (5,55 %) y repite el valor los dos meses siguientes, con `variacion_mensual` "0.00" |
| `montos-2026-11.json` | Dorado | Montos oficiales de noviembre 2026, con el bono de $ 70.000 (Decreto 1296/2026) y el SMVM de $ 398.800 (Res. CNEPYSMVM 4/2026). Cada monto cita la Res. ANSES 304/2026 en `normas` |
| `montos-2020-04.json` | Dorado | Montos de un mes sin resolución mensual (T-94): abril 2020 con la Res. ANSES 76/2020, vigente desde marzo, sin `movilidad` ni `ipc_referencia`. La PUAM es el 80 % del haber mínimo: $ 15.891,49 × 0,80 = $ 12.713,19 (Ley 27.260 art. 14) |
| `montos-2005-09.json` | Dorado | Montos anteriores a 2009 (T-94), con una norma por monto: el mínimo de $ 350 rige desde julio 2005 (Decreto 748/2005), el máximo de $ 3.100 desde abril 1995 (Ley 24.463), la PBU de 2,5 MOPRE desde abril 1997 y las bases de 60 MOPRE desde enero 2000. Sin PUAM, que rige desde 2016-07, y con la nota del subsidio del Decreto 1273/2005 |
| `retiro-invalidez.solicitud.json` / `.resultado.json` | Dorado | Retiro por invalidez con historia laboral real: IB $ 2.265.345,52 y haber $ 1.585.741,86. Un mes ya actualizado queda en la base imponible máxima de la invalidez (T-151) |
| `pension.solicitud.json` / `.resultado.json` | Dorado | Pensión de un jubilado con prorrata (110 %): total $ 1.499.999,99 |
| `pension-en-actividad.solicitud.json` / `.resultado.json` | Dorado | Pensión de un afiliado en actividad sobre el retiro que le habría correspondido: $ 1.110.019,30 |
| `pension-simultaneos.solicitud.json` / `.resultado.json` | Dorado | Pensión de un causante con dos empleos y, el último año, también autónomo (T-160), el caso de *Lohle*: $ 2.331.190,62 y, sin el tope a la suma de los trabajos, $ 2.964.499,90. Trae también el reclamo por el tope a la remuneración actualizada |
| `retiro-invalidez-bono.solicitud.json` / `.resultado.json` | Dorado | Concurrencia: el retiro sube al mínimo ($ 444.158,46) y, con una pensión de $ 317.256,04, H = $ 761.414,50 deja el bono en $ 0 |
| `pension-bono.solicitud.json` / `.resultado.json` | Dorado | El grupo de la pensión ($ 490.000,00) es un único titular para el bono: $ 24.158,46, repartidos $ 17.256,04 y $ 6.902,42 |
| `retiro-invalidez-docente.solicitud.json` / `.resultado.json` | Dorado | Retiro de una maestra incapacitada en funciones (T-136): 70 % de $ 1.600.000,00 = $ 1.120.000,00, más $ 192.000,00 de suplemento hasta el 82 % del cargo. La solicitud dice irregular con derecho y la respuesta, regular: la Res. SSS 33/2005 art. 6 la cuenta así. Haber $ 1.312.000,00 |
| `retiro-invalidez-magistrado.solicitud.json` / `.resultado.json` | Dorado | Retiro de un fiscal con 78 meses en cargos del régimen (T-136): (34 × $ 4.100.000 + 44 × $ 6.800.000) / 78 = $ 5.623.076,92, y el 82 % es $ 4.610.923,07, sin haber máximo ni deducción. Los cargos llegan a octubre porque siguió con licencia paga (`fecha_cese`) |
| `pension-docente.solicitud.json` / `.resultado.json` | Dorado | Pensión de una directora que murió en funciones (T-136): 90 % entre el cónyuge y dos hijos. General $ 2.457.000,00 más $ 864.000,00 de suplemento = $ 3.321.000,00, menos $ 49.835,13 de deducción del art. 9 ap. 2 sobre la pensión del grupo: $ 3.271.164,87 |
| `pension-magistrado.solicitud.json` / `.resultado.json` | Dorado | Pensión del viudo de una jueza jubilada (T-136): 70 % de $ 6.000.000,00 = $ 4.200.000,00. El haber máximo ($ 2.988.765,82) no la recorta |
| `moratoria.solicitud.json` / `.resultado.json` | Dorado | Mujer de 62 años con 183 meses con aportes en junio 2024: 90 meses de la Ley 24.476 y 87 Unidades de Pago a 29 % de la base imponible mínima ($ 20.211,36), $ 1.758.388,32 en 120 cuotas de $ 14.653,24 |
| `comparativo.solicitud.json` / `.resultado.json` | Dorado | Cese en agosto 2015 con 120 remuneraciones ficticias, sin cobrado ni escenarios: la API propone cálculo legal, ISBIC y Ley 27.426 en 2020 y hasta 06/2024 (Badaro no aplica). Lo cobrado se estima con el cálculo legal, que da $ 0; ISBIC y Ley 27.426 en 2020 da el mayor total, $ 4.713.524,48 |
| `fechas-de-cese.solicitud.json` / `.resultado.json` | Dorado | Fecha óptima de cese (T-97): varón nacido el 10/06/1961 con 36 remuneraciones ficticias que siguen al índice y cese cargado el 27/11/2026. Compara los ceses del último día de mayo a noviembre 2026, llevados a diciembre con la movilidad legal. Mayo no cumple la edad. El 31/08/2026 toma el índice de septiembre (+7,90 %) y es la mejor: $ 29.975,15 más por mes que la fecha cargada, que toma el de noviembre sin ajuste. El 30/11/2026 toma el escalón de diciembre (+5,55 %) y queda segunda |
| `criterios.json` | Dorado | Registro de criterios de interpretación (T-112): los 60 que puede aplicar el motor, cada uno con su norma y su issue, todos `pendiente` hasta que un previsionalista los valide (#15). Cada resultado dorado lista en `criterios` los que usó y suma el aviso al final de `advertencias`; el caso dorado de haber inicial usa uno, «Julio de 1994 entero va a la PAP» |
| `verificacion-documento.json` | Dorado | Verificación de un archivo (T-118): la huella es la del PDF que el backend arma para `constancia.json`. La misma constancia da siempre el mismo PDF, así que un test la compara |
| `derecho.solicitud.json` / `.resultado.json` | Dorado | Varón de 65 años con 31 años con aportes: cumple los requisitos de la jubilación ordinaria |
| `derecho-puam.solicitud.json` / `.resultado.json` | Dorado | Varón de 66 años sin servicios cargados y sin decir si cobra otra prestación (T-145): queda la PUAM, con cinco condiciones en `a_confirmar`. La respuesta no afirma el derecho |
| `salud.json`, `error-*.json` | Forma | Estructura de la respuesta |
| `sesion*.json`, `cuenta.solicitud.json`, `aviso-*.json`, `correo.solicitud.json`, `token.solicitud.json`, `nueva-contrasena.solicitud.json` | Forma | Sesión, alta de cuenta, verificación y recuperación, con credenciales y tokens ficticios |
| `usuario.json`, `cuenta.modificacion.json`, `cambio-contrasena.solicitud.json`, `baja.solicitud.json` | Forma | Nombre, contraseña y baja de la cuenta (T-35) |
| `metodos-ingreso.json`, `sesion-google.json`, `cambio-contrasena-sin-actual.solicitud.json`, `baja-sin-contrasena.solicitud.json` | Forma | Ingreso con Google y cuentas sin contraseña (T-88): crear la primera contraseña y confirmar la baja con el correo |
| `estudio*.json`, `invitacion*.json` | Forma | Estudio de dos personas, sus integrantes y una invitación pendiente, también leída con su token |
| `casos.json`, `caso*.json` | Forma | Un caso en cada estado. `caso.json` y `caso-resultado.solicitud.json` guardan la solicitud y la respuesta del caso dorado de haber inicial tal cual |
| `indice-ripte.json`, `liquidacion.*.json` | Ilustrativo | Solo la forma; los números son de muestra hasta que existan las tablas del BCRA y las series completas |

Los ejemplos usan datos ficticios: nunca datos personales reales.

## Uso local

```bash
# Validar el contrato y que los ejemplos cumplan los esquemas
npx --yes @redocly/cli@1 lint contracts/openapi.yaml --config contracts/redocly.yaml

# Levantar el mock en http://localhost:4010 (desde frontend/: npm run mock:api)
npx --yes @stoplight/prism-cli@5 mock contracts/openapi.yaml --port 4010 --cors
```

El workflow `contracts-ci` corre las dos cosas en cada PR que toca `contracts/` y prueba cada endpoint del mock con los ejemplos.
