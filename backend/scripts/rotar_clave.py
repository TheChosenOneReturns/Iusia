"""Vuelve a cifrar los casos, los clientes y las tareas con una clave nueva.

Uso (desde backend/, con el servicio detenido y un respaldo hecho):
    python -m scripts.rotar_clave                 # genera la clave nueva y la muestra
    python -m scripts.rotar_clave --nueva <clave> # usa una clave nueva ya generada

La clave actual es IUSIA_CLAVE_DATOS (en desarrollo, var/clave-datos.dev). Todo se vuelve a
cifrar en una sola transacción: si un valor no se descifra, no cambia nada. Después hay que poner
la clave nueva en IUSIA_CLAVE_DATOS antes de levantar el servicio; en desarrollo, el script la
escribe en var/clave-datos.dev.
"""

import argparse
from pathlib import Path

from api.clientes import indice_del_cuil, lugar_de_los_datos
from api.config import Configuracion
from api.entregas import lugar_de_la_copia
from api.sesion import clave_de_datos, ruta_clave_de_desarrollo
from api.tareas import lugar_de_la_tarea
from persistencia import Almacen, Cifrador
from persistencia.cifrado import generar_clave
from persistencia.constancias import lugar_del_contenido


def rotar(almacen: Almacen, actual: Cifrador, nuevo: Cifrador) -> tuple[int, int, int, int]:
    """Devuelve cuántos borradores, resultados, clientes y tareas se volvieron a cifrar.

    Los resultados incluyen el contenido de las constancias y las copias de lo entregado. Las
    huellas y la firma no cambian: se calculan sobre la solicitud y la respuesta, no sobre el texto
    cifrado.
    """
    with almacen.transaccion() as con:
        borradores = con.execute(
            "SELECT id, borrador FROM casos WHERE borrador IS NOT NULL"
        ).fetchall()
        for fila in borradores:
            lugar = f"{fila['id']}:borrador"
            valor = actual.descifrar(fila["borrador"], lugar)
            con.execute(
                "UPDATE casos SET borrador = ? WHERE id = ?",
                (nuevo.cifrar(valor, lugar), fila["id"]),
            )
        resultados = con.execute("SELECT caso_id, etapa, contenido FROM resultados").fetchall()
        for fila in resultados:
            lugar = f"{fila['caso_id']}:resultado:{fila['etapa']}"
            valor = actual.descifrar(fila["contenido"], lugar)
            con.execute(
                "UPDATE resultados SET contenido = ? WHERE caso_id = ? AND etapa = ?",
                (nuevo.cifrar(valor, lugar), fila["caso_id"], fila["etapa"]),
            )
        contenidos = con.execute(
            "SELECT constancia_id, caso_id, contenido FROM constancias_contenido"
        ).fetchall()
        for fila in contenidos:
            lugar = lugar_del_contenido(fila["caso_id"], fila["constancia_id"])
            valor = actual.descifrar(fila["contenido"], lugar)
            con.execute(
                "UPDATE constancias_contenido SET contenido = ? WHERE constancia_id = ?",
                (nuevo.cifrar(valor, lugar), fila["constancia_id"]),
            )
        copias = con.execute(
            "SELECT id, caso_id, copia FROM entregas WHERE copia IS NOT NULL"
        ).fetchall()
        for fila in copias:
            lugar = lugar_de_la_copia(fila["caso_id"], fila["id"])
            valor = actual.descifrar(fila["copia"], lugar)
            con.execute(
                "UPDATE entregas SET copia = ? WHERE id = ?",
                (nuevo.cifrar(valor, lugar, comprimir=True), fila["id"]),
            )
        clientes = con.execute(
            "SELECT id, estudio_id, datos FROM clientes WHERE datos IS NOT NULL"
        ).fetchall()
        for fila in clientes:
            lugar = lugar_de_los_datos(fila["id"])
            valor = actual.descifrar(fila["datos"], lugar)
            con.execute(
                "UPDATE clientes SET datos = ?, indice_cuil = ? WHERE id = ?",
                (
                    nuevo.cifrar(valor, lugar),
                    indice_del_cuil(nuevo, fila["estudio_id"], valor.get("cuil")),
                    fila["id"],
                ),
            )
        tareas = con.execute("SELECT id, contenido FROM tareas").fetchall()
        for fila in tareas:
            lugar = lugar_de_la_tarea(fila["id"])
            valor = actual.descifrar(fila["contenido"], lugar)
            con.execute(
                "UPDATE tareas SET contenido = ? WHERE id = ?",
                (nuevo.cifrar(valor, lugar), fila["id"]),
            )
    calculos = len(resultados) + len(contenidos) + len(copias)
    return len(borradores), calculos, len(clientes), len(tareas)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--nueva", help="clave nueva en base64 (32 bytes)")
    args = parser.parse_args()

    config = Configuracion()
    clave_nueva = args.nueva or generar_clave()
    nuevo = Cifrador(clave_nueva)
    borradores, resultados, clientes, tareas = rotar(
        Almacen(config.ruta_base_datos), Cifrador(clave_de_datos(config)), nuevo
    )
    print(
        f"Se volvieron a cifrar {borradores} borradores, {resultados} resultados, "
        f"{clientes} clientes y {tareas} tareas."
    )
    if config.clave_datos:
        if not args.nueva:
            print(f"Clave nueva: {clave_nueva}")
        print("Poné la clave nueva en IUSIA_CLAVE_DATOS antes de levantar el servicio.")
    else:
        ruta: Path = ruta_clave_de_desarrollo(config)
        ruta.write_text(clave_nueva, encoding="utf-8")
        print(f"Clave de desarrollo nueva en {ruta}.")


if __name__ == "__main__":
    main()
