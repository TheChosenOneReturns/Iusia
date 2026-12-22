"""Cifrado, contraseñas, límite de intentos, correo y configuración de la persistencia (T-34)."""

import pytest

from api.config import Configuracion
from api.correo import CorreoSmtp, Mensaje, correo_desde_entorno
from api.limites import Limitador
from api.main import crear_app
from persistencia import Almacen, Cifrador
from persistencia.base import MIGRACIONES
from persistencia.cifrado import ClaveInvalida, generar_clave
from persistencia.secretos import hashear_contrasena, verificar_contrasena
from persistencia.sellos import generar_clave_firma
from tests.conftest import CLAVE_DE_PRUEBA


def test_cifrado_ida_y_vuelta_atado_a_su_lugar():
    cifrador = Cifrador(CLAVE_DE_PRUEBA)
    valor = {"cuil": "20-00000000-1", "montos": ["1253182.22"]}

    cifrado = cifrador.cifrar(valor, "caso_abc123:borrador")

    assert cifrador.descifrar(cifrado, "caso_abc123:borrador") == valor
    assert cifrado != cifrador.cifrar(valor, "caso_abc123:borrador")  # nonce distinto
    with pytest.raises(ValueError):
        cifrador.descifrar(cifrado, "caso_otro999:borrador")
    with pytest.raises(ValueError):
        Cifrador(generar_clave()).descifrar(cifrado, "caso_abc123:borrador")


@pytest.mark.parametrize("clave", ["no-es-base64!!", "c2hvcnQ="])
def test_clave_invalida(clave):
    with pytest.raises(ClaveInvalida):
        Cifrador(clave)


def test_contrasenas():
    guardado = hashear_contrasena("contrasena-ficticia-2026", n=2**10)

    assert verificar_contrasena("contrasena-ficticia-2026", guardado)
    assert not verificar_contrasena("otra-contrasena", guardado)
    assert not verificar_contrasena("contrasena-ficticia-2026", "md5$roto")
    assert guardado != hashear_contrasena("contrasena-ficticia-2026", n=2**10)


def test_limitador():
    ahora = [0.0]
    limitador = Limitador(reloj=lambda: ahora[0])
    for _ in range(3):
        assert limitador.espera("clave", 3, 60) is None
        limitador.registrar("clave")

    assert limitador.espera("clave", 3, 60) == 60
    ahora[0] = 59.5
    assert limitador.espera("clave", 3, 60) == 1
    ahora[0] = 60.0
    assert limitador.espera("clave", 3, 60) is None


def test_almacen_no_crea_la_base_hasta_usarla(tmp_path):
    ruta = tmp_path / "sub" / "iusia.sqlite3"
    almacen = Almacen(ruta)
    assert not ruta.exists()

    with almacen.transaccion() as con:
        version = con.execute("PRAGMA user_version").fetchone()[0]

    assert ruta.exists()
    assert version == len(MIGRACIONES)


def test_clave_de_desarrollo_junto_a_la_base(tmp_path, config, correo):
    sin_clave = Configuracion(
        **{**config.__dict__, "clave_datos": None, "ruta_base_datos": tmp_path / "b.sqlite3"}
    )
    servicios = crear_app(sin_clave, correo=correo).state.servicios

    primera = servicios.cifrador
    assert (tmp_path / "clave-datos.dev").exists()
    otra = crear_app(sin_clave, correo=correo).state.servicios.cifrador
    assert otra.descifrar(primera.cifrar({"a": 1}, "x"), "x") == {"a": 1}


def test_produccion_exige_clave_y_smtp(config, monkeypatch):
    produccion = Configuracion(**{**config.__dict__, "entorno": "produccion", "clave_datos": None})
    with pytest.raises(RuntimeError, match="IUSIA_CLAVE_DATOS"):
        crear_app(produccion)

    monkeypatch.delenv("IUSIA_SMTP_HOST", raising=False)
    with pytest.raises(RuntimeError, match="IUSIA_SMTP_HOST"):
        correo_desde_entorno("produccion")


def test_produccion_exige_un_frontend_https(config, correo):
    base = {**config.__dict__, "entorno": "produccion"}
    with pytest.raises(RuntimeError, match="IUSIA_URL_FRONTEND"):
        crear_app(Configuracion(**base), correo=correo)

    https = Configuracion(
        **base | {"url_frontend": "https://app.iusia.test", "clave_firma": generar_clave_firma()}
    )
    app = crear_app(https, correo=correo)
    assert app.state.servicios.config.entorno == "produccion"


def test_correo_por_smtp(monkeypatch):
    enviados = []

    class SmtpFalso:
        def __init__(self, host, puerto, timeout):
            enviados.append(("conexion", host, puerto))

        def __enter__(self):
            return self

        def __exit__(self, *_):
            return False

        def starttls(self):
            enviados.append(("starttls",))

        def login(self, usuario, contrasena):
            enviados.append(("login", usuario))

        def send_message(self, mensaje):
            enviados.append(("mensaje", mensaje["To"], mensaje["Subject"]))

    monkeypatch.setattr("api.correo.smtplib.SMTP", SmtpFalso)
    monkeypatch.setenv("IUSIA_SMTP_HOST", "smtp.ejemplo.test")
    monkeypatch.setenv("IUSIA_SMTP_USUARIO", "iusia")
    correo = correo_desde_entorno("produccion")
    assert isinstance(correo, CorreoSmtp)

    correo.enviar(Mensaje("laura@ejemplo.test", "Asunto ficticio", "Texto"))

    assert enviados == [
        ("conexion", "smtp.ejemplo.test", 587),
        ("starttls",),
        ("login", "iusia"),
        ("mensaje", "laura@ejemplo.test", "Asunto ficticio"),
    ]
