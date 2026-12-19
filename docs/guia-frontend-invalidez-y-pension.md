# Guía para el frontend: retiro por invalidez y pensión por fallecimiento

Qué hay que saber para construir F7 (#67) y F8 (#70) contra el backend real. La fuente de verdad sigue siendo `contracts/openapi.yaml`: esta guía explica cómo usarlo, qué significa cada campo y qué casos probar.

Regla de siempre: **el frontend no calcula montos.** Muestra lo que devuelve la API, con su trazabilidad. Los montos llegan como texto decimal (`"1598774.02"`) y se formatean sin pasar por `number`, con `src/lib/format.ts`.

| Prestación | Endpoint | Tarea de backend | Tarea de frontend | Estado |
| --- | --- | --- | --- | --- |
| Retiro por invalidez | `POST /v1/retiro-invalidez` | T-16 (contrato, #65) y T-17 (#66, PR #82) | F7 (#67) | Backend listo |
| Pensión por fallecimiento | `POST /v1/pension` | T-18 (contrato, #68, PR #84) y T-19 (#69, PR #85) | F8 (#70) | Backend listo |

Orden de los PR: #82 (retiro), #84 (contrato de pensión, apila sobre #82) y #85 (backend de pensión, apila sobre #84). F7 necesita solo el contrato de T-16, que ya está en `main`. F8 necesita el contrato de T-18: hasta que se mergee #84, se puede trabajar apilado sobre esa rama.

## Retiro por invalidez

### Qué calcula

Ley 24.241, arts. 48, 49 y 97. El haber es un porcentaje del **ingreso base (IB)**:

| Condición del aportante | Porcentaje |
| --- | --- |
| `regular` | 70 % del IB |
| `irregular_con_derecho` | 50 % del IB |

El IB es el promedio de las remuneraciones de los **60 meses que terminan en el mes de la invalidez**: con tope mensual por la base imponible máxima y actualizadas a la fecha de invalidez con el mismo índice que el haber inicial. El haber es el mismo para el retiro transitorio y para el definitivo (art. 49), así que la pantalla no necesita preguntar cuál es.

### Solicitud (`RetiroInvalidezSolicitud`)

| Campo | Tipo | Obligatorio | Qué pedir en la pantalla |
| --- | --- | --- | --- |
| `periodo_alta` | `AAAA-MM` | Sí | Mes de alta. Fija el haber mínimo y el máximo que informa la respuesta. |
| `fecha_invalidez` | `AAAA-MM-DD` | Sí | Fecha de la invalidez. Fija la ventana de 60 meses y el índice de actualización. Para el usuario, es "la fecha de cese" del retiro. |
| `condicion_aportante` | `regular` o `irregular_con_derecho` | Sí | Lo declara el usuario. La API **no** lo deduce de los servicios. Conviene explicarlo junto al campo. |
| `porcentaje_incapacidad` | texto decimal, `"70"` o `"66.5"` | Sí | Entre 0 y 100. Con menos de 66 el cálculo igual responde, con el requisito incumplido. |
| `criterio_actualizacion` | `oficial` o `judicial_isbic` | No (`oficial`) | El mismo selector que en el haber inicial. |
| `afiliado` | `{ sexo, fecha_nacimiento }` | Sí | Se usa para verificar que no haya llegado a la edad de la jubilación ordinaria. `hijos` se acepta, pero no cambia nada en el retiro. |
| `remuneraciones` | lista de `{ periodo, monto, tipo }` | Una de las dos | Modo con historia laboral. La pantalla las toma de la carga del caso, de la Historia Laboral en PDF o de una planilla pegada (T-66). |
| `ingreso_base` | texto decimal con dos decimales | Una de las dos | Modo simulación: el IB ya actualizado. Si llega, se ignoran las remuneraciones. |

Sobre las remuneraciones:

- Solo cuentan los meses de la ventana. Con invalidez el 30/09/2026, la ventana es 2021-10 a 2026-09. Las filas anteriores se ignoran sin error.
- Los meses que faltan no cuentan: el IB divide por los meses con remuneración (`meses_computados`).
- Dos filas de dependencia en el mismo mes se suman antes del tope, igual que en el haber inicial.
- `tipo: autonomo`: la renta de referencia ya va a valores de la invalidez y no se actualiza.

La solicitud es estricta (`additionalProperties: false`): cualquier campo de más responde 422. En particular, **no** enviar `prestacion`, `servicios` ni `fecha_cese`, que son del haber inicial.

Ejemplo completo: `contracts/ejemplos/retiro-invalidez.solicitud.json` (varón de 51 años, aportante regular, 70 % de incapacidad y 60 remuneraciones, una de ellas topeada).

### Respuesta (`RetiroInvalidezResultado`)

| Campo | Cómo mostrarlo |
| --- | --- |
| `haber_inicial` | El número principal de la pantalla: el haber del retiro. |
| `ingreso_base` | IB redondeado al centavo. El haber se calcula sobre este valor. |
| `porcentaje_aplicado` | `"70"` o `"50"`. Mostrar como "70 % del ingreso base". |
| `meses_computados` | Cuántos meses entraron en el IB. **No viene en modo simulación**: el tipo es opcional y la vista no puede asumirlo. |
| `haber_sin_topes` | Hoy es siempre igual a `haber_inicial` (ver topes). |
| `tope_aplicado` | Hoy siempre `ninguno`. El esquema admite `minimo` y `maximo` para cuando se resuelva el criterio. |
| `haber_minimo`, `haber_maximo` | Del período de alta, como referencia. |
| `requisitos` | Lista de `{ requisito, cumple, detalle }`. Hoy son dos: "Incapacidad" y "Edad". |
| `trazabilidad` | Lista de `Paso`. Hoy son tres: IB, porcentaje y haber. |
| `advertencias` | Textos para mostrar siempre, cerca del resultado. |
| `fecha_invalidez`, `condicion_aportante`, `periodo_alta`, `version_datos` | Eco de la solicitud y versión de los datos. Sirven para el encabezado y la exportación. |

Ejemplo completo: `contracts/ejemplos/retiro-invalidez.resultado.json`. El backend real devuelve exactamente ese JSON para la solicitud del ejemplo, así que sirve para Prism y para el E2E.

### Puntos que la pantalla tiene que respetar

1. **Requisitos incumplidos no son un error.** La API responde 200 con `cumple: false` y agrega la advertencia "No se cumplen todos los requisitos: el haber se informa solo como referencia." Mostrar el haber igual, con los requisitos marcados.
2. **Los topes no se aplican, y la respuesta lo dice.** Siempre llega la advertencia "No se aplicaron los topes de haber mínimo y máximo: el criterio para el retiro por invalidez está pendiente de revisión." (issue `criterio` #83). La vista no debe topear ni comparar con el mínimo por su cuenta. Cuando se resuelva el criterio, `tope_aplicado` va a empezar a traer `minimo` o `maximo` sin cambios de esquema: conviene que la vista ya muestre esos dos casos, como en el haber inicial.
3. **La condición del aportante es declarada.** Siempre llega la advertencia de que la API no la verifica.
4. **Modo simulación.** Llega la advertencia de modo simulación, el primer paso dice "Informado por el usuario (modo simulación)" y no viene `meses_computados`.
5. **Trazabilidad.** Cada paso trae `paso`, `valor`, `unidad`, `formula` y `norma`, y algunos traen `fuente` y `fuente_url`. Mostrarlos con el mismo componente que el haber inicial. El enlace se abre solo si `fuente_url` es HTTPS.

### Errores

| Situación | Respuesta | Qué hacer |
| --- | --- | --- |
| Falta un campo obligatorio, sobra uno o un valor no cumple el formato | 422 `SOLICITUD_INVALIDA` con `detalles: [{ campo, problema }]` | Marcar los campos y conservar el formulario |
| No llegan ni `remuneraciones` ni `ingreso_base` | 422, mensaje "Faltan las remuneraciones o el ingreso base." | Pedir una de las dos |
| `porcentaje_incapacidad` fuera de 0 a 100 | 422 | Validar también en el formulario |
| Ninguna remuneración cae en los 60 meses | 422, mensaje "No hay remuneraciones entre 2021-10 y 2026-09." (con la ventana del caso) | Mostrar la ventana esperada |
| Invalidez posterior al índice cargado (hoy, después del 29/11/2026), o anterior al 28/02/2009 con criterio `oficial` | 404 `SIN_DATOS` | Sugerir el modo simulación, como en el haber inicial |
| `periodo_alta` sin montos cargados | 404 `SIN_DATOS` | Igual que en el haber inicial |

Los 422 traen en `detalles` el dato que hay que corregir, con su ruta (`remuneraciones.3.monto`). Un 422 de coherencia que depende de varios datos a la vez trae solo `mensaje`.

### Casos para los tests de F7

| Caso | Solicitud | Qué verificar |
| --- | --- | --- |
| Dorado | El ejemplo del contrato | Haber $ 1.598.774,02, IB $ 2.283.962,89, 60 meses, 2 requisitos cumplidos, 3 pasos y 2 advertencias |
| Simulación, irregular | `ingreso_base: "1000000.00"`, `condicion_aportante: irregular_con_derecho`, sin `remuneraciones` | Haber $ 500.000,00, porcentaje 50 y sin `meses_computados` |
| Incapacidad insuficiente | `porcentaje_incapacidad: "65.5"` | Requisito "Incapacidad" incumplido, detalle "65,5 % de incapacidad; se exige 66 % o más." y la advertencia de requisitos |
| Edad jubilatoria alcanzada | Mujer nacida el 30/09/1966, invalidez el 30/09/2026 | Requisito "Edad" incumplido: "60 años a la invalidez; ya alcanzó los 60 de la jubilación ordinaria (mujer)." |
| Sin datos en la ventana | Una sola remuneración de 2015 | 422 con el mensaje de la ventana |
| Invalidez futura | `fecha_invalidez: "2027-06-30"` | 404 `SIN_DATOS` |

Con Prism solo se puede probar el dorado. Los demás necesitan el backend real (`IUSIA_API_URL=http://localhost:8000`).

## Pensión por fallecimiento

### Qué calcula

Ley 24.241, arts. 53 y 98. Primero el **haber base** y después la **parte de cada beneficiario** sobre ese haber.

| Situación del causante | Haber base |
| --- | --- |
| `jubilado` | El haber que cobraba al fallecer (dato de entrada) |
| `en_actividad` | El retiro por invalidez que le habría correspondido: 70 % o 50 % del IB, con la fecha de fallecimiento como fecha de invalidez. Es el mismo cálculo que `/v1/retiro-invalidez` |

| Beneficiario | Parte legal | Tiene derecho si |
| --- | --- | --- |
| Cónyuge | 70 % sin hijos con derecho; 50 % con hijos | Siempre |
| Conviviente | Igual que el cónyuge | 5 años de convivencia, o 2 con hijos en común |
| Hijo, con cónyuge o conviviente con derecho | 20 % cada uno | Menor de 18 al fallecimiento, incapacitado (sin límite de edad) o nacido después del fallecimiento |
| Hijo, sin cónyuge ni conviviente con derecho | 20 % + 50 % / n cada uno (n = hijos con derecho) | Igual |

Si la suma de las partes supera el 100 %, todas se reducen a prorrata: cada una × 100 / suma.

### Solicitud (`PensionSolicitud`)

| Campo | Tipo | Obligatorio | Qué pedir en la pantalla |
| --- | --- | --- | --- |
| `periodo_alta` | `AAAA-MM` | Sí | Mes de alta de la pensión. Fija el haber mínimo y el máximo que informa la respuesta. |
| `fecha_fallecimiento` | `AAAA-MM-DD` | Sí | Fija la edad de cada hijo y, en actividad, la ventana del IB. |
| `causante` | objeto | Sí | Ver la tabla siguiente. |
| `beneficiarios` | lista de 1 a 20 | Sí | Una fila por persona. A lo sumo un cónyuge **o** un conviviente. |

`causante`, según la situación. Un campo que no corresponde a la situación responde 422, así que el formulario tiene que mostrar solo los de la situación elegida y no enviar los otros:

| Campo | `jubilado` | `en_actividad` |
| --- | --- | --- |
| `situacion` | `"jubilado"` | `"en_actividad"` |
| `haber` | Obligatorio | No enviar |
| `condicion_aportante` | No enviar | Obligatorio (`regular` o `irregular_con_derecho`) |
| `remuneraciones` | No enviar | Una de las dos: historia laboral de los 60 meses previos, cargada como en el retiro |
| `ingreso_base` | No enviar | Una de las dos: modo simulación |
| `criterio_actualizacion` | Se ignora | Opcional (`oficial` por defecto) |

Cada `beneficiario`:

| Campo | Para | Notas |
| --- | --- | --- |
| `tipo` | Todos | `conyuge`, `conviviente` o `hijo` |
| `etiqueta` | Todos (opcional) | Hasta 60 caracteres. Vuelve igual en la respuesta: sirve para rotular las filas ("Hijo 1"). |
| `fecha_nacimiento` | Hijos (obligatoria) | Si falta, 422. |
| `incapacitado` | Hijos | `false` por defecto. |
| `anios_convivencia` | Conviviente (obligatorio) | Entero, años inmediatamente anteriores al fallecimiento. |
| `hijos_en_comun` | Conviviente | `false` por defecto. Baja el plazo de 5 a 2 años. |

Ejemplos completos: `contracts/ejemplos/pension.solicitud.json` (jubilado, cónyuge y cuatro hijos) y `contracts/ejemplos/pension-en-actividad.solicitud.json` (en actividad, con IB informado y conviviente).

### Respuesta (`PensionResultado`)

| Campo | Cómo mostrarlo |
| --- | --- |
| `haber_base` | Encabezado: "Haber base del causante". |
| `ingreso_base`, `meses_computados` | Solo si el causante estaba en actividad. `meses_computados` además falta en modo simulación. Los dos son opcionales en el tipo. |
| `beneficiarios` | La tabla principal, **en el mismo orden de la solicitud**. Usar `indice` para emparejar cada fila con la del formulario. |
| `porcentaje_legal_total` | Suma de las partes legales, antes de la prorrata (por ejemplo, "110"). |
| `prorrata_aplicada` | Si es `true`, explicar que las partes se redujeron porque la suma pasaba del 100 %. |
| `total_pensiones` | Suma de las partes. Con prorrata puede quedar unos centavos debajo del haber base, y llega una advertencia que lo explica. **No recalcular ni "corregir" la diferencia.** |
| `haber_minimo`, `haber_maximo` | Del período de alta, como referencia. |
| `trazabilidad` | Haber base (precedido del IB si estaba en actividad), porcentajes legales, prorrata si la hubo, y total. |
| `advertencias` | Mostrar siempre. |

Cada fila de `beneficiarios`:

| Campo | Cómo mostrarlo |
| --- | --- |
| `tipo`, `etiqueta` | Rótulo de la fila. Si no hay etiqueta, usar el tipo ("Cónyuge", "Hijo"). |
| `tiene_derecho` | Marcar las filas sin derecho. Igual aparecen, con parte 0. |
| `detalle` | El motivo, tal cual: "14 años al fallecimiento; el derecho llega hasta los 18." |
| `porcentaje_legal` | La parte que da la ley. |
| `porcentaje_aplicado` | La parte después de la prorrata. Puede traer hasta 4 decimales ("45.4545"): formatearla con coma, sin redondear de nuevo. |
| `haber` | El monto de esa persona. |
| `formula` | Texto listo para mostrar: "50 % × 100 / 110 × $ 1.500.000,00". Sin derecho dice "Sin derecho". |

### Puntos que la pantalla tiene que respetar

1. **Ningún beneficiario con derecho no es un error.** La respuesta es 200 con todas las partes en cero y la advertencia "Ningún beneficiario tiene derecho a pensión."
2. **Los topes no se aplican**, igual que en el retiro: siempre llega la advertencia (issue `criterio` #83).
3. **Datos declarados.** Siempre llega la advertencia de que la incapacidad y la convivencia no se verifican. En actividad, también la de la condición de aportante, y en modo simulación la de simulación.
4. **El orden importa.** La respuesta respeta el orden de la solicitud y cada fila trae `indice`. Si la pantalla permite reordenar o borrar filas, tiene que volver a pedir el cálculo.
5. **No calcular partes en el cliente**, ni siquiera para una vista previa: el reparto depende de quién tiene derecho, y eso lo decide la API.

### Errores

| Situación | Respuesta |
| --- | --- |
| Falta un campo obligatorio, sobra uno, `beneficiarios` vacío o con más de 20 | 422 con `detalles` |
| `jubilado` sin `haber`, o con `condicion_aportante`, `remuneraciones` o `ingreso_base` | 422, mensaje "Falta el haber del causante jubilado." o "Con un causante jubilado no corresponde informar…" |
| `en_actividad` con `haber`, sin `condicion_aportante`, o sin `remuneraciones` ni `ingreso_base` | 422, mensaje "Con un causante en actividad no corresponde informar el haber." o "Falta…" |
| `haber` cero o negativo | 422 |
| Un cónyuge y un conviviente a la vez, o dos cónyuges | 422, mensaje "Hay más de un cónyuge o conviviente…" |
| Hijo sin `fecha_nacimiento`, o conviviente sin `anios_convivencia` | 422, el mensaje dice qué beneficiario es y `detalles`, el dato que falta |
| En actividad con remuneraciones, sin ninguna en los 60 meses | 422 con la ventana esperada |
| En actividad con fallecimiento fuera del índice cargado | 404 `SIN_DATOS` |

### Casos para los tests de F8

| Caso | Solicitud | Qué verificar |
| --- | --- | --- |
| Dorado con prorrata | `pension.solicitud.json` | Suma legal 110, prorrata, cónyuge $ 681.818,18, tres hijos de $ 272.727,27, Hijo 4 sin derecho y total $ 1.499.999,99 con la advertencia de redondeo |
| Dorado en actividad | `pension-en-actividad.solicitud.json` | Haber base $ 1.598.774,02 (el mismo haber del retiro), IB visible, conviviente con 70 % y $ 1.119.141,81, sin `meses_computados` |
| Cónyuge sola | Jubilado con haber de $ 1.000.000 y solo cónyuge | 70 % y $ 700.000,00 |
| Hijos sin cónyuge | Dos hijos menores | 45 % cada uno, fórmula "45 % (20 % + 50 % repartido entre 2 hijos) × $ 1.000.000,00" |
| Conviviente sin plazo | `anios_convivencia: 4`, sin hijos en común | Fila sin derecho; detalle "4 años de convivencia; se exigen 5 (o 2 con hijos en común)." |
| Nadie con derecho | Un hijo de 26 años sin incapacidad | Total $ 0,00 y la advertencia correspondiente |
| Dos parejas | Cónyuge y conviviente | 422 |

Prism devuelve siempre el primer ejemplo de respuesta (el jubilado con prorrata), sea cual sea la solicitud. El otro se pide con el encabezado `Prefer: example=en_actividad`. Los demás casos necesitan el backend real.
