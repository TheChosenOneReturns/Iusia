# Etapa 2 · Centro de documentación

[Plan maestro](README.md) · Anterior → [Consolidación](01-consolidacion.md) · Siguiente → [Escenarios](03-escenarios.md)

**Hipótesis**. El mayor ahorro para el estudio puede estar en eliminar la segunda carga de los mismos datos. Empezar con un recibo y una revisión humana. Medir contra la carga manual del mismo caso antes de ampliar formatos.

## Primer recorrido

Desde **Inicio → Tengo un recibo** o desde un caso abierto, elegir PDF o imagen, revisar a la izquierda la página y a la derecha los campos. En móvil, alternar entre el campo y el recorte. Al seleccionar una cifra, resaltar su origen. Antes de incorporar, mostrar qué se agrega, qué entra en conflicto y qué quedará pendiente. Permitir corregir, omitir o cancelar sin modificar el caso.

| ID | Prioridad y tamaño | Trabajo y dependencias | Aceptación verificable |
| --- | --- | --- | --- |
| E2-01 | P1 · M | Interfaz · reutilizar Historia Laboral, PDF.js y OCR. Tras E1-03. | Archivo con texto, imagen girada, varias páginas, archivo dañado y cancelación. Hay progreso, reintento y carga manual. La revisión conserva mes, página y procedencia por campo. |
| E2-02 | P1 · M | Interfaz y profesional · recibo individual. Depende de E2-01. | Separar período, haber ordinario, descuentos, SAC, bonos y neto. El usuario puede cotejar el recorte, corregir un dígito y confirmar. Si falta un dato crítico, se pide completarlo o queda pendiente. |
| E2-03 | P1 · L | Interfaz, contrato si hace falta y motor/API · lote y grilla de cobros. Tras E2-02 y E1-06 para persistencia. | Reimportar el mismo archivo no duplica un mes. Dos recibos distintos del mismo mes abren resolución de conflicto. Se visualizan huecos y conceptos excluidos. Guardar, cerrar y reabrir conserva lo decidido. |
| E2-04 | P1 · L | Interfaz, contrato y motor/API · PRPA y detalle del beneficio. Tras E2-01 y definiciones profesionales. | Distinguir promedio informado, reconstruido y simulado. Conciliar por mes y concepto, mostrar origen y diferencia devuelta por la API. Al cambiar un período, la conciliación anterior queda identificada como desactualizada. |
| E2-05 | P1 · M | Interfaz y motor/API · Historia Laboral y certificados. Tras E2-01. | Al revisar servicios se ven períodos aceptados, faltantes, simultáneos y rentas pendientes. Un certificado contradictorio se contrasta con la fuente anterior antes de resolver. |
| E2-06 | P2 · L | Profesional, contrato, motor/API e interfaz · SICAM. Tras E2-05 y confirmación de demanda de autónomos. | Diferenciar situación de revista y pagos, categorías, vigencias, deuda y superposición. No inferir una renta sin fuente. Mostrar qué falta para usar el período. |
| E2-07 | P2 · L | Profesional e interfaz, luego contrato y motor/API si aplica · sentencia. Depende de E2-01 y del alcance revisado en E1-04. | Proponer tramos, tasas, fechas y topes con referencia al texto. Exigir confirmación individual. Un párrafo ambiguo queda sin aplicar y admite carga manual. |
| E2-08 | P1 · M | Interfaz y motor/API · traspaso a Movilidad, Liquidación y Comparativo. Tras E2-03 o E2-04 según el origen. | Hay un resumen de lo confirmado, pendiente y estimado. Cada destino acepta solo lo compatible con su contrato. Al volver, se ve qué se transfirió y desde qué versión. |

## Decisiones de datos y límites

- Conservar para cada campo el valor leído, el corregido, documento de origen, página, período, estado y versión. Distinguir **leído sin confirmar**, **documentado y confirmado**, **manual** y **estimado**. Confirmar un valor manual no lo convierte en documentado.
- El recibo bruto, el neto y el haber ordinario son campos separados. El motor define qué conceptos se incluyen y calcula diferencias e importes. En `contracts/openapi.yaml` revisar `HaberPercibido`, `ComparativoSolicitud` y Liquidación antes de enviar datos. Si un período falta, mostrar el hueco. No insertar ceros por conveniencia.
- Priorizar el procesamiento en el navegador ya existente. Decidir por separado si se guardan campos, recortes u originales, por cuánto tiempo y quién puede verlos. Sin una decisión de almacenamiento, mantener el original transitorio y explicar qué se podrá reabrir. No pedir credenciales de Mi ANSES o de otros portales.
- Los campos persistentes nuevos requieren revisar el modelo de caso y acordar el contrato antes de su uso real. Incluir ejemplos de duplicado, conflicto, corrección y documento no reconocido. Conservar el ingreso manual durante todo el piloto.

## Cierre y revisión de la etapa 3

Probar al menos un PDF con texto, un escaneo, una foto, un duplicado, un mes ausente y un conflicto entre dos fuentes, siempre ficticios. Comparar tiempo hasta la confirmación, campos corregidos y errores que llegaron al cálculo frente a la carga manual. Exigir cero incorporaciones silenciosas de datos pendientes, cero duplicaciones y trazabilidad de cada valor aceptado en esta muestra.

- Si la lectura ahorra poco o conserva errores, priorizar grilla manual y revisión visual. E3-02 sigue con cobros confirmados manualmente y E4-03 espera para la carga masiva.
- Si PRPA sigue parcial, habilitar el comparador con la base reconstruida ya soportada y dejar visible qué parte del otorgamiento no está conciliada.
- Si faltan reglas para SICAM o sentencia, pasar esos formatos a la revisión de R6 con casos pendientes contados. El comparador sigue con parámetros ingresados y revisados por el profesional.
