"""Abrir la versión exacta que se entregó (E4-03, T-214, #545).

Quién puede abrirla está en la matriz de `test_permisos.py`; que una copia de seguridad la conserve,
en `test_restaurar.py`.
"""

import copy
import json

import pytest

from api.entregas import lugar_de_la_copia
from persistencia import Almacen, Cifrador
from persistencia.base import MIGRACIONES
from persistencia.cifrado import generar_clave
from scripts.rotar_clave import rotar
from tests.ayudas_sesion import CONTRASENA, Reloj, crear_titular, sumar_integrante
from tests.contrato import ejemplo, errores_contra

HABER = ejemplo("caso-resultado.solicitud.json")
RESUMEN = {"alcance": "resumen", "formato": "pdf"}
ESCRIBIO = {"recomendacion": "Conviene iniciar el trámite antes de marzo."}


@pytest.fixture
def reloj(app) -> Reloj:
    reloj = Reloj()
    app.state.servicios.reloj = reloj
    return reloj


@pytest.fixture
def titular(app, correo, reloj):
    return crear_titular(app, correo)[0]


@pytest.fixture
def ruta(titular) -> str:
    """Un caso de un cliente, con su borrador y un haber calculado y sellado."""
    cliente = titular.post("/v1/clientes", json={"nombre": "Pérez Ficticio, Juan"}).json()
    caso = {
        "nombre": "Jubilación 2026",
        "tramite": "jubilacion_ordinaria",
        "cliente_id": cliente["id"],
        "borrador": {"fields": {"carga.paso": 3}},
    }
    respuesta = titular.post("/v1/casos", json=caso)
    assert respuesta.status_code == 201, respuesta.text
    ruta = f"/v1/casos/{respuesta.json()['id']}"
    calcular(titular, ruta)
    return ruta


def calcular(http, ruta: str, haber: str = "1253182.22") -> None:
    resultado = {**copy.deepcopy(HABER), "constancias": []}
    resultado["resultado"]["haber_inicial"] = haber
    respuesta = http.put(f"{ruta}/resultados/haber_inicial", json=resultado)
    assert respuesta.status_code == 200, respuesta.text


def entregar(http, ruta: str, datos: dict | None = None, estado: int = 201, **opciones) -> dict:
    respuesta = http.post(f"{ruta}/entregas", json=datos or RESUMEN, **opciones)
    assert respuesta.status_code == estado, respuesta.text
    return respuesta.json()


def abrir(http, ruta: str, entrega: dict) -> dict:
    respuesta = http.get(f"{ruta}/entregas/{entrega['id']}")
    assert respuesta.status_code == 200, respuesta.text
    assert errores_contra("EntregaDetalle", respuesta.json()) == []
    return respuesta.json()


# --- La aceptación ----------------------------------------------------------------------------


def test_se_abre_lo_que_se_entrego_y_no_lo_que_dice_ahora(titular, ruta, reloj):
    antes = titular.get(ruta).json()
    entrega = entregar(titular, ruta, {**RESUMEN, **ESCRIBIO})
    recien = abrir(titular, ruta, entrega)
    assert recien["vigente"] is True

    # Después cambia todo lo que puede cambiar, también los nombres.
    reloj.adelantar(days=3)
    sesion = {"correo": "laura@ejemplo.test", "contrasena": CONTRASENA}
    titular.headers["X-CSRF-Token"] = titular.post("/v1/sesion", json=sesion).json()["csrf"]
    calcular(titular, ruta, "999999.99")
    cambios = {"nombre": "Otro nombre", "borrador": {"fields": {}}, "cliente_id": None}
    version = titular.get(ruta).headers["ETag"]
    assert titular.patch(ruta, json=cambios, headers={"If-Match": version}).status_code == 200
    assert titular.patch("/v1/estudio", json={"nombre": "Otro Estudio"}).status_code == 200

    ahora = abrir(titular, ruta, entrega)
    assert ahora == {**recien, "vigente": False}
    assert ahora["recomendacion"] == ESCRIBIO["recomendacion"]
    entregado, guardado = ahora["caso"], antes["resultados"]["haber_inicial"]
    assert entregado["resultados"] == {
        "haber_inicial": {
            clave: guardado[clave]
            for clave in ("solicitud", "resultado", "version_datos", "calculado")
        }
    }
    assert entregado["borrador"] == antes["borrador"]
    assert (entregado["nombre"], entregado["cliente"], entregado["estudio"]) == (
        "Jubilación 2026",
        "Pérez Ficticio, Juan",
        "Estudio Ficticio",
    )
    # La nueva entrega es otra y trae lo nuevo.
    nueva = abrir(titular, ruta, entregar(titular, ruta))
    haber = nueva["caso"]["resultados"]["haber_inicial"]["resultado"]
    assert (nueva["vigente"], haber["haber_inicial"]) == (True, "999999.99")
    assert "recomendacion" not in nueva


def test_las_constancias_de_lo_entregado_se_pueden_verificar(titular, ruta):
    """El QR que salió en el papel sigue llevando a la misma constancia."""
    solicitud = HABER["solicitud"]
    sello = titular.post(
        f"{ruta}/constancias", json={"calculo": "haber_inicial", "solicitud": solicitud}
    ).json()
    resultado = {
        "solicitud": solicitud,
        "resultado": sello["resultado"],
        "version_datos": sello["version_datos"],
        "constancias": [sello["id"]],
    }
    assert titular.put(f"{ruta}/resultados/haber_inicial", json=resultado).status_code == 200
    entrega = entregar(titular, ruta)
    calcular(titular, ruta, "999999.99")
    (citada,) = abrir(titular, ruta, entrega)["caso"]["resultados"]["haber_inicial"]["constancias"]
    assert citada["id"] == sello["id"]
    codigo = citada["codigo_verificacion"]
    assert titular.get(f"/v1/verificacion/{codigo}").json()["firma_valida"] is True


def test_quien_no_ve_el_caso_no_sabe_que_hubo_una_entrega(app, correo, titular, ruta):
    entrega = entregar(titular, ruta)
    otra, _ = sumar_integrante(app, correo, titular, "Elena Ficticia", "elena@ejemplo.test")
    ajeno, _ = crear_titular(app, correo, "Ana Ajena", "ana@ejemplo.test")
    enlace = f"{ruta}/entregas/{entrega['id']}"
    assert otra.get(enlace).status_code == 200, "un caso abierto lo ve todo el estudio"

    assert titular.post(f"{ruta}/reserva").status_code == 200
    inventado = "/v1/casos/caso_noexiste/entregas/ent_noexiste"
    for http in (otra, ajeno):
        respuesta = http.get(enlace)
        assert (respuesta.status_code, respuesta.json()) == (404, http.get(inventado).json())


def test_una_entrega_no_se_abre_desde_otro_caso(titular, ruta):
    entrega = entregar(titular, ruta)
    otro = titular.post("/v1/casos", json={"nombre": "Otro", "tramite": "pension"}).json()["id"]
    for enlace in (f"/v1/casos/{otro}/entregas/{entrega['id']}", f"{ruta}/entregas/ent_noexiste"):
        respuesta = titular.get(enlace)
        assert (respuesta.status_code, respuesta.json()["codigo"]) == (404, "NO_ENCONTRADO")
        assert "entrega" in respuesta.json()["mensaje"]


def test_el_enlace_pide_sesion_y_anda_en_la_papelera_y_sin_suscripcion(app, titular, ruta, reloj):
    entrega = entregar(titular, ruta)
    assert titular.post(f"{ruta}/archivo").status_code == 200
    with app.state.servicios.almacen.transaccion() as con:
        con.execute("UPDATE estudios SET suscripcion_estado = 'vencida'")
    assert abrir(titular, ruta, entrega)["caso"]["nombre"] == "Jubilación 2026"
    reloj.adelantar(hours=13)
    vencida = titular.get(f"{ruta}/entregas/{entrega['id']}")
    assert (vencida.status_code, vencida.json()["codigo"]) == (401, "SESION_VENCIDA")


# --- Qué se anota -----------------------------------------------------------------------------


def test_registrar_dice_donde_se_abre(titular, ruta):
    respuesta = titular.post(f"{ruta}/entregas", json=RESUMEN)
    assert respuesta.headers["Location"] == f"{ruta}/entregas/{respuesta.json()['id']}"
    assert titular.get(respuesta.headers["Location"]).status_code == 200


def test_otra_recomendacion_es_otra_entrega_aunque_el_calculo_sea_el_mismo(titular, ruta, reloj):
    primera = entregar(titular, ruta, {**RESUMEN, **ESCRIBIO})
    # Imprimir mueve la hora de la última etapa en el borrador: eso no la hace otra.
    version = titular.get(ruta).headers["ETag"]
    titular.patch(ruta, json={"borrador": {"stages": 1}}, headers={"If-Match": version})
    reloj.adelantar(minutes=1)
    assert entregar(titular, ruta, {**RESUMEN, **ESCRIBIO}, 200) == primera
    corregida = {**RESUMEN, "recomendacion": "Conviene esperar."}
    segunda = entregar(titular, ruta, corregida)
    assert entregar(titular, ruta, corregida, 200) == segunda
    sin_nota = entregar(titular, ruta)
    assert len({primera["id"], segunda["id"], sin_nota["id"]}) == 3
    assert abrir(titular, ruta, primera)["recomendacion"] == ESCRIBIO["recomendacion"]


def test_un_resultado_suelto_dice_cual_es(titular, ruta):
    planilla = ejemplo("entrega-resultado.creacion.json")
    entrega = entregar(titular, ruta, planilla)
    assert (entrega["seccion"], entrega["formato"]) == ("haber_inicial", "xlsx")
    # Los escenarios viajan en el borrador: el servidor no puede saber si están.
    escenarios = entregar(titular, ruta, {**planilla, "seccion": "comparativo"})
    assert escenarios["id"] != entrega["id"]
    sin_calcular = entregar(titular, ruta, {**planilla, "seccion": "pension"}, 422)
    assert "no tiene guardado ese resultado" in sin_calcular["mensaje"]
    assert "seccion" not in entregar(titular, ruta, {"alcance": "resultado", "formato": "pdf"})


@pytest.mark.parametrize(
    "cuerpo",
    [
        {**RESUMEN, "seccion": "haber_inicial"},
        {"alcance": "resultado", "formato": "pdf", "seccion": "comparacion"},
        {"alcance": "resultado", "formato": "pdf", "seccion": None},
        {"alcance": "expediente", "formato": "pdf", **ESCRIBIO},
        {**RESUMEN, "recomendacion": None},
        {**RESUMEN, "recomendacion": "   "},
        {**RESUMEN, "recomendacion": "a" * 601},
        {**RESUMEN, "resultados": {}},
    ],
)
def test_lo_que_no_corresponde_no_se_registra(titular, ruta, cuerpo):
    error = entregar(titular, ruta, cuerpo, 422)
    assert errores_contra("Error", error) == []
    assert titular.get(f"{ruta}/entregas").json() == {"entregas": []}


def test_si_el_caso_ya_cambio_no_se_copia_otra_cosa(titular, ruta):
    """Lo impreso es de una versión que el servidor ya no tiene: la copia mentiría."""
    impresa = titular.get(ruta).headers["ETag"]
    calcular(titular, ruta, "999999.99")
    error = entregar(titular, ruta, None, 409, headers={"If-Match": impresa})
    assert error["codigo"] == "CONFLICTO"
    assert titular.get(f"{ruta}/entregas").json() == {"entregas": []}
    entregar(titular, ruta, None, 201, headers={"If-Match": titular.get(ruta).headers["ETag"]})


# --- Cómo se guarda ---------------------------------------------------------------------------


def copia_guardada(app, entrega: dict) -> bytes:
    with app.state.servicios.almacen.transaccion() as con:
        fila = con.execute("SELECT copia FROM entregas WHERE id = ?", (entrega["id"],)).fetchone()
        return fila[0]


def test_la_copia_va_cifrada_y_atada_a_su_entrega(app, titular, ruta):
    entrega = entregar(titular, ruta, {**RESUMEN, **ESCRIBIO})
    copia, srv = copia_guardada(app, entrega), app.state.servicios
    for dato in ("Pérez", "1253182.22", "Conviene"):
        assert dato.encode() not in copia
    caso_id = ruta.rsplit("/", 1)[1]
    abierta = srv.cifrador.descifrar(copia, lugar_de_la_copia(caso_id, entrega["id"]))
    assert abierta["caso"]["cliente"] == "Pérez Ficticio, Juan"
    assert len(copia) < len(json.dumps(abierta).encode()) / 2, "se guarda comprimida"
    with pytest.raises(ValueError, match="lugar incorrectos"):
        srv.cifrador.descifrar(copia, lugar_de_la_copia(caso_id, "ent_otra"))


def test_rotar_la_clave_conserva_lo_entregado(app, titular, ruta):
    entrega = entregar(titular, ruta, {**RESUMEN, **ESCRIBIO})
    antes, vieja = abrir(titular, ruta, entrega), copia_guardada(app, entrega)
    srv, nuevo = app.state.servicios, Cifrador(generar_clave())
    # Un borrador; el resultado y la copia. El cliente solo tiene nombre, que no va cifrado.
    assert rotar(srv.almacen, srv.cifrador, nuevo) == (1, 2, 0, 0)
    srv._cifrador = nuevo
    assert abrir(titular, ruta, entrega) == antes
    # Sigue comprimida: el tamaño no depende de la clave.
    assert len(copia_guardada(app, entrega)) == len(vieja) != 0
    assert copia_guardada(app, entrega) != vieja


def test_borrar_el_caso_borra_lo_entregado(app, titular, ruta):
    entregar(titular, ruta)
    titular.post(f"{ruta}/archivo")
    assert titular.delete(ruta).status_code == 204
    with app.state.servicios.almacen.transaccion() as con:
        assert con.execute("SELECT count(*) FROM entregas").fetchone()[0] == 0


def test_la_copia_no_guarda_quien_calculo(app, correo, titular):
    """Quien da de baja su cuenta deja de figurar: lo entregado queda, su nombre no."""
    tomas, _ = sumar_integrante(app, correo, titular, "Tomás Ficticio", "tomas@ejemplo.test")
    caso = tomas.post("/v1/casos", json={"nombre": "Uno", "tramite": "pension"}).json()["id"]
    ruta = f"/v1/casos/{caso}"
    calcular(tomas, ruta)
    entrega = entregar(tomas, ruta)
    assert tomas.post("/v1/cuenta/baja", json={"contrasena": CONTRASENA}).status_code == 204
    abierta = abrir(titular, ruta, entrega)
    assert abierta["por"] is None
    assert "Tomás" not in json.dumps(abierta, ensure_ascii=False)


def test_las_entregas_de_antes_figuran_sin_copia(app, titular, ruta, tmp_path, monkeypatch, reloj):
    # La base de antes: con la migración 9 y una entrega anotada.
    vieja = Almacen(tmp_path / "vieja.sqlite3")
    monkeypatch.setattr("persistencia.base.MIGRACIONES", MIGRACIONES[:9])
    with vieja.transaccion() as con:
        columnas = [f["name"] for f in con.execute("PRAGMA table_info(entregas)")]
    assert "copia" not in columnas
    monkeypatch.undo()
    with Almacen(tmp_path / "vieja.sqlite3").transaccion() as con:
        columnas = [f["name"] for f in con.execute("PRAGMA table_info(entregas)")]
    assert {"copia", "seccion"} <= set(columnas)

    entrega = entregar(titular, ruta)
    with app.state.servicios.almacen.transaccion() as con:
        con.execute("UPDATE entregas SET copia = NULL")
    (en_la_lista,) = titular.get(f"{ruta}/entregas").json()["entregas"]
    assert en_la_lista["recuperable"] is False
    assert abrir(titular, ruta, entrega) == en_la_lista
    # Volver a imprimir enseguida ya no es «la misma»: esta sí se puede abrir.
    reloj.adelantar(minutes=1)
    assert entregar(titular, ruta)["recuperable"] is True
