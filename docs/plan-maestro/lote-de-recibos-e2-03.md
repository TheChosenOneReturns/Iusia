# E2-03 · Importación de recibos por lote

[Tarea #502](https://github.com/TheChosenOneReturns/Iusia/issues/502) · [Procedencia de cobros](procedencia-cobros-e2-03.md)

En Liquidación → Haberes percibidos, **Importar lote** abre el selector de PDF e imágenes. Usá un archivo por recibo o un PDF con períodos identificados. Para fotos de varias páginas de un único recibo usá **Elegir el recibo**. El lector admite hasta 12 archivos y 25 MB por selección.

1. El navegador lee los archivos y conserva el original durante la revisión. Cada documento recibe un número local. El nombre del archivo no identifica el cobro guardado.
2. Verificá que todos los originales correspondan al mismo beneficio. Revisá los períodos y las advertencias. Si la lectura falla, completá el recibo a mano u omitilo. **Clasificar lote** envía al motor el período, los conceptos y el neto de cada recibo completo. También podés pedir la clasificación de a uno. Una falla permite reintentar.
3. Confirmá cada mes. Si dos recibos corresponden al mismo mes, compará el haber, suplemento y subsidios. Elegí uno u omití los dos. Los pagos complementarios del mismo mes requieren revisión profesional antes de decidir cómo cargarlos.
4. Revisá los huecos y aplicá el lote. Hasta entonces las decisiones quedan en la revisión. Cancelar descarta el lote completo. Al guardar el caso se conservan los cobros confirmados y su procedencia, sin los archivos ni el texto leído.

## Qué se conserva

El borrador admite dos enteros opcionales en la procedencia de la fila. `lote` es el número de la selección dentro de los cobros actuales y `documento` es la posición del archivo en esa selección. Las páginas se numeran desde el inicio del archivo. Son referencias para ubicar el original que conserva el estudio. La detección de duplicados al reabrir se basa en el período y los importes. El número de lote puede volver a usarse si se borran todas sus filas. Las omisiones, las lecturas en bruto y las correcciones intermedias se descartan.

## Límites de la separación

Cada archivo empieza un documento. Dentro de un PDF se busca un encabezado de período distinto o un nuevo encabezado tras el neto. Un encabezado repetido en una continuación sin neto previo se mantiene en el mismo recibo. Si hay páginas sin rótulos claros o el lector agrupa conceptos de distintos recibos, cancelá y seleccioná archivos separados. Verificá el beneficio contra los originales porque la aplicación no coteja automáticamente la identidad.

[Consulta sobre complementos y retroactivos](https://github.com/TheChosenOneReturns/Iusia/issues/15#issuecomment-7904946053).
