# E4-01 · Clientes con varios casos

[Issue #525](https://github.com/TheChosenOneReturns/Iusia/issues/525) · [Etapa 4](04-estudio.md) · [Guardado y versiones (E1-06)](guardado-y-versiones-e1-06.md) · [Guía de la API](../guia-frontend-casos.md)

Hasta ahora un caso guardado tenía un nombre y nada más. Quien atendía a una persona por su jubilación y después por el reajuste tenía dos casos sueltos.

## Recorrido

1. **Clientes → Nuevo cliente.** Solo el nombre es obligatorio.
2. En su ficha, **Vincular un caso** suma los que ya estaban guardados y **Nuevo caso** empieza otro a su nombre.
3. En **Casos guardados** se filtra por cliente, responsable y estado.
4. Desde la portada de un caso, **Asignar cliente** lo vincula o crea el cliente con el nombre del caso.

## Qué pasa con lo que ya estaba guardado

| Situación | Qué hace Iusia |
| --- | --- |
| Caso guardado antes de esta versión | Queda sin cliente, con todo lo que tenía |
| Dos casos con el mismo nombre | No los une. Se vinculan a mano al mismo cliente o a dos distintos |
| Dos clientes que se llaman igual | Avisa y deja seguir. La lista marca los homónimos |
| Un CUIL que ya tiene otro cliente | No lo guarda y dice de quién es |
| Quitar un caso de su cliente | El caso queda sin cliente. Se puede deshacer |
| Borrar un cliente | Sus casos, resultados y constancias quedan como estaban |
| Cambiar el cliente del caso que está abierto | No interrumpe el guardado automático |
| Cliente borrado mientras se cargaba un caso nuevo | El caso se guarda igual, sin cliente |

## Decisiones y motivo

- **Datos del cliente** (decisión del humano): nombre, CUIL, teléfono, correo y nota. El nombre queda en claro para buscar; lo demás va cifrado.
- **Un asunto es un caso.** No se creó otra entidad entre el cliente y sus casos.
- **El CUIL se busca en la pantalla.** En la dirección quedaría en los registros de un proxy.
- **Todos los del estudio ven a todos los clientes,** como ya pasa con los casos. Los permisos por caso son E4-02.

## Pruebas

- `backend/tests/test_clientes.py`: aislamiento entre estudios, migración de una base con casos del mismo nombre, y un caso vinculado que conserva borrador, resultados y constancias.
- `npm run test:clientes`, en `frontend/`: el recorrido entero en Chrome, con FastAPI, una cuenta creada en la corrida y una base temporal.
- `tests/unit/clientes.test.tsx` y `tests/e2e/clientes.spec.ts`: las pantallas, con los datos de la demostración.

## Afuera de esta entrega

- **Permisos por caso** (E4-02), **documentos y enlaces** (E4-03), **agenda y vencimientos** (E4-04).
- **Unir dos clientes repetidos en un paso.** Hoy se pasan los casos de uno al otro y se borra el que sobra.
- **Tomar el CUIL de la Historia Laboral importada.** El documento lo trae, pero Iusia no lo guarda (decisión de T-65).

## No verificado

- Con un estudio real, ni con miles de clientes en la pantalla. En el servidor, una página de 100 tarda 3 ms con 3.000.
