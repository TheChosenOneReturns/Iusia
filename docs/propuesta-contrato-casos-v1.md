# Propuesta de contrato: sesión, estudios y casos guardados (v1)

> **Qué es:** lo que necesita el frontend V4 (DESIGN.md §3.4 y §3.7) para tener cuentas y casos guardados. **No es el contrato.** El contrato lo redacta la sesión de backend de claude en `contracts/openapi.yaml`, Antigravity lo revisa y el humano decide lo que está marcado como abierto. Mientras tanto, el frontend trabaja contra un mock con esta forma (`src/lib/casos/`, `IUSIA_CASOS=mock`).
>
> Todos los ejemplos son ficticios.

## 1. Principios

- **Aditivo en v1.** Los endpoints de cálculo no cambian. Un caso guarda las **solicitudes** y las **respuestas** de la API tal como llegaron. El backend no recalcula al guardar, y el frontend tampoco.
- **El estudio es la unidad.** Todo usuario pertenece a un estudio. Un profesional independiente es un estudio de una persona, así compartir casos no cambia el modelo después.
- **La sesión vive en una cookie.** `HttpOnly`, `Secure` y `SameSite=Lax`, con un token CSRF para los métodos que escriben. Nada en `localStorage`.
- **Desactualizado lo decide un texto.** Cada resultado guarda su `version_datos`. Si `/v1/salud` informa una versión mayor, el resultado está desactualizado. Se compara texto con texto, no montos.

## 2. Sesión

| Operación | Endpoint | Respuesta |
| --- | --- | --- |
| Ingresar | `POST /v1/sesion` con `{ correo, contrasena }` | 200 `Sesion` y la cookie. 401 `CREDENCIALES_INVALIDAS`, con un mensaje genérico que no revela si la cuenta existe |
| Ver la sesión | `GET /v1/sesion` | 200 `Sesion`; 401 `SIN_SESION` |
| Salir | `DELETE /v1/sesion` | 204 |
| Crear cuenta | `POST /v1/cuentas` con `{ nombre, correo, contrasena, acepta_terminos }` | 201 y se envía el correo de verificación |
| Recuperar | `POST /v1/cuentas/recuperacion` con `{ correo }` | 202 siempre, exista o no la cuenta |
| Nueva contraseña | `POST /v1/cuentas/recuperacion/{token}` con `{ contrasena }` | 204; 410 `ENLACE_VENCIDO` |

```json
{
  "usuario": { "id": "usr_01", "nombre": "Laura Ficticia", "correo": "laura@ejemplo.test" },
  "estudio": { "id": "est_01", "nombre": "Estudio Ficticio", "integrantes": 1 },
  "rol": "titular",
  "suscripcion": { "estado": "activa", "vence": "2027-01-31" },
  "vence": "2026-12-02T23:00:00-03:00",
  "csrf": "token-ficticio"
}
```

- **Sesión vencida:** cualquier endpoint protegido responde 401 `SESION_VENCIDA`. El frontend abre el diálogo de reingreso, conserva el borrador y reintenta la acción.
- **Suscripción:** `estado` es `prueba`, `activa`, `vencida` o `cancelada`. Con `vencida`, ¿se puede leer y no calcular? **Abierto (humano).** Precios y planes no van en el contrato.
- **Passkeys:** quedan fuera de v1, pero el diseño les deja lugar.

## 3. Casos

| Operación | Endpoint | Notas |
| --- | --- | --- |
| Listar | `GET /v1/casos?estado=&tramite=&responsable=&q=&cursor=` | Paginado por cursor; por defecto, los no archivados del estudio |
| Crear | `POST /v1/casos` con `{ nombre, tramite, borrador? }` | 201 `Caso` |
| Ver | `GET /v1/casos/{id}` | `Caso` con sus resultados |
| Modificar | `PATCH /v1/casos/{id}` con `{ nombre?, responsable_id?, borrador? }` | Control de concurrencia con `If-Match` y la `version` del caso; 409 `CONFLICTO` si otro lo cambió |
| Guardar un resultado | `PUT /v1/casos/{id}/resultados/{etapa}` con `{ solicitud, resultado }` | Reemplaza el de esa etapa |
| Archivar o restaurar | `POST /v1/casos/{id}/archivo` · `DELETE /v1/casos/{id}/archivo` | Archivar antes que borrar (DESIGN.md §8.7) |
| Borrar | `DELETE /v1/casos/{id}` | Solo archivados y solo el titular; confirmación escrita en `/cuenta` |

`etapa` es una de `haber_inicial`, `comparacion`, `retiro_invalidez`, `pension`, `movilidad` o `liquidacion`. La «Entrega» del hilo no se guarda: es un archivo que genera el cliente.

```json
{
  "id": "caso_7f3a",
  "nombre": "Pérez Ficticio, Juan",
  "tramite": "jubilacion_ordinaria",
  "responsable": { "id": "usr_01", "nombre": "Laura Ficticia" },
  "estado": "calculado",
  "version": 4,
  "creado": "2026-11-28T10:15:00-03:00",
  "modificado": "2026-12-01T18:40:00-03:00",
  "borrador": { "...": "HaberInicialSolicitud parcial, tal como la arma el wizard" },
  "resultados": {
    "haber_inicial": {
      "solicitud": { "...": "HaberInicialSolicitud" },
      "resultado": { "...": "HaberInicialResultado, con su version_datos" },
      "calculado": "2026-12-01T18:40:00-03:00"
    }
  }
}
```

- **`estado`:** `borrador` si no hay resultados, `calculado` si los hay y `desactualizado` si alguno tiene una `version_datos` menor que la de `/v1/salud`. Lo informa el backend en cada lectura; el frontend no lo infiere.
- **`borrador`** guarda el formulario incompleto, que puede no validar contra `HaberInicialSolicitud`. ¿Lo valida el backend? **Abierto (backend):** propuesta, solo tamaño y forma JSON.
- **Datos personales:** el caso tiene nombres, CUIL y fechas reales del cliente. ¿Cifrado en reposo y cuánto tiempo se guarda? **Abierto (humano).**

## 4. Estudio

| Operación | Endpoint | Notas |
| --- | --- | --- |
| Integrantes | `GET /v1/estudio/integrantes` | Nombre, correo y rol (`titular` o `integrante`) |
| Invitar | `POST /v1/estudio/invitaciones` con `{ correo }` | Solo el titular. **Las pantallas esperan el backend** |
| Quitar | `DELETE /v1/estudio/integrantes/{id}` | Solo el titular; sus casos pasan al titular |

¿Todos los integrantes ven todos los casos, o solo los propios y los compartidos? **Abierto (humano).** La propuesta para v1 es que todos ven todo y el responsable es una etiqueta de trabajo, no un permiso.

## 5. Errores

Todos con el esquema `Error` del contrato v1:

| Código | HTTP | Cuándo |
| --- | --- | --- |
| `SIN_SESION` / `SESION_VENCIDA` | 401 | Sin cookie o con la sesión vencida |
| `CREDENCIALES_INVALIDAS` | 401 | Ingreso fallido, con un mensaje genérico |
| `SIN_PERMISO` | 403 | Por ejemplo, un integrante que intenta borrar |
| `SUSCRIPCION_VENCIDA` | 402 o 403 (a decidir) | Si la suscripción bloquea calcular |
| `NO_ENCONTRADO` | 404 | Caso inexistente o de otro estudio (no se distingue) |
| `CONFLICTO` | 409 | `If-Match` con una versión vieja |
| `SOLICITUD_INVALIDA` | 422 | Como hoy |

## 6. Lo que el frontend construye ya, contra el mock

- La interfaz `CasosRepositorio` / `SesionRepositorio` con esta forma, más un mock en memoria con tres casos ficticios: uno en borrador, uno calculado y uno desactualizado.
- Un botón de desarrollo «Vencer la sesión», para probar el reingreso sin pérdida.
- Las rutas `/ingresar`, `/casos`, `/casos/:id` y `/cuenta`, con las actuales intactas sin sesión.

Cuando el contrato real esté mergeado, se implementa `api` en el mismo adaptador y se corrige lo que difiera: **gana el contrato**.
