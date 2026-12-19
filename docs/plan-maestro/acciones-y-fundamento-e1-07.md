# E1-07 · Acciones, errores y fundamento

19 de diciembre de 2026 · [Plan de consolidación](01-consolidacion.md) · [Relevo anterior](relevos/2026-12-19-0725-E1-06.md)

**Criterio de aceptación.** Cada acción visible funciona o explica qué falta. Un error lleva al campo y conserva la carga. En los importes clave se ve «Ver fundamento», con fórmula, fuente, período y estado cuando corresponda.

Atiende las observaciones B12 (ayuda de campo) y B36 (referencia normativa) de la [matriz](matriz-2026-12-18.csv).

## Qué se encontró

| Nº | Hallazgo | Dónde |
| --- | --- | --- |
| 1 | Cuando el motor rechaza un dato, la pantalla muestra la ruta interna («`remuneraciones.3.monto · …`») y no lleva al campo. Los rechazos de formato llegan en inglés. | Movilidad, Liquidación, Retiro, Pensión, Calculadoras y Comparativo. En la carga, solo la fecha de cese tiene salida. |
| 2 | Si falla la conexión, el planificador de moratoria no dice nada. | Moratoria |
| 3 | «Abrir solicitud guardada» reemplaza el resultado del caso abierto: al guardar, queda escrito en el expediente de otra persona. | Inicio |
| 4 | Los pasos siguientes de la carga aparecen desactivados, sin decir qué falta. | Carga del caso |
| 5 | Acciones desactivadas sin motivo a la vista, o con el motivo solo al pasar el mouse. | Comparativo, Índices, Excel de remuneraciones, Calculadoras, pegar filas |
| 6 | Junto al importe no hay cómo ver de dónde sale: la fórmula, la norma y los criterios están al final de la página, plegados. | Todos los resultados |
| 7 | Los campos que más cambian el resultado no explican su efecto ni dan un ejemplo. | Carga, Movilidad, Liquidación, Retiro, Pensión y Comparativo |
| 8 | Cinco pruebas de navegador esperan textos y tablas anteriores al #411, así que no protegen nada. | `frontend/tests/e2e` |

## Qué hace ahora

**Un error lleva al campo.** `DatosRechazados` muestra cada dato que el motor señaló con su nombre («Remuneraciones › 4.º › Monto»), el motivo en español y un botón que vuelve al paso y deja el foco en el campo. Está en la carga, Movilidad, Liquidación, Retiro, Pensión, Calculadoras, Comparativo, Moratoria y Derecho. Cuando el motor manda solo un mensaje que empieza nombrando un dato, también lleva a él.

**Cada acción funciona o dice qué falta.** Tocar un paso más adelante de la carga avanza hasta donde se puede y marca lo que falta. Los motivos de lo que no está disponible quedan escritos al lado. «Quitar importe» aparece cuando hay más de uno. Si no hay conexión, todas las pantallas lo dicen y aclaran que la carga sigue ahí.

**«Abrir solicitud guardada» empieza un caso nuevo.** Guarda antes el que estaba abierto, con las reglas de [E1-06](guardado-y-versiones-e1-06.md).

**«Ver fundamento».** Está junto al importe final del haber, el retiro, la pensión, la movilidad (en cada escenario), la liquidación, el escenario que más paga, los intereses y la actualización. Muestra la fórmula, la norma con el enlace a su fuente, el período, la versión de los datos y el estado de los criterios: sin validar, validados, ninguno aplicado o no informados por la respuesta. Desde ahí se va a todos los pasos.

**Ayuda de campo.** Trece datos explican qué cambian y, donde ayuda, dan un ejemplo con importes del contrato. Se abre con un toque o con el teclado.

## Decisiones y alternativas descartadas

- **El fundamento sale por el valor, no por el nombre del paso.** Se toma el último paso de la trazabilidad con el mismo importe. Los 45 ejemplos del contrato con importe final lo tienen. Si una respuesta no lo trae, la pantalla lo dice: no arma una fórmula propia.
- **En Movilidad, la norma es la del último mes.** La respuesta trae una por mes. El diálogo lo aclara y lleva al detalle mensual.
- **Los textos de ayuda dicen lo que hace el motor**, comprobado contra el código, y no agregan interpretación jurídica. Un previsionalista puede ajustarlos en `features/caso/ayudas.ts`.
- **Los mensajes en inglés se traducen en la pantalla.** Lo correcto es que el motor los mande en español y con `campo` en cada rechazo. Hoy solo lo hace con la fecha de cese: queda como pedido para el motor.

## Cómo reproducirlo

1. Los formularios validan antes de enviar, así que un rechazo del motor es raro. `case.spec.ts` lo simula: responde un 422 sobre un importe, y el botón vuelve a ese campo con la carga intacta.
2. En la carga vacía, tocar «Revisión». Marca los campos que faltan.
3. Con un caso abierto, ir a Inicio y abrir una solicitud guardada. El caso abierto no cambia.
4. En cualquier resultado, tocar «Ver fundamento» y después «Ver los … pasos».

Las pruebas están en `frontend/tests/unit/accionesYFundamento.test.tsx` y `frontend/tests/e2e/case.spec.ts`.
