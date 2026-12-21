# E2-08 · Qué datos se usan en cada cálculo

[Tarea #510](https://github.com/TheChosenOneReturns/Iusia/issues/510) · [Plan de documentos](02-documentos.md)

En Movilidad, Liquidación y Comparar escenarios, el resumen permite cotejar el origen de los datos, distinguir estimaciones y pendientes e identificar qué queda fuera del cálculo. Las propuestas descartadas no se cuentan como traspasos.

La revisión es parte del caso. Los datos auxiliares de procedencia no se envían a los motores de cálculo. Para los casos anteriores se identifica la información disponible sin atribuir una fecha o una versión que no se registró.

## Uso

Abrí **Datos del cálculo** debajo del título. El resumen corresponde al borrador en pantalla. Si hay una propuesta nueva, el resumen conserva la base actual hasta que la reemplaces. Si editás a mano el haber o el período, podés consultar la base de origen y el traspaso anterior.

| Pantalla | Datos del caso que usa | Qué queda fuera |
| --- | --- | --- |
| Movilidad | Haber, período y condiciones de la prestación elegida, cuando corresponden | Libro de cobros, descuentos y pagos a cuenta |
| Liquidación | Base de la prestación, de Movilidad o de un escenario. Puede traer tramos, fechas y otras opciones del fallo. Conserva los cobros existentes al cambiar la base | Conceptos excluidos por el motor de recibos y columnas de suplemento o bonos desactivadas |
| Comparar escenarios | Solicitud del haber o de la carga, fechas y serie del cargo si corresponde. Al usar cobros recibe período e importe ordinario | Suplementos, subsidios y pagos a cuenta. Al elegir estimación legal se omite el libro completo |

El cotejo con ANSES indica la decisión vigente de E2-04. Si cambia el documento o la carga, falta la decisión o una justificación exigida, se indica que queda por revisar. El cotejo por sí solo no modifica el importe utilizado.

**Confirmados** son los cobros de recibos con referencia documental, sin edición posterior en la grilla. **Informados** agrupa carga manual, planillas, documentos cargados a mano, ediciones y datos antiguos sin constancia. **Estimados** provienen de la movilidad legal. **Pendientes** son las filas incompletas o inválidas para el destino. Se muestran los huecos internos por separado. La estimación que ofrece Comparar escenarios es una opción de cálculo independiente.

## Qué se conserva

El borrador guarda `traspasos.historial` con las últimas 12 operaciones de cada destino, en orden de incorporación. Cada entrada incluye origen, destino, resumen y fecha ISO, que se muestra en hora local. Se distingue la última versión guardada del caso disponible al operar de la versión de datos del motor. Una planilla o un caso anterior pueden carecer de versión. El número de versión del caso no identifica ediciones locales aún sin guardar.

El lote se registra al aplicarlo, la proyección legal al agregar meses y la comparación cuando el motor responde con éxito. Se resumen hasta ocho rangos por operación, indicando si hay más. La fila vigente conserva el origen individual. No se duplican el documento, la solicitud completa ni el texto de las justificaciones. Es un historial de trabajo acotado. Para presentar el cálculo se siguen usando las constancias del expediente.
