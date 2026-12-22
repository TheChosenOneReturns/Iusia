# E4-05 · Actividad del estudio

[Issue #537](https://github.com/TheChosenOneReturns/Iusia/issues/537) · [Etapa 4](04-estudio.md) · [Agenda (E4-04)](agenda-e4-04.md) · [Permisos por caso (E4-02)](permisos-e4-02.md) · [Guía de la API](../guia-frontend-casos.md)

Para saber qué casos estaban parados, sin revisar o sin entregar había que abrirlos uno por uno.

## Cómo funciona

**Casos guardados** muestra cinco números arriba de la tabla. Cada uno es un filtro de esa misma tabla: al tocarlo quedan los casos que contó. No hay otra pantalla.

| Número | Qué cuenta |
| --- | --- |
| Borradores detenidos | Sin resultados y sin cambios desde hace siete días o más |
| En revisión | Con una revisión pedida que nadie completó |
| Sin entregar | Con resultados y ninguna entrega anotada después del último |
| Con datos anteriores | Calculados con datos anteriores a los vigentes |
| Entregados en 30 días | Con una entrega anotada en los últimos treinta días, aunque después se hayan recalculado |

- Los números cuentan sobre los demás filtros: con un responsable elegido, son los suyos.
- La lista filtrada tiene su propia dirección y se vuelve a ella desde un caso. Lo que se escribe en el buscador no va en la dirección, porque puede ser un nombre.
- Un caso en la papelera no cuenta.

## Un número no puede decir otra cosa que su lista

No hay una consulta aparte que cuente. El servidor manda con cada caso sus señales, y la pantalla cuenta y filtra con la misma condición. Como la lista ya respeta los permisos de E4-02, nadie cuenta un caso reservado que no puede ver.

## Pedir una revisión

Desde la portada de un caso con resultados, **Pedir una revisión** crea una tarea para otra persona. Aparece en su agenda y se completa como cualquiera: queda quién lo revisó y cuándo. Alcanza con poder ver el caso.

**No bloquea el caso ni valida el cálculo.** Tampoco reemplaza el dictamen de un criterio (#15).

## Entregas

El servidor anota quién imprimió o descargó qué, cuándo y con qué versión del cálculo. No hay nada que cargar. La portada del caso las lista y dice si cada una es del último cálculo. Desde [E4-03](entregas-e4-03.md), cada una se puede abrir como estaba.

| Situación | Qué hace Iusia |
| --- | --- |
| El resultado no está guardado | No lo anota: el papel no sería el del caso |
| Se abre la vista para imprimir y no se imprime | No lo anota |
| Se toca dos veces en diez minutos | Es una sola entrega |
| Se vuelve a calcular | El caso vuelve a «Sin entregar» y la entrega vieja queda marcada como «De un cálculo anterior» |
| Se descarga el PDF sellado de un resultado vigente | Lo anota |
| Se descarga una constancia vieja | No lo anota |
| Se descarga una calculadora o la comparación con ANSES | No lo anota: no es parte del expediente |
| La persona solo puede leer el caso | Descarga igual, y no se anota |
| No hay conexión con el servidor | El documento sale igual y Iusia avisa que no pudo anotarlo |

## Pruebas

- `backend/tests/test_actividad.py`: para seis personas, cada contador contra los casos que esa persona puede abrir; los plazos justo antes y justo en el límite; revisiones, entregas y migración.
- `backend/tests/test_permisos.py`: las entregas, en la matriz.
- `npm run test:clientes`, en `frontend/`: tres cuentas, cada una en su navegador. Compara cada número con su lista y con lo que la API le muestra a esa persona.
- `tests/unit/actividad.test.tsx`: qué se anota y qué no al imprimir y descargar.

## Límites

- **Lo que se imprimió antes de este cambio no figura.** Solo quedaba anotado dentro del borrador, que va cifrado. Los casos ya entregados aparecen como «Sin entregar» hasta la próxima entrega.
- **Una entrega dice que se generó el documento, no que llegó.** Si se cancela el diálogo de imprimir, queda anotada igual. Imprimir con el menú del navegador no se anota.
- **Alcanza con entregar un resultado.** Si el caso tiene haber y liquidación, imprimir uno de los dos lo saca de «Sin entregar».

## Afuera de esta entrega

- **Comparar personas** o medir productividad: el plan pide encontrar trabajo parado, no evaluar a nadie.
- **Abrir el documento exacto que se entregó.** Se hizo después, en [E4-03](entregas-e4-03.md).
- **Avisos por correo.**

## No verificado

- Con un estudio real, ni si siete y treinta días son los plazos que sirven.
