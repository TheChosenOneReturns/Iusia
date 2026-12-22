# E4-04 · Tareas, agenda y vencimientos

[Issue #533](https://github.com/TheChosenOneReturns/Iusia/issues/533) · [Etapa 4](04-estudio.md) · [Permisos por caso (E4-02)](permisos-e4-02.md) · [Guía de la API](../guia-frontend-casos.md)

Hasta ahora Iusia guardaba los casos, pero no qué faltaba hacer en cada uno, para cuándo ni quién se ocupaba.

## Cómo funciona

- **Una tarea es de un caso.** Tiene un título y, si hace falta, una nota, una persona responsable y una fecha.
- **Un vencimiento es una tarea con fecha.** No hay dos listas que mantener.
- **La agenda** (`/agenda`) junta las tareas de todos los casos que la persona puede ver: vencidas, para hoy, en los próximos 7 días, más adelante y sin fecha. Se filtra por responsable, y avisa cuántas no tienen ninguno.
- **La portada del caso** muestra las suyas. Las hechas quedan, con quién y cuándo.
- **Inicio** avisa, junto a la fecha del día, lo vencido y lo de hoy que le toca a la persona o que no tiene responsable.

## La fecha la pone una persona

**Iusia no calcula ni sugiere plazos legales.** Cada fecha muestra quién la puso, cuándo y de dónde sale: una notificación o cédula, el expediente, un turno o una audiencia, o que la eligió el estudio. Sin origen no se guarda. Si otra persona la cambia, queda a su nombre.

Lo que sí hace el servidor es decir si una fecha ya pasó, es hoy o viene, con el día de Argentina.

## Quién puede

Rige la misma regla de E4-02, en `backend/api/permisos.py`.

| Qué se hace | Quien puede cambiar el caso | Responsable de la tarea, con solo lectura del caso | Otra persona que ve el caso | Quien no ve el caso |
| --- | --- | --- | --- | --- |
| Ver la tarea | Sí | Sí | Sí | No, ni se entera de que existe |
| Crear, cambiar, reasignar y borrar | Sí | No | No | No |
| Completar y reabrir | Sí | Sí | No | No |

## Qué pasa en cada situación

| Situación | Qué hace Iusia |
| --- | --- |
| Asignar a alguien que no puede ver el caso | No lo ofrece, y el servidor lo rechaza diciendo por qué |
| La persona responsable deja de ver el caso (le quitan el acceso, se reserva, sale del estudio) | Lo pendiente queda **sin responsable**. Lo hecho conserva su nombre |
| Dos personas cambian la misma tarea | La segunda no pisa nada: se le avisa y lo que escribió sigue en pantalla |
| Completar por error | Se desmarca en el mismo lugar |
| Mandar el caso a la papelera | Sus tareas salen de la agenda y vuelven al restaurarlo |
| Borrar el caso | Se borran con él |
| La agenda quedó abierta desde ayer | Se pone al día al volver a la pestaña |
| Suscripción vencida | Se completa y se borra, pero no se crea ni se cambia |
| Alguien tiene el caso abierto | Las tareas no cambian la versión del caso: sigue guardando sin un conflicto |

## Pruebas

- `backend/tests/test_tareas.py`: la matriz con seis personas, caso abierto y reservado; cada forma de dejar de ver un caso; el cambio de día a la medianoche argentina; orden y páginas; sesión, CSRF y suscripción; cifrado, rotación de la clave y migración de una base anterior.
- `npm run test:clientes`, en `frontend/`: tres cuentas del mismo estudio, cada una en su navegador, contra FastAPI.
- `tests/unit/agenda.test.tsx`: lo que muestra cada pantalla.

## Afuera de esta entrega

- **Avisos por correo** o en el teléfono. La agenda se ve al entrar a Iusia.
- **Hora del vencimiento.** Se anota en el detalle, por ejemplo «UDAI Ficticia, 10:30».
- **Tareas que se repiten,** calendarios externos y tareas sin caso.
- **Un registro propio de trámites** (organismo, número de expediente y estado). El plan los nombra junto a la agenda. Hoy cada paso se anota como una tarea.
- **Historial de cambios de una tarea.** Se guarda quién puso la fecha vigente, no las anteriores.

## No verificado

- Con un estudio real, ni si las cuatro opciones de origen alcanzan.
