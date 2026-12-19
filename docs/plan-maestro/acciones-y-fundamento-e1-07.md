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
