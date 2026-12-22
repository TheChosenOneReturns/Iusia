# Guía para el frontend: regímenes especiales (82 % u 85 %)

Qué hay que saber para construir F9 (#73) contra el backend real. La fuente de verdad sigue siendo `contracts/openapi.yaml`: esta guía explica cómo usarlo, qué significa cada campo y qué casos probar.

Regla de siempre: **el frontend no calcula montos.** Muestra lo que devuelve la API, con su trazabilidad. Los montos llegan como texto decimal (`"1312000.00"`) y se formatean sin pasar por `number`, con `src/lib/format.ts`.

| Qué | Endpoint | Tarea de backend | Tarea de frontend | Estado |
| --- | --- | --- | --- | --- |
| Regímenes especiales | `POST /v1/haber-inicial` (el mismo del régimen general) | T-20 (contrato, #71, PR #87 y #90) y T-21 (#72) | F9 (#73) | Backend listo con T-21 |

No hay endpoint nuevo: la solicitud del haber inicial suma `regimen` y `regimen_especial`, y la respuesta suma el bloque `regimen_especial`. Sin esos campos, todo sigue igual que hoy.

## Qué calcula

ANSES calcula primero el haber del **régimen general** (PBU + PC + PAP, con la misma historia laboral o el mismo promedio que hoy) y paga un **suplemento** hasta el porcentaje de la ley especial:

```text
H = H_gen + S        S = máx(0; p × base − H_gen)
```

Después se aplican el haber mínimo y el máximo del alta sobre H, igual que en el régimen general.

| `regimen` | p | Base (`regimen_especial`) | Norma |
| --- | --- | --- | --- |
| `docente` | 82 % | `remuneracion_cargo`: suma de cargos y horas al cese | Ley 24.016 · Decreto 137/05 · Res. SSS 33/2005 |
| `docente_universitario` | 82 % | `remuneracion_cargo`: cargo o suma de cargos ejercidos al cese durante 60 meses | Ley 26.508 art. 1 |
| `investigador` | 85 % | `remuneracion_cargo`: remuneración del cargo al cese | Ley 22.929 |
| `magistrado` | 82 % | `promedio_remuneraciones`: promedio de las últimas 120 remuneraciones, ya actualizado | Ley 24.018 · Ley 27.546 |
| `servicio_exterior` | 82 % | `promedio_remuneraciones`: ídem | Ley 22.731 · Ley 27.546 art. 8 |

## Solicitud (`HaberInicialSolicitud` + `RegimenEspecialSolicitud`)

El resto de la solicitud es la del haber inicial de siempre: fechas, afiliado, `servicios`, y `remuneraciones` o `promedio_actualizado`. Con un régimen especial, `prestacion` tiene que ser `jubilacion_ordinaria`.

| Campo | Tipo | Cuándo va | Qué pedir en la pantalla |
| --- | --- | --- | --- |
| `regimen` | enum | Siempre que no sea el general (por defecto `general`) | Selector de régimen |
| `regimen_especial.remuneracion_cargo` | Monto | Docente, universitario e investigador (obligatorio) | Remuneración del cargo al cese, sin SAC |
| `regimen_especial.promedio_remuneraciones` | Monto | Magistrado y servicio exterior (obligatorio) | Promedio de las últimas 120 remuneraciones, ya actualizado |
| `regimen_especial.anios_servicios_regimen` | entero ≥ 0 | Obligatorio en los dos docentes; opcional en los demás | Años de servicios en el régimen |
| `regimen_especial.anios_frente_a_alumnos` | entero ≥ 0 | Obligatorio en los dos docentes | Años frente a alumnos; **no pueden superar** a los del régimen |
| `regimen_especial.anios_escuelas_desfavorables` | entero ≥ 0 | Opcional, solo en `docente` (T-130) | Años efectivos en escuelas muy desfavorables o de educación especial: la API cuenta 4 por cada 3. **No pueden superar** a los del régimen |
| `regimen_especial.ultimo_cese_en_regimen` | booleano | Obligatorio en el universitario | ¿El último cese fue en la universidad? |

Conviene que el formulario muestre solo los campos del régimen elegido: un campo que no corresponde responde 422 (por ejemplo, `remuneracion_cargo` con `magistrado`).

## Respuesta (`HaberInicialResultado`)

Con un régimen especial cambian estos campos:

| Campo | Qué es | Cómo mostrarlo |
| --- | --- | --- |
| `haber_inicial` | Haber final, ya con topes | El importe principal, como siempre |
| `haber_sin_topes` | H_gen + S | Antes de los topes |
| `tope_aplicado` | `ninguno`, `minimo` o `maximo` | Igual que en el general: también puede topear con régimen especial |
| `regimen_especial.regimen` | El régimen calculado | Título del bloque |
| `regimen_especial.porcentaje` | `"82"` o `"85"` | "82 %" |
| `regimen_especial.base` | La base informada | Remuneración del cargo o promedio, según el régimen |
| `regimen_especial.haber_regimen` | p × base, redondeado | "Haber del régimen" |
| `regimen_especial.haber_general` | PBU + PC + PAP | Igual a la suma de `componentes` |
| `regimen_especial.suplemento` | máx(0; haber del régimen − haber general) | Puede ser `"0.00"` |
| `requisitos` | Solo los del régimen | Ver la tabla de abajo |

Requisitos que devuelve cada régimen, en este orden:

| `regimen` | `requisito` |
| --- | --- |
| `docente` | "Edad" (60 varón, 57 mujer, sin compensar con servicios) y "Servicios docentes" (30 años, o 25 con al menos 10 frente a alumnos) |
| `docente`, prorrateado con servicios comunes (T-130) | "Edad" (la que exige el prorrateo), "Servicios docentes" (al menos 10 años) y "Prorrateo con servicios comunes" (30 años equivalentes) |
| `docente_universitario` | "Edad" (65 varón, 60 mujer), "Servicios docentes universitarios" (25), "Servicios frente a alumnos" (10) y "Último cese en la universidad" |
| `magistrado` | "Edad" (65, **solo varones**) y "Servicios con aportes" (30, de `servicios`) |
| `investigador`, `servicio_exterior` | Ninguno: la lista llega vacía y una advertencia explica por qué |

La trazabilidad cambia al final. Después de PBU, PC y PAP vienen estos pasos:

1. "Haber del régimen general" (PBU + PC + PAP).
2. "Remuneración del cargo al cese" o "Promedio de las últimas 120 remuneraciones".
3. "Haber del régimen especial" (por ejemplo, "82 % × $ 1.600.000,00").
4. "Suplemento del régimen especial" (por ejemplo, "máx(0; $ 1.312.000,00 − $ 807.682,22)").
5. "Haber sin topes" (haber del régimen general + suplemento).
6. "Haber inicial".

Advertencias que pueden llegar, además de las de siempre (por ejemplo, el modo simulación):

- Que la base fue informada por el usuario: remuneración del cargo, o promedio ya actualizado.
- Que no se aplicó la escala de deducción del art. 9, ap. 2, de la Ley 24.463. Llega siempre, porque el criterio está pendiente (#88).
- Requisitos que no se evalúan, por el mismo issue:
  - todos los del investigador y del servicio exterior;
  - la edad de las magistradas;
  - la antigüedad en el Poder Judicial o el Ministerio Público.
- La de siempre cuando algún requisito no se cumple ("No se cumplen todos los requisitos…").

## Puntos que la pantalla tiene que respetar

- **No recalcular nada.** Haber general, suplemento, haber del régimen y topes vienen de la API.
- **Suplemento cero no es un error.** Si el haber general ya supera el del régimen, `suplemento` es `"0.00"` y el haber es el general. Conviene decirlo en palabras: "el haber general ya alcanza el 82 %".
- **Requisitos incumplidos no son error.** La respuesta es 200 con `cumple: false` y la advertencia. Mostrar el haber como referencia, igual que en el régimen general.
- **Lista de requisitos vacía.** En investigador y servicio exterior, mostrar la advertencia en lugar de una tabla vacía.
- **Un régimen por solicitud.** Con servicios en dos regímenes especiales, el afiliado queda en el más beneficioso (Ley 26.508 art. 1 inc. i). Para comparar, llamar una vez por régimen.
- **Los requisitos del art. 19 no aparecen** con un régimen especial. No hay que agregarlos.

## Errores

| Código | Cuándo | Ejemplo de mensaje |
| --- | --- | --- |
| 422 `SOLICITUD_INVALIDA` | `regimen` especial sin `regimen_especial`, o `regimen_especial` con `general` | "Faltan los datos del régimen docente." |
| 422 | Régimen especial con `prestacion: edad_avanzada` | "Un régimen especial va con la jubilación ordinaria." |
| 422 | Campo de base que no corresponde al régimen | "El régimen docente se calcula con la remuneración del cargo o con los cargos y sus períodos, no con el promedio de remuneraciones." |
| 422 | Docentes sin años del régimen o sin años frente a alumnos | "Los regímenes docentes exigen los años de servicios en el régimen y los años frente a alumnos." |
| 422 | Más años frente a alumnos que en el régimen | "Los años frente a alumnos no pueden superar los años de servicios en el régimen." |
| 422 | Más años en escuelas muy desfavorables que en el régimen | "Los años en escuelas muy desfavorables o de educación especial no pueden superar los años de servicios en el régimen." |
| 422 | Universitario sin `ultimo_cese_en_regimen` | "El régimen docente universitario exige indicar si el último cese fue en el régimen." |
| 404 `SIN_DATOS` | Faltan tablas para el haber general, por ejemplo un cese fuera de la cobertura del modo mensual | El mismo de siempre |

## Casos para los tests de F9

Todos parten del ejemplo dorado `haber-inicial-docente.solicitud.json`. Es una docente mujer de 58 años, con 31 años computados y un promedio de $ 1.300.000, así que el haber general es **$ 807.682,22**. Cada fila cambia solo lo que dice.

| Caso | Cambio | Resultado esperado |
| --- | --- | --- |
| Dorado | Ninguno | Haber $ 1.312.000,00; suplemento $ 504.317,78; los dos requisitos se cumplen |
| Investigador | `regimen: investigador`, `remuneracion_cargo` 1600000.00 | Porcentaje "85"; haber $ 1.360.000,00; suplemento $ 552.317,78; `requisitos` vacío |
| Magistrada | `regimen: magistrado`, `promedio_remuneraciones` 1600000.00 | Haber $ 1.312.000,00; solo "Servicios con aportes"; avisos de edad y antigüedad |
| Suplemento cero | `remuneracion_cargo` 900000.00 | Haber del régimen $ 738.000,00; suplemento $ 0,00; haber $ 807.682,22 |
| Tope máximo | `remuneracion_cargo` 4000000.00 | Sin topes $ 3.280.000,00; `tope_aplicado: maximo`; haber $ 2.988.765,82 |
| Tope mínimo | `promedio_actualizado` 10000.00 y `remuneracion_cargo` 300000.00 | Sin topes $ 246.000,00; `tope_aplicado: minimo`; haber $ 444.158,46 |
| Requisito incumplido | `anios_servicios_regimen` 25 y `anios_frente_a_alumnos` 9 | "Servicios docentes" con `cumple: false` y la advertencia de requisitos |
| 422 | `anios_frente_a_alumnos` 28 con 27 en el régimen | `SOLICITUD_INVALIDA` |

Con Prism, el ejemplo del régimen docente se pide con el header `Prefer: example=regimen_docente`; el del prorrateo, con `docente_con_prorrateo`, y el de la bonificación, con `docente_con_bonificacion`. Los demás casos necesitan el backend real (`IUSIA_API_URL=http://localhost:8000`).

## Pendiente (issue #88)

El issue `criterio` #88 espera la decisión del humano sobre la escala de deducción, los topes por régimen, los requisitos que faltan y el índice de las 120 remuneraciones. Las respuestas cambian el contrato solo de forma aditiva, por ejemplo con un campo `deduccion` en `regimen_especial`. Lo que la pantalla construya ahora sigue sirviendo.
