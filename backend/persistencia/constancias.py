"""Constancias de cálculo: la cadena de cada estudio, de solo agregado (T-59, #197).

La tabla `constancias` guarda en claro lo que no es dato personal: las huellas, las versiones, la
firma y el lugar en la cadena. Los triggers de la migración impiden modificarla o borrarla. La
solicitud y la respuesta van cifradas en `constancias_contenido`, que sí se borra con el caso: el
sello sobrevive y sigue verificándose, pero el contenido deja de existir.
"""

import json
import sqlite3
from dataclasses import dataclass

from persistencia.cifrado import Cifrador
from persistencia.secretos import nuevo_id
from persistencia.sellos import (
    CAMPOS_DEL_REGISTRO,
    HUELLA_INICIAL,
    Sellador,
    bytes_de_huella,
    canonico,
    digesto_del_registro,
    huella,
)


def lugar_del_contenido(caso_id: str, constancia_id: str) -> str:
    """Datos asociados del cifrado: copiado a otra constancia u otro caso, no se descifra."""
    return f"{caso_id}:constancia:{constancia_id}"


@dataclass(frozen=True)
class Sello:
    """Lo que no depende del estudio: lo que hizo el motor y con qué versiones."""

    calculo: str
    solicitud: dict
    respuesta: dict
    version_motor: str
    commit: str | None
    version_datos: str
    huella_datos: str


def emitir(
    con: sqlite3.Connection,
    sellador: Sellador,
    cifrador: Cifrador,
    *,
    estudio_id: str,
    caso_id: str,
    usuario_id: str,
    creada: str,
    sello: Sello,
) -> str:
    """Agrega la constancia al final de la cadena del estudio y devuelve su id.

    Va dentro de la transacción de escritura del llamador (`BEGIN IMMEDIATE`): dos constancias del
    mismo estudio nunca toman el mismo lugar.
    """
    ultima = con.execute(
        "SELECT secuencia, huella_registro FROM constancias WHERE estudio_id = ? "
        "ORDER BY secuencia DESC LIMIT 1",
        (estudio_id,),
    ).fetchone()
    secuencia = ultima["secuencia"] + 1 if ultima else 1
    constancia_id = nuevo_id("cst")
    campos = {
        "huella_anterior": ultima["huella_registro"] if ultima else HUELLA_INICIAL,
        "id": constancia_id,
        "secuencia": secuencia,
        "calculo": sello.calculo,
        "huella_solicitud": huella(canonico(sello.solicitud)),
        "huella_respuesta": huella(canonico(sello.respuesta)),
        "version_motor": sello.version_motor,
        "huella_datos": sello.huella_datos,
        "version_datos": sello.version_datos,
        "creada": creada,
    }
    digesto = digesto_del_registro(campos)
    con.execute(
        "INSERT INTO constancias (id, estudio_id, secuencia, caso_id, calculo, creada, "
        "calculado_por, version_motor, commit_motor, version_datos, huella_datos, "
        "huella_solicitud, huella_respuesta, huella_anterior, huella_registro, firma) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        (
            constancia_id,
            estudio_id,
            secuencia,
            caso_id,
            sello.calculo,
            creada,
            usuario_id,
            sello.version_motor,
            sello.commit,
            sello.version_datos,
            sello.huella_datos,
            campos["huella_solicitud"],
            campos["huella_respuesta"],
            campos["huella_anterior"],
            "sha256:" + digesto.hex(),
            sellador.firmar(digesto),
        ),
    )
    contenido = {"solicitud": sello.solicitud, "respuesta": sello.respuesta}
    con.execute(
        "INSERT INTO constancias_contenido (constancia_id, caso_id, contenido) VALUES (?, ?, ?)",
        (
            constancia_id,
            caso_id,
            cifrador.cifrar(contenido, lugar_del_contenido(caso_id, constancia_id)),
        ),
    )
    return constancia_id


def registrar_manifiesto(
    con: sqlite3.Connection, huella_datos: str, tablas: list[dict], cuando: str
) -> None:
    """Guarda las tablas de una huella de datos la primera vez que se usa (B-14).

    Así, al comparar dos constancias, se sabe qué tablas cambiaron entre sus huellas.
    """
    con.execute(
        "INSERT OR IGNORE INTO manifiestos_datos (huella, tablas, registrado) VALUES (?, ?, ?)",
        (huella_datos, json.dumps(tablas, ensure_ascii=False), cuando),
    )


def tablas_del_manifiesto(con: sqlite3.Connection, huella_datos: str) -> list[dict] | None:
    """Las tablas de una huella de datos, o `None` si no se registró (constancias anteriores)."""
    fila = con.execute(
        "SELECT tablas FROM manifiestos_datos WHERE huella = ?", (huella_datos,)
    ).fetchone()
    return json.loads(fila["tablas"]) if fila else None


def campos_del_registro(fila: sqlite3.Row) -> dict:
    return {campo: fila[campo] for campo in CAMPOS_DEL_REGISTRO}


def registro_integro(con: sqlite3.Connection, fila: sqlite3.Row) -> bool:
    """La huella del registro coincide con sus campos y la anterior, con la constancia anterior."""
    if "sha256:" + digesto_del_registro(campos_del_registro(fila)).hex() != fila["huella_registro"]:
        return False
    if fila["secuencia"] == 1:
        return fila["huella_anterior"] == HUELLA_INICIAL
    anterior = con.execute(
        "SELECT huella_registro FROM constancias WHERE estudio_id = ? AND secuencia = ?",
        (fila["estudio_id"], fila["secuencia"] - 1),
    ).fetchone()
    return anterior is not None and anterior["huella_registro"] == fila["huella_anterior"]


def firma_valida(sellador: Sellador, fila: sqlite3.Row) -> bool:
    digesto = bytes_de_huella(fila["huella_registro"])
    return digesto is not None and sellador.verificar(digesto, fila["firma"])


def verificar_cadena(
    con: sqlite3.Connection,
    sellador: Sellador,
    cifrador: Cifrador,
    estudio_id: str | None = None,
) -> tuple[int, list[str]]:
    """Recorre la cadena de cada estudio (o de uno) y devuelve cuántas revisó y los problemas.

    Revisa el orden, el enlace con la anterior, la huella del registro, la firma y, si el contenido
    sigue guardado, que se descifre y que sus huellas coincidan con las selladas.
    """
    consulta = "SELECT * FROM constancias"
    valores: tuple = ()
    if estudio_id:
        consulta += " WHERE estudio_id = ?"
        valores = (estudio_id,)
    filas = con.execute(consulta + " ORDER BY estudio_id, secuencia", valores).fetchall()
    problemas: list[str] = []
    anterior: sqlite3.Row | None = None
    for fila in filas:
        nombre = f"{fila['id']} ({fila['estudio_id']} n.º {fila['secuencia']})"
        nuevo_estudio = anterior is None or anterior["estudio_id"] != fila["estudio_id"]
        esperada = 1 if nuevo_estudio else anterior["secuencia"] + 1
        if fila["secuencia"] != esperada:
            problemas.append(f"{nombre}: falta la constancia n.º {esperada} de la cadena.")
        enlace = HUELLA_INICIAL if nuevo_estudio else anterior["huella_registro"]
        if fila["huella_anterior"] != enlace:
            problemas.append(f"{nombre}: no enlaza con la constancia anterior.")
        digesto = digesto_del_registro(campos_del_registro(fila))
        if "sha256:" + digesto.hex() != fila["huella_registro"]:
            problemas.append(f"{nombre}: la huella del registro no coincide con sus campos.")
        if not firma_valida(sellador, fila):
            problemas.append(f"{nombre}: la firma no corresponde a la huella del registro.")
        guardado = con.execute(
            "SELECT caso_id, contenido FROM constancias_contenido WHERE constancia_id = ?",
            (fila["id"],),
        ).fetchone()
        if guardado is not None:
            try:
                contenido = cifrador.descifrar(
                    guardado["contenido"], lugar_del_contenido(guardado["caso_id"], fila["id"])
                )
            except ValueError:
                problemas.append(f"{nombre}: el contenido no se puede descifrar (¿fue alterado?).")
            else:
                if huella(canonico(contenido["solicitud"])) != fila["huella_solicitud"]:
                    problemas.append(f"{nombre}: la solicitud guardada no coincide con su huella.")
                if huella(canonico(contenido["respuesta"])) != fila["huella_respuesta"]:
                    problemas.append(f"{nombre}: la respuesta guardada no coincide con su huella.")
        anterior = fila
    return len(filas), problemas
