# Guía: crear el cliente de Google para el ingreso con Google

> Para el humano. El contrato es T-88 (#259) y el backend, T-89 (#260). Sin estas variables, el servidor funciona igual: el acceso no muestra «Continuar con Google» y `GET /v1/cuentas/google` responde 404 `NO_DISPONIBLE`.

## 1. Qué hace falta

El ingreso con Google usa el flujo Authorization Code del lado del servidor: el navegador va a Google y vuelve al **backend**, que canjea el código con el secreto del cliente. Por eso Google necesita saber una sola cosa con precisión: la URI de retorno del backend.

| Variable | Valor | Dónde va |
| --- | --- | --- |
| `IUSIA_GOOGLE_CLIENT_ID` | El ID del cliente, `…apps.googleusercontent.com` | Entorno del backend. No es secreto |
| `IUSIA_GOOGLE_CLIENT_SECRET` | El secreto del cliente | **Solo** en el gestor de secretos del servidor, junto a `IUSIA_CLAVE_DATOS`. Nunca en el repositorio, en el frontend, en un correo ni en un chat |
| `IUSIA_GOOGLE_URL_RETORNO` | `https://<backend>/v1/cuentas/google/retorno` | Entorno del backend. Tiene que ser idéntica a la registrada en Google |
| `IUSIA_URL_FRONTEND` | `https://<frontend>` | Ya existe: a dónde vuelve la persona después de ingresar |

Las tres variables de Google van juntas: con una o dos, el backend no arranca y dice cuál falta. En producción, la URI de retorno tiene que empezar con `https://`.

## 2. En Google Cloud

1. Entrá a [console.cloud.google.com](https://console.cloud.google.com) con la cuenta de Google del estudio y creá un proyecto (por ejemplo, «Iusia»), o elegí uno.
2. Abrí **Google Auth Platform** (antes «APIs y servicios → Pantalla de consentimiento de OAuth») y completá:
   - **Branding:** nombre de la aplicación «Iusia», correo de asistencia y, si querés, el logo. Es lo que ve la persona en la pantalla de Google.
   - **Dominios autorizados:** el dominio del frontend y el del backend (por ejemplo, `iusia.com.ar`).
   - **Público (Audience):** «Externo». Mientras esté «En prueba», solo pueden ingresar los usuarios de prueba que sumes ahí. Para abrirlo a todos, «Publicar la app».
   - **Acceso a datos (Data access):** solo `openid`, `.../auth/userinfo.email` y `.../auth/userinfo.profile`. Son permisos básicos: Iusia no pide nada más (ni Drive, ni Gmail, ni contactos).
3. En **Clientes**, «Crear cliente»:
   - **Tipo de aplicación:** «Aplicación web». Nombre: «Iusia web».
   - **Orígenes autorizados de JavaScript:** no hacen falta, porque el navegador no habla con Google por JavaScript. Si querés completarlos igual, el origen del frontend (`https://<frontend>`).
   - **URI de redireccionamiento autorizados:** la de producción, `https://<backend>/v1/cuentas/google/retorno`. Tiene que coincidir carácter por carácter con `IUSIA_GOOGLE_URL_RETORNO`: esquema, dominio, puerto y sin barra al final. Si el frontend sirve `/v1` en el mismo dominio (un proxy), el `<backend>` es ese mismo dominio.
   - Para probar en una PC con Google de verdad, sumá también `http://localhost:8000/v1/cuentas/google/retorno` (Google acepta `http` solo para `localhost`). Conviene un cliente aparte para desarrollo, así producción no tiene URIs locales.
4. Al crearlo, Google muestra el **ID del cliente** y el **secreto**. Copiá el ID a `IUSIA_GOOGLE_CLIENT_ID`. Guardá el secreto directamente en el gestor de secretos del servidor como `IUSIA_GOOGLE_CLIENT_SECRET`. Si se pierde o se filtra, creá un secreto nuevo en el mismo cliente y borrá el anterior.

## 3. En el servidor

Con Docker, como en `backend/README.md`, sumá las tres variables al resto:

```powershell
docker run -e IUSIA_GOOGLE_CLIENT_ID=... -e IUSIA_GOOGLE_CLIENT_SECRET=... -e IUSIA_GOOGLE_URL_RETORNO=https://<backend>/v1/cuentas/google/retorno ... iusia-backend
```

El secreto, mejor desde el gestor de secretos que escrito en la línea de comandos. Para comprobar: `GET https://<backend>/v1/cuentas/metodos` tiene que responder `{"contrasena": true, "google": true}`.

## 4. Probar en local sin Google

`backend/scripts/google_falso.py` imita la pantalla de cuentas y el endpoint de tokens con cuentas ficticias (Sofía, Laura y una con el correo sin verificar). Desde `backend/`, en una terminal:

```powershell
$env:IUSIA_GOOGLE_CLIENT_ID = 'cliente-falso.apps.googleusercontent.test'; $env:IUSIA_GOOGLE_CLIENT_SECRET = 'secreto-falso-solo-local'; $env:IUSIA_GOOGLE_URL_RETORNO = 'http://localhost:8000/v1/cuentas/google/retorno'; .venv\Scripts\python -m scripts.google_falso --puerto 4300
```

Y en otra, el backend con las mismas variables más los dos endpoints del falso:

```powershell
$env:IUSIA_GOOGLE_CLIENT_ID = 'cliente-falso.apps.googleusercontent.test'; $env:IUSIA_GOOGLE_CLIENT_SECRET = 'secreto-falso-solo-local'; $env:IUSIA_GOOGLE_URL_RETORNO = 'http://localhost:8000/v1/cuentas/google/retorno'; $env:IUSIA_GOOGLE_URL_AUTORIZACION = 'http://localhost:4300/o/oauth2/v2/auth'; $env:IUSIA_GOOGLE_URL_TOKENS = 'http://localhost:4300/token'; .venv\Scripts\python -m uvicorn api.main:app --port 8000
```

Esos valores son de prueba y solo sirven en `localhost`: en producción el backend no acepta endpoints sin `https`. El frontend, con `IUSIA_CASOS=api` e `IUSIA_API_URL=http://localhost:8000`, muestra el botón.

## 5. Cuando algo falla

| Lo que se ve | Por qué |
| --- | --- |
| Google dice `redirect_uri_mismatch` | La URI registrada en el cliente no es idéntica a `IUSIA_GOOGLE_URL_RETORNO` |
| Google dice `access_blocked` o que la app no está verificada | La app está «En prueba» y la cuenta no es usuaria de prueba, o pide permisos que no son los básicos |
| El acceso dice que el ingreso venció o empezó en otro navegador (`GOOGLE_ESTADO_INVALIDO`) | Pasaron más de 10 minutos, el navegador bloquea cookies, o el ingreso empezó en `127.0.0.1` y volvió a `localhost` (son sitios distintos para las cookies) |
| `GOOGLE_FALLO` | El secreto no es el del cliente, el reloj del servidor está muy desfasado o Google no respondió. El registro del backend (`iusia.google`) dice cuál |
| `GOOGLE_CORREO_SIN_VERIFICAR` | La cuenta de Google no verificó su correo |

## 6. Cómo vincula las cuentas

- Primero por la identidad de Google (`sub`), que no cambia aunque cambie el correo. En la base queda solo su SHA-256.
- Si no hay ninguna, por el correo verificado: una cuenta con contraseña suma Google y conserva la contraseña. Si esa cuenta nunca había verificado el correo, la contraseña se descarta antes de vincular, porque pudo crearla otra persona.
- Si no hay ninguna, crea la cuenta ya verificada, con su estudio y los 30 días de prueba.
- Una cuenta creada con Google no tiene contraseña. Puede crear una desde `/cuenta` y darse de baja escribiendo su correo, en los dos casos con un ingreso de los últimos 10 minutos.
