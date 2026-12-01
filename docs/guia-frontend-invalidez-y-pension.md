# Guía para el frontend: retiro por invalidez y pensión por fallecimiento

Qué hay que saber para construir F7 (#67) y F8 (#70) contra el backend real. La fuente de verdad sigue siendo `contracts/openapi.yaml`: esta guía explica cómo usarlo, qué significa cada campo y qué casos probar.

Regla de siempre: **el frontend no calcula montos.** Muestra lo que devuelve la API, con su trazabilidad. Los montos llegan como texto decimal (`"1598774.02"`) y se formatean sin pasar por `number`, con `src/lib/format.ts`.

| Prestación | Endpoint | Tarea de backend | Tarea de frontend | Estado |
| --- | --- | --- | --- | --- |
| Retiro por invalidez | `POST /v1/retiro-invalidez` | T-16 (contrato, #65) y T-17 (#66) | F7 (#67) | Backend listo |
| Pensión por fallecimiento | `POST /v1/pension` | T-18 (#68) y T-19 (#69) | F8 (#70) | Ver la sección de pensión |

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
| `remuneraciones` | lista de `{ periodo, monto, tipo }` | Una de las dos | Modo con historia laboral. El mismo formato y el mismo CSV que en el haber inicial. |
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
| Falta un campo obligatorio, sobra uno o un valor no cumple el formato | 422 `SOLICITUD_INVALIDA` con `detalles: [{ campo, mensaje }]` | Marcar los campos y conservar el formulario |
| No llegan ni `remuneraciones` ni `ingreso_base` | 422, mensaje "Falta ingreso_base o remuneraciones." | Pedir una de las dos |
| `porcentaje_incapacidad` fuera de 0 a 100 | 422 | Validar también en el formulario |
| Ninguna remuneración cae en los 60 meses | 422, mensaje "No hay remuneraciones entre 2021-10 y 2026-09." (con la ventana del caso) | Mostrar la ventana esperada |
| Invalidez posterior al índice cargado (hoy, después del 29/11/2026), o anterior al 28/02/2009 con criterio `oficial` | 404 `SIN_DATOS` | Sugerir el modo simulación, como en el haber inicial |
| `periodo_alta` sin montos cargados | 404 `SIN_DATOS` | Igual que en el haber inicial |

Los 422 por formato traen `detalles`. Los 422 de coherencia (las tres filas siguientes de la tabla) traen solo `mensaje`.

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

Se completa con T-18 (contrato, #68) y T-19 (backend, #69).
