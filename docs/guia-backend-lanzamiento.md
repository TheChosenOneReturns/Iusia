# Guía del backend para el lanzamiento

Qué tiene que hacer el backend para que Iusia salga a competir con BlueCorp, en qué orden y cómo saber que cada pieza está terminada. El porqué de cada prioridad está en [`analisis-competitivo-bluecorp.md`](analisis-competitivo-bluecorp.md).

La guía es para claude, que mantiene `backend/`, y para el humano, que decide criterios, precios y proveedores. La fuente de verdad sigue siendo [`contracts/openapi.yaml`](../contracts/openapi.yaml): todo endpoint nuevo o cambiado se acuerda primero ahí.

## Cómo leer cada tarea

Cada tarea lleva un identificador **B-NN**. Se abre como issue `tarea` con `agente:claude` cuando le llega el turno.

| Campo | Qué dice |
| --- | --- |
| **Qué** | El resultado que ve el usuario o el operador |
| **Diseño** | Módulos, datos, endpoints y decisiones técnicas |
| **Contrato** | Si cambia `contracts/`. Un cambio de contrato va en un PR propio, con ejemplos y revisión de antigravity |
| **Criterio** | Si necesita una decisión jurídica del humano antes de programar. Sin criterio resuelto no se programa: los agentes no inventan derecho |
| **Terminado cuando** | La prueba de aceptación |

## 1. Punto de partida

```text
frontend ──HTTP /v1──▶ api/ (FastAPI) ──▶ motor/ (cálculo puro, Decimal)
                         │                  ▲
                         ▼                  │
                  persistencia/          tablas/ ◀── data/*.csv (norma y fuente por fila)
                  (SQLite, AES-GCM)
```

**Lo que ya está bien y no hay que tocar:**

- Motor puro y sin HTTP, con `Decimal`, y cada paso con fórmula, norma y fuente.
- Tablas fechadas con validaciones encadenadas al centavo.
- 952 tests y 94 ejemplos dorados validados contra el contrato.
- Sesión con cookie `Secure`, `HttpOnly` y `SameSite=Lax`, CSRF, scrypt y cifrado AES-GCM de los casos con rotación de clave y respaldo en caliente.

**Lo que limita hoy:**

| Limitación | Dónde | Tarea |
| --- | --- | --- |
| Logs mínimos, sin identificador de solicitud ni métricas | `api/` | B-05 |
| Cálculos sin límite de uso por cuenta (desde T-226 piden la sesión) | `api/rutas.py` | B-04 |
| Limitador en memoria: una sola instancia | `api/limites.py` | B-03, B-29 |
| Tablas actualizadas a mano | `scripts/actualizar_series.py` | B-06 |
| Suscripción manual | `scripts/suscripcion.py` | B-08 |

## 2. Principios para todo lo nuevo

1. **Contrato primero.** El endpoint se escribe en `contracts/openapi.yaml`, con ejemplos, en un PR propio que revisa antigravity. Recién después se implementa.
2. **Cada número se puede defender.** Fórmula, norma y fuente en cada paso, como hasta ahora. Desde B-12, además, los valores de tabla que usó y el criterio aplicado.
3. **Reproducible al centavo.** La misma solicitud, con los mismos datos y la misma versión del motor, da el mismo resultado byte a byte.
4. **Redondeo explícito.** Todo `quantize` lleva `rounding=ROUND_HALF_UP`, el que usa ANSES. No se depende del contexto decimal del hilo.
5. **Criterios con nombre.** Cada criterio jurídico tiene un identificador y un estado (validado o pendiente con su issue). El resultado avisa cuando usa uno pendiente.
6. **Datos personales mínimos.** Nunca se piden ni se guardan credenciales de ANSES. Los documentos del afiliado se leen en el navegador. Lo guardado se cifra.
7. **Datos ficticios** en el repositorio, en los ejemplos y en los tests.

## 3. Mapa de tareas

| ID | Tarea | Fase | Prioridad | Contrato | Criterio | Estado |
| --- | --- | --- | --- | --- | --- | --- |
| B-01 | Contenedor y arranque de producción | 0 | P0 | No | No | Hecho (T-224) |
| B-02 | Topología de despliegue y dominio | 0 | P0 | No | Proveedor | Armado y probado (T-224); faltan el servidor y el dominio |
| B-03 | Base de datos, migraciones y copias | 0 | P0 | No | No | En curso: copias cada hora y restauración (T-211, T-224); falta llevarlas fuera del servidor |
| B-04 | Acceso y límites en los cálculos | 0 | P0 | Sí (401) | No | Hecho: solo con cuenta (T-225 a T-227) |
| B-05 | Observabilidad | 0 | P0 | No | No | En curso |
| B-06 | Tablas oficiales automáticas y alertas | 0 | P0 | No | No | En curso: el IPC, el RIPTE y la tasa pasiva se bajan solos y abren un PR; el resto lo recuerda un issue. Falta un mes entero de uso |
| B-07 | Entrega continua y entorno de prueba | 0 | P0 | No | No | En curso: un comando publica, actualiza y vuelve atrás (T-224); falta que salga solo al mergear |
| B-08 | Suscripción, pagos y facturación | 0 | P0 | Sí | Precios | — |
| B-09 | Datos personales y marco legal | 0 | P0 | Sí (exportar, borrar) | Plazos de guarda | En curso: el estudio descarga todo lo suyo (T-231 a T-233); faltan los plazos de guarda, el registro de accesos y los textos legales |
| B-10 | Constancia de cálculo en el servidor | 1 | P0 | Sí | No | Hecho (T-58, T-59) |
| B-11 | Versión del motor y manifiesto de datos | 1 | P0 | Sí | No | Hecho (T-58, T-59) |
| B-12 | Linaje por paso y registro de criterios | 1 | P1 | Sí | Estado de cada criterio | Hecho (criterios: T-112 a T-114; valores oficiales de cada paso: T-228 a T-230) |
| B-13 | Verificación pública | 1 | P1 | Sí | No | Hecho (T-58 a T-60 y T-118 a T-120) |
| B-14 | Reproducir y comparar constancias | 1 | P1 | Sí | No | Hecho (T-61, T-62; falta reproducir con la imagen de la versión sellada) |
| B-15 | Documentos de entrega en el servidor | 1 | P1 | Sí | No | Hecho (T-118 a T-120; el PDF validado con veraPDF, T-246) |
| B-16 | Conciliación con ANSES | 1 | P1 | Sí | No | Hecho (T-190 a T-192; falta contrastarla con un detalle real) |
| B-17 | Variantes de la Ley 27.609 | 2 | P0 comercial | Sí | **Sí** | — |
| B-18 | Escenarios comparativos | 2 | P1 | Sí | No | Hecho, como `POST /v1/comparativo` (T-70 a T-72) |
| B-19 | Haberes cobrados reconstruidos | 2 | P1 | Sí | Redondeo y mínimo | Hecho (T-240 a T-242; falta probar con recibos reales de distintos años) |
| B-20 | Datos del PRPA y de recibos | 2 | P1 | Sí | No | Hecho (T-148 a T-150 y T-190 a T-192; falta probar con documentos reales) |
| B-21 | Autónomos por categoría | 2 | P1 | Sí | **Sí** | — |
| B-22 | Ley 18.037, *Sánchez* y altas de 1994-1995 | 2 | P1 | Sí | **Sí** | — |
| B-23 | Reajuste de la PBU | 2 | P1 | Sí | **Sí** | — |
| B-24 | Ganancias | 2 | P2 | Sí | **Sí** | — |
| B-25 | Herramientas sueltas y series | 2 | P1 | Sí (salvo ISBIC) | No | Hecho: intereses, actualización, montos, series y conversión de moneda (T-79 a T-81, T-91 a T-96, T-234 a T-239, T-243 a T-245) |
| B-26 | Escritos | 2 | P2 | Sí | Plantillas | — |
| B-27 | Determinación del derecho | 2 | P1 | Sí | Parcial | Hecho, como `POST /v1/derecho` (T-145 a T-147, T-216); la fecha de cese va aparte (T-97 a T-99) |
| B-28 | Reciprocidad con cajas provinciales | 2 | P3 | Sí | **Sí** | — |
| B-29 | Escala: PostgreSQL y varias instancias | 3 | P2 | No | No | — |
| B-30 | API para terceros | 3 | P2 | Sí | Plan | — |
| B-31 | Expedientes y alertas | 3 | P3 | Sí | No | — |
| B-32 | Motor de rendimiento y lotes | 3 | P3 | Sí | No | — |

«En curso» quiere decir que el PR de operación que acompaña esta guía cubre una primera parte. Ver la sección 10.

## 4. Fase 0: poder operar

### B-01 · Contenedor y arranque de producción

- **Qué:** una imagen que arranca la API lista para producción con un solo comando.
- **Diseño:**
  - `backend/Dockerfile` sobre `python:3.12-slim`, con las dependencias de `requirements.txt`, usuario sin privilegios y la base en un volumen (`/datos`).
  - `uvicorn api.main:app` con `--proxy-headers`, detrás de un proxy inverso que termina TLS. `FORWARDED_ALLOW_IPS` apunta a la IP del proxy, no a `*`.
  - Un solo proceso mientras la base sea SQLite y el limitador viva en memoria (ver B-29).
  - `HEALTHCHECK` contra `/v1/salud`.
  - `IUSIA_ENTORNO=produccion` exige `IUSIA_CLAVE_DATOS` y SMTP al arrancar (ya existe).
- **Terminado cuando:** la CI construye la imagen, la levanta y `/v1/salud` responde 200.

### B-02 · Topología de despliegue y dominio

- **Qué:** una URL pública estable con TLS.
- **Diseño:** **mismo origen.** Un proxy inverso (Caddy o Nginx) sirve el build del frontend y reenvía `/v1/*` a la API.
  - La cookie de sesión ya es `SameSite=Lax` y `Secure`: con un solo origen no hace falta CORS con credenciales y no hay problemas de cookies de terceros.
  - Si el humano prefiere subdominios (`app.` y `api.`), tienen que compartir el dominio registrable, y `IUSIA_CORS_ORIGINS` lista el del frontend.
  - **Para la beta:** una sola máquina o un contenedor con volumen persistente, en una región cercana (São Paulo o Buenos Aires), con la base SQLite en modo WAL.
- **Decisión del humano:** proveedor, dominio y región.
- **Terminado cuando:**
  - `https://<dominio>/` carga el frontend y `https://<dominio>/v1/salud` responde;
  - el certificado se renueva solo;
  - el puerto de la API no es accesible desde afuera.
- **Hecho (T-224):** `despliegue/` levanta todo junto con `sh despliegue/publicar.sh`, y `despliegue-ci` lo prueba en cada PR. Los pasos están en la [guía de despliegue](guia-despliegue.md). Falta elegir dónde.

### B-03 · Base de datos, migraciones y copias

- **Qué:** que ningún dato se pierda y que las actualizaciones de esquema sean seguras.
- **Diseño:**
  - Las migraciones siguen el esquema actual: una lista que solo crece en `persistencia/base.py`, con su número de versión. Cada migración nueva lleva un test que parte de la versión anterior con datos ficticios.
  - **Copias:** `python -m scripts.respaldo` corre cada hora a un almacenamiento de objetos con versiones (o replicación continua con Litestream). Se guardan 30 días. La copia sigue cifrada.
  - **La clave de datos se guarda aparte de la base**, en el gestor de secretos del proveedor y en un sobre fuera de línea del humano. Sin la clave, la copia no sirve.
  - **Simulacro de restauración** una vez por mes, con `python -m scripts.restaurar` y los pasos de [`restauracion-e4-07.md`](plan-maestro/restauracion-e4-07.md) (T-211). `python -m scripts.respaldo --controlar` avisa si la última copia es vieja.
- **Terminado cuando:** hay un simulacro documentado y la alerta de «copia vieja» funciona.

### B-04 · Acceso y límites en los cálculos

- **Qué:** que el motor no quede abierto ni se pueda saturar, sin matar el cálculo rápido de la portada.
- **Diseño:**
  - **Límite por IP** en `/v1/haber-inicial`, `/v1/retiro-invalidez`, `/v1/pension`, `/v1/moratoria`, `/v1/movilidad` y `/v1/liquidacion`. Responde 429 con `Retry-After` y reusa `Limitador`, con ventanas configurables por variable de entorno.
  - **Con sesión y suscripción activa, un límite más alto, por estudio.**
  - **Contrato:** sumar la respuesta `429` a esos endpoints (cambio aditivo). El frontend ya maneja `Retry-After` en la cuenta.
- **Decisión del humano (2026-12-22):** solo con cuenta. Nada se calcula sin ingresar.
- **Hecho (T-225 a T-227):** los cálculos piden la sesión y responden 401 sin ella. `IUSIA_CALCULOS_SIN_CUENTA` los abre para la demostración y las pruebas; en producción el servicio no arranca con esa variable. Con la suscripción vencida se sigue calculando, pero no guardando.
- **Queda:** un límite por cuenta, si el uso real lo pide. El límite por IP ya no hace falta para esto: crear cuentas ya lo tiene.
- **Terminado cuando:** un test de contrato cubre el 429 y una prueba de carga con 50 solicitudes por segundo desde una IP no degrada a otra IP.

### B-05 · Observabilidad

- **Qué:** saber qué pasa en producción sin mirar datos personales.
- **Diseño:**
  - **Identificador por solicitud** (`X-Request-ID`): se acepta el del proxy si es válido, si no se genera. Viaja en la respuesta y en cada línea del registro.
  - **Registro de acceso en JSON:** método, ruta (la plantilla, no la URL con identificadores), estado, duración e identificador. **Nunca** cuerpos, cookies, correos ni CUIL.
  - **Encabezados de seguridad:**
    - `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer` y `X-Frame-Options: DENY`;
    - `Cache-Control: no-store` en sesión, cuenta, estudio y casos;
    - HSTS, en el proxy.
  - **Errores no previstos:** un 500 con el identificador, sin trazas en la respuesta, y la traza en el registro. Más adelante, un servicio de errores con limpieza de datos personales.
  - **Métricas:** cantidad y latencia por ruta, y errores por código. El backend ya depende de `opentelemetry-api`: exportarlas con OpenTelemetry cuando haya proveedor.
  - **Alertas:** `/v1/salud` caída por más de 2 minutos, más de 1 % de 5xx en 10 minutos, copia vieja y datos vencidos (B-06).
- **Terminado cuando:** cada respuesta trae `X-Request-ID`, el registro es JSON sin datos personales (test), y las alertas avisan a un correo o canal del humano.

### B-06 · Tablas oficiales automáticas y alertas

- **Qué:** que una alta o una liquidación nunca falle porque nadie cargó el mes.

| Tabla | Fuente | Cuándo | Cómo |
| --- | --- | --- | --- |
| Tasa pasiva BCRA (`tasa_pasiva_bcra.csv`) | API de estadísticas del BCRA | Diaria | Automática |
| IPC y RIPTE | datos.gob.ar | Semanal | Automática, conservando las filas cargadas a mano |
| Montos de ANSES (`montos_mensuales.csv`) | Resolución mensual de ANSES (Boletín Oficial) | Fin de cada mes | Manual, con la cadena de validación |
| Bono (`bono_previsional.csv`) | Decreto mensual | Fin de cada mes | Manual |
| SMVM (`smvm.csv`) | Resolución del Consejo del Salario | Cuando sale | Manual |
| Índice de remuneraciones (`indice_remuneraciones.csv`) | Disposición trimestral de la SSSS | Trimestral | `scripts/importar_indice_remuneraciones.py` |

- **Diseño:**
  1. **Estado de los datos:** `scripts/estado_datos.py` compara el último dato de cada tabla con la fecha de hoy y termina con código 1 si alguna está vencida. Sirve para la CI, para un cron y para alertas.
  2. **Actualización automática:** un workflow programado (diario para la tasa, semanal para IPC y RIPTE) corre `scripts/actualizar_series.py` y abre un PR con los tests en verde para que el humano lo mergee. Es un archivo nuevo en `.github/workflows/`: hace falta la aprobación del humano.
  3. **Recordatorio mensual:** el día 25, si falta el mes siguiente de montos o de bono, un issue `datos` con la lista de lo que falta y el enlace a la resolución.
  4. **`/v1/salud` informa la frescura** de cada tabla (cambio de contrato aditivo), para que el frontend avise «datos al …».
- **Terminado cuando:** un mes entero de producción sin `SIN_DATOS` por falta de carga, y la alerta salta en un ensayo con una tabla vencida.

### B-07 · Entrega continua y entorno de prueba

- **Qué:** que lo mergeado en `main` llegue a producción sin pasos a mano, con marcha atrás.
- **Diseño:**
  - **Al mergear en `main`:** la CI construye la imagen, la etiqueta con el SHA del commit y la despliega en **prueba**. El humano promueve a producción con un botón (`workflow_dispatch`) o con una etiqueta `vAAAA.MM.N`.
  - **Antes de cambiar el tráfico,** las migraciones corren con una copia hecha. Marcha atrás: la imagen anterior y la copia.
  - **El entorno de prueba** usa datos ficticios, correo de prueba y su propia clave.
- **Terminado cuando:** un despliegue y una marcha atrás quedaron ensayados y documentados.

### B-08 · Suscripción, pagos y facturación

- **Qué:** cobrar sin intervención manual.
- **Diseño:**
  - **Proveedor de pagos con débito recurrente** (por ejemplo, las suscripciones de Mercado Pago). El backend crea el enlace de pago y recibe las notificaciones.
  - **Endpoints:**
    - `GET /v1/suscripcion`: estado, plan, vencimiento y próximos cobros;
    - `POST /v1/suscripcion/pago`: devuelve la URL de pago;
    - `POST /v1/pagos/notificaciones`: webhook, sin sesión, con firma del proveedor verificada e **idempotente** por identificador de evento.
  - **Estados:** los que ya existen (`prueba`, `activa`, `vencida` y `cancelada`), más 7 días de gracia al fallar un cobro.
  - **Tablas nuevas:** `pagos` y `eventos_pago`, en el apéndice A.
  - **Facturación electrónica:** cada cobro tiene que emitir factura (ARCA, ex AFIP). Lo más simple es un servicio de facturación con API. El backend guarda el CAE y el PDF de cada factura.
- **Decisión del humano:** precio, planes, prueba gratis (hoy `dias_prueba = 30`), condición fiscal y proveedor de pagos y de facturación.
- **Terminado cuando:** en el entorno de prueba, un pago de prueba activa la suscripción, un rechazo la pasa a gracia y luego a vencida, y un webhook repetido no duplica nada.

### B-09 · Datos personales y marco legal

- **Qué:** cumplir la Ley 25.326 y dar al estudio control sobre sus datos.
- **Diseño:**
  - **Inventario:** qué se guarda (identificación del afiliado, historia laboral, remuneraciones y datos de salud en la invalidez), para qué y cuánto tiempo. Los datos de salud son sensibles: no se guardan más de lo que pide el cálculo.
  - **Exportar todo el estudio:** hecho (T-231 a T-233). `POST /v1/estudio/exportacion` da un ZIP con los clientes, los casos, los resultados, las constancias, las tareas y las entregas.
  - **Borrado definitivo** del estudio a pedido, con plazo, y de las copias al vencer su retención.
  - **Guarda:** tarea programada que borra los casos archivados después del plazo que decida el humano (decisión abierta en `PRODUCT.md`).
  - **Registro de auditoría** de accesos a casos: quién, cuándo y qué acción, sin contenido.
  - **Documentos (del humano, con un abogado):** términos de uso, política de privacidad, acuerdo de tratamiento de datos para estudios, registro de la base ante la AAIP y `SECURITY.md` con un canal real para reportar vulnerabilidades.
- **Terminado cuando:** un estudio de prueba exporta todo, pide la baja y, vencido el plazo, no queda nada en la base.

## 5. Fase 1: trazabilidad certificada

Es la pieza que diferencia a Iusia. Hoy el resultado explica cada paso. Después de esta fase, además, **prueba** que nadie lo tocó y se puede volver a correr.

### B-10 · Constancia de cálculo en el servidor

- **Qué:** cada cálculo que se guarda en un caso queda como una constancia sellada, hecha por el servidor.
- **Diseño:**
  - **El servidor calcula.** `POST /v1/casos/{caso_id}/calculos/{etapa}` recibe la solicitud, corre el motor y guarda solicitud, respuesta y sellos. El navegador ya no manda el resultado. `PUT /v1/casos/{id}/resultados/{etapa}` queda obsoleto y convive una versión.
  - **Historial:** una etapa puede tener muchas constancias. La vigente es la última. Las anteriores no se borran: forman la cuenta corriente del caso.
  - **Forma canónica:** la solicitud y la respuesta se serializan en JSON canónico (RFC 8785: claves ordenadas, sin espacios, montos como texto) antes de calcular sus huellas SHA-256.
  - **Sello encadenado por estudio:**

    ```text
    huella_registro = SHA-256(huella_anterior ‖ id ‖ etapa ‖ huella_solicitud ‖ huella_respuesta ‖ version_motor ‖ huella_datos ‖ creada)
    ```

  - **Firma:** el servidor firma `huella_registro` con una clave Ed25519 (`IUSIA_CLAVE_FIRMA`). La pública se publica en `/v1/constancias/clave-publica` para verificar sin confiar en Iusia.
  - **Solo se agrega:** triggers de SQLite (o reglas en PostgreSQL) impiden `UPDATE` y `DELETE` en `constancias`. El contenido va cifrado; las huellas, en claro.
  - Tabla en el apéndice A y formato en el apéndice B.
- **Contrato:** recurso `Constancia`, el endpoint de cálculo en el caso y `GET /v1/casos/{id}/constancias` (la cuenta corriente).
- **Terminado cuando:**
  - un test altera un byte del contenido o de la huella y la verificación lo detecta;
  - la cadena de un estudio se valida entera con `python -m scripts.verificar_cadena`;
  - la cuenta corriente lista quién calculó, cuándo y con qué versiones.

### B-11 · Versión del motor y manifiesto de datos

- **Qué:** saber con qué código y qué datos exactos salió cada número.
- **Diseño:**
  - **`VERSION_MOTOR`** semántica en `motor/__init__.py`, más el SHA del commit en `IUSIA_COMMIT` (lo pone la imagen). Sube de versión cuando cambia un resultado.
  - **Manifiesto:** para cada CSV de `data/`, su huella SHA-256, la cantidad de filas y el primer y último período. La **huella de los datos** es el SHA-256 del manifiesto canónico.
  - **Cada resultado informa** `version_motor`, `commit` y `huella_datos`, junto a `version_datos`, que se mantiene. El manifiesto completo sale en `GET /v1/datos/manifiesto`.
  - **Los datos viven en git:** con el commit se reconstruye cualquier versión de las tablas. Las imágenes etiquetadas se guardan por lo menos 2 años para reproducir.
- **Terminado cuando:** dos arranques con los mismos archivos dan la misma huella, y cambiar un centavo en un CSV la cambia (test).

### B-12 · Linaje por paso y registro de criterios

- **Qué:** cada paso dice qué valores de tabla usó y qué criterio aplicó, y si ese criterio está validado.
- **Diseño:**
  - **Valores oficiales de cada paso:** `Paso.insumos[]`, un `InsumoOficial` por dato, con sus valores, el mes o el día de cada uno y la norma o la fuente. Por ejemplo, el índice de un mes, la movilidad de un período o la tasa pasiva de un día.
  - **Registro de criterios:** `backend/criterios.yaml` con un identificador estable para cada criterio. Por ejemplo:
    - `ISBIC_BLANCO`: actualización de las remuneraciones con el ISBIC;
    - `TOPE_RAPISARDA_15`: tope del haber máximo con el umbral del 15 %;
    - `PAP_JULIO_1994`: julio de 1994 entero a la PAP.

    Cada uno con su descripción, la norma o el fallo y su estado: `validado` (con fecha y PR) o `pendiente` (con el issue `criterio`).
  - **El resultado lista** `criterios[]` y suma una advertencia por cada criterio pendiente.
- **Criterio:** el humano marca qué criterios valida. Los de #15, #83, #88, #94, #105, #110 y #165 empiezan como pendientes.
- **Terminado cuando:** un test recorre los ejemplos dorados y cada número del resultado tiene paso, cada paso tiene norma y cada criterio usado está en el registro.
- **Hecho (T-112 y T-113):**
  - El registro vive en `backend/data/criterios.csv`, no en un YAML: así su huella entra en la de los datos, y validar un criterio la cambia. Son 43, todos `pendiente`.
  - El motor marca cada criterio donde aplica la regla (`motor/criterios.py`); la API los completa con el registro en `criterios[]`.
  - Un solo aviso nombra los pendientes, no uno por criterio.
  - `GET /v1/criterios` devuelve el registro.
  - Un test recorre los ejemplos dorados: cada criterio usado está en el registro y cada paso tiene norma. Cada criterio tiene un caso que lo dispara.
- **Hecho (T-228 a T-230):** los valores oficiales de cada paso, en la pantalla, el papel, las planillas y los documentos sellados.
  - `motor/insumos.py` los arma. Un paso nuevo que lea una tabla suma `insumos=…` con `del_mes` (un monto), `de_los_meses` (varios) o `insumo` (una serie).
  - Van solo los que entraron en la cuenta. Sin nombres de archivos ni de columnas: la norma y el enlace alcanzan para encontrarlos.
  - Las pruebas rehacen la cuenta de cada paso con lo que informa y los datos del caso, sin usar el motor.
  - Los escenarios del comparativo no los traen, para que el resultado entre en el caso.
- **Para validar un criterio:** su fila pasa a `validado`, con la fecha, el PR y el enlace público al dictamen (`dictamen_url`, T-158), y el aviso deja de nombrarlo. El nombre del profesional no va en la tabla: figura en el dictamen.

### B-13 · Verificación pública

- **Qué:** un juzgado, un perito o la contraparte comprueban un PDF de Iusia sin cuenta y sin ver datos personales.
- **Diseño:**
  - **Código de verificación:** el identificador corto de la constancia más 8 caracteres de HMAC. Va impreso y en un QR en cada página del PDF.
  - **`GET /v1/verificacion/{codigo}`,** público y con límite por IP, devuelve:
    - la fecha y la etapa;
    - las versiones del motor y de los datos;
    - las huellas de la solicitud, la respuesta y el registro, y la firma;
    - el total principal, si el estudio lo permite.
  - **`POST /v1/verificacion/{codigo}/documento`** recibe un PDF y responde si su huella coincide con la emitida.
- **Terminado cuando:** un PDF original verifica, uno editado no, y el endpoint no expone nombre, CUIL ni importes de la historia.

### B-14 · Reproducir y comparar constancias

- **Qué:** explicar por qué dos liquidaciones dan distinto.
- **Diseño:**
  - **`POST /v1/constancias/{id}/reproduccion`** vuelve a correr la solicitud:
    - con el motor y los datos actuales: muestra qué cambió;
    - o, si la imagen de esa versión sigue disponible, con los mismos: prueba que da idéntico.
  - **`GET /v1/constancias/{a}/diferencias/{b}`:** diferencias de la solicitud (campos), de los datos (tablas cuya huella cambió), de los criterios y del resultado, paso por paso y mes por mes.
- **Terminado cuando:** dos constancias del mismo caso con distinto tramo de sentencia muestran la diferencia en el tramo y su efecto en el total.

### B-15 · Documentos de entrega en el servidor

- **Qué:** un PDF y una planilla que valen como anexo.
- **Diseño:**
  - **`GET /v1/constancias/{id}/documento?formato=pdf|xlsx`.**
  - **PDF/A:** el expediente de la constancia con el QR, el código, las versiones y el JSON canónico embebido como adjunto. Si supera 5 MB, se parte en archivos numerados (límite del PJN).
  - **XLSX con fórmulas vivas:** cada mes con su coeficiente, movilidad, diferencia, interés y total como fórmulas de Excel que rehacen la cuenta, más una hoja con las tablas usadas. El perito verifica sin confiar en el software.
  - **Reparto con el frontend:** hoy el PDF sale de la impresión del navegador y el XLSX lo arma el frontend. Esta tarea agrega una versión del servidor con la constancia; cuál se muestra lo decide antigravity.
- **Terminado cuando:**
  - el PDF valida como PDF/A;
  - la planilla recalculada por Excel da los mismos totales al centavo;
  - un expediente grande se parte en archivos de menos de 5 MB.
- **Hecho (T-118 a T-120):**
  - `GET /v1/casos/{caso_id}/constancias/{constancia_id}/documento?formato=pdf|xlsx`, en el caso y no en `/v1/constancias/{id}`, porque necesita la sesión del estudio. Lo arma `backend/documentos/` con fpdf2 (PDF/A-3B), segno (QR) y XlsxWriter, en versiones fijas.
  - El PDF lleva IBM Plex Sans incrustada (licencia OFL) y adjunta `constancia.json`: los sellos, la solicitud y la respuesta en JSON canónico.
  - La misma constancia da el mismo archivo byte a byte en cualquier proceso: la fecha del documento, la del adjunto y la del perfil sRGB son fijas, y el /ID sale de la huella del registro.
  - El servidor guarda la huella de cada documento que entrega (tabla `documentos_emitidos`). `POST /v1/verificacion/{codigo}/documento` la compara (B-13).
  - En el Excel, el interés y el total de cada mes, el haber de cada mes de la movilidad y el haber entre los topes llevan fórmula solo si la misma cuenta, con el redondeo de Excel, da el valor sellado. Si no, llevan el valor y una nota.
  - El PDF valida con veraPDF (T-246). El job `pdfa` de `backend-ci` arma el de cada ejemplo del contrato (`scripts/pdf_de_muestra.py`), y todos tienen que ser PDF/A-3B. También arma uno roto, que el validador tiene que rechazar.
  - El texto pegado de Word o de otro PDF sale entero (T-246). Lo que la letra no tiene se escribe con un equivalente («≥» es «>=») o lleva la marca «[?]», con un aviso en la primera hoja. El adjunto siempre trae el texto original (`documentos/letra.py`).
- **Falta:** partir en archivos de menos de 5 MB, que hoy no hace falta: una liquidación de 360 meses pesa unos 170 KB.

### B-16 · Conciliación con ANSES

- **Qué:** cuando el haber de Iusia no coincide con el de ANSES, explicar por qué.
- **Diseño:**
  - **`POST /v1/conciliacion`** recibe la solicitud del haber inicial y el haber de ANSES con sus componentes (PBU, PC, PAP y fecha de alta, que vienen del PRPA, B-20).
  - **Recalcula variando una causa por vez:**
    - índice de actualización;
    - promedio (meses tomados);
    - años computados para la PC y la PAP;
    - PBU;
    - topes;
    - redondeo.
  - **Devuelve una cascada:** cuánto explica cada causa y el residuo sin explicar.
- **Terminado cuando:** con un caso ficticio donde ANSES omitió un período, la conciliación atribuye la diferencia a ese período.
- **Hecho (T-190 a T-192, #505):** `POST /v1/conciliacion` y la pantalla `/conciliacion`. Reparte la diferencia por mes, SAC, topes, coeficiente, años y PBU, con lo que queda sin explicar. Ver [E2-04](plan-maestro/conciliacion-e2-04.md).
- **Falta:** contrastarla con un detalle del beneficio real y sellar la comparación en una constancia.

## 6. Fase 2: paridad del motor

### B-17 · Variantes de la Ley 27.609

- **Qué:** liquidar los reajustes posteriores a *Galleta* con todas las fórmulas que usan las cámaras y compararlas.
- **Diseño:**
  - **Tramos con nombre en `FormulaMovilidad`**, todos con norma, fallo y fuente:
    - `galleta`: la Ley 27.426 entre 01/2021 y 06/2024 y el DNU 274/2024 desde 07/2024;
    - `ipc`: IPC puro con el rezago que fije el criterio;
    - `ipc_ripte`: combinación con pesos y periodicidad como parámetros;
    - `empalme_dnu_274`: inflación de enero y febrero de 2024 no trasladada.
  - Hoy ya se puede reproducir *Galleta* con los tramos `ley_27426` y `dnu_274_2024`, y cualquier otra fórmula cargando porcentajes en `titulo`. Esta tarea les da nombre, fuente y validación.
- **Criterio:** abrir un issue `criterio` con los parámetros exactos de cada cámara: índices, pesos, rezago, trimestral o mensual, exclusión de bonos y tope. El informe técnico tiene los fallos de partida.
- **Terminado cuando:** un ejemplo dorado por variante, validado por el humano, y un escenario (B-18) que las compara sobre el mismo caso.

### B-18 · Escenarios comparativos

- **Qué:** el cuadro comparativo de BlueCorp, sin cobrar por alternativa.
- **Diseño:**
  - **`POST /v1/escenarios`** recibe un caso base y hasta 12 variantes:
    - criterio de actualización;
    - fórmula de movilidad por tramo;
    - tope declarado o no;
    - PBU ajustada o no (cuando exista B-23).
  - **Devuelve,** para cada variante, el haber inicial, el haber actual, el retroactivo con intereses y la diferencia contra la base, más los datos para un gráfico.
  - **Por dentro** reutiliza el motor de cada etapa: no duplica fórmulas.
- **Terminado cuando:** un escenario con la base oficial, el ISBIC, *Galleta* y *Galleta* sin tope da los mismos números que las cuatro llamadas sueltas.

### B-19 · Haberes cobrados reconstruidos

- **Qué:** armar la columna «cobrado» de la liquidación a partir de un recibo, sin cargar mes por mes.
- **Diseño:**
  - **`POST /v1/haberes-cobrados`** recibe un haber conocido en un período y reconstruye hacia atrás y hacia adelante con la movilidad oficial:
    - el mínimo del mes cuando el haber caía debajo;
    - la suma fija de marzo 2020;
    - el tope de septiembre 2004;
    - bonos y suplementos aparte, como en la liquidación.
  - Cada mes lleva su norma. Los meses reconstruidos se marcan como estimados frente a los cargados de recibos.
- **Criterio:** cómo redondear hacia atrás (ANSES redondea hacia adelante) y qué hacer cuando la reconstrucción cruza un mínimo. Se informa la incertidumbre de ±1 centavo por mes.
- **Terminado cuando:** con un recibo de 2026 reconstruye un haber de 2010 que, encadenado hacia adelante con la movilidad oficial, vuelve al recibo al centavo.
- **Hecho (T-240 a T-242):**
  - `POST /v1/haberes-cobrados` acepta varios recibos y controla que coincidan entre sí con la movilidad.
  - Para atrás se divide y se redondea al centavo. Si el haber salió de la movilidad oficial, vuelve exacto. Si ANSES redondeó cada componente por separado, se corren unos centavos.
  - Un recibo en el mínimo no dice el haber propio: se completan los meses en que igual cobraba el mínimo, y los demás dicen entre qué importes están. Lo mismo con el tope de $ 1.000 de septiembre 2004.
  - Entre dos recibos que no coinciden no se completa nada.
  - En la pantalla está en Liquidación › Haberes percibidos.
- **Falta:** contrastarlo con recibos reales de una misma persona en distintos años.

### B-20 · Datos del PRPA y de recibos

- **Qué:** usar el detalle del beneficio y los recibos de ANSES sin pedir la clave.
- **Diseño:**
  - **La lectura de los PDF sigue en el navegador**, como la Historia Laboral: es el diferencial de privacidad.
  - **El backend define en el contrato qué recibe:**
    - del PRPA: fecha de alta, PBU, PC y PAP, haber inicial, años computados y coeficientes;
    - de los recibos: período, haber, bono y suplemento.
  - **Lo valida** (coherencia de componentes y períodos) y lo usa en B-16 y B-19.
- **Terminado cuando:** el contrato tiene los esquemas `DetalleBeneficio` y `Recibo` con ejemplos ficticios, y la conciliación los acepta.
- **Hecho:** el recibo, en T-148 a T-150; el detalle del beneficio, en T-190 a T-192. ANSES no publica ninguno de los dos formatos: la lectura se confirma a mano.

### B-21 · Autónomos por categoría

- **Qué:** el haber de autónomos con categorías y rentas de referencia, y los reclamos de *Makler*, *Vergara* y *Liechtenstein*.
- **Diseño:**
  - **Tabla histórica de categorías** (`categorias_autonomos.csv`): categoría, renta de referencia y aporte por período, con norma y fuente.
  - **Servicios autónomos por categoría** en lugar de importes, con la renta del período.
  - **Criterios con nombre:** todos los aportes (*Makler*), promedio de 60 meses (*Vergara*) y confiscatoriedad por renta (*Liechtenstein*).
  - **El SICAM** se lee en el navegador; el contrato define qué viaja.
  - Permite valuar la deuda de la moratoria 24.476 (categoría mínima a junio de 1994), que hoy se informa sin importe.
- **Criterio:** sí, un issue por fallo.
- **Terminado cuando:** un caso dorado de autónomo puro y uno mixto, validados.

### B-22 · Ley 18.037, *Sánchez* y altas de 1994-1995

- **Qué:** reajustes de beneficios anteriores a la Ley 24.241 y de las pensiones derivadas de ellos.
- **Diseño:**
  - **Haber de la Ley 18.037:** porcentaje del promedio de los mejores años según su texto, con los topes del art. 55.
  - **Movilidad de 04/1991 a 03/1995** con el índice de salarios nivel general (*Sánchez*): hace falta una serie que cubra esos años. El índice de salarios del INDEC (T-244) empieza en octubre 2001 y no sirve.
  - **Altas de 07/1994 a 03/1995** bajo la Ley 24.241 antes de la Ley 24.463.
  - **Haber a diciembre de 2001:** puente para *Badaro*.
- **Datos:** montos de 1991 a 1995 y las series históricas, con norma y fuente.
- **Criterio:** sí.
- **Terminado cuando:** un caso dorado de alta en 1990 reajustado hasta hoy, validado.

### B-23 · Reajuste de la PBU

- **Qué:** los reclamos por la PBU congelada (*Vargas*, *Marinati*, *Bruzzo*).
- **Diseño:** variante del haber inicial y de la movilidad que recalcula la PBU con el criterio del fallo. Evalúa la confiscatoriedad según la relación entre la PBU y la PC más la PAP, y entra como variante en B-18.
- **Criterio:** sí: qué dice cada fallo y cuándo se aplica.
- **Terminado cuando:** un caso dorado por fallo, validado.

### B-24 · Ganancias

- **Qué:** cuánto se retiene sobre el haber y sobre el retroactivo, y cuánto se recupera si la retención es inaplicable (*García*).
- **Diseño:**
  - escalas y deducciones por período (Ley 27.617: deducción especial de 8 haberes mínimos);
  - imputación del retroactivo por año devengado o percibido, según el criterio;
  - resultado separado del retroactivo, con su norma.
- **Criterio:** sí.
- **Terminado cuando:** dos casos dorados, uno alcanzado y uno exento, validados.

### B-25 · Herramientas sueltas y series

- **Qué:** las herramientas chicas que el profesional usa todos los días.
- **Diseño:**
  - **`/v1/indices/isbic`:** la serie ya está cargada y el contrato la prevé. Se sirve sin cambio de contrato (en curso).
  - **`/v1/indices/salarios_indec` y `salarios_indec_2001`:** hecho (T-243 a T-245). El índice de salarios del INDEC, en dos series: de octubre 2001 a octubre 2015 y desde octubre 2016. No hay un empalme oficial y no se unen.
  - **`/v1/montos/{periodo}` desde 1995:** los datos están en `montos_1995_2009.csv` y `montos_historicos.csv`. Hay que volver opcionales en el contrato los campos que no existían (PUAM, IPC de referencia).
  - **`POST /v1/intereses`:** tasa pasiva del BCRA entre dos fechas sobre una lista de importes. Después, tasa pasiva más 1 % mensual y tasas de la AFIP como criterios con nombre.
  - **`POST /v1/actualizacion`:** importes llevados de un período a otro por IPC, RIPTE o ISBIC.
  - **`POST /v1/conversion-moneda`:** hecho (T-234 a T-236). Pesos moneda nacional, pesos ley, pesos argentinos y australes a pesos, con la norma de cada cambio. Cada remuneración del haber inicial, el retiro y la pensión puede ir en su moneda, sin convertirla antes (T-237 a T-239).
- **Terminado cuando:** cada herramienta tiene un ejemplo dorado y su paso con fórmula, norma y fuente.

### B-26 · Escritos

- **Qué:** la nota de reclamo administrativo y la demanda tipo, armadas desde el caso.
- **Diseño:**
  - **`POST /v1/casos/{id}/escritos/{tipo}`** devuelve un DOCX desde plantillas versionadas con campos del caso y de las constancias. El anexo de cálculo lleva el código de verificación.
  - **Las plantillas las redacta y firma un abogado:** el motor solo completa datos.
- **Criterio:** las plantillas.
- **Terminado cuando:** dos plantillas aprobadas por el humano y un test que verifica que cada campo se completa.

### B-27 · Determinación del derecho

- **Qué:** en una sola respuesta, si la persona tiene derecho hoy, desde cuándo, qué le falta y con qué alternativa.
- **Diseño:**
  - **`POST /v1/derecho`** reutiliza `motor/servicios.py`, los regímenes diferenciales con edad prorrateada y la moratoria.
  - **Devuelve:**
    - edad y servicios computados;
    - fecha en que se cumplen los requisitos;
    - meses faltantes y opciones de moratoria;
    - PUAM como alternativa;
    - fecha de cese que maximiza el haber, comparando altas posibles con B-18.
- **Criterio:** parcial: reusa los criterios ya validados, y la fecha óptima necesita definir qué se maximiza.
- **Terminado cuando:** tres casos dorados (con derecho, sin derecho con moratoria y diferencial).

### B-28 · Reciprocidad con cajas provinciales

Prorrata entre cajas (Decreto-Ley 9316/46 y convenios). Queda para después del lanzamiento, con criterio y datos de cada caja.

## 7. Fase 3: escala y terceros

| Tarea | Diseño | Cuándo |
| --- | --- | --- |
| **B-29 · PostgreSQL y varias instancias** | Migrar `persistencia/` a PostgreSQL, con las mismas migraciones traducidas. Limitador compartido (en la base o en Redis). Sesiones sin estado local. La constancia ya funciona igual | Cuando una sola instancia no alcance o se pida alta disponibilidad |
| **B-30 · API para terceros** | Claves de API por estudio con alcance y cuota, registro de uso y documentación pública. Para peritos, colegios y sindicatos | Con el primer cliente institucional |
| **B-31 · Expedientes y alertas** | Seguimiento de causas en el PJN por número de expediente, sin credenciales del cliente, y alertas de movimientos | Si la demanda lo justifica: hay competidores dedicados |
| **B-32 · Rendimiento y lotes** | Cálculo por lotes (una cartera de casos con la misma variante) en segundo plano, con resultados por constancia | Estudios grandes |

## 8. Calidad jurídica y validación

Sin esto no hay lanzamiento, aunque todo lo demás esté listo.

1. **Banco de casos de control:** 30 a 50 casos ficticios que reproducen situaciones reales:
   - altas de cada década;
   - autónomos y mixtos;
   - especiales y diferenciales;
   - invalidez y pensión;
   - liquidaciones *Badaro* y *Galleta*.

   Cada uno con el resultado de ANSES (cuando aplique) y el de otro programa o un cálculo manual del previsionalista. Viven en `backend/tests/control/` como ejemplos dorados.
2. **H-02 (#15):** el previsionalista revisa el banco y firma cada caso como validado, o abre un issue `criterio` con la diferencia.
3. **Orden para cerrar los criterios:**
   - primero los que usa el reajuste típico: #105 (*Badaro*), el issue nuevo de la Ley 27.609 (B-17) y #110 (bono y suplemento);
   - después #83 (topes en la invalidez) y #165 (PAC);
   - al final #88 y #94 (especiales y diferenciales).
4. **Regla de publicación:** un resultado que usa un criterio pendiente sale con la advertencia de B-12 y no se ofrece en la publicidad como validado.

## 9. Operación diaria

| Cuándo | Qué | Quién |
| --- | --- | --- |
| Todos los días | Actualización de la tasa pasiva (PR automático), revisión de alertas | Workflow y humano |
| Cada semana | IPC y RIPTE (PR automático) | Workflow y humano |
| Del 25 al último día del mes | Resolución de ANSES y decreto del bono del mes siguiente: cargar, correr `pytest`, mergear y desplegar | claude prepara el PR; el humano mergea |
| Cada trimestre | Disposición de la SSSS con los coeficientes. **Si no se carga, los ceses del trimestre siguiente quedan sin cálculo** | claude prepara el PR |
| Cada mes | Simulacro de restauración y revisión de accesos | Humano |
| Con cada fallo relevante | Issue `criterio`, ejemplo dorado y, si se valida, variante nueva | Humano y claude |

**Ante un incidente:**

1. Identificar con `X-Request-ID`.
2. Marcha atrás a la imagen anterior si el error es del código.
3. Si un resultado entregado estuvo mal, listar las constancias afectadas (por versión del motor y huella de datos) y avisar a los estudios.

Las constancias permiten saber exactamente quién recibió un número equivocado.

## 10. Lo que entra con el PR de operación

Junto con esta guía se abre un PR de backend, en la rama `claude/operacion-backend`, que no cambia el contrato. El detalle queda en la descripción del PR y en `MEMORY.md`.

| Parte | Qué entra | Qué falta para cerrarla |
| --- | --- | --- |
| Principio 4 | El motor redondea mitad hacia arriba en todos lados (`motor.tipos.texto_decimal`), con un test que revisa el código | Nada |
| B-01 | `backend/Dockerfile` con usuario sin privilegios, volumen `/datos` y healthcheck. El job `imagen` de la CI reproduce el ejemplo dorado. En producción exige `IUSIA_URL_FRONTEND` con https | Elegir el proveedor, el proxy con TLS y el dominio |
| B-05 | `X-Request-ID`, registro JSON sin datos personales, cabeceras de seguridad y `no-store` en lo privado | Errores agrupados, métricas y alertas |
| B-06 | Reglas de vencimiento por tabla, `scripts/estado_datos.py` y `degradado` en `/v1/salud` | La descarga automática y el PR de datos programado |
| B-11 | Manifiesto con el SHA-256 de cada CSV y una huella global, registrada al arrancar | Llevar la huella y el commit a cada respuesta (contrato) y a la constancia (B-10) |
| B-25 | `GET /v1/indices/isbic` con los meses definitivos | Las demás herramientas de la tabla |

## 11. Lista de salida

- [ ] B-01 a B-09 terminadas: URL pública, copias con simulacro, alertas, límites, datos automáticos, cobro y legales.
- [ ] B-10 y B-11: constancias selladas con versión del motor y huella de datos.
- [ ] Banco de control validado por el previsionalista (H-02), con los criterios del reajuste típico cerrados.
- [ ] B-17 con al menos la variante *Galleta* validada.
- [ ] Términos, privacidad, `SECURITY.md` y registro de la base publicados.
- [ ] Un mes de beta paga con estudios elegidos, sin incidentes de datos ni resultados corregidos sin aviso.

## Apéndice A · Tablas nuevas

```sql
-- B-10: constancias selladas. Solo INSERT: los triggers rechazan UPDATE y DELETE.
CREATE TABLE constancias (
    id TEXT PRIMARY KEY,                 -- ULID
    estudio_id TEXT NOT NULL REFERENCES estudios(id),
    caso_id TEXT REFERENCES casos(id),
    etapa TEXT NOT NULL,
    endpoint TEXT NOT NULL,              -- p. ej. /v1/liquidacion
    contenido BLOB NOT NULL,             -- solicitud y respuesta canónicas, cifradas
    huella_solicitud TEXT NOT NULL,      -- SHA-256 hex del JSON canónico
    huella_respuesta TEXT NOT NULL,
    version_motor TEXT NOT NULL,
    commit_motor TEXT NOT NULL,
    version_datos TEXT NOT NULL,
    huella_datos TEXT NOT NULL,
    creada TEXT NOT NULL,                -- ISO 8601 UTC
    usuario_id TEXT NOT NULL REFERENCES usuarios(id),
    huella_anterior TEXT NOT NULL,       -- de la constancia previa del estudio; ceros en la primera
    huella_registro TEXT NOT NULL UNIQUE,
    firma TEXT NOT NULL                  -- Ed25519 sobre huella_registro, base64
);
CREATE INDEX constancias_caso ON constancias (caso_id, etapa, creada);
CREATE TRIGGER constancias_sin_cambios BEFORE UPDATE ON constancias
    BEGIN SELECT RAISE(ABORT, 'Las constancias no se modifican.'); END;
CREATE TRIGGER constancias_sin_borrado BEFORE DELETE ON constancias
    BEGIN SELECT RAISE(ABORT, 'Las constancias no se borran.'); END;

-- B-09: auditoría de accesos, sin contenido.
CREATE TABLE auditoria (
    id INTEGER PRIMARY KEY,
    estudio_id TEXT NOT NULL,
    usuario_id TEXT,
    accion TEXT NOT NULL,                -- leer_caso, calcular, exportar, borrar...
    recurso TEXT NOT NULL,
    momento TEXT NOT NULL,
    id_solicitud TEXT                    -- X-Request-ID
);

-- B-08: pagos y eventos del proveedor (idempotencia por evento).
CREATE TABLE pagos (
    id TEXT PRIMARY KEY,
    estudio_id TEXT NOT NULL REFERENCES estudios(id),
    proveedor TEXT NOT NULL,
    referencia TEXT NOT NULL UNIQUE,
    estado TEXT NOT NULL,
    importe TEXT NOT NULL,               -- decimal como texto
    periodo_desde TEXT NOT NULL,
    periodo_hasta TEXT NOT NULL,
    factura_cae TEXT,
    creado TEXT NOT NULL
);
CREATE TABLE eventos_pago (
    evento_id TEXT PRIMARY KEY,          -- id del proveedor: un evento repetido no se procesa dos veces
    recibido TEXT NOT NULL,
    tipo TEXT NOT NULL,
    procesado INTEGER NOT NULL DEFAULT 0
);
```

El borrado definitivo de B-09 no choca con la regla de solo agregar: se borra el estudio entero con sus constancias, con un procedimiento de mantenimiento que desactiva el trigger dentro de la misma transacción y deja un registro de la baja.

## Apéndice B · Formato de la constancia

```json
{
  "id": "01JEXAMPLE0000000000000000",
  "codigo_verificacion": "01JEXAMPLE-7F3K9Q2M",
  "etapa": "liquidacion",
  "endpoint": "/v1/liquidacion",
  "creada": "2027-01-15T14:03:22Z",
  "version_motor": "1.4.2",
  "commit_motor": "4ac9e5e",
  "version_datos": "2027-01",
  "huella_datos": "sha256:…",
  "huella_solicitud": "sha256:…",
  "huella_respuesta": "sha256:…",
  "huella_anterior": "sha256:…",
  "huella_registro": "sha256:…",
  "firma": "ed25519:…",
  "criterios": [
    { "id": "TOPE_RAPISARDA_15", "estado": "validado" },
    { "id": "MOVILIDAD_GALLETA", "estado": "pendiente", "issue": 0 }
  ]
}
```

## Apéndice C · Variables de entorno nuevas

| Variable | Tarea | Uso |
| --- | --- | --- |
| `IUSIA_COMMIT` | B-11 | SHA del commit de la imagen. Lo fija la CI |
| `IUSIA_CLAVE_FIRMA` | B-10 | Clave privada Ed25519 en base64. Aparte de la base y de `IUSIA_CLAVE_DATOS` |
| `IUSIA_LIMITE_CALCULOS` | B-04 | Solicitudes por minuto por IP en los cálculos |
| `IUSIA_PAGOS_*` | B-08 | Credenciales y secreto de firma del proveedor de pagos |
| `IUSIA_FACTURACION_*` | B-08 | Credenciales del servicio de facturación |
| `IUSIA_RETENCION_DIAS` | B-09 | Días que se guarda un caso archivado |
| `FORWARDED_ALLOW_IPS` | B-01 | IP del proxy inverso, para que uvicorn confíe en `X-Forwarded-For` |

## Apéndice D · Issues de criterio para abrir

| Issue | Tarea | Pregunta para el humano |
| --- | --- | --- |
| Movilidad tras la Ley 27.609 | B-17 | Qué fórmula, índices, pesos, rezago y periodicidad usa cada cámara. Si se excluyen bonos y cómo se empalma con el DNU 274/2024 |
| Autónomos | B-21 | Cómo se aplican *Makler*, *Vergara* y *Liechtenstein* en el cálculo y en la liquidación |
| Régimen de la Ley 18.037 | B-22 | Fórmula del haber, topes y alcance de *Sánchez* y *Elliff* para altas y pensiones derivadas |
| PBU | B-23 | Qué resuelven *Vargas*, *Marinati* y *Bruzzo* y cuándo hay confiscatoriedad |
| Ganancias | B-24 | Imputación del retroactivo, deducciones y alcance de *García* |
| Reconstrucción de cobrados | B-19 | Redondeo hacia atrás y tratamiento del haber mínimo |
| Fecha óptima de cese | B-27 | Qué se maximiza: haber inicial, haber a una fecha o total cobrado esperado |
