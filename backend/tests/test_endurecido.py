"""Lo que encontró la prueba de seguridad del servidor (T-252): que no vuelva."""

import json
import logging

import pytest

from api import correo as correos
from api.correo import CorreoEnRegistro
from api.cuerpo import MAX_CUERPO
from api.limites import VENTANA_MAXIMA, Limitador
from api.problemas import FUERA_DE_EPOCA, NO_SE_GUARDA
from tests.ayudas_sesion import CONTRASENA, crear_titular, nuevo_cliente
from tests.contrato import ejemplo


@pytest.fixture
def titular(app, correo):
    return crear_titular(app, correo)[0]


def alta(direccion: str, **mas) -> dict:
    datos = {"nombre": "Ana", "correo": direccion, "contrasena": CONTRASENA}
    return datos | {"acepta_terminos": True} | mas


# --- Averiguar quién tiene cuenta -----------------------------------------------------------


@pytest.mark.parametrize("ruta", ["/v1/cuentas/recuperacion", "/v1/cuentas/verificacion"])
def test_el_correo_sale_despues_de_responder(app, correo, cliente, monkeypatch, ruta):
    """Si saliera antes, lo que tarda diría que hay una cuenta con esa dirección."""
    cliente.post("/v1/cuentas", json=alta("ana@ejemplo.test"))
    pasos = []
    monkeypatch.setattr(CorreoEnRegistro, "enviar", lambda *_: pasos.append("correo"))

    async def con_aviso(scope, receive, send):
        async def enviar(mensaje):
            await send(mensaje)
            if mensaje["type"] == "http.response.body" and not mensaje.get("more_body"):
                pasos.append("respuesta")

        await app(scope, receive, enviar)

    otro = nuevo_cliente(con_aviso)
    assert otro.post(ruta, json={"correo": "ana@ejemplo.test"}).status_code == 202
    assert pasos == ["respuesta", "correo"]


def test_el_alta_calcula_la_contrasena_aunque_la_cuenta_exista(cliente, monkeypatch):
    veces = []
    monkeypatch.setattr(
        "api.cuentas.hashear_contrasena", lambda *a: veces.append(a) or "scrypt$ficticio"
    )
    for _ in range(2):
        assert cliente.post("/v1/cuentas", json=alta("ana@ejemplo.test")).status_code == 202
    assert len(veces) == 2


def test_si_el_correo_falla_queda_registrado_sin_la_direccion(cliente, monkeypatch, caplog):
    def falla(*_):
        raise OSError("sin conexión")

    monkeypatch.setattr(CorreoEnRegistro, "enviar", falla)
    with caplog.at_level(logging.ERROR, logger="iusia.correo"):
        assert cliente.post("/v1/cuentas", json=alta("ana@ejemplo.test")).status_code == 202
    lineas = [r.getMessage() for r in caplog.records if r.name == "iusia.correo"]
    assert lineas == ["No se pudo enviar un correo: Confirmá tu correo en Iusia"]


# --- Fuerza bruta -----------------------------------------------------------------------------


def ingresar(app, direccion: str, contrasena: str, desde: str) -> int:
    datos = {"correo": direccion, "contrasena": contrasena}
    cliente = nuevo_cliente(app)
    cliente._transport.client = (desde, 1234)
    return cliente.post("/v1/sesion", json=datos).status_code


def test_equivocarse_desde_otro_lugar_no_deja_afuera_a_la_persona(app, correo):
    crear_titular(app, correo)
    malos = [ingresar(app, "laura@ejemplo.test", "equivocada", "198.51.100.7") for _ in range(6)]
    assert malos == [401] * 5 + [429]
    assert ingresar(app, "laura@ejemplo.test", CONTRASENA, "203.0.113.5") == 200


def test_probar_desde_muchos_lugares_tambien_se_corta(app, correo):
    crear_titular(app, correo)
    estados = [
        ingresar(app, "laura@ejemplo.test", "equivocada", f"198.51.100.{n // 5}") for n in range(51)
    ]
    assert estados == [401] * 50 + [429]


def test_preguntar_no_ocupa_memoria_y_lo_viejo_se_olvida():
    ahora = [0.0]
    limitador = Limitador(reloj=lambda: ahora[0])
    for n in range(1000):
        assert limitador.espera(f"nadie-{n}", 5, 60) is None
    assert len(limitador._intentos) == 0
    limitador.registrar("vieja")
    ahora[0] = VENTANA_MAXIMA + 1
    limitador.registrar("nueva")
    assert list(limitador._intentos) == ["nueva"]


# --- Cuerpos ----------------------------------------------------------------------------------


def en_partes(total: int):
    """Sin `Content-Length`: httpx manda un generador con `Transfer-Encoding: chunked`."""
    parte = b"a" * 65536
    yield b'{"correo":"'
    for _ in range(total // len(parte) + 1):
        yield parte


def test_un_cuerpo_que_no_dice_cuanto_mide_tambien_tiene_tope(cliente):
    respuesta = cliente.post(
        "/v1/sesion", content=en_partes(MAX_CUERPO), headers={"Content-Type": "application/json"}
    )
    assert respuesta.status_code == 422
    assert respuesta.json() == {
        "codigo": "SOLICITUD_INVALIDA",
        "mensaje": "La solicitud supera los 4 MiB.",
    }


def test_un_archivo_de_mas_de_4_mib_se_puede_verificar(cliente):
    """El contrato admite 10 MB; antes lo frenaba el tope general."""
    ruta = "/v1/verificacion/ABCDEFGH12/documento"
    respuesta = cliente.post(ruta, content=b"x" * (MAX_CUERPO + 1))
    assert respuesta.status_code == 404
    respuesta = cliente.post(ruta, content=b"x" * (10 * 1024 * 1024 + 1))
    assert respuesta.json()["mensaje"] == "El archivo pesa más de 10 MB."


@pytest.mark.parametrize("valor", ["NaN", "Infinity", "1e999999", '"\\ud800"', '{"b":[-Infinity]}'])
def test_lo_que_json_no_admite_no_se_guarda(titular, valor):
    """Se guardaba y después el caso no se podía abrir más."""
    cuerpo = '{"nombre":"Caso","tramite":"movilidad","borrador":{"a":VALOR}}'.replace(
        "VALOR", valor
    )
    json_ = {"Content-Type": "application/json"}
    respuesta = titular.post("/v1/casos", content=cuerpo.encode(), headers=json_)
    assert respuesta.status_code == 422
    assert respuesta.json()["detalles"] == [{"campo": "borrador", "problema": NO_SE_GUARDA}]
    assert titular.get("/v1/casos").json()["casos"] == []


# --- Nombres que viajan en un correo ------------------------------------------------------------


def test_un_nombre_va_en_una_linea(titular, correo):
    respuesta = titular.patch("/v1/estudio", json={"nombre": "Estudio\r\nBcc: x\u2028y"})
    assert respuesta.json()["nombre"] == "Estudio Bcc: x y"
    titular.post("/v1/estudio/invitaciones", json={"correo": "tomas@ejemplo.test"})
    assert "\n" not in correo.enviados[-1].asunto


@pytest.mark.parametrize(
    "nombre", ["Premio: https://malo.test", "Entrá a malo.test", "www malo", "a@malo", "x" * 90]
)
def test_un_nombre_que_parece_una_direccion_no_se_cita(nombre):
    """Si se citara, cualquiera podría mandar su enlace a quien quiera con el correo de Iusia."""
    for mensaje in (
        correos.verificacion("ana@ejemplo.test", nombre, "https://iusia.test/v"),
        correos.recuperacion("ana@ejemplo.test", nombre, "https://iusia.test/v"),
        correos.cuenta_existente("ana@ejemplo.test", nombre, "https://iusia.test/v"),
        correos.invitacion("ana@ejemplo.test", nombre, nombre, "https://iusia.test/v"),
    ):
        assert nombre not in mensaje.texto + mensaje.asunto
        assert "malo" not in mensaje.texto + mensaje.asunto


def test_un_nombre_comun_si_se_cita():
    mensaje = correos.verificacion("ana@ejemplo.test", "Dra. M. José Núñez-O'Ryan", "https://x")
    assert mensaje.texto.startswith("Hola, Dra. M. José Núñez-O'Ryan.")


# --- Años imposibles ----------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("ruta", "archivo", "cambio"),
    [
        ("haber-inicial", "haber-inicial", {"fecha_cese": "0001-01-01"}),
        ("moratoria", "moratoria", {"fecha_solicitud": "9999-12-31"}),
        ("liquidacion", "liquidacion", {"fecha_liquidacion": "9999-12-31"}),
        ("liquidacion", "liquidacion", {"periodo_alta": "9999-12"}),
        ("haberes-cobrados", "haberes-cobrados", {"hasta": "9999-12"}),
    ],
)
def test_un_anio_imposible_se_rechaza(cliente, ruta, archivo, cambio):
    """Antes se caía o contaba mes por mes hasta el año 9999."""
    respuesta = cliente.post(f"/v1/{ruta}", json=ejemplo(f"{archivo}.solicitud.json") | cambio)
    assert respuesta.status_code == 422
    campo = next(iter(cambio))
    assert {"campo": campo, "problema": FUERA_DE_EPOCA} in respuesta.json()["detalles"]
    assert json.dumps(respuesta.json())
