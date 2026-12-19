# E1-02 · Derecho y PUAM

[Pedido de interfaz](https://github.com/TheChosenOneReturns/Iusia/issues/403) · [Dependencia del servicio](https://github.com/TheChosenOneReturns/Iusia/issues/404) · [Revisión profesional](https://github.com/TheChosenOneReturns/Iusia/issues/15)

## Alcance de la consulta

Una evaluación favorable de edad y servicios se comunica en relación con **los requisitos evaluados**. La aplicación no otorga prestaciones. Para la PUAM se muestran las verificaciones pendientes al lado de la alternativa. La indicación `disponible` del motor expresa el resultado de los controles que pudo realizar. Una solicitud incompleta, la falta de respuesta o un caso fuera del alcance de la evaluación no justifican una conclusión negativa o positiva.

| Dato | Cómo interpretarlo al revisar el caso |
| --- | --- |
| Edad y fecha | Leer los requisitos evaluados por la API y la fecha de referencia. Distinguir una falta de edad de una fecha anterior a la vigencia. |
| Residencia | Verificar nacionalidad, residencia legal anterior según la situación y permanencia en el país. Los incisos 1 y 5 del artículo 13 tratan momentos distintos. |
| Otras prestaciones | Comprobar beneficios y derechos simultáneos, incluidas cajas provinciales, municipales y profesionales. Un monto omitido o cero no acredita la inexistencia de otro derecho. |
| Opción | El inciso 4 prevé una opción ante una única prestación. Un total en pesos no determina cuántos beneficios hay ni autoriza a recomendar una renuncia. |
| Desempleo y actividad | Revisar la prestación por desempleo y la compatibilidad laboral para el goce de la PUAM. El art. 16 contempla una excepción específica para ciertos contribuyentes inscriptos en el registro de efectores. |
| Evaluación administrativa | La evaluación socioeconómica y patrimonial corresponde a ANSES. No se infiere a partir de los servicios ni de un recibo. |
| Importe | Si la API aporta un monto, se identifica como referencia del período. Una consulta sin importe no se completa con cero ni con el haber de otra prestación. |

Fuentes consultadas el 18 de diciembre de 2026. [Ley 27.260 actualizada, arts. 13 a 16](https://www.argentina.gob.ar/normativa/nacional/ley-27260-263691/actualizacion), [Decreto 110/2018, anexo II, art. 1](https://www.argentina.gob.ar/normativa/nacional/decreto-110-2018-306675/texto) y [guía oficial del trámite](https://www.argentina.gob.ar/servicio/tramitar-la-pension-universal-para-adulto-mayor-puam).

## Integración

El módulo Derecho pertenece a un prototipo local. La publicación de su endpoint y su contrato se coordina en el pedido #404. Las condiciones no verificadas se muestran aun cuando el texto libre del prototipo sugiera que el acceso está confirmado. Los cambios de interfaz no sustituyen la revisión de las respuestas originales en el motor. Las otras vías de Haber Inicial utilizan el contrato que ya está en main.

## Ejemplos para la revisión profesional

| Caso ficticio | Qué se informa | Qué no se puede concluir |
| --- | --- | --- |
| Jubilación ordinaria, evaluación 2026-10-31, nacimiento 1961-05-20, varón y 31 años computados en el ejemplo | Cumple los requisitos evaluados. Si faltan remuneraciones, la carga del haber pide la base. | Que ANSES ya acreditó los servicios o cuánto cobrará. |
| Varón nacido el 1960-01-15, evaluación 2026-10-31, sin servicios cargados, otras prestaciones en blanco o cero | PUAM a confirmar. Revisar las condiciones de la tabla. Si hay monto del período con su fuente, se muestra como referencia sin bono. | Que esté otorgada o que la persona carezca de otro derecho. |
| Mismo caso, con $ 50.000,00 mensuales de otra prestación | El motor detecta un requisito incumplido. Revisar el beneficio y, si es único, consultar la opción. | Cuántos beneficios hay, si puede optar o si conviene renunciar. |
| Evaluación 2016-05-01 para una persona nacida el 1949-05-01, o evaluación 2026-10-31 para otra nacida el 1990-05-01 | La primera consulta queda fuera de vigencia. En la segunda falla la edad. No se muestra una PUAM de referencia. | Un rechazo definitivo para otra fecha. |

[Visor Humano · revisión solicitada](https://github.com/TheChosenOneReturns/Iusia/issues/15#issuecomment-7858251304). Pendiente de dictamen. El [relevo](relevos/2026-12-19-0128-E1-02.md) identifica el prototipo, las pruebas y las dependencias de integración.
