"""Todos los `ErrorDeSolicitud` del código, también los que la API no deja alcanzar (T-143).

`test_rechazos.py` prueba los rechazos desde la API. Acá se lee el código, para que uno nuevo no
salga con un nombre interno en el mensaje ni señale un dato que no está en el contrato.
"""

import ast
from collections.abc import Iterator

import pytest

from tests.contrato import contrato
from tests.textos import RAIZ_BACKEND, nombres_internos

CUALQUIERA = "*"
"""Un tramo de la ruta que se arma al correr: una posición o un dato."""


def _rechazos() -> Iterator[tuple[str, ast.expr, ast.expr | None]]:
    """Dónde está cada rechazo, su mensaje y su campo (None si no lo pasa)."""
    for carpeta in ("motor", "api"):
        for archivo in sorted((RAIZ_BACKEND / carpeta).glob("*.py")):
            for nodo in ast.walk(ast.parse(archivo.read_text(encoding="utf-8"))):
                if not isinstance(nodo, ast.Call) or not nodo.args:
                    continue
                lugar = f"{carpeta}/{archivo.name}:{nodo.lineno}"
                nombre = getattr(nodo.func, "id", "")
                if nombre == "ErrorDeSolicitud":
                    yield lugar, nodo.args[0], nodo.args[1] if len(nodo.args) > 1 else None
                elif nombre == "incoherente":
                    yield lugar, nodo.args[1], nodo.args[0]


RECHAZOS = list(_rechazos())


def _textos(nodo: ast.AST) -> Iterator[str]:
    """Los textos escritos en un mensaje, sin los que van adentro de una llave (`{s.regimen}`)."""
    if isinstance(nodo, ast.FormattedValue):
        return
    if isinstance(nodo, ast.Constant) and isinstance(nodo.value, str):
        yield nodo.value
    for hijo in ast.iter_child_nodes(nodo):
        yield from _textos(hijo)


def _campos(nodo: ast.expr) -> Iterator[str]:
    """Las rutas que puede tomar el campo, si se leen en el código."""
    if isinstance(nodo, ast.Constant) and nodo.value is not None:
        yield nodo.value
    elif isinstance(nodo, ast.JoinedStr):
        partes = (p.value if isinstance(p, ast.Constant) else CUALQUIERA for p in nodo.values)
        yield "".join(partes)
    elif isinstance(nodo, ast.IfExp):
        yield from _campos(nodo.body)
        yield from _campos(nodo.orelse)
    elif isinstance(nodo, ast.Call) and getattr(nodo.func, "id", "") == "ruta_del_servicio":
        yield f"servicios.{CUALQUIERA}.{nodo.args[2].value}"


def _existe(esquema: dict, partes: list[str]) -> bool:
    if not partes:
        return True
    if "$ref" in esquema:
        nombre = esquema["$ref"].rsplit("/", 1)[1]
        return _existe(contrato()["components"]["schemas"][nombre], partes)
    parte, resto = partes[0], partes[1:]
    datos = esquema.get("properties", {})
    siguientes = [esquema["items"]] if "items" in esquema else []
    if parte == CUALQUIERA:
        siguientes += datos.values()
    elif parte.isdigit():
        pass
    else:
        siguientes = [datos[parte]] if parte in datos else []
    return any(_existe(s, resto) for s in siguientes)


def test_hay_rechazos_para_revisar():
    assert len(RECHAZOS) > 200


@pytest.mark.parametrize(("lugar", "mensaje", "campo"), RECHAZOS, ids=[r[0] for r in RECHAZOS])
def test_el_mensaje_no_muestra_nombres_internos_y_el_campo_existe(lugar, mensaje, campo):
    assert nombres_internos(" ".join(_textos(mensaje))) == []
    # Sin campo por olvido no pasa: si depende de varios datos, el código lo dice con `None`.
    assert campo is not None, "Falta decidir qué dato corregir (None si depende de varios)."
    esquemas = [
        esquema
        for nombre, esquema in contrato()["components"]["schemas"].items()
        if "properties" in esquema
    ]
    # `desde` y `hasta` de /v1/indices son parámetros de la consulta, no datos de un cuerpo.
    for ruta in _campos(campo):
        assert any(_existe(e, ruta.split(".")) for e in esquemas), ruta


def test_una_ruta_inventada_no_existe_en_ningun_esquema():
    esquema = contrato()["components"]["schemas"]["LiquidacionSolicitud"]

    assert _existe(esquema, ["cobrado", CUALQUIERA, "periodo"])
    assert _existe(esquema, ["cobrado", "0", "periodo"])
    assert not _existe(esquema, ["cobrado", CUALQUIERA, "importe"])
    assert not _existe(esquema, ["pagos", CUALQUIERA])
