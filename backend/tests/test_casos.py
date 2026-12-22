"""Casos guardados (T-34) contra contracts/openapi.yaml."""

import copy
import sqlite3

import pytest

from tests.ayudas_sesion import CONTRASENA, Reloj, crear_titular, sumar_integrante
from tests.contrato import VERSION_DATOS_DORADA, ejemplo, errores_contra

PEREZ = {"nombre": "Pérez Ficticio, Juan", "tramite": "jubilacion_ordinaria"}


@pytest.fixture
def reloj(app) -> Reloj:
    reloj = Reloj()
    app.state.servicios.reloj = reloj
    return reloj


@pytest.fixture
def titular(app, correo, reloj):
    cliente, _ = crear_titular(app, correo)
    return cliente


def _crear(cliente, **extra):
    respuesta = cliente.post("/v1/casos", json={**PEREZ, **extra})
    assert respuesta.status_code == 201, respuesta.text
    return respuesta.json()


def _resultado_dorado(cliente) -> dict:
    solicitud = ejemplo("haber-inicial.solicitud.json")
    resultado = cliente.post("/v1/haber-inicial", json=solicitud).json()
    return {
        "solicitud": solicitud,
        "resultado": resultado,
        "version_datos": resultado["version_datos"],
    }


def test_crear_y_obtener(titular):
    respuesta = titular.post("/v1/casos", json=ejemplo("caso.creacion.json"))

    assert respuesta.status_code == 201
    caso = respuesta.json()
    assert errores_contra("Caso", caso) == []
    assert respuesta.headers["etag"] == '"1"'
    assert respuesta.headers["location"] == f"/v1/casos/{caso['id']}"
    assert caso["estado"] == "borrador"
    assert caso["borrador"] == ejemplo("caso.creacion.json")["borrador"]
    assert caso["resultados"] == {}
    assert caso["creado"] == caso["modificado"] == "2026-12-03T10:00:00-03:00"

    leido = titular.get(f"/v1/casos/{caso['id']}")
    assert leido.json() == caso
    assert leido.headers["etag"] == '"1"'


def test_guardar_el_resultado_tal_como_llego(titular, reloj):
    caso = _crear(titular)
    guardado = _resultado_dorado(titular)
    reloj.adelantar(minutes=5)

    respuesta = titular.put(
        f"/v1/casos/{caso['id']}/resultados/haber_inicial",
        json=guardado,
        headers={"If-Match": '"1"'},
    )

    assert respuesta.status_code == 200
    cuerpo = respuesta.json()
    assert errores_contra("Caso", cuerpo) == []
    assert cuerpo["estado"] == "calculado"
    assert cuerpo["etapas"] == ["haber_inicial"]
    assert cuerpo["version"] == 2
    assert respuesta.headers["etag"] == '"2"'
    resultado = cuerpo["resultados"]["haber_inicial"]
    assert resultado["solicitud"] == guardado["solicitud"]
    assert resultado["resultado"] == guardado["resultado"]
    assert resultado["resultado"]["haber_inicial"] == "1253182.22"
    assert resultado["desactualizado"] is False
    assert resultado["calculado"] == "2026-12-03T10:05:00-03:00"
    assert resultado["guardado_por"]["nombre"] == "Laura Ficticia"


def test_desactualizado_si_los_datos_son_anteriores_a_los_vigentes(titular):
    caso = _crear(titular)
    viejo = _resultado_dorado(titular)
    viejo["resultado"]["version_datos"] = viejo["version_datos"] = "2026-10"
    ruta = f"/v1/casos/{caso['id']}/resultados"
    titular.put(f"{ruta}/haber_inicial", json=viejo)
    titular.put(
        f"{ruta}/movilidad", json={**viejo, "version_datos": VERSION_DATOS_DORADA, "resultado": {}}
    )

    cuerpo = titular.get(f"/v1/casos/{caso['id']}").json()

    assert cuerpo["estado"] == "desactualizado"
    assert cuerpo["etapas"] == ["haber_inicial", "movilidad"]
    assert cuerpo["resultados"]["haber_inicial"]["desactualizado"] is True
    assert cuerpo["resultados"]["movilidad"]["desactualizado"] is False


def test_version_de_datos_que_no_coincide_con_el_resultado(titular):
    caso = _crear(titular)
    guardado = _resultado_dorado(titular) | {"version_datos": "2026-01"}

    respuesta = titular.put(f"/v1/casos/{caso['id']}/resultados/haber_inicial", json=guardado)

    assert respuesta.status_code == 422
    assert respuesta.json()["codigo"] == "SOLICITUD_INVALIDA"


def test_borrar_un_resultado_vuelve_al_borrador(titular):
    caso = _crear(titular)
    ruta = f"/v1/casos/{caso['id']}/resultados/haber_inicial"
    titular.put(ruta, json=_resultado_dorado(titular))

    respuesta = titular.delete(ruta)

    assert respuesta.status_code == 200
    assert respuesta.json()["estado"] == "borrador"
    assert respuesta.json()["version"] == 3
    assert titular.delete(ruta).json()["version"] == 3


def test_modificar_con_if_match(titular):
    caso = _crear(titular, borrador={"paso": 1})
    ruta = f"/v1/casos/{caso['id']}"

    sin_if_match = titular.patch(ruta, json={"nombre": "Otro"})
    assert sin_if_match.status_code == 428
    assert sin_if_match.json() == ejemplo("error-precondicion-requerida.json")

    cambio = titular.patch(
        ruta, json={"nombre": "Pérez Ficticio, Juan Carlos"}, headers={"If-Match": '"1"'}
    )
    assert cambio.status_code == 200
    assert cambio.json()["nombre"] == "Pérez Ficticio, Juan Carlos"
    assert cambio.json()["borrador"] == {"paso": 1}
    assert cambio.headers["etag"] == '"2"'

    viejo = titular.patch(ruta, json={"borrador": {"paso": 2}}, headers={"If-Match": '"1"'})
    assert viejo.status_code == 409
    assert viejo.json() == ejemplo("error-conflicto.json")
    assert titular.get(ruta).json()["borrador"] == {"paso": 1}

    vaciado = titular.patch(ruta, json={"borrador": None}, headers={"If-Match": '"2"'})
    assert vaciado.json()["borrador"] is None


@pytest.mark.parametrize(
    "cuerpo",
    [
        {},
        {"nombre": None},
        {"nombre": ""},
        {"estado": "calculado"},
        {"responsable_id": "usr_noexiste1"},
    ],
)
def test_modificacion_invalida(titular, cuerpo):
    caso = _crear(titular)

    respuesta = titular.patch(f"/v1/casos/{caso['id']}", json=cuerpo, headers={"If-Match": '"1"'})

    assert respuesta.status_code == 422
    assert titular.get(f"/v1/casos/{caso['id']}").json()["version"] == 1


def test_borrador_demasiado_grande(titular):
    respuesta = titular.post("/v1/casos", json={**PEREZ, "borrador": {"texto": "x" * 600_000}})

    assert respuesta.status_code == 422


def test_el_contenido_se_guarda_cifrado(titular, config):
    caso = _crear(titular, borrador={"cuil": "20-00000000-1"})
    titular.put(f"/v1/casos/{caso['id']}/resultados/haber_inicial", json=_resultado_dorado(titular))

    with sqlite3.connect(config.ruta_base_datos) as con:
        borrador, nombre = con.execute("SELECT borrador, nombre FROM casos").fetchone()
        contenido = con.execute("SELECT contenido FROM resultados").fetchone()[0]

    assert nombre == PEREZ["nombre"]
    assert b"20-00000000-1" not in borrador
    assert b"1961-05-20" not in contenido
    assert b"1253182.22" not in contenido


def test_lista_filtros_y_busqueda(app, correo, titular, reloj):
    integrante, sesion = sumar_integrante(app, correo, titular)
    perez = _crear(titular)
    gomez = _crear(integrante, nombre="Gómez Ficticia, Ana", tramite="pension")
    rodriguez = _crear(titular, nombre="Rodríguez Ficticia, Marta")
    reloj.adelantar(minutes=1)  # Pérez pasa a ser el modificado más recientemente.
    titular.put(
        f"/v1/casos/{perez['id']}/resultados/haber_inicial", json=_resultado_dorado(titular)
    )
    titular.post(f"/v1/casos/{rodriguez['id']}/archivo")

    def ids(**filtros):
        respuesta = titular.get("/v1/casos", params=filtros)
        assert respuesta.status_code == 200
        assert errores_contra("ListaCasos", respuesta.json()) == []
        return [c["id"] for c in respuesta.json()["casos"]]

    assert ids() == [perez["id"], gomez["id"]]
    assert ids(estado="borrador") == [gomez["id"]]
    assert ids(estado="calculado") == [perez["id"]]
    assert ids(estado="desactualizado") == []
    assert ids(estado="archivado") == [rodriguez["id"]]
    assert ids(tramite="pension") == [gomez["id"]]
    assert ids(responsable=sesion["usuario"]["id"]) == [gomez["id"]]
    assert ids(q="PEREZ") == [perez["id"]]
    assert ids(q="gomez fic") == [gomez["id"]]
    assert ids(q="%") == []
    # Todos los integrantes ven los casos abiertos; los reservados, en test_permisos.py (E4-02).
    assert [c["id"] for c in integrante.get("/v1/casos").json()["casos"]] == ids()


def test_lista_paginada_por_cursor(titular, reloj):
    creados = []
    for numero in range(5):
        reloj.adelantar(minutes=1)
        creados.append(_crear(titular, nombre=f"Caso Ficticio {numero}")["id"])

    vistos, cursor = [], None
    while True:
        pagina = titular.get(
            "/v1/casos", params={"limite": 2} | ({"cursor": cursor} if cursor else {})
        )
        cuerpo = pagina.json()
        vistos += [c["id"] for c in cuerpo["casos"]]
        cursor = cuerpo["siguiente"]
        if cursor is None:
            break

    assert vistos == list(reversed(creados))
    assert titular.get("/v1/casos", params={"cursor": "no-es-un-cursor"}).status_code == 422


def test_otro_estudio_no_ve_el_caso(app, correo, titular):
    caso = _crear(titular)
    ajeno, _ = crear_titular(app, correo, nombre="Ana Ajena", direccion="ana@ejemplo.test")

    for respuesta in (
        ajeno.get(f"/v1/casos/{caso['id']}"),
        ajeno.patch(f"/v1/casos/{caso['id']}", json={"nombre": "x"}, headers={"If-Match": '"1"'}),
        ajeno.post(f"/v1/casos/{caso['id']}/archivo"),
    ):
        assert respuesta.status_code == 404
        assert respuesta.json() == ejemplo("error-no-encontrado.json")
    assert ajeno.get("/v1/casos").json()["casos"] == []
    con_responsable_ajeno = ajeno.post(
        "/v1/casos", json={**PEREZ, "responsable_id": caso["responsable"]["id"]}
    )
    assert con_responsable_ajeno.status_code == 422


def test_archivar_restaurar_y_borrar(app, correo, titular):
    integrante, _ = sumar_integrante(app, correo, titular)
    caso = _crear(titular)
    ruta = f"/v1/casos/{caso['id']}"

    assert titular.delete(ruta).status_code == 409
    archivado = titular.post(f"{ruta}/archivo")
    assert archivado.status_code == 200
    assert archivado.json()["archivado"] is True
    assert archivado.json()["version"] == 2
    assert titular.post(f"{ruta}/archivo").json()["version"] == 2

    prohibido = integrante.delete(ruta)
    assert prohibido.status_code == 403
    assert prohibido.json() == ejemplo("error-sin-permiso.json")

    assert integrante.delete(f"{ruta}/archivo").status_code == 403, "lo lleva otra persona (E4-02)"
    restaurado = titular.delete(f"{ruta}/archivo")
    assert restaurado.json()["archivado"] is False
    titular.post(f"{ruta}/archivo")
    assert titular.delete(ruta).status_code == 204
    assert titular.get(ruta).status_code == 404


def test_con_la_suscripcion_vencida_se_lee_pero_no_se_guarda(titular, reloj):
    caso = _crear(titular)
    ruta = f"/v1/casos/{caso['id']}"
    guardado = _resultado_dorado(titular)

    reloj.adelantar(days=31)
    titular.headers["X-CSRF-Token"] = titular.post(
        "/v1/sesion", json={"correo": "laura@ejemplo.test", "contrasena": CONTRASENA}
    ).json()["csrf"]

    for respuesta in (
        titular.post("/v1/casos", json=PEREZ),
        titular.patch(ruta, json={"nombre": "x"}, headers={"If-Match": '"1"'}),
        titular.put(f"{ruta}/resultados/haber_inicial", json=guardado),
        titular.delete(f"{ruta}/resultados/haber_inicial"),
    ):
        assert respuesta.status_code == 402
        assert respuesta.json() == ejemplo("error-suscripcion-vencida.json")
    assert titular.get(ruta).status_code == 200
    assert titular.get("/v1/casos").status_code == 200
    assert titular.post(f"{ruta}/archivo").status_code == 200
    assert titular.delete(f"{ruta}/archivo").status_code == 200
    # Los cálculos siguen públicos y sin sesión.
    assert titular.post("/v1/haber-inicial", json=guardado["solicitud"]).status_code == 200


def test_ejemplo_del_contrato_se_puede_guardar_tal_cual(titular):
    caso = _crear(titular)
    cuerpo = copy.deepcopy(ejemplo("caso-resultado.solicitud.json"))
    cuerpo.pop("constancias")  # hasta T-59 (#197) no hay constancias que citar

    respuesta = titular.put(f"/v1/casos/{caso['id']}/resultados/haber_inicial", json=cuerpo)

    assert respuesta.status_code == 200
    assert respuesta.json()["resultados"]["haber_inicial"]["resultado"] == cuerpo["resultado"]
