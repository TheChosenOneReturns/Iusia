"""Ensaya la restauración de una copia o, ante una pérdida, la pone en su lugar.

Uso (desde backend/):
    python -m scripts.restaurar var/respaldos/iusia-X.sqlite3               # ensayo: no cambia nada
    python -m scripts.restaurar var/respaldos/iusia-X.sqlite3 --json        # para un registro
    python -m scripts.restaurar var/respaldos/iusia-X.sqlite3 --definitiva  # ante una pérdida

El ensayo restaura en una carpeta temporal, que borra al terminar, y revisa el archivo, el esquema,
los casos, sus permisos y versiones, los clientes, las tareas y la cadena de constancias. Sale con 1
si algo no cierra. No abre la base del servicio, así que se puede correr con él andando.

`--definitiva` hace la misma revisión y, solo si cierra, deja la copia en IUSIA_BASE_DATOS. Se
corre con el servicio detenido. No pisa nada: si ahí queda una base, o su `-wal` o `-shm`, se
detiene. Cierra todas las sesiones y anula los enlaces y las invitaciones pendientes, porque la
copia puede traer alguno que ya se había cerrado o cancelado.

Usa IUSIA_CLAVE_DATOS e IUSIA_CLAVE_FIRMA: las que regían cuando se hizo la copia.
Esto no es la papelera: un caso archivado se restaura desde Iusia, sin copias.
"""

import argparse
import json
import sqlite3
import sys
import tempfile
from collections.abc import Callable
from contextlib import closing
from dataclasses import asdict, dataclass, field
from datetime import datetime
from pathlib import Path
from time import perf_counter

from api.clientes import lugar_de_los_datos
from api.config import Configuracion
from api.entregas import lugar_de_la_copia
from api.sesion import clave_de_datos, clave_de_firma
from api.tareas import lugar_de_la_tarea
from persistencia import Almacen, Cifrador, ahora
from persistencia.base import MIGRACIONES
from persistencia.constancias import verificar_cadena
from persistencia.sellos import Sellador
from scripts.respaldo import copiar, hace, huella_de, leer_ficha


@dataclass
class Control:
    nombre: str
    revisados: int = 0
    problemas: list[str] = field(default_factory=list)
    ms: int = 0


@dataclass
class Informe:
    copia: str
    creada: str | None
    """Cuándo se hizo la copia: lo guardado después no está. Falta si no tiene ficha."""
    esquema: int | None = None
    controles: list[Control] = field(default_factory=list)

    @property
    def cierra(self) -> bool:
        return not any(c.problemas for c in self.controles)


# --- Cada control -----------------------------------------------------------------------------


def _archivo(copia: Path, ficha: dict | None) -> Control:
    control = Control("Archivo", 1)
    if ficha is None:
        control.problemas.append("Falta su ficha (.json): no se puede saber si es la que se hizo.")
    elif huella_de(copia) != ficha["huella"]:
        control.problemas.append("La huella no es la de su ficha: el archivo cambió o se cortó.")
    return control


def _esquema(ruta: Path, informe: Informe) -> Control:
    """Integridad de SQLite, versión del esquema y referencias. Deja la copia migrada."""
    control = Control("Base y esquema", 1)
    try:
        with closing(sqlite3.connect(ruta)) as con:
            informe.esquema = con.execute("PRAGMA user_version").fetchone()[0]
            estado = con.execute("PRAGMA integrity_check").fetchone()[0]
        if estado != "ok":
            control.problemas.append(f"La base está dañada: {estado}")
        elif informe.esquema > len(MIGRACIONES):
            control.problemas.append(
                f"La copia es del esquema {informe.esquema} y este código llega al "
                f"{len(MIGRACIONES)}: hace falta la versión de Iusia que la hizo."
            )
        elif informe.esquema == 0:
            control.problemas.append("No es una base de Iusia, o está vacía.")
        else:
            with Almacen(ruta).transaccion() as con:
                for fila in con.execute("PRAGMA foreign_key_check").fetchall():
                    control.problemas.append(f"{fila[0]}: apunta a algo que no está en {fila[2]}.")
    except sqlite3.DatabaseError as error:
        control.problemas.append(f"No se puede leer la base: {error}")
    return control


def _descifrar(control: Control, cifrador: Cifrador, valor: bytes | None, lugar: str) -> None:
    if valor is None:
        return
    control.revisados += 1
    try:
        cifrador.descifrar(valor, lugar)
    except ValueError:
        control.problemas.append(f"{lugar}: no se descifra con esta IUSIA_CLAVE_DATOS.")


def _casos(con: sqlite3.Connection, cifrador: Cifrador) -> Control:
    """Cada borrador, resultado y copia entregada se abre, y cita constancias que existen."""
    control = Control("Casos y resultados")
    for fila in con.execute("SELECT id, version, borrador FROM casos"):
        _descifrar(control, cifrador, fila["borrador"], f"{fila['id']}:borrador")
        if fila["version"] < 1:
            control.problemas.append(f"{fila['id']}: la versión no es válida.")
    for fila in con.execute("SELECT caso_id, etapa, contenido, constancias FROM resultados"):
        lugar = f"{fila['caso_id']}:resultado:{fila['etapa']}"
        _descifrar(control, cifrador, fila["contenido"], lugar)
        for constancia in json.loads(fila["constancias"] or "[]"):
            existe = con.execute(
                "SELECT 1 FROM constancias WHERE id = ? AND caso_id = ?",
                (constancia, fila["caso_id"]),
            ).fetchone()
            if existe is None:
                control.problemas.append(f"{lugar}: cita la constancia {constancia}, que no está.")
    for fila in con.execute("SELECT id, caso_id, copia FROM entregas"):
        _descifrar(control, cifrador, fila["copia"], lugar_de_la_copia(fila["caso_id"], fila["id"]))
    return control


CRUCES = {
    "el caso lo lleva alguien de otro estudio": """
        SELECT c.id FROM casos c JOIN usuarios u ON u.id = c.responsable_id
        WHERE u.estudio_id != c.estudio_id""",
    "el caso tiene un cliente de otro estudio": """
        SELECT c.id FROM casos c JOIN clientes cl ON cl.id = c.cliente_id
        WHERE cl.estudio_id != c.estudio_id""",
    "tiene acceso alguien de otro estudio": """
        SELECT a.caso_id FROM accesos_caso a JOIN casos c ON c.id = a.caso_id
        JOIN usuarios u ON u.id = a.usuario_id WHERE u.estudio_id != c.estudio_id""",
    "una tarea es de alguien de otro estudio": """
        SELECT t.caso_id FROM tareas t JOIN casos c ON c.id = t.caso_id
        JOIN usuarios u ON u.id = t.responsable_id
        WHERE t.hecha_el IS NULL AND u.estudio_id != c.estudio_id""",
    "el estudio tiene personas y ningún titular": """
        SELECT estudio_id FROM usuarios GROUP BY estudio_id HAVING sum(rol = 'titular') = 0""",
}
"""Lo que abriría un caso a quien no corresponde, o lo dejaría sin quien lo gestione."""


def _permisos(con: sqlite3.Connection) -> Control:
    control = Control("Permisos")
    control.revisados = con.execute(
        "SELECT (SELECT count(*) FROM casos) + (SELECT count(*) FROM accesos_caso)"
    ).fetchone()[0]
    for problema, consulta in CRUCES.items():
        control.problemas += [f"{fila[0]}: {problema}." for fila in con.execute(consulta)]
    return control


def _clientes_y_tareas(con: sqlite3.Connection, cifrador: Cifrador) -> Control:
    control = Control("Clientes y tareas")
    for fila in con.execute("SELECT id, datos FROM clientes"):
        _descifrar(control, cifrador, fila["datos"], lugar_de_los_datos(fila["id"]))
    for fila in con.execute("SELECT id, contenido FROM tareas"):
        _descifrar(control, cifrador, fila["contenido"], lugar_de_la_tarea(fila["id"]))
    return control


def _constancias(con: sqlite3.Connection, sellador: Sellador, cifrador: Cifrador) -> Control:
    revisadas, problemas = verificar_cadena(con, sellador, cifrador)
    return Control("Constancias", revisadas, problemas)


# --- El ensayo y la restauración --------------------------------------------------------------


def revisar(copia: Path, restaurada: Path, cifrador: Cifrador, sellador: Sellador) -> Informe:
    """Restaura la copia en `restaurada`, que no existe, y revisa todo lo que trae."""
    ficha = leer_ficha(copia)
    informe = Informe(copia.name, ficha and ficha["creada"])

    def medir(hacer: Callable[[], Control]) -> Control:
        inicio = perf_counter()
        control = hacer()
        control.ms = round((perf_counter() - inicio) * 1000)
        informe.controles.append(control)
        return control

    def restaurar_y_mirar() -> Control:
        try:
            copiar(copia, restaurada)
        except sqlite3.DatabaseError as error:
            return Control("Base y esquema", 1, [f"No se puede leer la base: {error}"])
        return _esquema(restaurada, informe)

    medir(lambda: _archivo(copia, ficha))
    if medir(restaurar_y_mirar).problemas:
        return informe  # sin una base sana, lo demás daría errores que no dicen nada
    with Almacen(restaurada).transaccion() as con:
        medir(lambda: _casos(con, cifrador))
        medir(lambda: _permisos(con))
        medir(lambda: _clientes_y_tareas(con, cifrador))
        medir(lambda: _constancias(con, sellador, cifrador))
    return informe


def cerrar_accesos(base: Path) -> None:
    """Todos vuelven a ingresar: la copia puede traer una sesión o un enlace que ya no valían."""
    with Almacen(base).transaccion() as con:
        con.execute("DELETE FROM sesiones")
        con.execute("DELETE FROM enlaces")
        con.execute("UPDATE invitaciones SET estado = 'cancelada' WHERE estado = 'pendiente'")


def restos(base: Path) -> list[Path]:
    """Lo que hay en el lugar de la base. Un `-wal` viejo dañaría la restaurada."""
    juntos = [base.with_name(base.name + sufijo) for sufijo in ("", "-wal", "-shm", "-journal")]
    return [ruta for ruta in juntos if ruta.exists()]


def escribir(informe: Informe, total_ms: int) -> str:
    renglones = [f"Copia: {informe.copia}"]
    if informe.creada:
        edad = hace(ahora() - datetime.fromisoformat(informe.creada))
        renglones.append(f"Hecha {edad} ({informe.creada}). Lo guardado después no está en ella.")
    for control in informe.controles:
        cuantos = len(control.problemas)
        estado = "bien" if not cuantos else "1 problema" if cuantos == 1 else f"{cuantos} problemas"
        renglones.append(f"  {control.nombre}: {estado}. Revisados: {control.revisados}.")
        renglones += [f"    - {problema}" for problema in control.problemas]
    renglones.append(f"Tiempo total: {total_ms / 1000:.1f} segundos.".replace(".", ",", 1))
    return "\n".join(renglones)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("copia", type=Path)
    parser.add_argument(
        "--definitiva", action="store_true", help="deja la copia en IUSIA_BASE_DATOS"
    )
    parser.add_argument("--json", action="store_true", help="el informe en JSON")
    args = parser.parse_args()

    config = Configuracion()
    base = Path(config.ruta_base_datos)
    if not args.copia.exists():
        raise SystemExit(f"No existe la copia {args.copia}.")
    if args.copia.resolve() == base.resolve():
        raise SystemExit(
            "Esa es la base del servicio, no una copia. Hacé una con scripts.respaldo."
        )
    if args.definitiva and (quedan := restos(base)):
        raise SystemExit(
            "Hay una base en el lugar de destino. Con el servicio detenido, mové estos archivos a "
            "otra carpeta, sin borrarlos, y volvé a empezar:\n"
            + "\n".join(f"  {ruta}" for ruta in quedan)
        )

    inicio = perf_counter()
    with tempfile.TemporaryDirectory(prefix="iusia-restauracion-") as carpeta:
        restaurada = Path(carpeta) / "iusia.sqlite3"
        informe = revisar(
            args.copia,
            restaurada,
            Cifrador(clave_de_datos(config)),
            Sellador(clave_de_firma(config)),
        )
        if args.definitiva and informe.cierra:
            cerrar_accesos(restaurada)
            base.parent.mkdir(parents=True, exist_ok=True)
            parcial = base.with_name(base.name + ".restaurando")
            parcial.unlink(missing_ok=True)
            copiar(restaurada, parcial)
            parcial.replace(base)
    total_ms = round((perf_counter() - inicio) * 1000)

    if args.json:
        datos = {**asdict(informe), "cierra": informe.cierra, "total_ms": total_ms}
        print(json.dumps(datos, ensure_ascii=False, indent=2))
    else:
        print(escribir(informe, total_ms))
        if not informe.cierra:
            print("La copia NO sirve como está. No se cambió nada.")
        elif args.definitiva:
            print(f"La base quedó en {base}. Se cerraron todas las sesiones.")
            print(
                "Antes de avisar que está lista, revisá integrantes, accesos y casos: la copia "
                "puede traer algo que después se había quitado o borrado."
            )
        else:
            print("La copia se puede restaurar. Fue un ensayo: no se cambió nada.")
    return 0 if informe.cierra else 1


if __name__ == "__main__":
    sys.exit(main())
