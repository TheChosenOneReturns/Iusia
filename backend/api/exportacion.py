"""Todo lo que guardó el estudio, en un ZIP (guía del backend, B-09; T-231 y T-232, #571).

Se arma mientras se descarga, de a un caso: la memoria no depende de cuántos casos tenga el estudio
y nada descifrado se escribe en el disco del servidor. Entre un caso y el siguiente no queda abierta
ninguna conexión a la base, así que una descarga lenta no frena a quien está guardando.

Cada parte sale de la misma función que su ruta: si una ruta cambia, la copia también.
"""

import io
import json
import re
import sqlite3
import zipfile
from collections.abc import Iterator
from datetime import datetime

import xlsxwriter
from fastapi import APIRouter, Request
from fastapi.responses import StreamingResponse

from api import accesos, clientes, constancias, entregas, estudio, tareas
from api.casos import SELECT_CASO, _completo, normalizar
from api.cuenta import ConfirmacionEntrada, confirmar_identidad
from api.sesion import Contexto, Servicios, autenticar, exigir_titular, limitar, servicios
from documentos.contenido import NOMBRES
from persistencia.base import instante

FORMATO = 1
"""Versión de cómo está armado el archivo. Sube si algo cambia de lugar o deja de estar."""
POR_HORA = 5

exportacion = APIRouter(prefix="/v1", tags=["estudio"])

LEEME = """IUSIA · COPIA DE TODO LO GUARDADO POR EL ESTUDIO

Este archivo tiene datos personales de tus clientes, también los de los casos reservados.
Guardalo en un lugar seguro y no lo mandes por correo sin protegerlo.

QUÉ HAY
  indice.xlsx         Los casos y los clientes, para abrir con Excel. Dice cuál es el archivo de
                      cada caso.
  casos               Un archivo por caso, también los de la papelera: lo que cargaste, los
                      resultados con su paso a paso, las constancias, las tareas y las entregas.
  clientes.json       Todos los clientes con sus datos de contacto.
  estudio.json        El estudio, sus integrantes y cuánto trae esta copia.
  clave-publica.json  Para comprobar la firma de las constancias sin entrar a Iusia.

Los archivos .json son texto. Los puede leer otro programa, o vos con cualquier editor.

QUÉ NO HAY
  Las contraseñas ni las sesiones.
  Los PDF y las fotos que leíste con Iusia: no los guardamos.
  Los PDF y Excel sellados: se descargan de a uno, desde cada caso.
"""


class _Salida:
    """Lo que el ZIP ya escribió y todavía no se mandó. Sin `tell`, no vuelve atrás a corregir."""

    def __init__(self) -> None:
        self._partes: list[bytes] = []

    def write(self, datos: bytes) -> int:
        self._partes.append(bytes(datos))
        return len(datos)

    def flush(self) -> None:
        pass

    def tomar(self) -> bytes:
        partes, self._partes = self._partes, []
        return b"".join(partes)


def _json(valor: object) -> bytes:
    return json.dumps(valor, ensure_ascii=False, indent=2).encode()


def nombre_del_archivo(caso: dict) -> str:
    """Con el nombre del caso, para encontrarlo, y su id, para que no se repita. Solo letras sin
    acento, números y guiones: el nombre lo escribe la persona y no puede elegir una carpeta."""
    nombre = re.sub(r"[^a-z0-9]+", "-", normalizar(caso["nombre"]))[:60].strip("-")
    return f"casos/{nombre or 'caso'}-{caso['id']}.json"


# --- Qué trae ---------------------------------------------------------------------------------


def _caso(srv: Servicios, ctx: Contexto, caso_id: str) -> dict | None:
    """Todo lo de un caso, como estaba en un mismo momento. `None` si se borró mientras tanto."""
    with srv.almacen.lectura() as con:
        con.execute("BEGIN")
        fila = con.execute(
            f"{SELECT_CASO} WHERE c.id = ? AND c.estudio_id = ?",
            (ctx.usuario["id"], caso_id, ctx.estudio["id"]),
        ).fetchone()
        if fila is None:
            return None
        selladas = con.execute(
            "SELECT id FROM constancias WHERE caso_id = ? AND estudio_id = ? "
            "ORDER BY secuencia DESC",
            (caso_id, ctx.estudio["id"]),
        ).fetchall()
        entregadas = con.execute(
            f"{entregas.SELECT_ENTREGA} WHERE e.caso_id = ? ORDER BY e.cuando DESC, e.rowid DESC",
            (caso_id,),
        ).fetchall()
        return {
            "caso": _completo(srv, con, ctx, fila),
            "accesos": accesos._a_contrato(con, ctx, caso_id)["accesos"],
            "tareas": tareas.tareas_del_caso(srv, con, ctx, caso_id),
            "entregas": [entregas._detalle(srv, con, f) for f in entregadas],
            "constancias": [constancias._detalle(srv, con, caso_id, s["id"]) for s in selladas],
        }


def _clientes(srv: Servicios, con: sqlite3.Connection, ctx: Contexto) -> list[dict]:
    consulta, valores = clientes._seleccionar(ctx)
    filas = con.execute(f"{consulta} ORDER BY cl.nombre_busqueda, cl.id", valores).fetchall()
    return [clientes._a_contrato(srv, f) for f in filas]


# --- El índice en Excel -----------------------------------------------------------------------

TRAMITES = {**NOMBRES, "jubilacion_ordinaria": "Jubilación ordinaria"}
COLUMNAS = {
    "Casos": (
        ("Caso", 38),
        ("Cliente", 30),
        ("Trámite", 26),
        ("Lo lleva", 24),
        ("Resultados guardados", 34),
        ("Constancias", 12),
        ("Reservado", 11),
        ("En la papelera", 14),
        ("Creado", 12),
        ("Último cambio", 14),
        ("Archivo", 70),
    ),
    "Clientes": (
        ("Cliente", 30),
        ("CUIL", 15),
        ("Teléfono", 18),
        ("Correo", 30),
        ("Nota", 60),
        ("Casos activos", 13),
        ("Creado", 12),
    ),
}


def _fecha(iso: str) -> datetime:
    return datetime.fromisoformat(iso).replace(tzinfo=None)


def _si(valor: bool) -> str:
    return "Sí" if valor else ""


def fila_del_caso(todo: dict, archivo: str) -> tuple:
    caso = todo["caso"]
    return (
        caso["nombre"],
        caso["cliente"]["nombre"] if caso["cliente"] else "",
        TRAMITES.get(caso["tramite"], caso["tramite"]),
        caso["responsable"]["nombre"],
        ", ".join(NOMBRES.get(e, "Comparación de criterios") for e in caso["etapas"]),
        len(todo["constancias"]),
        _si(caso["reservado"]),
        _si(caso["archivado"]),
        _fecha(caso["creado"]),
        _fecha(caso["modificado"]),
        archivo,
    )


def fila_del_cliente(cliente: dict) -> tuple:
    return (
        cliente["nombre"],
        *(cliente.get(campo, "") for campo in ("cuil", "telefono", "correo", "nota")),
        cliente["casos"],
        _fecha(cliente["creado"]),
    )


def _indice(casos: list[tuple], personas: list[tuple]) -> bytes:
    """Los textos van como texto: un nombre que empieza con «=» no puede ser una fórmula."""
    salida = io.BytesIO()
    libro = xlsxwriter.Workbook(salida, {"in_memory": True})
    titulo = libro.add_format({"bold": True, "bg_color": "#F4F2FA", "bottom": 1, "valign": "top"})
    texto = libro.add_format({"text_wrap": True, "valign": "top"})
    dia = libro.add_format({"num_format": "dd/mm/yyyy", "align": "left", "valign": "top"})
    for nombre, filas in (("Casos", casos), ("Clientes", personas)):
        hoja = libro.add_worksheet(nombre)
        columnas = COLUMNAS[nombre]
        for c, (rotulo, ancho) in enumerate(columnas):
            hoja.set_column(c, c, ancho)
            hoja.write_string(0, c, rotulo, titulo)
        for f, fila in enumerate(filas, start=1):
            for c, valor in enumerate(fila):
                if isinstance(valor, datetime):
                    hoja.write_datetime(f, c, valor, dia)
                elif isinstance(valor, int):
                    hoja.write_number(f, c, valor, texto)
                else:
                    hoja.write_string(f, c, valor, texto)
        hoja.freeze_panes(1, 1)
        hoja.autofilter(0, 0, len(filas), len(columnas) - 1)
        hoja.set_landscape()
        hoja.fit_to_pages(1, 0)
        hoja.repeat_rows(0)
    libro.close()
    return salida.getvalue()


# --- El archivo -------------------------------------------------------------------------------


def armar(request: Request, ctx: Contexto) -> Iterator[bytes]:
    """El ZIP por partes. Lo que cuenta el total se escribe al final, con lo que de verdad entró."""
    srv = servicios(request)
    ahora = srv.ahora()
    salida = _Salida()

    def sumar(archivo: str, contenido: bytes) -> bytes:
        ficha = zipfile.ZipInfo(archivo, ahora.timetuple()[:6])
        ficha.compress_type = zipfile.ZIP_DEFLATED
        libro.writestr(ficha, contenido)
        return salida.tomar()

    with srv.almacen.lectura() as con:
        ids = [
            f["id"]
            for f in con.execute(
                "SELECT id FROM casos WHERE estudio_id = ? ORDER BY nombre_busqueda, id",
                (ctx.estudio["id"],),
            )
        ]
    with zipfile.ZipFile(salida, "w", zipfile.ZIP_DEFLATED) as libro:
        # Con el retorno de Windows: así se lee bien también en un Bloc de notas viejo.
        yield sumar("LEEME.txt", LEEME.replace("\n", "\r\n").encode("utf-8-sig"))
        filas, selladas = [], 0
        for caso_id in ids:
            todo = _caso(srv, ctx, caso_id)
            if todo is None:
                continue
            archivo = nombre_del_archivo(todo["caso"])
            filas.append(fila_del_caso(todo, archivo))
            selladas += len(todo["constancias"])
            yield sumar(archivo, _json(todo))
        with srv.almacen.lectura() as con:
            con.execute("BEGIN")
            personas = _clientes(srv, con, ctx)
            del_estudio = {
                "formato": FORMATO,
                "generado": instante(ahora),
                "casos": len(filas),
                "clientes": len(personas),
                "constancias": selladas,
                "estudio": estudio._estudio_a_contrato(request, con, ctx.estudio),
                "integrantes": estudio.integrantes_de(con, ctx.estudio["id"]),
                "invitaciones": estudio.invitaciones_de(srv, con, ctx.estudio["id"]),
            }
        yield sumar("clientes.json", _json({"clientes": personas}))
        yield sumar("clave-publica.json", _json(srv.sellador.a_contrato()))
        yield sumar("indice.xlsx", _indice(filas, [fila_del_cliente(p) for p in personas]))
        yield sumar("estudio.json", _json(del_estudio))
    yield salida.tomar()


@exportacion.post("/estudio/exportacion", operation_id="exportarEstudio")
def exportar_estudio(request: Request, datos: ConfirmacionEntrada):
    srv = servicios(request)
    with srv.almacen.transaccion() as con:
        ctx = autenticar(request, con)
        exigir_titular(ctx)
        confirmar_identidad(request, ctx, datos, "la descarga")
    limitar(request, (f"exportacion:{ctx.usuario['id']}", POR_HORA, 3600))
    nombre = f"iusia-estudio-{srv.hoy().isoformat()}.zip"
    return StreamingResponse(
        armar(request, ctx),
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{nombre}"'},
    )
