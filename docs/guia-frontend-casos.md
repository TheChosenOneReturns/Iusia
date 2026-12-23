# Guía para el frontend: sesión, estudio y casos guardados

> Para la variante `api` de `src/lib/casos/` (pedido #129). El contrato es `contracts/openapi.yaml` (T-33, #138) y el backend, T-34 (#139). Si esta guía y el contrato difieren, gana el contrato. Todos los datos de los ejemplos son ficticios.

## 1. Llamadas

- Todas las llamadas a `/v1/sesion`, `/v1/cuentas…`, `/v1/estudio…` y `/v1/casos…` van con `credentials: 'include'`. La cookie `iusia_sesion` es `HttpOnly`: el cliente no la ve ni la guarda.
- La `Sesion` trae `csrf`. Guardalo en memoria (el estado del proveedor de sesión, nunca `localStorage`) y mandalo en `X-CSRF-Token` en cada POST, PUT, PATCH y DELETE con sesión. Al recargar, `GET /v1/sesion` lo devuelve otra vez.
- Los cálculos (`/v1/haber-inicial`, `/v1/movilidad`…) necesitan la cookie, no el token (T-226): sin sesión, 401. Contra un backend con las cuentas de demostración, hay que levantarlo con `IUSIA_CALCULOS_SIN_CUENTA=1`.
- En desarrollo, el backend acepta `http://localhost:5173` con credenciales. Chrome y Firefox mandan la cookie `Secure` a `http://localhost:8000` porque `localhost` cuenta como contexto seguro.

## 2. Sesión y cuentas

| Pantalla | Llamada | Qué hacer con la respuesta |
| --- | --- | --- |
| Arranque | `GET /v1/sesion` | 200: sesión activa. 401 `SIN_SESION` o `SESION_VENCIDA`: sin sesión |
| `/ingresar` | `POST /v1/sesion` | 200: sesión. 401 `CREDENCIALES_INVALIDAS`: mostrar el mensaje tal cual. 403 `CUENTA_SIN_VERIFICAR`: ofrecer «Reenviar el enlace» (`POST /v1/cuentas/verificacion`). 429: esperar `Retry-After` segundos |
| Crear cuenta | `POST /v1/cuentas` | Siempre 202 con `mensaje`: mostrar «revisá tu correo». **No hay `CUENTA_EXISTENTE`**: si el correo ya tenía cuenta, le llega un aviso por correo |
| `/verificar#token=…` | `POST /v1/cuentas/verificacion/confirmacion` con `{ token }` | 200: la cuenta queda verificada y con la sesión abierta. 410: enlace vencido o usado |
| Recuperar | `POST /v1/cuentas/recuperacion` | Siempre 202 |
| `/recuperar#token=…` | `POST /v1/cuentas/recuperacion/confirmacion` con `{ token, contrasena }` | 204: llevar a `/ingresar`. Cierra todas las sesiones de la cuenta. 410: enlace vencido (dura una hora) |
| `/invitacion#token=…`, al abrir | `POST /v1/cuentas/invitacion` con `{ token }` | 200 `{ correo, estudio, invita, vence }`: mostrar «Laura Ficticia te invitó a Estudio Ficticio» y dejar el correo fijo. No usa el token. 410: vencida, usada o cancelada |
| `/invitacion#token=…`, al crear la cuenta | `POST /v1/cuentas` con `invitacion: token` y ese correo | 202: la cuenta ya puede ingresar, sin verificar aparte. 410: enlace vencido o usado mientras tanto |
| `/invitacion#token=…`, con sesión | `POST /v1/cuentas/invitacion/aceptacion` con `{ token }` | 200 `Sesion`: la cuenta ya es del estudio que invitó; reemplazar la sesión en memoria. 409 `CONFLICTO`: mostrar el `mensaje` (otro correo, otros integrantes o casos propios). 410: vencida |
| Salir | `DELETE /v1/sesion` | 204 siempre |

- Quien ya tiene cuenta abre la invitación, ingresa y vuelve a `/invitacion` con el token en memoria (no en `?volver=`, que llegaría al servidor de archivos al recargar).
- Las tres rutas de los enlaces (`/verificar`, `/recuperar` e `/invitacion`) son del frontend y leen el token del fragmento (`location.hash`). El fragmento no llega a ningún servidor; después de usarlo, conviene borrarlo de la barra con `history.replaceState`.
- La sesión dura 12 horas desde el ingreso y no se extiende con el uso. `Sesion.vence` dice hasta cuándo.

### Ingreso con Google (T-88 y T-89)

| Paso | Llamada | Qué hacer |
| --- | --- | --- |
| Al abrir el acceso | `GET /v1/cuentas/metodos` | Mostrar «Continuar con Google» solo con `google: true` |
| «Continuar con Google» | `location.assign` a `<api>/v1/cuentas/google?volver=<ruta codificada>` | Es una navegación, **no** `fetch`: el navegador va a Google y vuelve al backend |
| Vuelve bien | El backend redirige a `volver` con la cookie ya puesta | Al arrancar, `GET /v1/sesion` trae la sesión y el `csrf`, como siempre |
| Vuelve con un error | `/ingresar?volver=…#error=<código>` | Mostrar el mensaje de `ErrorIngresoGoogle` y sacar el fragmento de la barra. Los mensajes los escribe el frontend |

- El reingreso con la sesión vencida no puede recargar la pantalla (se perdería el borrador). Para una cuenta sin contraseña, abrir `…/v1/cuentas/google?volver=<ruta del frontend que avisa y se cierra>&correo=<correo de la sesión>` en una ventana aparte y, cuando avisa, pedir `GET /v1/sesion` y reintentar. `correo` solo sugiere la cuenta en Google.
- `Sesion.metodos` dice cómo ingresa la persona. Sin `contrasena`: `/cuenta` ofrece **crear** una (`POST /v1/cuenta/contrasena` con `{ nueva }`) y la baja pide el correo (`POST /v1/cuenta/baja` con `{ correo }`). Las dos responden 403 `REINGRESO_REQUERIDO` si la sesión tiene más de 10 minutos: volver a ingresar con Google y reintentar.
- `POST /v1/sesion` con una cuenta sin contraseña responde 401 `CREDENCIALES_INVALIDAS`, igual que una contraseña mal escrita.
- Contraseña: entre 10 y 128 caracteres.

### Sesión vencida sin perder el borrador

Cualquier operación con sesión, también los cálculos, puede responder 401 `SESION_VENCIDA`. De los cálculos se ocupa `fetchConCuenta` (`src/api/client.ts`): pide el reingreso y repite el pedido una vez, sin que la pantalla haga nada. También `SIN_SESION`: salir en otra pestaña borra la cookie, que es del navegador y no de la pestaña. Si la pestaña tenía una sesión, los dos códigos se atienden igual: `conSesion` abre el diálogo de reingreso, llama a `POST /v1/sesion`, reemplaza el `csrf` en memoria y reintenta la acción una vez. El borrador en memoria no se toca.

### Reingreso en otra pestaña

Si la persona vuelve a ingresar en otra pestaña, la cookie cambia y el `csrf` que esta pestaña tenía en memoria deja de servir: su próxima escritura recibe 403 `CSRF_INVALIDO`. `conSesion` pide `GET /v1/sesion`, reemplaza el `csrf` y reintenta una vez, sin recargar. El `mensaje` («La sesión cambió en otra pestaña. Volvé a intentar.») es para el caso raro de que el reintento también falle.

### La cuenta (`/cuenta`)

| Acción | Llamada | Notas |
| --- | --- | --- |
| Cambiar el nombre | `PATCH /v1/cuenta` con `{ nombre }` | 200 `Usuario`. El correo no se cambia en v1 |
| Cambiar la contraseña | `POST /v1/cuenta/contrasena` con `{ actual, nueva }` | 204. Las otras sesiones se cierran; esta sigue. 403 `CONTRASENA_INCORRECTA`. 429 tras 5 intentos |
| Dar de baja | `POST /v1/cuenta/baja` con `{ contrasena }` | 204 y la cookie borrada. Integrante: sus casos pasan al titular. Titular: solo si está solo, y se borran el estudio y sus casos; con integrantes, 409. No se puede deshacer: pedir confirmación antes |

## 3. Casos

| Acción | Llamada | Notas |
| --- | --- | --- |
| Lista | `GET /v1/casos?estado=&tramite=&responsable=&q=&cursor=&limite=` | Los no archivados, el más reciente primero. `estado=archivado` lista los archivados. `q` no distingue mayúsculas ni acentos. Si `siguiente` no es `null`, la página siguiente se pide con `cursor=siguiente` |
| Crear | `POST /v1/casos` con `{ nombre, tramite, borrador? }` | 201 con el `Caso` y `ETag: "1"` |
| Abrir | `GET /v1/casos/{id}` | `Caso` con `borrador` y `resultados` |
| Guardar el borrador | `PATCH /v1/casos/{id}` con `{ borrador }` e `If-Match` | Ver «Concurrencia» |
| Guardar un cálculo | `PUT /v1/casos/{id}/resultados/{etapa}` con `{ solicitud, resultado, version_datos }` | `version_datos` es la de la respuesta del cálculo. Reemplaza el resultado anterior de esa etapa |
| Quitar un cálculo | `DELETE /v1/casos/{id}/resultados/{etapa}` | Por ejemplo, si cambiaron los datos de carga |
| Archivar o restaurar | `POST` o `DELETE /v1/casos/{id}/archivo` | Con `permisos.archivar`; se puede con la suscripción vencida |
| Borrar | `DELETE /v1/casos/{id}` | Solo el titular y solo archivados: 403 o 409 si no. No se puede deshacer |

- `etapa`: `haber_inicial`, `comparacion`, `retiro_invalidez`, `pension`, `movilidad` o `liquidacion`. `comparacion` guarda los dos criterios en una sola respuesta, con la forma que elija el frontend, por ejemplo `{ oficial, judicial }` como `resultado`, y la `version_datos` del cálculo.
- `borrador` es un objeto JSON libre de hasta 512 KiB, para lo cargado. Las respuestas de los cálculos no van ahí: van a `PUT …/resultados/{etapa}`, con su solicitud. Del `CaseSnapshot` actual, el adaptador saca de `fields` `haber.calculo`, `movilidad.resultado`, `liquidacion.resultado`, `retiro.resultado` y `pension.resultado`; si no, se guardan dos veces y una movilidad desde 1995 con una liquidación larga se acerca al tope. Un resultado guardado (solicitud y respuesta) puede llegar a 2 MiB.
- `estado` lo informa el backend en cada lectura: `borrador` sin resultados, `desactualizado` si algún resultado tiene una `version_datos` menor que la de `/v1/salud` y, si no, `calculado`. Cada resultado trae además su propio `desactualizado`. El frontend ya no compara versiones: `caseState` y `snapshotVersions` quedan solo para el mock.
- Cada caso trae `reservado` y los `permisos` de la persona de la sesión: ver «Permisos por caso».

### Clientes (T-200)

Un cliente tiene varios casos, y cada caso es uno de sus asuntos.

- `GET /v1/clientes` los trae por nombre, de a 100 como máximo, con su CUIL y cuántos casos activos tienen. El teléfono, el correo y la nota vienen solo en `GET /v1/clientes/{id}`.
- El CUIL viaja con 11 números, sin guiones. La API comprueba el dígito verificador: si no coincide, 422 con `campo: "cuil"`. Si ya lo tiene otro cliente del estudio, 409 `CONFLICTO`; el mensaje no dice cuál, y la interfaz lo encuentra en su lista.
- `PATCH` cambia solo lo que llega y exige `If-Match`, como un caso. `null` vacía un dato.
- Para vincular un caso, `PATCH /v1/casos/{id}` con `cliente_id`; con `null`, lo desvincula. Sube la `version` del caso y no cambia nada más.
- Borrar un cliente es del titular. Sus casos quedan sin cliente y con la misma `version`.

### Permisos por caso (T-203, E4-02)

Un caso lo ve todo el estudio, salvo que sea reservado. Lo cambian quien lo lleva, el titular y las personas con acceso de edición. La matriz completa está en `listarCasos`, en el contrato.

- **`permisos`** (`editar`, `emitir`, `archivar`, `gestionar`, `borrar`) dice qué mostrar. No deducirlo del responsable ni del rol: la regla vive en el servidor (`backend/api/permisos.py`).
- **404 o 403:** un caso que la persona no puede ver responde 404, igual que uno que no existe. Si lo ve pero no puede hacer algo, 403 `SIN_PERMISO`, con un mensaje para mostrar tal cual.
- **Los permisos cambian mientras el caso está abierto.** Un guardado puede volver con 403 (perdió la edición) o con 404 (se reservó, o se borró). Lo cargado no se pierde: ofrecer guardarlo como un caso nuevo.
- `GET /v1/casos/{id}/accesos` dice quién lo lleva y qué accesos se dieron. El titular no figura: puede todo.
- `PUT` y `DELETE /v1/casos/{id}/accesos/{usuario_id}`, y `POST` y `DELETE /v1/casos/{id}/reserva`, con `permisos.gestionar`. Responden los accesos que quedaron. No cambian la `version` del caso y se pueden con la suscripción vencida.
- **La copia de un caso reservado** se crea con `reservado: true`; si no, la vería todo el estudio.
- Al cambiar el responsable de un caso reservado, quien lo llevaba deja de verlo si no tiene un acceso. La respuesta de ese `PATCH` igual trae el caso, con los `permisos` que le quedaron.

### Tareas y vencimientos (T-206, E4-04)

Una tarea es de un caso y sigue sus permisos. Con fecha, es un vencimiento.

- `GET /v1/tareas` es la agenda: por defecto, lo pendiente de los casos activos, por fecha y al final lo que no la tiene. `estado=hecha` trae lo hecho, de lo último a lo primero. Filtros: `responsable` o `sin_responsable=true`, no los dos.
- `GET /v1/casos/{id}/tareas` trae todas las del caso, sin páginas.
- **`situacion`** dice el grupo y sale del día de Argentina, que viene en `hoy`. No compararlo con el reloj del equipo.
- **La fecha viaja entera:** `vencimiento` lleva `fecha` y `origen`, y opcionalmente `detalle`. La respuesta suma `puesto_por` y `puesto_el`. Mandar el mismo vencimiento no cambia su autor.
- `PATCH /v1/tareas/{id}` exige `If-Match` con la `version` de la tarea: 409 si otra persona la cambió. `null` vacía la nota, el responsable o el vencimiento.
- `POST` y `DELETE /v1/tareas/{id}/completada` no llevan versión y se pueden repetir. Alcanza con `permisos.completar`, que también tiene la persona responsable.
- **El responsable tiene que poder ver el caso;** si no, 422 con el motivo. Si deja de verlo, la tarea pendiente queda con `responsable: null`.
- Las tareas no cambian la `version` ni la fecha de modificación del caso.

### Actividad del estudio (T-209, E4-05)

- **`senales`** viene en cada caso: `borrador_detenido`, `en_revision`, `sin_entregar` y `entregado`. Contar los casos de la lista con una señal da los que la persona puede ver: no hay un endpoint de contadores. «Con datos anteriores» es el `estado` `desactualizado`.
- **Pedir una revisión** es `POST /v1/casos/{id}/tareas` con `tipo: "revision"`. El tipo no se cambia después.
- `POST /v1/casos/{id}/entregas` registra que se imprimió o se descargó algo, con `alcance`, `formato` y, si se tiene, `version_calculo`. Mandarla solo si lo que se entrega es lo que está guardado. Pide `permisos.emitir` y se puede con la suscripción vencida.
  - 422 si el caso no tiene resultados. 200 en lugar de 201 si es la misma de hace menos de diez minutos.
  - No esperar la respuesta para imprimir: el documento sale igual.
- `GET /v1/casos/{id}/entregas` trae las 50 últimas. `vigente` en `false` quiere decir que después se guardó otro resultado.
- Las entregas no cambian la `version` del caso.
- **Abrir lo entregado** (T-214): `GET /v1/casos/{id}/entregas/{entrega_id}` trae el caso como estaba al entregarlo, con la misma forma de `borrador` y `resultados`. `recuperable` en `false` es una entrega de antes, sin copia: se muestra, pero no se abre.
- Al registrar, mandar `If-Match` con la versión del caso, después de guardar el borrador pendiente. Un 409 dice que lo impreso ya no es lo guardado: el documento salió, pero no quedó anotado.
- `recomendacion` va aparte del borrador, tal como salió impresa. `seccion` dice qué resultado se entregó y va solo con `alcance` `resultado`.

### Concurrencia

Cada respuesta de un caso trae `version` y el encabezado `ETag` (`"4"`). `PATCH` exige `If-Match: "4"`:

- 409 `CONFLICTO`: otra sesión lo cambió y el cambio no se guardó. Pedir `GET /v1/casos/{id}` y comparar con la última versión que se vio (E1-06, `docs/plan-maestro/guardado-y-versiones-e1-06.md`):
  - si nada de lo otro se perdería (solo cambió el nombre, las dos hicieron lo mismo o era un envío propio sin respuesta), repetir el guardado con la versión nueva;
  - si se perdería algo, mostrar los cambios de cada lado y dejar elegir. Nunca reemplazar sin preguntar.
- Guardar un caso con resultados son varias escrituras. Si una falla, la versión ya subió: seguir desde la última respuesta que llegó, no desde la primera.
- 428 `PRECONDICION_REQUERIDA`: faltó el encabezado (un error del cliente).

En `PUT` y `DELETE` de resultados, `If-Match` es opcional: mandarlo evita pisar un cálculo que otra persona guardó mientras tanto.

## 4. Estudio

- `GET /v1/estudio` y `GET /v1/estudio/integrantes`: para `/cuenta`. El titular aparece primero.
- Solo el titular: `PATCH /v1/estudio` (nombre), `POST`, `GET` y `DELETE` de `/v1/estudio/invitaciones` y `DELETE /v1/estudio/integrantes/{id}`. A un integrante, 403 `SIN_PERMISO`: conviene no mostrarle esas acciones (`Sesion.rol`).
- Una invitación dura 7 días y solo suma cuentas nuevas en v1. Quitar a un integrante le pasa sus casos al titular y le cierra la sesión.

### Descargar todo (T-232)

`POST /v1/estudio/exportacion` da un ZIP con todo lo que guardó el estudio. Solo el titular.

- **Se confirma como la baja:** `{ contrasena }` o, en una cuenta sin contraseña, `{ correo }` y un ingreso de hace menos de 10 minutos. Los errores son los mismos.
- **La respuesta no es JSON** y llega por partes, sin tamaño anunciado. Si se corta, lo que llegó no sirve: el adaptador la descarta y lo dice.
- **Con muchos casos tarda.** No cerrar la pestaña, y no pedirla dos veces: hay un límite de 5 por hora.
- Se puede con la suscripción vencida.

## 5. Suscripción

`Sesion.suscripcion.estado` es `prueba` (30 días desde el alta), `activa`, `vencida` o `cancelada`. Con `vencida` o `cancelada`, crear casos, guardar borradores o resultados e invitar responden 402 `SUSCRIPCION_VENCIDA`; leer, archivar, restaurar y borrar siguen andando. Conviene avisar antes de que la persona intente guardar.

## 6. Errores

Todos con el esquema `Error`; el `mensaje` se puede mostrar tal cual.

| HTTP | `codigo` |
| --- | --- |
| 401 | `SIN_SESION`, `SESION_VENCIDA`, `CREDENCIALES_INVALIDAS` |
| 402 | `SUSCRIPCION_VENCIDA` |
| 403 | `SIN_PERMISO`, `CSRF_INVALIDO` (renovar el `csrf` y reintentar), `CUENTA_SIN_VERIFICAR`, `CONTRASENA_INCORRECTA`, `CONFIRMACION_INCORRECTA`, `REINGRESO_REQUERIDO` |
| 404 | `NO_ENCONTRADO` (no existe o es de otro estudio), `NO_DISPONIBLE` (ingreso con Google sin configurar) |
| 409 | `CONFLICTO` |
| 410 | `ENLACE_VENCIDO` |
| 422 | `SOLICITUD_INVALIDA` |
| 428 | `PRECONDICION_REQUERIDA` |
| 429 | `DEMASIADOS_INTENTOS`, con `Retry-After` |

## 7. Probar contra el backend local

1. `cd backend` y `.venv\Scripts\python -m uvicorn api.main:app --reload --port 8000`. La base queda en `backend/var/` y no se versiona.
   Con `IUSIA_CASOS=mock`, sumar `$env:IUSIA_CALCULOS_SIN_CUENTA = '1'` antes: las cuentas de demostración no existen en el servidor, y sin eso los cálculos responden 401.
2. Crear la cuenta desde la interfaz. Sin SMTP, el correo se imprime en la consola de uvicorn: copiar el enlace `http://localhost:5173/verificar#token=…` y abrirlo.
3. Para probar la suscripción vencida: `.venv\Scripts\python -m scripts.suscripcion laura@ejemplo.test vencida`.

Contra Prism (`npm run mock:api`), el mock exige la cookie y `X-CSRF-Token`, pero no los verifica, y devuelve siempre los ejemplos del contrato.
