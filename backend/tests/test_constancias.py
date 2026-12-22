"""Constancias selladas, verificación pública y manifiesto (T-59, #197) contra el contrato T-58."""

import base64
import copy
import hashlib
import sqlite3

import pytest

from api.config import Configuracion
from api.main import crear_app
from persistencia.constancias import verificar_cadena
from persistencia.sellos import HUELLA_INICIAL, Sellador, canonico, digesto_del_registro, huella
from scripts.rotar_clave import rotar
from tests.ayudas_sesion import Reloj, crear_titular
from tests.contrato import ejemplo, errores_contra

PEREZ = {"nombre": "Pérez Ficticio, Juan", "tramite": "jubilacion_ordinaria"}
CLAVE_DE_EJEMPLO = base64.urlsafe_b64encode(
    hashlib.sha256(b"iusia: clave de ejemplo del contrato, no es secreta").digest()
).decode()
"""La clave pública a propósito con que se firmaron los ejemplos del contrato."""


@pytest.fixture
def reloj(app) -> Reloj:
    reloj = Reloj()
    app.state.servicios.reloj = reloj
    return reloj


@pytest.fixture
def titular(app, correo, reloj):
    cliente, _ = crear_titular(app, correo)
    return cliente


@pytest.fixture
def caso(titular) -> dict:
    respuesta = titular.post("/v1/casos", json=PEREZ)
    assert respuesta.status_code == 201
    return respuesta.json()


def _emitir(cliente, caso_id: str, calculo: str, solicitud: dict):
    return cliente.post(
        f"/v1/casos/{caso_id}/constancias", json={"calculo": calculo, "solicitud": solicitud}
    )


def _dorada(cliente, caso_id: str) -> dict:
    respuesta = _emitir(cliente, caso_id, "haber_inicial", ejemplo("haber-inicial.solicitud.json"))
    assert respuesta.status_code == 201, respuesta.text
    return respuesta.json()


def _sellador(app) -> Sellador:
    return app.state.servicios.sellador


def _base(app):
    return app.state.servicios.almacen


# --- Emitir -----------------------------------------------------------------------------------


def test_el_servidor_calcula_igual_que_el_endpoint_publico(titular, caso):
    respuesta = _emitir(
        titular, caso["id"], "haber_inicial", ejemplo("haber-inicial.solicitud.json")
    )

    assert respuesta.status_code == 201
    constancia = respuesta.json()
    assert errores_contra("ConstanciaDetalle", constancia) == []
    assert respuesta.headers["location"] == f"/v1/casos/{caso['id']}/constancias/{constancia['id']}"
    assert constancia["resultado"] == ejemplo("haber-inicial.resultado.json")
    assert constancia["solicitud"] == ejemplo("haber-inicial.solicitud.json")
    assert constancia["calculo"] == "haber_inicial"
    assert constancia["endpoint"] == "/v1/haber-inicial"
    assert constancia["calculado_por"]["nombre"] == "Laura Ficticia"
    assert constancia["creada"] == "2026-12-03T10:00:00-03:00"
    assert constancia["version_motor"] == "1.17.0"
    assert constancia["commit"] is None
    assert constancia["version_datos"] == constancia["resultado"]["version_datos"]


def test_huellas_y_firma_se_pueden_comprobar_sin_el_servidor(app, titular, caso):
    constancia = _dorada(titular, caso["id"])
    clave = titular.get("/v1/constancias/clave-publica").json()

    assert constancia["huella_solicitud"] == huella(canonico(constancia["solicitud"]))
    assert constancia["huella_respuesta"] == huella(canonico(constancia["resultado"]))
    assert constancia["huella_datos"] == f"sha256:{app.state.manifiesto.huella}"
    assert constancia["huella_anterior"] == HUELLA_INICIAL
    campos = {
        k: constancia[k]
        for k in (
            "huella_anterior",
            "id",
            "secuencia",
            "calculo",
            "huella_solicitud",
            "huella_respuesta",
            "version_motor",
            "huella_datos",
            "version_datos",
            "creada",
        )
    }
    digesto = digesto_del_registro(campos)
    assert constancia["huella_registro"] == "sha256:" + digesto.hex()
    # Solo con la clave pública del endpoint, como haría un perito.
    from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey

    publica = Ed25519PublicKey.from_public_bytes(base64.urlsafe_b64decode(clave["clave"] + "="))
    firma = base64.urlsafe_b64decode(constancia["firma"].removeprefix("ed25519:") + "==")
    publica.verify(firma, digesto)  # no lanza


def test_la_cadena_del_estudio_enlaza_cada_constancia_con_la_anterior(titular, caso, reloj):
    primera = _dorada(titular, caso["id"])
    otro = titular.post("/v1/casos", json={**PEREZ, "nombre": "Gómez Ficticia, Ana"}).json()
    reloj.adelantar(minutes=5)
    segunda = _emitir(titular, otro["id"], "movilidad", ejemplo("movilidad.solicitud.json")).json()

    assert (primera["secuencia"], segunda["secuencia"]) == (1, 2)
    assert segunda["huella_anterior"] == primera["huella_registro"]
    assert segunda["resultado"] == ejemplo("movilidad.resultado.json")


def test_cada_calculo_se_puede_sellar(titular, caso):
    for calculo, archivo in (
        ("retiro_invalidez", "retiro-invalidez"),
        ("pension", "pension"),
        ("liquidacion", "liquidacion"),
        ("moratoria", "moratoria"),
    ):
        solicitud = ejemplo(f"{archivo}.solicitud.json")
        respuesta = _emitir(titular, caso["id"], calculo, solicitud)
        assert respuesta.status_code == 201, (calculo, respuesta.text)
        publico = titular.post(f"/v1/{archivo}", json=solicitud).json()
        assert respuesta.json()["resultado"] == publico


def test_emitir_no_cambia_la_version_del_caso(titular, caso):
    _dorada(titular, caso["id"])

    leido = titular.get(f"/v1/casos/{caso['id']}")
    assert leido.json()["version"] == caso["version"]
    assert leido.json()["resultados"] == {}


def test_una_solicitud_invalida_responde_como_el_endpoint(titular, caso):
    solicitud = {**ejemplo("haber-inicial.solicitud.json"), "periodo_alta": "2026-13"}

    respuesta = _emitir(titular, caso["id"], "haber_inicial", solicitud)

    assert respuesta.status_code == 422
    cuerpo = respuesta.json()
    assert cuerpo["codigo"] == "SOLICITUD_INVALIDA"
    assert [d["campo"] for d in cuerpo["detalles"]] == ["solicitud.periodo_alta"]
    assert titular.get(f"/v1/casos/{caso['id']}/constancias").json()["constancias"] == []


def test_un_rechazo_del_motor_senala_el_dato_dentro_de_la_solicitud(titular, caso):
    solicitud = ejemplo("haber-inicial.solicitud.json")
    solicitud["servicios"][1]["hasta"] = "1999-01-01"

    respuesta = _emitir(titular, caso["id"], "haber_inicial", solicitud)

    assert respuesta.status_code == 422
    detalles = respuesta.json()["detalles"]
    assert [d["campo"] for d in detalles] == ["solicitud.servicios.1.hasta"]
    assert titular.get(f"/v1/casos/{caso['id']}/constancias").json()["constancias"] == []


def test_sin_datos_para_calcular_no_queda_constancia(titular, caso):
    solicitud = {**ejemplo("haber-inicial.solicitud.json"), "periodo_alta": "2031-01"}

    respuesta = _emitir(titular, caso["id"], "haber_inicial", solicitud)

    assert respuesta.status_code == 404
    assert respuesta.json()["codigo"] == "SIN_DATOS"
    assert titular.get(f"/v1/casos/{caso['id']}/constancias").json()["constancias"] == []


def test_emitir_exige_sesion_csrf_y_caso_propio(app, correo, titular, caso):
    cuerpo = {"calculo": "haber_inicial", "solicitud": ejemplo("haber-inicial.solicitud.json")}
    sin_csrf = copy.copy(titular)
    sin_csrf.headers = {k: v for k, v in titular.headers.items() if k != "x-csrf-token"}
    assert sin_csrf.post(f"/v1/casos/{caso['id']}/constancias", json=cuerpo).status_code == 403

    anonimo = titular.__class__(app, base_url="https://testserver")
    assert anonimo.post(f"/v1/casos/{caso['id']}/constancias", json=cuerpo).status_code == 401

    otro, _ = crear_titular(app, correo, nombre="Otra Ficticia", direccion="otra@ejemplo.test")
    assert otro.post(f"/v1/casos/{caso['id']}/constancias", json=cuerpo).status_code == 404


def test_suscripcion_vencida_no_emite(app, titular, caso):
    with _base(app).transaccion() as con:
        con.execute("UPDATE estudios SET suscripcion_estado = 'cancelada'")

    respuesta = _emitir(
        titular, caso["id"], "haber_inicial", ejemplo("haber-inicial.solicitud.json")
    )

    assert respuesta.status_code == 402
    # Leer la cuenta corriente sí se puede.
    assert titular.get(f"/v1/casos/{caso['id']}/constancias").status_code == 200


# --- Cuenta corriente y detalle -----------------------------------------------------------------


def test_cuenta_corriente_de_la_mas_nueva_a_la_mas_vieja(titular, caso, reloj):
    primera = _dorada(titular, caso["id"])
    reloj.adelantar(minutes=2)
    segunda = _emitir(titular, caso["id"], "movilidad", ejemplo("movilidad.solicitud.json")).json()

    lista = titular.get(f"/v1/casos/{caso['id']}/constancias").json()

    assert errores_contra("ListaConstancias", lista) == []
    assert [c["id"] for c in lista["constancias"]] == [segunda["id"], primera["id"]]
    assert "solicitud" not in lista["constancias"][0]
    detalle = titular.get(f"/v1/casos/{caso['id']}/constancias/{primera['id']}").json()
    assert detalle == primera


def test_detalle_de_otro_caso_o_inexistente(titular, caso):
    constancia = _dorada(titular, caso["id"])
    otro = titular.post("/v1/casos", json=PEREZ).json()

    assert titular.get(f"/v1/casos/{otro['id']}/constancias/{constancia['id']}").status_code == 404
    assert titular.get(f"/v1/casos/{caso['id']}/constancias/cst_noexiste1234").status_code == 404
    assert titular.get("/v1/casos/caso_noexiste1234/constancias").status_code == 404


def test_quien_ya_no_tiene_cuenta_queda_como_null(app, titular, caso):
    constancia = _dorada(titular, caso["id"])
    with _base(app).transaccion() as con:
        con.execute("PRAGMA foreign_keys = OFF")
        con.execute(
            "INSERT INTO usuarios SELECT 'usr_reemplazo01', estudio_id, nombre, 'r@ejemplo.test', "
            "hash_contrasena, rol, verificado, creado, desde FROM usuarios"
        )
        con.execute("UPDATE sesiones SET usuario_id = 'usr_reemplazo01'")
        con.execute("UPDATE casos SET responsable_id = 'usr_reemplazo01'")
        con.execute("DELETE FROM usuarios WHERE id != 'usr_reemplazo01'")

    lista = titular.get(f"/v1/casos/{caso['id']}/constancias").json()

    assert lista["constancias"][0]["id"] == constancia["id"]
    assert lista["constancias"][0]["calculado_por"] is None
    assert errores_contra("ListaConstancias", lista) == []


# --- Resultados que citan constancias ------------------------------------------------------------


def _guardar(cliente, caso_id: str, etapa: str, cuerpo: dict):
    return cliente.put(f"/v1/casos/{caso_id}/resultados/{etapa}", json=cuerpo)


def test_el_resultado_guardado_cita_su_constancia(titular, caso):
    constancia = _dorada(titular, caso["id"])
    cuerpo = {
        "solicitud": constancia["solicitud"],
        "resultado": constancia["resultado"],
        "version_datos": constancia["version_datos"],
        "constancias": [constancia["id"]],
    }

    respuesta = _guardar(titular, caso["id"], "haber_inicial", cuerpo)

    assert respuesta.status_code == 200, respuesta.text
    guardado = respuesta.json()["resultados"]["haber_inicial"]
    assert errores_contra("Caso", respuesta.json()) == []
    assert guardado["constancias"] == [
        {
            k: constancia[k]
            for k in ("id", "codigo_verificacion", "verificacion_url", "calculo", "creada")
        }
    ]
    # Guardar de nuevo sin constancias las quita.
    del cuerpo["constancias"]
    sin = _guardar(titular, caso["id"], "haber_inicial", cuerpo).json()
    assert "constancias" not in sin["resultados"]["haber_inicial"]


def test_el_ejemplo_del_contrato_cita_una_constancia_real(titular, caso):
    constancia = _dorada(titular, caso["id"])
    cuerpo = copy.deepcopy(ejemplo("caso-resultado.solicitud.json"))
    cuerpo["constancias"] = [constancia["id"]]

    assert _guardar(titular, caso["id"], "haber_inicial", cuerpo).status_code == 200


def test_una_etapa_compuesta_cita_cada_escenario(titular, caso):
    """La movilidad guarda el escenario legal y el de la sentencia juntos, cada uno sellado."""
    solicitud = ejemplo("movilidad-badaro.solicitud.json")
    legal = {k: v for k, v in solicitud.items() if k != "tramos_sentencia"}
    c_legal = _emitir(titular, caso["id"], "movilidad", legal)
    c_judicial = _emitir(titular, caso["id"], "movilidad", solicitud).json()
    assert c_legal.status_code in (201, 404)
    citadas = [c_judicial["id"]]
    resultado = {"judicial": c_judicial["resultado"]}
    if c_legal.status_code == 201:
        citadas.insert(0, c_legal.json()["id"])
        resultado["legal"] = c_legal.json()["resultado"]

    respuesta = _guardar(
        titular,
        caso["id"],
        "movilidad",
        {
            "solicitud": solicitud,
            "resultado": resultado,
            "version_datos": c_judicial["version_datos"],
            "constancias": citadas,
        },
    )

    assert respuesta.status_code == 200, respuesta.text
    assert [c["id"] for c in respuesta.json()["resultados"]["movilidad"]["constancias"]] == citadas


def test_no_se_puede_citar_una_constancia_que_no_respalda_el_resultado(titular, caso):
    constancia = _dorada(titular, caso["id"])
    resultado = copy.deepcopy(constancia["resultado"])
    resultado["haber_inicial"] = "9999999.99"

    respuesta = _guardar(
        titular,
        caso["id"],
        "haber_inicial",
        {
            "solicitud": constancia["solicitud"],
            "resultado": resultado,
            "version_datos": constancia["version_datos"],
            "constancias": [constancia["id"]],
        },
    )

    assert respuesta.status_code == 422
    assert constancia["codigo_verificacion"] in respuesta.json()["mensaje"]
    assert titular.get(f"/v1/casos/{caso['id']}").json()["resultados"] == {}


def test_no_se_puede_citar_la_constancia_de_otro_caso(titular, caso):
    constancia = _dorada(titular, caso["id"])
    otro = titular.post("/v1/casos", json=PEREZ).json()

    respuesta = _guardar(
        titular,
        otro["id"],
        "haber_inicial",
        {
            "solicitud": constancia["solicitud"],
            "resultado": constancia["resultado"],
            "version_datos": constancia["version_datos"],
            "constancias": [constancia["id"]],
        },
    )

    assert respuesta.status_code == 404
    assert respuesta.json()["codigo"] == "NO_ENCONTRADO"


# --- Solo se agrega -------------------------------------------------------------------------------


def test_las_constancias_no_se_modifican_ni_se_borran(app, titular, caso):
    _dorada(titular, caso["id"])

    almacen = _base(app)
    with (
        pytest.raises(sqlite3.DatabaseError, match="no se modifican"),
        almacen.transaccion() as con,
    ):
        con.execute("UPDATE constancias SET firma = 'ed25519:x'")
    with pytest.raises(sqlite3.DatabaseError, match="no se borran"), almacen.transaccion() as con:
        con.execute("DELETE FROM constancias")


def test_borrar_el_caso_borra_el_contenido_y_conserva_el_sello(app, titular, caso):
    constancia = _dorada(titular, caso["id"])
    assert titular.post(f"/v1/casos/{caso['id']}/archivo").status_code == 200

    assert titular.delete(f"/v1/casos/{caso['id']}").status_code == 204

    with _base(app).transaccion() as con:
        assert con.execute("SELECT COUNT(*) FROM constancias_contenido").fetchone()[0] == 0
        assert con.execute("SELECT COUNT(*) FROM constancias").fetchone()[0] == 1
    verificacion = titular.get(f"/v1/verificacion/{constancia['codigo_verificacion']}")
    assert verificacion.status_code == 200
    assert verificacion.json()["registro_integro"] and verificacion.json()["firma_valida"]


# --- Verificación pública ---------------------------------------------------------------------


def test_verificacion_publica_sin_datos_personales(app, titular, caso):
    constancia = _dorada(titular, caso["id"])
    anonimo = titular.__class__(app, base_url="https://testserver")

    respuesta = anonimo.get(f"/v1/verificacion/{constancia['codigo_verificacion']}")

    assert respuesta.status_code == 200
    cuerpo = respuesta.json()
    assert errores_contra("VerificacionConstancia", cuerpo) == []
    assert cuerpo["registro_integro"] is True and cuerpo["firma_valida"] is True
    assert cuerpo["huella_registro"] == constancia["huella_registro"]
    texto = respuesta.text
    for privado in ("Pérez", "Laura", "1253182.22", "1961-05-20", caso["id"], "usr_"):
        assert privado not in texto


def test_el_codigo_no_distingue_mayusculas_ni_guiones(app, titular, caso):
    codigo = _dorada(titular, caso["id"])["codigo_verificacion"]
    variantes = (codigo.lower(), codigo.replace("-", ""), f" {codigo[:4]} {codigo[4:]} ")

    for variante in variantes:
        assert titular.get(f"/v1/verificacion/{variante.strip()}").status_code == 200


def test_un_codigo_con_el_control_equivocado_no_existe(app, titular, caso):
    codigo = _dorada(titular, caso["id"])["codigo_verificacion"]
    cambiado = codigo[:-1] + ("A" if codigo[-1] != "A" else "B")

    respuesta = titular.get(f"/v1/verificacion/{cambiado}")

    assert respuesta.status_code == 404
    assert respuesta.json()["codigo"] == "NO_ENCONTRADO"
    assert titular.get("/v1/verificacion/NOEXISTE0000-00000000").status_code == 404


def test_la_verificacion_tiene_limite_por_ip(app, titular, caso):
    codigo = _dorada(titular, caso["id"])["codigo_verificacion"]
    for _ in range(30):
        assert titular.get(f"/v1/verificacion/{codigo}").status_code == 200

    respuesta = titular.get(f"/v1/verificacion/{codigo}")

    assert respuesta.status_code == 429
    assert int(respuesta.headers["retry-after"]) >= 1


def _sin_triggers(con: sqlite3.Connection) -> None:
    """Quien tenga la base en la mano puede saltear los triggers: la cadena lo delata igual."""
    con.execute("DROP TRIGGER constancias_no_se_modifican")
    con.execute("DROP TRIGGER constancias_no_se_borran")


def test_alterar_una_huella_rompe_el_registro(app, titular, caso):
    constancia = _dorada(titular, caso["id"])
    with _base(app).transaccion() as con:
        _sin_triggers(con)
        con.execute("UPDATE constancias SET huella_respuesta = ?", ("sha256:" + "1" * 64,))

    cuerpo = titular.get(f"/v1/verificacion/{constancia['codigo_verificacion']}").json()

    assert cuerpo["registro_integro"] is False
    assert cuerpo["firma_valida"] is True  # la firma es de la huella original


def test_alterar_la_firma_se_detecta(app, titular, caso):
    constancia = _dorada(titular, caso["id"])
    otra = Sellador(CLAVE_DE_EJEMPLO).firmar(b"\0" * 32)
    with _base(app).transaccion() as con:
        _sin_triggers(con)
        con.execute("UPDATE constancias SET firma = ?", (otra,))

    cuerpo = titular.get(f"/v1/verificacion/{constancia['codigo_verificacion']}").json()

    assert cuerpo["firma_valida"] is False


# --- Verificar la cadena entera -----------------------------------------------------------------


def _verificar(app):
    srv = app.state.servicios
    with srv.almacen.transaccion() as con:
        return verificar_cadena(con, srv.sellador, srv.cifrador)


def test_la_cadena_intacta_verifica(app, titular, caso):
    _dorada(titular, caso["id"])
    _emitir(titular, caso["id"], "movilidad", ejemplo("movilidad.solicitud.json"))

    assert _verificar(app) == (2, [])


def test_un_byte_cambiado_en_el_contenido_se_detecta(app, titular, caso):
    constancia = _dorada(titular, caso["id"])
    with _base(app).transaccion() as con:
        cifrado = bytearray(
            con.execute("SELECT contenido FROM constancias_contenido").fetchone()[0]
        )
        cifrado[-1] ^= 1
        con.execute("UPDATE constancias_contenido SET contenido = ?", (bytes(cifrado),))

    revisadas, problemas = _verificar(app)

    assert revisadas == 1
    assert problemas == [
        f"{constancia['id']} ({_estudio(app)} n.º 1): el contenido no se puede descifrar "
        "(¿fue alterado?)."
    ]


def test_quitar_una_constancia_rompe_la_cadena(app, titular, caso):
    _dorada(titular, caso["id"])
    segunda = _dorada(titular, caso["id"])
    _dorada(titular, caso["id"])
    with _base(app).transaccion() as con:
        _sin_triggers(con)
        con.execute("DELETE FROM constancias_contenido WHERE constancia_id = ?", (segunda["id"],))
        con.execute("DELETE FROM constancias WHERE id = ?", (segunda["id"],))

    revisadas, problemas = _verificar(app)

    assert revisadas == 2
    assert any("falta la constancia n.º 2" in p for p in problemas)
    assert any("no enlaza con la constancia anterior" in p for p in problemas)


def _estudio(app) -> str:
    with _base(app).transaccion() as con:
        return con.execute("SELECT estudio_id FROM constancias LIMIT 1").fetchone()[0]


def test_rotar_la_clave_de_datos_conserva_las_constancias(app, titular, caso):
    from persistencia import Cifrador
    from persistencia.cifrado import generar_clave

    _dorada(titular, caso["id"])
    srv = app.state.servicios
    nuevo = Cifrador(generar_clave())

    assert rotar(srv.almacen, srv.cifrador, nuevo) == (0, 1, 0, 0)
    with srv.almacen.transaccion() as con:
        assert verificar_cadena(con, srv.sellador, nuevo) == (1, [])


# --- Ejemplos del contrato, manifiesto y versiones ------------------------------------------


def test_los_ejemplos_del_contrato_son_coherentes():
    """Las huellas de constancia.json salen del caso dorado y la firma, de la clave de ejemplo."""
    constancia = ejemplo("constancia.json")
    sellador = Sellador(CLAVE_DE_EJEMPLO)

    assert constancia["huella_solicitud"] == huella(canonico(constancia["solicitud"]))
    assert constancia["huella_respuesta"] == huella(canonico(constancia["resultado"]))
    assert constancia["resultado"] == ejemplo("haber-inicial.resultado.json")
    campos = {k: constancia[k] for k in ("huella_anterior", "id", "secuencia", "calculo")}
    campos |= {
        k: constancia[k]
        for k in (
            "huella_solicitud",
            "huella_respuesta",
            "version_motor",
            "huella_datos",
            "version_datos",
            "creada",
        )
    }
    digesto = digesto_del_registro(campos)
    assert constancia["huella_registro"] == "sha256:" + digesto.hex()
    assert sellador.verificar(digesto, constancia["firma"])
    assert sellador.codigo(constancia["id"]) == constancia["codigo_verificacion"]
    assert sellador.a_contrato() == ejemplo("clave-publica.json")
    verificacion = ejemplo("verificacion.json")
    assert verificacion["firma"] == constancia["firma"]
    assert errores_contra("ConstanciaDetalle", constancia) == []


def test_manifiesto_publico(app, cliente):
    cuerpo = cliente.get("/v1/datos/manifiesto").json()

    assert errores_contra("ManifiestoDatos", cuerpo) == []
    assert cuerpo["huella_datos"] == f"sha256:{app.state.manifiesto.huella}"
    assert cuerpo["version_motor"] == "1.17.0"
    assert {t["archivo"] for t in cuerpo["tablas"]} >= {"montos_mensuales.csv", "isbic.csv"}


@pytest.mark.parametrize("ruta", ["haber-inicial", "encuadre"])
def test_cada_calculo_informa_motor_y_datos(app, cliente, ruta):
    respuesta = cliente.post(f"/v1/{ruta}", json=ejemplo(f"{ruta}.solicitud.json"))

    assert respuesta.status_code == 200
    assert respuesta.headers["x-iusia-motor"] == "1.17.0"
    assert respuesta.headers["x-iusia-datos"] == f"sha256:{app.state.manifiesto.huella}"
    assert "x-iusia-motor" not in cliente.get("/v1/montos/2026-11").headers


def test_la_clave_publica_cumple_el_contrato(cliente):
    cuerpo = cliente.get("/v1/constancias/clave-publica").json()

    assert errores_contra("ClavePublica", cuerpo) == []


def test_en_produccion_hace_falta_la_clave_de_firma(config, correo):
    produccion = Configuracion(
        **{
            **config.__dict__,
            "entorno": "produccion",
            "url_frontend": "https://app.ejemplo.test",
            "clave_firma": None,
        }
    )

    with pytest.raises(RuntimeError, match="IUSIA_CLAVE_FIRMA"):
        crear_app(produccion, correo=correo)


def test_en_desarrollo_la_clave_de_firma_queda_junto_a_la_base(app, config):
    sellador = app.state.servicios.sellador

    assert (config.ruta_base_datos.with_name("clave-firma.dev")).exists()
    assert app.state.servicios.sellador is sellador
