# Guía para el frontend: regímenes diferenciales

Qué necesita saber F10 (#76, #95 y #98) para trabajar contra el backend real desde T-23 (#75). La fuente de verdad sigue siendo `contracts/openapi.yaml` (contrato de T-22, #93).

Regla de siempre: **el frontend no calcula.** Los años equivalentes, la edad exigida y los requisitos vienen de la API.

| Qué | Endpoint | Tarea de backend | Tarea de frontend | Estado |
| --- | --- | --- | --- | --- |
| Regímenes diferenciales | `POST /v1/haber-inicial` | T-22 (contrato, #93) y T-23 (#75) | F10 (#76), límites en #97 | Backend listo con T-23 |

Hasta T-23, el backend respondía 404 `SIN_DATOS` a los servicios marcados. Ahora responde 200 con el bloque `regimen_diferencial`.

## Qué cambia y qué no

- **El haber no cambia.** Es el general (PBU + PC + PAP con los años reales). Marcar un servicio como diferencial cambia solo los requisitos.
- **Requisitos.** Con servicios diferenciales, `requisitos` reemplaza a los del art. 19:

| `metodo` | Regímenes | `requisito`, en este orden |
| --- | --- | --- |
| `prorrateo` | `rural`, `tareas_penosas`, `discapacidad`, `ceguera` | "Edad" (edad prorrateada) y "Servicios con aportes" (años equivalentes ≥ 30) |
| `requisitos_propios` | `construccion` | "Edad" (55), "Servicios con aportes" (300 meses) y "Servicios en la construcción" (144 de los últimos 180 meses) |

- **Meses.**
  - Cada día con aportes cuenta una sola vez.
  - Un período común superpuesto a uno diferencial cuenta en el régimen.
  - Dos comunes superpuestos cuentan una vez. Desde #99 esto vale también en el régimen general.

## Mostrar tal como llega

| Campo | Qué es | Nota |
| --- | --- | --- |
| `anios_equivalentes` | Años comunes + años en el régimen × 30 / N_dif | Solo con prorrateo. Redondeado hacia abajo: nunca muestra 30,00 si el requisito no se cumple |
| `edad_exigida` | E_gen − (E_gen − E_dif) × mín(1; años en el régimen / N_dif); en construcción, 55 | Redondeada hacia arriba: nunca muestra menos de lo que se exige |
| `meses_comunes`, `meses_en_regimen` | Meses con aportes de cada clase, sin los simultáneos | |
| `edad_general`, `anios_generales`, `edad_regimen`, `anios_regimen` | Los límites usados | En construcción, los 25 de `anios_regimen` son los 300 meses |

En la trazabilidad, después de "Años computados" vienen:

- **Prorrateo:** "Años equivalentes (prorrateo)" y "Edad exigida (prorrateo)". En rural citan la Ley 26.727 con su texto oficial. En los regímenes declarados, `fuente` es "Dato de entrada".
- **Construcción:** "Servicios en la construcción", con unidad `texto`; por ejemplo, "150 de 180 meses".

Advertencias que pueden llegar:

- **Siempre:** "Régimen diferencial: el régimen de cada servicio fue declarado por el usuario…".
- **Cuando la edad se prorratea de verdad** (hay años en el régimen, pero menos que N_dif): la fórmula de la edad prorrateada está pendiente de revisión (#94).
- **Tareas penosas, discapacidad y ceguera:** la edad y los años fueron declarados por el usuario.
- **Con servicios comunes y diferenciales simultáneos:** esos períodos se contaron en el régimen.
- **Construcción:** los últimos 180 meses se cuentan sobre los servicios con aportes, no sobre meses calendario.
- **Si algún requisito no se cumple:**
  - no se aplican la compensación por exceso de edad ni el cómputo por hijos (#94);
  - se suma la advertencia de siempre ("No se cumplen todos los requisitos…").

## Errores

422 `SOLICITUD_INVALIDA`, lo mismo que ya valida el formulario de F10:

- dos regímenes diferenciales en la misma solicitud;
- un régimen diferencial con `edad_avanzada` o con un régimen especial;
- `requisitos_diferenciales` con construcción o rural, o sin servicios diferenciales;
- falta de `requisitos_diferenciales` en tareas penosas, discapacidad o ceguera ("El régimen de ceguera exige elegir la actividad o declarar la edad y los años que pide.");
- una edad declarada mayor que la general (60 o 65), o años fuera de 1 a 30.

## Casos para los tests

Todos con un promedio informado de $ 1.000.000 y cese el 31/10/2026. Valores verificados contra la API.

| Caso | Servicios | Resultado |
| --- | --- | --- |
| Dorado (`haber-inicial-rural`) | Varón de 60 años y 6 meses; 12 años comunes y 15 rurales | 30,00 años equivalentes; edad exigida 60,20; cumple los dos; haber $ 608.182,22 |
| Solo rural | 25 años rurales | 30,00 años equivalentes; edad exigida 57,00; haber $ 578.182,22 |
| Insuficiente | 10 años comunes y 10 rurales | 22,00 años equivalentes; edad exigida 61,80; no cumple ninguno; haber $ 503.182,22 |
| Mujer | Los mismos servicios que el dorado | Edad exigida 58,20 (60 − 3 × 15 / 25) |
| Simultáneo | Común 1999-2013 superpuesto al rural 2011-2026 | Igual que el dorado: 144 meses comunes y 180 en el régimen, más el aviso de períodos simultáneos |
| Construcción | Varón de 56 años, 300 meses en la industria | `requisitos_propios`; edad exigida 55,00; cumple los tres; sin `anios_equivalentes` |
| Construcción sin el 80 % | Mujer de 56 años: 180 meses comunes y después 120 en la construcción | "Servicios en la construcción" no cumple: 120 de los últimos 180 meses, se exigen 144 |
| Tareas penosas | Como el dorado, con requisitos de 55 años y 25 años de servicios | Edad exigida 59,00 (65 − 10 × 15 / 25) |
| 422 | Ceguera sin `requisitos_diferenciales` | `SOLICITUD_INVALIDA` |

Con Prism, el ejemplo rural se pide con `Prefer: example=regimen_diferencial_rural`. Los demás casos necesitan el backend real (`IUSIA_API_URL=http://localhost:8000`).

## Pendiente (#94)

El issue `criterio` #94 espera la decisión del humano sobre:

- la fórmula de la edad prorrateada;
- cómo contar los últimos 180 meses de construcción;
- las compensaciones del art. 19;
- las tablas por actividad;
- la combinación de dos regímenes;
- la atribución de los períodos simultáneos.

Las respuestas cambian el contrato solo de forma aditiva.
