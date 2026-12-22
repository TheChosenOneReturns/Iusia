# E2-05 · Qué cubren los servicios cargados

[Etapa 2](02-documentos.md) · [El original al lado de lo leído](lector-documentos-e2-01.md) · [Del recibo a la liquidación](recibo-e2-02.md)

Después de importar la Historia Laboral o cargar los servicios, la carga muestra qué meses cubren, **antes de calcular**. Es la primera parte de E2-05.

## Qué se ve

En **Carga del caso › Servicios**, debajo de los servicios:

| Dato | Qué es |
| --- | --- |
| **Meses con aportes** | Cada mes una vez, aunque haya habido más de un trabajo |
| **Sin servicios** | Los huecos entre el primer servicio y el cese, con un enlace a Moratoria |
| **Sin aportes** | Meses con un servicio cargado sin aportes y ningún otro que los cubra |
| **Con más de un trabajo** | Dos empleos, o dependencia y autónomo a la vez |
| **Sin importe** | Rentas de autónomo, y remuneraciones entre los últimos 120 meses en dependencia |

Una línea de tiempo dibuja lo mismo, con un carril por clase. El hueco va rayado, así se distingue también sin color. El lector de pantalla saltea el dibujo y lee las listas.

En **Remuneraciones**, el control aparece solo si falta algún importe.

## Por qué importa

- **El promedio de autónomo sale de las rentas cargadas.** Si faltan meses, el haber queda mal sin ningún aviso.
- **Si falta una remuneración entre las últimas 120,** el cálculo toma una más vieja en su lugar.
- **Dos trabajos en el mismo mes** tienen que ir en filas separadas. Si se suman, no se puede calcular el reclamo de *Lohle* ([documento](../servicios-simultaneos.md)).

## Decisiones

- **Cuenta meses, no importes ni derechos.** Los años que valen para el haber y para el requisito los dice la API: acá un mes con un solo día trabajado figura como cubierto.
- **No reclama importes antes de tiempo.** Hasta llegar a Remuneraciones, o si se simula con un promedio, no dice que falte ninguno.
- **Una moratoria cubre el mes y no pide importe.**
- **Nada de esto se guarda ni viaja:** sale de lo cargado cada vez.

## Qué falta de E2-05

- **Certificados.** El plan pide contrastar un certificado contradictorio con la fuente anterior antes de resolver. No hay ningún certificado de muestra, y el formato no se puede inventar. Hace falta uno con los datos personales tachados, por ejemplo la certificación de servicios que entrega el empleador.
- **De qué documento salió cada servicio.** Hoy el caso no lo guarda después de importar. Es el mismo dato que necesita E2-03, y lleva un cambio de contrato.
