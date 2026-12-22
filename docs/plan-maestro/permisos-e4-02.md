# E4-02 · Permisos por caso

[Issue #529](https://github.com/TheChosenOneReturns/Iusia/issues/529) · [Etapa 4](04-estudio.md) · [Clientes (E4-01)](clientes-e4-01.md) · [Guía de la API](../guia-frontend-casos.md)

Hasta ahora cualquier integrante veía y cambiaba todos los casos del estudio. El titular del producto decidió el 22/12/2026 quién puede ver y quién puede cambiar.

## La regla

- **Un caso lo ve todo el estudio**, salvo que sea reservado.
- **Lo cambian** quien lo lleva, el titular del estudio y las personas que ellos elijan.

| Qué se hace | Titular | Quien lo lleva | Con acceso de edición | Con acceso de lectura | Otro integrante | Otro estudio |
| --- | --- | --- | --- | --- | --- | --- |
| Ver el caso, su historial de constancias y sus documentos | Sí | Sí | Sí | Sí | Sí. Si es reservado, no | No |
| Cambiarlo, guardar resultados y sellar constancias | Sí | Sí | Sí | No | No | No |
| Mandarlo a la papelera y restaurarlo | Sí | Sí | Sí | No | No | No |
| Reservarlo, dar accesos y cambiar quién lo lleva | Sí | Sí | No | No | No | No |
| Borrarlo para siempre | Sí | No | No | No | No | No |

La regla está una sola vez en el servidor, en `backend/api/permisos.py`. La pantalla no la deduce: muestra lo que dice `permisos` en cada caso.

## Qué pasa en cada situación

| Situación | Qué hace Iusia |
| --- | --- |
| Casos guardados antes de esta versión | Quedan abiertos. **Un integrante que cambiaba casos ajenos ahora los lee**, hasta que le den permiso |
| Abrir un caso que lleva otra persona | «Solo lectura». Se recorre entero y se descargan sus constancias. Lo que se cambie se guarda en una copia |
| Le quitan el permiso con el caso abierto | El guardado se detiene y lo dice. Lo cargado sigue en pantalla y se puede guardar en una copia |
| Un caso reservado que la persona no puede ver | No figura en la lista, en las búsquedas ni en la cuenta de casos del cliente. Con la dirección, responde igual que un caso que no existe |
| Copiar un caso reservado | La copia nace reservada |
| Pasar un caso reservado a otra persona | Avisa antes. Quien lo pasa deja de verlo si no tiene un acceso |
| Una persona deja el estudio | Pierde sus accesos y no los recupera si vuelve. Sus casos quedan a nombre del titular, y los reservados siguen reservados |
| Suscripción vencida | Se puede quitar un acceso y reservar: no puede esperar un pago |

## Decisiones y motivo

- **Dar o quitar un acceso no crea una versión del caso.** Quien lo tiene abierto sigue guardando sin un conflicto.
- **404 para lo que no se puede ver,** y no «sin permiso»: el aviso ya contaría que el caso existe.
- **Un caso que desaparece se copia reservado** si el estudio tiene más de una persona. La pantalla no sabe si lo borraron o lo reservaron, y una copia abierta lo mostraría a todos.
- **Los clientes los ve todo el estudio.** Reservar un caso no esconde el nombre ni los datos de contacto de su cliente, y el diálogo lo dice.

## Pruebas

- `backend/tests/test_permisos.py`: la matriz entera, con seis personas, caso abierto y reservado, y 17 operaciones, incluidos el historial, los documentos, reproducir y comparar. Falla si se agrega una ruta de un caso sin sumarla. También acceso revocado, sesión vencida, otro estudio y migración de una base anterior.
- `npm run test:clientes`, en `frontend/`: tres cuentas del mismo estudio, cada una en su navegador, contra FastAPI.
- `tests/unit/permisos.test.tsx`: lo que muestra cada pantalla.

## Afuera de esta entrega

- **Enlaces y documentos para compartir** (E4-03) y **agenda** (E4-04). Tienen que usar la misma regla.
- **Permisos sobre los clientes.**
- **Un registro de quién dio y quitó cada acceso.** Se guarda quién dio el que está vigente y cuándo; los que se quitan no quedan anotados.
- **Más de un titular por estudio.**

## No verificado

- Con un estudio real.
- Lo que alguien ya descargó o copió no se puede retirar. El diálogo lo avisa.
