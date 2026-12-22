# E1-08 · Móvil, teclado, impresión y exportación

19 de diciembre de 2026 · [Plan de consolidación](01-consolidacion.md) · [Relevo anterior](relevos/2026-12-19-0755-E1-07.md)

**Criterio de aceptación.** Sin pérdida de acciones a 360 px, escritorio y zoom al 200 %. Estados reconocibles sin color, foco visible y cifras legibles. En A4 se conservan unidades, período, advertencias y origen sin cortes de columnas.

Atiende la observación B35 (color y agrupación) de la [matriz](matriz-2026-12-18.csv).

## Cómo se midió

Un caso ficticio con todos los resultados del contrato, guardado en FastAPI local y abierto en Chrome. Quince pantallas en 1280 × 900, en 360 × 740 táctil y en 640 × 450 (el equivalente a 1280 px con zoom al 200 %). En cada una se recorrieron los controles con Tab y se buscaron desbordes, acciones que desaparecen, controles chicos y foco tapado. Nueve salidas en A4 se revisaron hoja por hoja.

## Qué se encontró

| Nº | Hallazgo | Dónde |
| --- | --- | --- |
| 1 | Con «Gráficos de fondo» activado, el importe principal sale negro sobre violeta oscuro: no se lee. | Todos los veredictos, impresos |
| 2 | El desglose de componentes y topes se imprime plegado: faltan PBU, PC y PAP en la tabla. | Haber inicial, impreso |
| 3 | Las hojas no dicen de qué caso son, salvo en el expediente. Sueltas, no se pueden atribuir. | Movilidad, Liquidación, Retiro, Pensión y Comparativo, impresos |
| 4 | Se imprimen formularios, botones y selectores de gráficos. | Comparativo, Derecho, Liquidación y «¿Conviene cesar otro mes?» |
| 5 | «No se comparan» tapa la última fila de escenarios. | Comparativo, impreso |
| 6 | La fuente dice «Boletín Oficial» con un enlace: en papel, la dirección se pierde. | Trazabilidad, impresa |
| 7 | Verde y azul se confunden en una fotocopia. | Gráficos de Liquidación y Comparativo |
| 8 | Las barras fijas tapan el control que recibe el foco. | Carga en 360 px; Carga, Haber, Retiro, Pensión, Movilidad y Liquidación con zoom al 200 % |
| 9 | Controles de 19 a 21 px de alto. | «Volver», «Ver desglose…» y «Ver tabla mes a mes» |

| 10 | «Calcular haber inicial» queda escondido detrás del pie del caso, y la barra de acciones tapa media pantalla. | Carga, 360 px |
| 11 | El título se lee en una columna de dos letras. | Carga, zoom al 200 % |
| 12 | El grabado del encabezado pasa por detrás del texto secundario. | Todas, zoom al 200 % (B35) |
| 13 | La ficha plegada recibe el foco aunque no se vea. | Carga, 360 px y zoom al 200 % |

Los números 10 a 12 no los vio la medición automática: aparecieron al mirar las capturas. No hubo desborde horizontal en ninguna pantalla ni tamaño, ni foco sin marca, ni cifras cortadas.

## Qué hace ahora

**En papel.** El importe va en negro sobre blanco, con o sin gráficos de fondo. El desglose, los escenarios y los pasos salen abiertos. Formularios, botones y selectores no se imprimen. Cada hoja lleva arriba el caso, el resultado y la fecha de emisión, también la liquidación apaisada. Cada norma muestra la dirección de su fuente.

**Con teclado y zoom.** Al mover el foco, la página deja lugar para la barra de arriba y el pie del caso. En 360 px las acciones de la carga van al final del formulario. Con zoom al 200 %, el título ocupa su renglón y las acciones pasan debajo.

**Sin color.** En los gráficos, lo reajustado va en línea cortada y los intereses, con trama. En papel los intereses van huecos, con borde.

**En la planilla.** Cada resumen empieza con el caso, la fecha de emisión y la moneda. La versión de datos, el origen, las advertencias, las fuentes y los criterios ya estaban.

## Decisiones y alternativas descartadas

- **En papel, los intereses no llevan trama.** Se probó: en la vista de impresión del navegador se veía, pero en el PDF de Chrome dos visores distintos mostraron el tramo liso. Un hueco con borde no depende del degradado.
- **El encabezado va en el margen de la página (`@page`) y no en un elemento fijo.** El fijo del expediente podía quedar encima del contenido desde la segunda hoja. Chrome y Edge lo imprimen desde la versión 131. Un navegador que todavía no lo admita imprime la hoja sin ese renglón, con el resto igual: se probó solo en Chrome.
- **Las acciones de la carga dejan de ser fijas en el teléfono.** Con el pie del caso y la barra de navegación ya había dos barras fijas abajo.
- **«Cómoda» y «Compacta» siguen sin mostrarse en pantallas angostas.** Cambian el espacio entre filas y no los datos, y en el teléfono la tabla ya usa la separación para tocar con el dedo.
- **En Comparar escenarios se imprimen los pasos de todos los escenarios.** Son muchas hojas, pero la regla es que el papel se entienda sin la pantalla. Un resumen corto para el cliente está previsto en E3-07.

## Cómo reproducirlo

1. Calcular un haber y usar «Entregar» → «Imprimir / Guardar PDF», con «Gráficos de fondo» activado y desactivado.
2. Abrir la carga en 360 px y llegar con Tab hasta «Calcular haber inicial».
3. Poner el zoom del navegador en 200 % y recorrer la carga y los resultados.

Las pruebas están en `frontend/tests/e2e/impresion.spec.ts` y `frontend/tests/unit/encabezadoYPlanilla.test.tsx`.
