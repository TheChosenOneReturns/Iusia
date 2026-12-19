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

No hubo desborde horizontal en ninguna pantalla ni tamaño, ni controles fuera de la vista, ni foco sin marca, ni cifras cortadas.
