"""Clientes del estudio (T-200, #525) contra contracts/openapi.yaml."""

import sqlite3

import pytest

from api.clientes import cuil_valido
from persistencia import Almacen, Cifrador
from persistencia.base import MIGRACIONES
from persistencia.cifrado import generar_clave
from scripts.rotar_clave import rotar
from tests.ayudas_sesion import (
    CONTRASENA,
    Reloj,
    crear_titular,
    sumar_integrante,
    token_del_ultimo_correo,
)
from tests.contrato import ejemplo, errores_contra

JUAN = ejemplo("cliente.creacion.json")
CUIL_JUAN, CUIL_ANA = "20000000001", "27000000006"
"""De DNI 0, que no existe. El dígito verificador es correcto."""


@pytest.fixture
def reloj(app) -> Reloj:
    reloj = Reloj()
    app.state.servicios.reloj = reloj
    return reloj


@pytest.fixture
def titular(app, correo, reloj):
    return crear_titular(app, correo)[0]


@pytest.fixture
def ajeno(app, correo, titular):
    """El titular de otro estudio."""
    return crear_titular(app, correo, nombre="Ana Ajena", direccion="ana@ejemplo.test")[0]


def _crear(http, **datos) -> dict:
    respuesta = http.post("/v1/clientes", json={"nombre": JUAN["nombre"], **datos})
    assert respuesta.status_code == 201, respuesta.text
    assert errores_contra("Cliente", respuesta.json()) == []
    return respuesta.json()


def _caso(http, **datos) -> dict:
    cuerpo = {"nombre": "Reajuste", "tramite": "liquidacion", **datos}
    respuesta = http.post("/v1/casos", json=cuerpo)
    assert respuesta.status_code == 201, respuesta.text
    return respuesta.json()


def _vincular(http, caso: dict, cliente_id: str | None):
    return http.patch(
        f"/v1/casos/{caso['id']}",
        json={"cliente_id": cliente_id},
        headers={"If-Match": f'"{caso["version"]}"'},
    )


def _patch(http, cliente: dict, **cambios):
    return http.patch(
        f"/v1/clientes/{cliente['id']}",
        json=cambios,
        headers={"If-Match": f'"{cliente["version"]}"'},
    )


def _lista(http, **filtros) -> list[dict]:
    respuesta = http.get("/v1/clientes", params=filtros)
    assert respuesta.status_code == 200, respuesta.text
    assert errores_contra("ListaClientes", respuesta.json()) == []
    return respuesta.json()["clientes"]


def _casos(http, **filtros) -> list[str]:
    respuesta = http.get("/v1/casos", params=filtros)
    assert respuesta.status_code == 200, respuesta.text
    assert errores_contra("ListaCasos", respuesta.json()) == []
    return sorted(c["id"] for c in respuesta.json()["casos"])


def _resultado_dorado(http) -> dict:
    solicitud = ejemplo("haber-inicial.solicitud.json")
    resultado = http.post("/v1/haber-inicial", json=solicitud).json()
    return {
        "solicitud": solicitud,
        "resultado": resultado,
        "version_datos": resultado["version_datos"],
    }


# --- Alta, lectura y cambios ------------------------------------------------------------------


def test_crear_y_obtener(titular):
    respuesta = titular.post("/v1/clientes", json=JUAN)
    cliente = respuesta.json()

    assert respuesta.status_code == 201
    assert respuesta.headers["ETag"] == '"1"'
    assert respuesta.headers["Location"] == f"/v1/clientes/{cliente['id']}"
    propios = {"id", "creado", "modificado"}
    nuevo = ejemplo("cliente-nuevo.json")
    assert {k: v for k, v in cliente.items() if k not in propios} == {
        k: v for k, v in nuevo.items() if k not in propios
    }
    assert titular.get(f"/v1/clientes/{cliente['id']}").json() == cliente


def test_solo_el_nombre_es_obligatorio(titular):
    cliente = _crear(titular)

    assert set(cliente) == {"id", "nombre", "casos", "version", "creado", "modificado"}


@pytest.mark.parametrize(
    ("cuerpo", "campo", "problema"),
    [
        ({"nombre": "  "}, "nombre", None),
        ({}, "nombre", None),
        ({"nombre": "Ana", "cuil": "20-00000000-1"}, "cuil", "11 números, sin guiones"),
        ({"nombre": "Ana", "cuil": "20000000002"}, "cuil", "El CUIL no es válido"),
        ({"nombre": "Ana", "correo": "no-es-un-correo"}, "correo", None),
        ({"nombre": "Ana", "nota": "x" * 1001}, "nota", None),
        ({"nombre": "Ana", "dni": "1"}, "dni", None),
    ],
)
def test_alta_invalida(titular, cuerpo, campo, problema):
    respuesta = titular.post("/v1/clientes", json=cuerpo)

    assert respuesta.status_code == 422
    detalle = respuesta.json()["detalles"][0]
    assert detalle["campo"] == campo
    if problema:
        assert problema in detalle["problema"]
    assert _lista(titular) == []


def test_un_null_en_el_alta_no_vale(titular):
    assert titular.post("/v1/clientes", json={"nombre": "Ana", "cuil": None}).status_code == 422


@pytest.mark.parametrize(
    ("cuil", "valido"),
    [
        (CUIL_JUAN, True),
        (CUIL_ANA, True),
        ("23000000000", True),
        ("20000000010", False),  # da 10: ningún dígito lo cumple
        ("30500010912", True),  # CUIT público del Banco de la Nación Argentina
        ("30500010913", False),
    ],
)
def test_digito_verificador(cuil, valido):
    assert cuil_valido(cuil) is valido


def test_modificar_cambia_solo_lo_que_llega_y_null_vacia(titular):
    cliente = _crear(titular, **{k: v for k, v in JUAN.items() if k != "nombre"})

    con_nota = _patch(titular, cliente, **ejemplo("cliente.modificacion.json"))
    assert con_nota.status_code == 200
    assert con_nota.headers["ETag"] == '"2"'
    esperado = ejemplo("cliente.json")
    for campo in ("nombre", "cuil", "telefono", "correo", "nota", "version"):
        assert con_nota.json()[campo] == esperado[campo]

    sin_contacto = _patch(titular, con_nota.json(), telefono=None, cuil=None).json()
    assert "telefono" not in sin_contacto and "cuil" not in sin_contacto
    assert sin_contacto["correo"] == JUAN["correo"]
    # Liberado, el CUIL se puede usar en otro cliente.
    assert _crear(titular, cuil=CUIL_JUAN)["cuil"] == CUIL_JUAN


def test_modificar_exige_la_version(titular):
    cliente = _crear(titular)
    ruta = f"/v1/clientes/{cliente['id']}"

    sin_version = titular.patch(ruta, json={"nota": "a"})
    assert (sin_version.status_code, sin_version.json()["codigo"]) == (
        428,
        "PRECONDICION_REQUERIDA",
    )
    assert _patch(titular, cliente, nota="Primera").status_code == 200
    vieja = _patch(titular, cliente, nota="Segunda")
    assert (vieja.status_code, vieja.json()["codigo"]) == (409, "CONFLICTO")
    assert titular.get(ruta).json()["nota"] == "Primera"
    actual = titular.get(ruta).json()
    assert _patch(titular, actual).status_code == 422
    assert _patch(titular, actual, nombre=None).status_code == 422


# --- Repetidos, homónimos y lista -------------------------------------------------------------


def test_un_cuil_no_se_repite_y_un_nombre_si(titular, ajeno):
    juan = _crear(titular, cuil=CUIL_JUAN)
    homonimo = _crear(titular)

    repetido = titular.post("/v1/clientes", json={"nombre": "Otro", "cuil": CUIL_JUAN})
    assert (repetido.status_code, repetido.json()["codigo"]) == (409, "CONFLICTO")
    assert CUIL_JUAN not in repetido.text and juan["nombre"] not in repetido.text
    assert _patch(titular, homonimo, cuil=CUIL_JUAN).status_code == 409
    assert _patch(titular, juan, cuil=CUIL_JUAN, nota="El mismo").status_code == 200
    assert [c["nombre"] for c in _lista(titular)] == [JUAN["nombre"]] * 2
    # En otro estudio, el mismo CUIL es otro cliente.
    assert _crear(ajeno, cuil=CUIL_JUAN)["id"] != juan["id"]


def test_lista_alfabetica_con_busqueda_y_cursor(titular):
    nombres = ["Zárate Ficticia, Eva", "Álvarez Ficticio, Luis", "Gómez Ficticia, Ana"]
    for nombre in nombres:
        _crear(titular, nombre=nombre)
    homonimos = [_crear(titular)["id"] for _ in range(3)]

    vistos, cursor = [], None
    while True:
        filtros = {"limite": 2} | ({"cursor": cursor} if cursor else {})
        pagina = titular.get("/v1/clientes", params=filtros).json()
        vistos += pagina["clientes"]
        cursor = pagina["siguiente"]
        if cursor is None:
            break

    assert [c["nombre"] for c in vistos] == [
        "Álvarez Ficticio, Luis",
        "Gómez Ficticia, Ana",
        *[JUAN["nombre"]] * 3,
        "Zárate Ficticia, Eva",
    ]
    assert sorted(c["id"] for c in vistos[2:5]) == sorted(homonimos)
    assert [c["nombre"] for c in _lista(titular, q="ALVAREZ")] == ["Álvarez Ficticio, Luis"]
    assert _lista(titular, q="%") == []
    for cursor in ("no-es-un-cursor", "Y2xpX25vZXhpc3Rl"):
        assert titular.get("/v1/clientes", params={"cursor": cursor}).status_code == 422


def test_la_lista_no_trae_el_contacto(titular):
    _crear(titular, **{k: v for k, v in JUAN.items() if k != "nombre"})

    assert set(_lista(titular)[0]) & {"cuil", "telefono", "correo", "nota"} == {"cuil"}


# --- Casos del cliente ------------------------------------------------------------------------


def test_dos_asuntos_uno_de_ellos_un_caso_que_ya_existia(titular):
    existente = _caso(titular, nombre="Haber inicial", borrador={"paso": 3})
    guardado = titular.put(
        f"/v1/casos/{existente['id']}/resultados/haber_inicial", json=_resultado_dorado(titular)
    ).json()
    sello = titular.post(
        f"/v1/casos/{existente['id']}/constancias", json=ejemplo("constancia.solicitud.json")
    ).json()
    juan = _crear(titular)
    nuevo = _caso(titular, cliente_id=juan["id"])

    vinculado = _vincular(titular, guardado, juan["id"])

    assert vinculado.status_code == 200
    cuerpo = vinculado.json()
    assert errores_contra("Caso", cuerpo) == []
    assert cuerpo["cliente"] == nuevo["cliente"] == {"id": juan["id"], "nombre": juan["nombre"]}
    cambian = {"cliente", "version", "modificado"}
    for campo in set(cuerpo) - cambian:
        assert cuerpo[campo] == guardado[campo], campo
    constancias = titular.get(f"/v1/casos/{existente['id']}/constancias").json()["constancias"]
    assert [c["id"] for c in constancias] == [sello["id"]]
    assert _casos(titular, cliente=juan["id"]) == sorted([existente["id"], nuevo["id"]])
    assert titular.get(f"/v1/clientes/{juan['id']}").json()["casos"] == 2

    suelto = _vincular(titular, cuerpo, None).json()
    assert suelto["cliente"] is None
    assert suelto["resultados"] == guardado["resultados"]
    assert suelto["borrador"] == {"paso": 3}
    assert _casos(titular, sin_cliente=True) == [existente["id"]]


def test_filtros_de_casos_por_cliente(titular):
    juan, ana = _crear(titular), _crear(titular, nombre="Gómez Ficticia, Ana")
    de_juan = _caso(titular, cliente_id=juan["id"])
    de_ana = _caso(titular, cliente_id=ana["id"], tramite="pension")
    suelto = _caso(titular, nombre="Consulta de Gómez")

    assert _casos(titular, cliente=juan["id"]) == [de_juan["id"]]
    assert _casos(titular, sin_cliente=True) == [suelto["id"]]
    assert _casos(titular, sin_cliente=False) == sorted([de_juan["id"], de_ana["id"], suelto["id"]])
    # Busca en el nombre del caso y en el del cliente.
    assert _casos(titular, q="gomez") == sorted([de_ana["id"], suelto["id"]])
    assert _casos(titular, q="gomez", tramite="pension") == [de_ana["id"]]
    assert _casos(titular, cliente="cli_noexiste") == []
    ambos = titular.get("/v1/casos", params={"cliente": juan["id"], "sin_cliente": True})
    assert ambos.status_code == 422


def test_el_conteo_no_incluye_archivados(titular):
    juan = _crear(titular)
    caso = _caso(titular, cliente_id=juan["id"])
    titular.post(f"/v1/casos/{caso['id']}/archivo")

    assert _lista(titular)[0]["casos"] == 0


def test_cambiar_el_nombre_del_cliente_se_ve_en_sus_casos(titular):
    juan = _crear(titular)
    caso = _caso(titular, cliente_id=juan["id"])
    _patch(titular, juan, nombre="Pérez Ficticio, Juan Carlos")

    actual = titular.get(f"/v1/casos/{caso['id']}").json()
    assert actual["cliente"]["nombre"] == "Pérez Ficticio, Juan Carlos"
    assert actual["version"] == caso["version"]


def test_borrar_el_cliente_no_borra_sus_casos(app, correo, titular, config):
    integrante, _ = sumar_integrante(app, correo, titular)
    juan = _crear(titular, cuil=CUIL_JUAN, nota="Se borra")
    activo = _caso(titular, cliente_id=juan["id"], borrador={"paso": 2})
    archivado = _caso(titular, cliente_id=juan["id"])
    titular.post(f"/v1/casos/{archivado['id']}/archivo")
    ruta = f"/v1/clientes/{juan['id']}"

    assert integrante.delete(ruta).status_code == 403
    assert titular.delete(ruta).status_code == 204
    assert titular.delete(ruta).status_code == 404
    for caso in (activo, archivado):
        queda = titular.get(f"/v1/casos/{caso['id']}").json()
        assert queda["cliente"] is None
        assert queda["borrador"] == caso["borrador"]
    with sqlite3.connect(config.ruta_base_datos) as con:
        assert con.execute("SELECT count(*) FROM clientes").fetchone() == (0,)


# --- Permisos, otro estudio y bajas -----------------------------------------------------------


def test_otro_estudio_no_ve_ni_vincula_el_cliente(titular, ajeno):
    juan = _crear(titular, cuil=CUIL_JUAN)
    propio = _caso(ajeno)

    for respuesta in (
        ajeno.get(f"/v1/clientes/{juan['id']}"),
        _patch(ajeno, juan, nota="x"),
        ajeno.delete(f"/v1/clientes/{juan['id']}"),
    ):
        assert respuesta.status_code == 404
        assert respuesta.json()["codigo"] == "NO_ENCONTRADO"
    assert _lista(ajeno) == []
    assert _vincular(ajeno, propio, juan["id"]).status_code == 422
    cuerpo = {"nombre": "x", "tramite": "pension", "cliente_id": juan["id"]}
    assert ajeno.post("/v1/casos", json=cuerpo).status_code == 422
    assert ajeno.get(f"/v1/casos/{propio['id']}").json()["version"] == 1
    caso = _caso(titular, cliente_id=juan["id"])
    assert _casos(ajeno, cliente=juan["id"]) == []
    assert _casos(titular, cliente=juan["id"]) == [caso["id"]]


def test_sin_sesion_ni_csrf(app, titular, cliente):
    juan = _crear(titular)

    assert cliente.get("/v1/clientes").status_code == 401
    assert cliente.get(f"/v1/clientes/{juan['id']}").status_code == 401
    del titular.headers["X-CSRF-Token"]
    assert titular.post("/v1/clientes", json={"nombre": "Ana"}).status_code == 403
    assert titular.delete(f"/v1/clientes/{juan['id']}").status_code == 403


def test_con_la_suscripcion_vencida_se_lee_pero_no_se_guarda(titular, reloj):
    juan = _crear(titular)
    reloj.adelantar(days=31)
    ingreso = {"correo": "laura@ejemplo.test", "contrasena": CONTRASENA}
    titular.headers["X-CSRF-Token"] = titular.post("/v1/sesion", json=ingreso).json()["csrf"]

    assert titular.get(f"/v1/clientes/{juan['id']}").status_code == 200
    assert titular.post("/v1/clientes", json={"nombre": "Ana"}).status_code == 402
    assert _patch(titular, juan, nota="x").status_code == 402
    assert titular.delete(f"/v1/clientes/{juan['id']}").status_code == 204


def test_quien_tiene_clientes_no_pasa_a_otro_estudio(app, correo, titular, ajeno):
    """Aceptar la invitación borra el estudio anterior: no puede llevarse los clientes."""
    juan = _crear(ajeno)
    titular.post("/v1/estudio/invitaciones", json={"correo": "ana@ejemplo.test"})
    invitacion = {"token": token_del_ultimo_correo(correo, "ana@ejemplo.test")}

    rechazo = ajeno.post("/v1/cuentas/invitacion/aceptacion", json=invitacion)
    assert rechazo.status_code == 409
    assert "tiene clientes" in rechazo.json()["mensaje"]
    assert len(_lista(ajeno)) == 1

    ajeno.delete(f"/v1/clientes/{juan['id']}")
    assert ajeno.post("/v1/cuentas/invitacion/aceptacion", json=invitacion).status_code == 200


def test_la_baja_del_titular_borra_sus_clientes(titular, config):
    juan = _crear(titular, cuil=CUIL_JUAN)
    _caso(titular, cliente_id=juan["id"])

    assert titular.post("/v1/cuenta/baja", json={"contrasena": CONTRASENA}).status_code == 204
    with sqlite3.connect(config.ruta_base_datos) as con:
        for tabla in ("clientes", "casos", "estudios"):
            assert con.execute(f"SELECT count(*) FROM {tabla}").fetchone() == (0,)


# --- En la base -------------------------------------------------------------------------------


def test_solo_el_nombre_queda_en_claro(titular, config):
    _crear(titular, cuil=CUIL_JUAN, telefono="11 5555-0100", correo="juan@ejemplo.test")

    with sqlite3.connect(config.ruta_base_datos) as con:
        fila = con.execute("SELECT * FROM clientes").fetchone()
    crudo = b"|".join(v if isinstance(v, bytes) else str(v).encode() for v in fila)
    assert JUAN["nombre"].encode() in crudo
    for secreto in (CUIL_JUAN, "5555-0100", "juan@ejemplo.test"):
        assert secreto.encode() not in crudo


def test_el_indice_del_cuil_no_se_relaciona_entre_estudios(titular, ajeno, config):
    _crear(titular, cuil=CUIL_JUAN)
    _crear(ajeno, cuil=CUIL_JUAN)

    with sqlite3.connect(config.ruta_base_datos) as con:
        indices = [f[0] for f in con.execute("SELECT indice_cuil FROM clientes")]
    assert len(set(indices)) == 2


def test_rotar_la_clave_conserva_los_clientes(app, titular):
    juan = _crear(titular, cuil=CUIL_JUAN, nota="Sigue igual")
    _crear(titular, nombre="Sin datos")
    servicios = app.state.servicios
    nuevo = Cifrador(generar_clave())

    assert rotar(servicios.almacen, servicios.cifrador, nuevo) == (0, 0, 1, 0)
    servicios._cifrador = nuevo

    assert titular.get(f"/v1/clientes/{juan['id']}").json() == juan
    repetido = titular.post("/v1/clientes", json={"nombre": "Otro", "cuil": CUIL_JUAN})
    assert repetido.status_code == 409


def test_la_migracion_no_agrupa_ni_cambia_los_casos(tmp_path, monkeypatch):
    """Una base de la versión 5 con dos casos del mismo nombre, uno con resultados."""
    ruta = tmp_path / "vieja.sqlite3"
    monkeypatch.setattr("persistencia.base.MIGRACIONES", MIGRACIONES[:5])
    with Almacen(ruta).transaccion() as con:
        ayer = "2026-12-01T10:00:00-03:00"
        con.execute(
            "INSERT INTO estudios VALUES ('est_1', 'Ficticio', 'activa', ?, ?)", (ayer,) * 2
        )
        con.execute(
            "INSERT INTO usuarios VALUES ('usr_1', 'est_1', 'Laura', 'l@e.test', '', 'titular', "
            "1, ?, ?)",
            (ayer, ayer),
        )
        for caso_id, archivado in (("caso_1", 0), ("caso_2", 0), ("caso_3", 1)):
            con.execute(
                "INSERT INTO casos VALUES (?, 'est_1', 'Pérez Ficticio, Juan', "
                "'perez ficticio, juan', 'pension', 'usr_1', ?, 3, ?, ?, x'01')",
                (caso_id, archivado, ayer, ayer),
            )
        con.execute(
            "INSERT INTO resultados VALUES ('caso_1', 'pension', x'02', '2026-11', ?, 'usr_1', "
            "NULL)",
            (ayer,),
        )
        antes = [tuple(f) for f in con.execute("SELECT * FROM casos ORDER BY id")]
        resultados = [tuple(f) for f in con.execute("SELECT * FROM resultados")]

    # Hasta la de los clientes: las que siguen suman columnas y tienen su propia prueba.
    monkeypatch.setattr("persistencia.base.MIGRACIONES", MIGRACIONES[:6])
    with Almacen(ruta).transaccion() as con:
        assert con.execute("PRAGMA user_version").fetchone()[0] == 6
        despues = [tuple(f) for f in con.execute("SELECT * FROM casos ORDER BY id")]
        assert despues == [(*fila, None) for fila in antes]
        assert [tuple(f) for f in con.execute("SELECT * FROM resultados")] == resultados
        assert con.execute("SELECT count(*) FROM clientes").fetchone()[0] == 0
        assert con.execute("PRAGMA foreign_key_check").fetchall() == []
