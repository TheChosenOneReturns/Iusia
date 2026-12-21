# E2-03 · Procedencia del cobro mensual

El estudio necesita distinguir importes documentados, estimaciones y cargas manuales cuando retoma un expediente. La decisión de [#500](https://github.com/TheChosenOneReturns/Iusia/issues/500) usa el campo libre [Caso.borrador](../../contracts/openapi.yaml) en la fila del mes. No se modifica el contrato HTTP ni se agrega un archivo al caso.

## Formato de la interfaz

En `liquidacion.borrador.cobrado[]`, la propiedad opcional `procedencia` tiene versión 1. Si falta o la versión es desconocida, se informa que el origen no está registrado. El identificador de fila permanece con el cobro al ordenarlo. La procedencia se guarda y elimina con la fila.

- Se admite una fuente de la lista cerrada de la interfaz. Para recibos se guardan únicamente los números de página disponibles, las categorías excluidas que informa el motor y si se reemplazó un cobro. Si se corrigió la lectura se identifica como tal.
- La edición posterior en la grilla marca intervención manual. El documento ya no acredita el importe editado. Cancelar la revisión o detectar una coincidencia deja intacta la fila previa.
- El archivo, nombre, texto OCR, descripciones libres, imágenes, CUIL y números de beneficio quedan fuera de esta propiedad. El original solo está disponible durante la revisión. La procedencia queda fuera de las solicitudes de cálculo.

## Cobertura

Se indican huecos entre el primer y el último período válido cargado. Un intervalo de varios meses se presenta agrupado. No se infieren extremos, importes ni períodos pagados. Un registro con mes y monto pendiente sigue sujeto a los controles del formulario.

La procedencia de servicios de E2-05 requiere su propia referencia estable por empleo. Dos empleos simultáneos pueden compartir un período. Esta primera entrega se limita a cobros.
