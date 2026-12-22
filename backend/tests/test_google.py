"""Ingreso con Google (T-88 y T-89) contra contracts/openapi.yaml, con un Google falso.

El Google falso (`scripts/google_falso.py`) hace de pantalla de cuentas y de endpoint de tokens:
valida el cliente, la URI de retorno y PKCE, y entrega ID tokens con cuentas ficticias.
"""

import dataclasses
import sqlite3
from datetime import date, timedelta
from urllib.parse import parse_qs, urlsplit

import pytest

from api.main import crear_app
from api.oidc import FalloProveedor, IdentidadExterna, desafio_pkce, validar_id_token
from persistencia.secretos import hash_token
from scripts.google_falso import CuentaFalsa, GoogleFalso
from tests.ayudas_sesion import (
    CONTRASENA,
    Reloj,
    crear_titular,
    nuevo_cliente,
    token_del_ultimo_correo,
)
from tests.contrato import ejemplo, errores_contra

CLIENTE = "cliente-de-prueba.apps.googleusercontent.test"
SECRETO = "secreto-de-prueba-solo-tests"
RETORNO = "https://testserver/v1/cuentas/google/retorno"
FRONTEND = "http://localhost:5173"
SOFIA = CuentaFalsa("109876543210000000001", "sofia@ejemplo.test", "Sofía Ficticia")
LAURA = CuentaFalsa("109876543210000000002", "laura@ejemplo.test", "Laura Ficticia")


@pytest.fixture
def config_google(config):
    return dataclasses.replace(
        config,
        google_client_id=CLIENTE,
        google_client_secret=SECRETO,
        google_url_retorno=RETORNO,
    )


@pytest.fixture
def reloj() -> Reloj:
    return Reloj()


@pytest.fixture
def falso(reloj) -> GoogleFalso:
    return GoogleFalso(CLIENTE, SECRETO, RETORNO, reloj=lambda: reloj().timestamp())


@pytest.fixture
def app_google(config_google, correo, reloj, falso):
    app = crear_app(config_google, correo=correo)
    app.state.servicios.reloj = reloj
    app.state.servicios.transporte_google = falso
    return app


def _ir_a_google(cliente, volver="/casos", **parametros):
    consulta = {"volver": volver, **parametros} if volver is not None else parametros
    inicio = cliente.get("/v1/cuentas/google", params=consulta, follow_redirects=False)
    assert inicio.status_code == 302, inicio.text
    return inicio


def ingresar(cliente, falso, cuenta=SOFIA, volver="/casos", **cambios):
    """Todo el viaje: a Google, la persona elige la cuenta y vuelve al retorno."""
    inicio = _ir_a_google(cliente, volver)
    retorno = falso.autorizar(inicio.headers["location"], cuenta, **cambios)
    return cliente.get(retorno, follow_redirects=False)


def _error(respuesta) -> str | None:
    """El código de `/ingresar…#error=<código>`, o `None` si la redirección no es al acceso."""
    destino = urlsplit(respuesta.headers["location"])
    if destino.path != "/ingresar":
        return None
    return parse_qs(destino.fragment)["error"][0]


def _sin_sesion(respuesta, cliente) -> bool:
    return "iusia_sesion=" not in respuesta.headers.get("set-cookie", "") and (
        cliente.get("/v1/sesion").status_code == 401
    )


def _filas(config, sql, *parametros):
    with sqlite3.connect(config.ruta_base_datos) as con:
        return con.execute(sql, parametros).fetchall()


# --- Configuración ------------------------------------------------------------------------------


def test_con_google_configurado_lo_dice(app_google):
    metodos = nuevo_cliente(app_google).get("/v1/cuentas/metodos")

    assert metodos.status_code == 200
    assert metodos.json() == ejemplo("metodos-ingreso.json")


def test_sin_google_configurado_lo_dice_y_no_redirige(cliente):
    metodos = cliente.get("/v1/cuentas/metodos")

    assert metodos.status_code == 200
    assert errores_contra("MetodosIngreso", metodos.json()) == []
    assert metodos.json() == {"contrasena": True, "google": False}
    for ruta in ("/v1/cuentas/google?volver=/casos", "/v1/cuentas/google/retorno?code=x&state=y"):
        respuesta = cliente.get(ruta, follow_redirects=False)
        assert respuesta.status_code == 404
        assert respuesta.json() == ejemplo("error-google-no-disponible.json")


def test_la_configuracion_va_completa_y_en_produccion_con_https(config, config_google):
    with pytest.raises(RuntimeError, match="IUSIA_GOOGLE_CLIENT_SECRET"):
        crear_app(dataclasses.replace(config, google_client_id=CLIENTE))
    produccion = dataclasses.replace(
        config_google,
        entorno="produccion",
        url_frontend="https://iusia.ejemplo.test",
        clave_firma="MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY",
        google_url_retorno="http://iusia.ejemplo.test/v1/cuentas/google/retorno",
    )
    with pytest.raises(RuntimeError, match="https"):
        crear_app(produccion)
    assert SECRETO not in repr(config_google)


# --- Ida a Google -------------------------------------------------------------------------------


def test_la_ida_lleva_pkce_state_y_nonce_y_una_cookie_cifrada(app_google):
    cliente = nuevo_cliente(app_google)

    inicio = _ir_a_google(cliente, correo=" Sofia@Ejemplo.test ")

    destino = urlsplit(inicio.headers["location"])
    consulta = {k: v[0] for k, v in parse_qs(destino.query).items()}
    assert f"{destino.scheme}://{destino.netloc}{destino.path}" == (
        "https://accounts.google.com/o/oauth2/v2/auth"
    )
    assert consulta["client_id"] == CLIENTE
    assert consulta["redirect_uri"] == RETORNO
    assert consulta["response_type"] == "code"
    assert consulta["scope"] == "openid email profile"
    assert consulta["code_challenge_method"] == "S256"
    assert len(consulta["code_challenge"]) == 43
    assert consulta["prompt"] == "select_account"
    assert consulta["login_hint"] == "sofia@ejemplo.test"
    assert len(consulta["state"]) >= 43 and len(consulta["nonce"]) >= 43
    assert consulta["state"] != consulta["nonce"]
    cookie = inicio.headers["set-cookie"]
    for atributo in ("iusia_google=", "HttpOnly", "Secure", "SameSite=lax", "Max-Age=600"):
        assert atributo.lower() in cookie.lower()
    assert "Path=/v1/cuentas/google" in cookie
    valor = cliente.cookies.get("iusia_google")
    assert consulta["state"] not in valor and consulta["nonce"] not in valor
    assert inicio.headers["cache-control"] == "no-store"


def test_un_correo_que_no_es_correo_no_se_sugiere(app_google):
    inicio = _ir_a_google(nuevo_cliente(app_google), correo="no es un correo")

    assert "login_hint" not in inicio.headers["location"]


# --- Alta, vínculo y cuentas sin verificar ------------------------------------------------------


def test_alta_nueva_con_google(app_google, config_google, falso):
    cliente = nuevo_cliente(app_google)

    retorno = ingresar(cliente, falso, volver="/casos")

    assert retorno.status_code == 302
    assert retorno.headers["location"] == f"{FRONTEND}/casos"
    cookies = retorno.headers.get_list("set-cookie")
    assert any(c.startswith("iusia_sesion=") and "HttpOnly" in c for c in cookies)
    assert any(c.startswith("iusia_google=") and "Max-Age=0" in c for c in cookies)
    sesion = cliente.get("/v1/sesion").json()
    assert errores_contra("Sesion", sesion) == []
    assert sesion["usuario"]["nombre"] == "Sofía Ficticia"
    assert sesion["usuario"]["correo"] == "sofia@ejemplo.test"
    assert sesion["rol"] == "titular"
    assert sesion["estudio"] == {
        "id": sesion["estudio"]["id"],
        "nombre": "Estudio de Sofía Ficticia",
        "integrantes": 1,
    }
    assert sesion["suscripcion"] == {
        "estado": "prueba",
        "vence": (date(2026, 12, 3) + timedelta(days=30)).isoformat(),
    }
    assert sesion["metodos"] == ["google"]
    # El `sub` queda solo como hash.
    filas = _filas(config_google, "SELECT hash_sujeto FROM identidades")
    assert filas == [(hash_token(SOFIA.sub),)]

    # La segunda vez es la misma cuenta, sin otro estudio.
    otra = nuevo_cliente(app_google)
    assert ingresar(otra, falso).headers["location"] == f"{FRONTEND}/casos"
    assert otra.get("/v1/sesion").json()["usuario"]["id"] == sesion["usuario"]["id"]
    assert _filas(config_google, "SELECT COUNT(*) FROM estudios") == [(1,)]


def test_vincula_por_correo_una_cuenta_verificada_y_conserva_la_contrasena(
    app_google, correo, falso
):
    _, con_contrasena = crear_titular(app_google, correo, direccion=LAURA.correo)
    cliente = nuevo_cliente(app_google)

    retorno = ingresar(cliente, falso, LAURA)

    assert _error(retorno) is None
    sesion = cliente.get("/v1/sesion").json()
    assert sesion["usuario"]["id"] == con_contrasena["usuario"]["id"]
    assert sesion["estudio"]["nombre"] == "Estudio Ficticio"
    assert sesion["metodos"] == ["contrasena", "google"]
    ingreso = {"correo": LAURA.correo, "contrasena": CONTRASENA}
    assert nuevo_cliente(app_google).post("/v1/sesion", json=ingreso).status_code == 200


def test_una_cuenta_sin_verificar_pierde_la_contrasena_antes_de_vincularse(
    app_google, config_google, correo, falso
):
    # Alguien crea la cuenta con el correo de Sofía, que nunca abre el enlace de verificación.
    previa = {
        "nombre": "Alguien",
        "correo": SOFIA.correo,
        "contrasena": "contrasena-de-otra-persona",
        "acepta_terminos": True,
    }
    assert nuevo_cliente(app_google).post("/v1/cuentas", json=previa).status_code == 202
    verificacion = token_del_ultimo_correo(correo, SOFIA.correo)
    (usuario_id,) = _filas(config_google, "SELECT id FROM usuarios")[0]
    cliente = nuevo_cliente(app_google)

    retorno = ingresar(cliente, falso, SOFIA)

    assert _error(retorno) is None
    sesion = cliente.get("/v1/sesion").json()
    assert sesion["usuario"]["id"] == usuario_id
    assert sesion["metodos"] == ["google"]
    intruso = nuevo_cliente(app_google)
    ingreso = {"correo": SOFIA.correo, "contrasena": "contrasena-de-otra-persona"}
    assert intruso.post("/v1/sesion", json=ingreso).json()["codigo"] == "CREDENCIALES_INVALIDAS"
    confirmacion = intruso.post(
        "/v1/cuentas/verificacion/confirmacion", json={"token": verificacion}
    )
    assert confirmacion.status_code == 410


def test_vincula_por_sub_aunque_cambie_el_correo_de_google(app_google, falso):
    cliente = nuevo_cliente(app_google)
    ingresar(cliente, falso, SOFIA)
    primera = cliente.get("/v1/sesion").json()["usuario"]
    otra = nuevo_cliente(app_google)

    ingresar(otra, falso, dataclasses.replace(SOFIA, correo="sofia.nueva@ejemplo.test"))

    assert otra.get("/v1/sesion").json()["usuario"] == primera


def test_un_correo_sin_verificar_en_google_no_crea_ni_vincula(app_google, config_google, falso):
    cliente = nuevo_cliente(app_google)

    retorno = ingresar(cliente, falso, dataclasses.replace(SOFIA, verificado=False))

    assert _error(retorno) == "GOOGLE_CORREO_SIN_VERIFICAR"
    assert _sin_sesion(retorno, cliente)
    assert _filas(config_google, "SELECT COUNT(*) FROM usuarios") == [(0,)]


def test_la_persona_cancela_en_google(app_google, falso):
    cliente = nuevo_cliente(app_google)
    inicio = _ir_a_google(cliente, "/casos")

    retorno = cliente.get(falso.cancelar(inicio.headers["location"]), follow_redirects=False)

    assert retorno.headers["location"] == (
        f"{FRONTEND}/ingresar?volver=%2Fcasos#error=GOOGLE_CANCELADO"
    )
    assert "iusia_google=" in retorno.headers["set-cookie"]
    assert _sin_sesion(retorno, cliente)


# --- state, nonce, ID token y canje -------------------------------------------------------------


def test_un_state_de_otro_navegador_no_abre_sesion(app_google, falso):
    """CSRF del ingreso: el código y el state de quien ataca, en el navegador de la víctima."""
    atacante = nuevo_cliente(app_google)
    retorno_ajeno = falso.autorizar(_ir_a_google(atacante).headers["location"], LAURA)
    victima = nuevo_cliente(app_google)
    _ir_a_google(victima, "/casos")

    respuesta = victima.get(retorno_ajeno, follow_redirects=False)

    assert _error(respuesta) == "GOOGLE_ESTADO_INVALIDO"
    assert _sin_sesion(respuesta, victima)
    # Sin la cookie del viaje tampoco: ni siquiera se sabe a dónde volver.
    sin_cookie = nuevo_cliente(app_google).get(retorno_ajeno, follow_redirects=False)
    assert sin_cookie.headers["location"] == f"{FRONTEND}/ingresar#error=GOOGLE_ESTADO_INVALIDO"


def test_un_state_cambiado_o_vencido_no_abre_sesion(app_google, falso, reloj):
    cliente = nuevo_cliente(app_google)
    retorno = falso.autorizar(_ir_a_google(cliente).headers["location"], SOFIA)
    cambiado = retorno.replace("state=", "state=x")
    assert _error(cliente.get(cambiado, follow_redirects=False)) == "GOOGLE_ESTADO_INVALIDO"

    cliente = nuevo_cliente(app_google)
    retorno = falso.autorizar(_ir_a_google(cliente).headers["location"], SOFIA)
    reloj.adelantar(minutes=11)
    respuesta = cliente.get(retorno, follow_redirects=False)

    assert _error(respuesta) == "GOOGLE_ESTADO_INVALIDO"
    assert _sin_sesion(respuesta, cliente)


def test_una_cookie_del_viaje_alterada_no_sirve(app_google, falso):
    cliente = nuevo_cliente(app_google)
    retorno = falso.autorizar(_ir_a_google(cliente).headers["location"], SOFIA)
    valor = cliente.cookies.get("iusia_google")
    cliente.cookies.clear()
    cliente.cookies.set(
        "iusia_google", valor[:-8] + "AAAAAAAA", domain="testserver", path="/v1/cuentas/google"
    )

    assert _error(cliente.get(retorno, follow_redirects=False)) == "GOOGLE_ESTADO_INVALIDO"


def test_un_nonce_distinto_no_abre_sesion(app_google, config_google, falso):
    cliente = nuevo_cliente(app_google)

    retorno = ingresar(cliente, falso, nonce="nonce-de-otro-ingreso")

    assert _error(retorno) == "GOOGLE_FALLO"
    assert _sin_sesion(retorno, cliente)
    assert _filas(config_google, "SELECT COUNT(*) FROM usuarios") == [(0,)]


@pytest.mark.parametrize(
    "cambios",
    [
        {"aud": "otro-cliente.apps.googleusercontent.test"},
        {"aud": [CLIENTE, "otro"], "azp": "otro"},
        {"azp": "otro-cliente"},
        {"iss": "https://otro-emisor.test"},
        {"exp": 1_700_000_000},
        {"email": "no-es-un-correo"},
        {"sub": ""},
    ],
    ids=["aud", "azp-con-varias-audiencias", "azp", "iss", "exp", "email", "sub"],
)
def test_un_id_token_invalido_no_abre_sesion(app_google, falso, cambios):
    cliente = nuevo_cliente(app_google)

    retorno = ingresar(cliente, falso, **cambios)

    assert _error(retorno) == "GOOGLE_FALLO"
    assert _sin_sesion(retorno, cliente)


def test_un_codigo_que_google_ya_no_acepta(app_google, falso):
    cliente = nuevo_cliente(app_google)
    retorno = falso.autorizar(_ir_a_google(cliente).headers["location"], SOFIA)
    falso.codigos.clear()

    assert _error(cliente.get(retorno, follow_redirects=False)) == "GOOGLE_FALLO"


def test_el_retorno_sirve_una_sola_vez(app_google, falso):
    cliente = nuevo_cliente(app_google)
    retorno = falso.autorizar(_ir_a_google(cliente).headers["location"], SOFIA)
    assert _error(cliente.get(retorno, follow_redirects=False)) is None

    otra_vez = cliente.get(retorno, follow_redirects=False)

    assert _error(otra_vez) == "GOOGLE_ESTADO_INVALIDO"


def test_el_falso_rechaza_un_verificador_pkce_ajeno(falso):
    """El backend manda su verificador; si no fuera el del desafío, Google no canjearía."""
    url = (
        "https://accounts.google.com/o/oauth2/v2/auth?client_id="
        f"{CLIENTE}&redirect_uri={RETORNO}&response_type=code&scope=openid+email+profile"
        f"&state=s&nonce=n&code_challenge={desafio_pkce('verificador-correcto' * 3)}"
        "&code_challenge_method=S256"
    )
    codigo = parse_qs(urlsplit(falso.autorizar(url, SOFIA)).query)["code"][0]
    datos = {
        "grant_type": "authorization_code",
        "code": codigo,
        "redirect_uri": RETORNO,
        "client_id": CLIENTE,
        "client_secret": SECRETO,
        "code_verifier": "verificador-ajeno" * 3,
    }
    with pytest.raises(FalloProveedor, match="invalid_grant"):
        falso("https://oauth2.googleapis.com/token", datos)


def test_validar_id_token_acepta_las_variantes_de_google(reloj):
    ahora = reloj()
    base = {
        "iss": "accounts.google.com",
        "aud": [CLIENTE],
        "sub": "1",
        "email": " Sofia@Ejemplo.test",
        "email_verified": "true",
        "nonce": "n",
        "iat": int(ahora.timestamp()),
        "exp": int(ahora.timestamp()) + 30,
    }

    identidad = validar_id_token(base, CLIENTE, "n", ahora)

    assert identidad == IdentidadExterna("1", "sofia@ejemplo.test", "sofia")


# --- volver -------------------------------------------------------------------------------------


@pytest.mark.parametrize(
    "volver",
    [
        "https://malicioso.test/robar",
        "//malicioso.test",
        "/\\malicioso.test",
        "javascript:alert(1)",
        "malicioso.test",
        "/casos\r\nSet-Cookie: x=1",
        "/" + "a" * 600,
        "",
        None,
    ],
    ids=[
        "absoluta",
        "protocolo-relativo",
        "barra-invertida",
        "javascript",
        "sin-barra",
        "salto-de-linea",
        "larga",
        "vacia",
        "sin-volver",
    ],
)
def test_volver_malicioso_vuelve_a_inicio(app_google, falso, volver):
    cliente = nuevo_cliente(app_google)

    retorno = ingresar(cliente, falso, volver=volver)

    assert retorno.headers["location"] == f"{FRONTEND}/inicio"


def test_volver_conserva_una_ruta_interna_con_consulta(app_google, falso):
    retorno = ingresar(nuevo_cliente(app_google), falso, volver="/casos/caso_123?etapa=movilidad")

    assert retorno.headers["location"] == f"{FRONTEND}/casos/caso_123?etapa=movilidad"


def test_demasiados_intentos_vuelve_al_acceso(app_google):
    cliente = nuevo_cliente(app_google)
    for _ in range(30):
        _ir_a_google(cliente)

    respuesta = _ir_a_google(cliente)

    assert respuesta.headers["location"] == (
        f"{FRONTEND}/ingresar?volver=%2Fcasos#error=DEMASIADOS_INTENTOS"
    )


# --- Cuentas sin contraseña ---------------------------------------------------------------------


def _con_google(app, falso):
    cliente = nuevo_cliente(app)
    ingresar(cliente, falso, SOFIA)
    sesion = cliente.get("/v1/sesion").json()
    cliente.headers["X-CSRF-Token"] = sesion["csrf"]
    return cliente, sesion


def test_ingresar_con_contrasena_en_una_cuenta_sin_contrasena(app_google, falso):
    _con_google(app_google, falso)

    for intento in ("x", "cualquier-cosa-2026"):
        datos = {"correo": SOFIA.correo, "contrasena": intento}
        respuesta = nuevo_cliente(app_google).post("/v1/sesion", json=datos)
        assert respuesta.status_code == 401
        assert respuesta.json() == ejemplo("error-credenciales-invalidas.json")


def test_una_cuenta_sin_contrasena_crea_una_con_una_sesion_reciente(app_google, falso, reloj):
    cliente, _ = _con_google(app_google, falso)
    reloj.adelantar(minutes=11)
    vieja = cliente.post("/v1/cuenta/contrasena", json={"nueva": "contrasena-propia-2026"})
    assert vieja.status_code == 403
    assert vieja.json() == ejemplo("error-reingreso-requerido.json")

    # Vuelve a ingresar con Google: la sesión nueva es reciente.
    ingresar(cliente, falso, SOFIA)
    cliente.headers["X-CSRF-Token"] = cliente.get("/v1/sesion").json()["csrf"]
    creada = cliente.post("/v1/cuenta/contrasena", json={"nueva": "contrasena-propia-2026"})

    assert creada.status_code == 204
    assert cliente.get("/v1/sesion").json()["metodos"] == ["contrasena", "google"]
    ingreso = {"correo": SOFIA.correo, "contrasena": "contrasena-propia-2026"}
    assert nuevo_cliente(app_google).post("/v1/sesion", json=ingreso).status_code == 200
    # Ahora tiene contraseña: cambiarla pide la actual.
    sin_actual = cliente.post("/v1/cuenta/contrasena", json={"nueva": "otra-contrasena-2027"})
    assert sin_actual.json()["codigo"] == "CONTRASENA_INCORRECTA"


def test_baja_de_una_cuenta_sin_contrasena(app_google, config_google, falso, reloj):
    cliente, sesion = _con_google(app_google, falso)

    otro_correo = cliente.post("/v1/cuenta/baja", json={"correo": "otra@ejemplo.test"})
    sin_correo = cliente.post("/v1/cuenta/baja", json={"contrasena": "lo-que-sea"})
    for respuesta in (otro_correo, sin_correo):
        assert respuesta.status_code == 403
        assert respuesta.json() == ejemplo("error-confirmacion-incorrecta.json")
    reloj.adelantar(minutes=11)
    vieja = cliente.post("/v1/cuenta/baja", json={"correo": " SOFIA@ejemplo.test "})
    assert vieja.json()["codigo"] == "REINGRESO_REQUERIDO"

    ingresar(cliente, falso, SOFIA)
    cliente.headers["X-CSRF-Token"] = cliente.get("/v1/sesion").json()["csrf"]
    baja = cliente.post("/v1/cuenta/baja", json={"correo": "sofia@ejemplo.test"})

    assert baja.status_code == 204
    assert _filas(config_google, "SELECT COUNT(*) FROM identidades") == [(0,)]
    assert _filas(config_google, "SELECT COUNT(*) FROM usuarios") == [(0,)]
    # Con Google otra vez, es una cuenta nueva.
    nueva = nuevo_cliente(app_google)
    ingresar(nueva, falso, SOFIA)
    assert nueva.get("/v1/sesion").json()["usuario"]["id"] != sesion["usuario"]["id"]


def test_el_aviso_de_cuenta_existente_dice_que_se_creo_con_google(app_google, correo, falso):
    _con_google(app_google, falso)
    datos = {
        "nombre": "Sofía",
        "correo": SOFIA.correo,
        "contrasena": "contrasena-ficticia-2026",
        "acepta_terminos": True,
    }

    assert nuevo_cliente(app_google).post("/v1/cuentas", json=datos).status_code == 202

    assert "Continuar con Google" in correo.enviados[-1].texto
