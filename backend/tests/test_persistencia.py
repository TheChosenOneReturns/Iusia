"""Cifrado, contraseñas, límite de intentos, correo y configuración de la persistencia (T-34)."""

import smtplib
import sqlite3
import ssl
from dataclasses import replace

import pytest
from fastapi.testclient import TestClient

from api.config import Configuracion
from api.correo import CorreoSmtp, Mensaje, correo_desde_entorno
from api.limites import Limitador
from api.main import crear_app
from persistencia import Almacen, Cifrador
from persistencia.base import MIGRACIONES
from persistencia.cifrado import ClaveInvalida, generar_clave
from persistencia.secretos import hashear_contrasena, verificar_contrasena
from persistencia.sellos import generar_clave_firma
from scripts import probar_correo
from tests.ayudas_sesion import crear_titular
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


def test_en_produccion_la_base_queda_lista_al_arrancar(config, correo, tmp_path):
    base = config.__dict__ | {
        "entorno": "produccion",
        "url_frontend": "https://app.iusia.test",
        "clave_firma": generar_clave_firma(),
    }
    crear_app(config, correo=correo)
    assert not config.ruta_base_datos.exists(), "en desarrollo, importar la app no crea archivos"

    crear_app(Configuracion(**base), correo=correo)
    with sqlite3.connect(config.ruta_base_datos) as con:
        assert con.execute("PRAGMA user_version").fetchone()[0] == len(MIGRACIONES)

    ocupada = tmp_path / "es-un-archivo"
    ocupada.write_text("no es una carpeta")
    with pytest.raises(OSError):
        crear_app(Configuracion(**base | {"ruta_base_datos": ocupada / "x.db"}), correo=correo)


def test_en_produccion_solo_se_acepta_el_mismo_origen(config, correo, monkeypatch):
    """Sin la variable, una página de localhost no puede pedir nada con la sesión de la persona."""
    monkeypatch.delenv("IUSIA_CORS_ORIGINS", raising=False)
    monkeypatch.setenv("IUSIA_ENTORNO", "desarrollo")
    monkeypatch.delenv("IUSIA_URL_FRONTEND", raising=False)
    assert Configuracion().origenes_cors == ("http://localhost:5173",)
    assert Configuracion().url_frontend == "http://localhost:5173"

    monkeypatch.setenv("IUSIA_ENTORNO", "produccion")
    assert (Configuracion().origenes_cors, Configuracion().url_frontend) == ((), "")
    monkeypatch.setenv("IUSIA_URL_FRONTEND", "https://app.iusia.test/")
    assert Configuracion().url_frontend == "https://app.iusia.test"

    produccion = replace(
        Configuracion(),
        ruta_base_datos=config.ruta_base_datos,
        clave_datos=config.clave_datos,
        clave_firma=generar_clave_firma(),
    )
    cliente = TestClient(crear_app(produccion, correo=correo), base_url="https://app.iusia.test")
    respuesta = cliente.get("/v1/salud", headers={"Origin": "http://localhost:5173"})
    assert respuesta.status_code == 200
    assert "access-control-allow-origin" not in respuesta.headers

    monkeypatch.setenv("IUSIA_CORS_ORIGINS", "https://otra.iusia.test")
    assert Configuracion().origenes_cors == ("https://otra.iusia.test",)


def test_correo_por_smtp(monkeypatch):
    enviados = []

    class SmtpFalso:
        def __init__(self, host, puerto, timeout):
            enviados.append(("conexion", host, puerto))

        def __enter__(self):
            return self

        def __exit__(self, *_):
            return False

        def starttls(self, context):
            # Sin comprobar el certificado, STARTTLS no protege de quien esté en el medio.
            enviados.append(("starttls", context.verify_mode, context.check_hostname))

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
        ("starttls", ssl.CERT_REQUIRED, True),
        ("login", "iusia"),
        ("mensaje", "laura@ejemplo.test", "Asunto ficticio"),
    ]


@pytest.mark.parametrize(
    ("error", "dice"),
    [
        (None, "aceptó el correo"),
        (smtplib.SMTPAuthenticationError(535, b"clave-ficticia incorrecta"), "IUSIA_SMTP_USUARIO"),
        (smtplib.SMTPNotSupportedError("STARTTLS"), "IUSIA_SMTP_PUERTO"),
        (smtplib.SMTPSenderRefused(550, b"no", "x"), "IUSIA_SMTP_REMITENTE"),
        (smtplib.SMTPRecipientsRefused({}), "la dirección de destino"),
        (smtplib.SMTPServerDisconnected("se fue"), "SMTPServerDisconnected"),
        (ssl.SSLCertVerificationError("no vale"), "el certificado"),
        (TimeoutError("tardó demasiado"), "no se pudo conectar"),
    ],
)
def test_probar_el_correo_dice_que_revisar(error, dice, monkeypatch, capsys):
    def enviar(self, mensaje):
        assert mensaje.para == "vos@ejemplo.test"
        if error:
            raise error

    monkeypatch.setattr(CorreoSmtp, "enviar", enviar)
    monkeypatch.setenv("IUSIA_SMTP_HOST", "smtp.ejemplo.test")
    monkeypatch.setattr("sys.argv", ["probar_correo", "vos@ejemplo.test"])
    if error is None:
        probar_correo.main()
        texto = capsys.readouterr().out
    else:
        with pytest.raises(SystemExit) as salida:
            probar_correo.main()
        texto = str(salida.value)
        assert texto.startswith("El correo no salió: smtp.ejemplo.test ")
    assert dice in texto and "clave-ficticia" not in texto


def test_publicada_en_su_dominio_deja_guardar_y_solo_desde_ahi(config, correo, monkeypatch):
    """El navegador manda `Origin` también al mismo dominio: sin aceptarlo, no se guarda nada."""
    for variable in ("IUSIA_CORS_ORIGINS", "IUSIA_ENTORNO"):
        monkeypatch.delenv(variable, raising=False)
    monkeypatch.setenv("IUSIA_ENTORNO", "produccion")
    monkeypatch.setenv("IUSIA_URL_FRONTEND", "https://App.Iusia.test/")
    publicada = replace(
        Configuracion(),
        ruta_base_datos=config.ruta_base_datos,
        clave_datos=config.clave_datos,
        clave_firma=generar_clave_firma(),
        costo_scrypt=config.costo_scrypt,
    )
    laura, _ = crear_titular(crear_app(publicada, correo=correo), correo)
    caso = {"nombre": "Pérez Ficticio, Juan", "tramite": "pension", "borrador": {"paso": 1}}

    def guardar(origen: str):
        return laura.post("/v1/casos", json=caso, headers={"Origin": origen})

    assert guardar("https://app.iusia.test").status_code == 201
    ajenos = ("http://app.iusia.test", "https://otra.test", "http://localhost:5173", "null")
    for ajeno in ajenos:
        respuesta = guardar(ajeno)
        assert (respuesta.status_code, respuesta.json()["codigo"]) == (403, "CSRF_INVALIDO"), ajeno
