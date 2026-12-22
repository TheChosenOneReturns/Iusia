"""Copia de seguridad consistente de la base de sesiones y casos, con el servicio andando.

Uso (desde backend/):
    python -m scripts.respaldo                    # en var/respaldos/iusia-AAAAMMDD-HHMMSS.sqlite3
    python -m scripts.respaldo D:/respaldos/iusia.sqlite3
    python -m scripts.respaldo --controlar --horas 24   # sale con 1 si la última copia es vieja
    python -m scripts.respaldo --cada 60 --conservar 30  # una por hora, y borra las que sobran

Usa la API de copia de SQLite, que respeta las transacciones en curso. El contenido de los casos
sigue cifrado en la copia: sin IUSIA_CLAVE_DATOS no se puede leer, así que la clave se guarda
aparte, nunca junto al respaldo. Usa IUSIA_BASE_DATOS.

Junto a la copia deja su ficha (`<copia>.json`): la huella del archivo, cuándo se hizo y cuántas
filas tiene cada tabla. No lleva datos de nadie. `scripts.restaurar` la usa para comprobarla.

Con `--conservar DÍAS` quedan todas las de los últimos dos días y, de los anteriores, la última de
cada día. Solo borra copias que hizo este comando con su nombre automático: una copia con otro
nombre no se toca, y la última tampoco.
"""

import argparse
import hashlib
import json
import re
import sqlite3
import time
from collections.abc import Callable
from contextlib import closing
from datetime import datetime, timedelta
from pathlib import Path

from api.config import Configuracion
from persistencia import ahora

NOMBRE_AUTOMATICO = re.compile(r"iusia-\d{8}-\d{6}\.sqlite3")
RECIENTES = timedelta(days=2)
"""De este tiempo para acá se conservan todas las copias, no una por día."""


def huella_de(archivo: Path) -> str:
    with archivo.open("rb") as abierto:
        return "sha256:" + hashlib.file_digest(abierto, "sha256").hexdigest()


def ruta_de_la_ficha(copia: Path) -> Path:
    return copia.with_name(copia.name + ".json")


def leer_ficha(copia: Path) -> dict | None:
    ficha = ruta_de_la_ficha(copia)
    return json.loads(ficha.read_text(encoding="utf-8")) if ficha.exists() else None


def cantidades(con: sqlite3.Connection) -> dict[str, int]:
    """Cuántas filas tiene cada tabla."""
    tablas = con.execute(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' "
        "ORDER BY name"
    ).fetchall()
    return {t[0]: con.execute(f'SELECT count(*) FROM "{t[0]}"').fetchone()[0] for t in tablas}


def copiar(origen: Path, destino: Path) -> None:
    """Copia una base abierta o cerrada a un archivo solo, sin `-wal` ni `-shm`."""
    with (
        closing(sqlite3.connect(origen)) as fuente,
        closing(sqlite3.connect(destino)) as copia,
    ):
        fuente.backup(copia)
        copia.execute("PRAGMA journal_mode = DELETE")


def respaldar(origen: Path, destino: Path) -> Path:
    if not origen.exists():
        raise SystemExit(f"No existe la base {origen}.")
    if destino.exists():
        raise SystemExit(f"Ya existe {destino}: elegí otro nombre.")
    destino.parent.mkdir(parents=True, exist_ok=True)
    creada = ahora()
    try:
        copiar(origen, destino)
        with closing(sqlite3.connect(destino)) as copia:
            if copia.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
                raise SystemExit(f"La copia {destino} no pasó el control de integridad.")
            ficha = {
                "creada": creada.isoformat(),
                "esquema": copia.execute("PRAGMA user_version").fetchone()[0],
                "cantidades": cantidades(copia),
            }
        ficha["huella"] = huella_de(destino)
        ruta_de_la_ficha(destino).write_text(
            json.dumps(ficha, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )
    except BaseException:
        # Una copia a medias ocupa lugar y se confunde con una buena. No existía antes de empezar.
        destino.unlink(missing_ok=True)
        ruta_de_la_ficha(destino).unlink(missing_ok=True)
        raise
    return destino


def hace(edad: timedelta) -> str:
    minutos = max(0, round(edad / timedelta(minutes=1)))
    if minutos < 120:
        return f"hace {minutos} minuto{'' if minutos == 1 else 's'}"
    horas = round(minutos / 60)
    return f"hace {horas} horas" if horas < 48 else f"hace {round(horas / 24)} días"


def _con_fecha(carpeta: Path) -> list[tuple[datetime, Path]]:
    """Las copias que tienen su ficha, de la más vieja a la más nueva."""
    return sorted(
        (datetime.fromisoformat(leer_ficha(copia)["creada"]), copia)
        for copia in carpeta.glob("*.sqlite3")
        if ruta_de_la_ficha(copia).exists()
    )


def sobrantes(carpeta: Path, dias: int, cuando: datetime | None = None) -> list[Path]:
    """Las copias automáticas que ya no hacen falta, según la regla de `--conservar`."""
    cuando = cuando or ahora()
    copias = [
        (creada, copia)
        for creada, copia in _con_fecha(carpeta)
        if NOMBRE_AUTOMATICO.fullmatch(copia.name)
    ]
    ultima_del_dia = {creada.date(): copia for creada, copia in copias}
    quedan = {
        copia
        for creada, copia in copias
        if cuando - creada <= RECIENTES
        or (cuando - creada <= timedelta(days=dias) and ultima_del_dia[creada.date()] == copia)
    }
    quedan.update(copia for _, copia in copias[-1:])
    return [copia for _, copia in copias if copia not in quedan]


def copia_nueva(origen: Path, carpeta: Path, conservar: int | None = None) -> str:
    """Hace una copia con nombre automático y borra las que sobran. Devuelve qué hizo."""
    marca = ahora().strftime("%Y%m%d-%H%M%S")
    destino = respaldar(origen, carpeta / f"iusia-{marca}.sqlite3")
    viejas = sobrantes(carpeta, conservar) if conservar else []
    for copia in viejas:
        copia.unlink()
        ruta_de_la_ficha(copia).unlink()
    borradas = f" Se borraron {len(viejas)} de las viejas." if viejas else ""
    return f"Respaldo listo: {destino}.{borradas}"


def repetir(
    hacer: Callable[[], str],
    minutos: float,
    dormir: Callable[[float], None] = time.sleep,
    veces: int | None = None,
) -> None:
    """Una copia ahora y otra cada tantos minutos. Si una falla, lo dice y sigue con la próxima:
    `--controlar` avisa si la última quedó vieja."""
    while veces is None or veces > 0:
        try:
            print(hacer(), flush=True)
        except (SystemExit, OSError, sqlite3.Error) as error:
            print(f"La copia falló: {error}", flush=True)
        veces = None if veces is None else veces - 1
        dormir(minutos * 60)


def controlar(carpeta: Path, horas: float) -> tuple[bool, str]:
    """Si la última copia de la carpeta tiene menos de `horas`. Sirve para un cron o un monitor."""
    fichas = _con_fecha(carpeta)
    if not fichas:
        return False, f"No hay ninguna copia en {carpeta}."
    creada, copia = fichas[-1]
    edad = ahora() - creada
    return edad <= timedelta(hours=horas), f"La última copia es {copia.name}, de {hace(edad)}."


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("destino", nargs="?", type=Path, help="el archivo de la copia")
    parser.add_argument(
        "--controlar", action="store_true", help="no copia: mira la edad de la última"
    )
    parser.add_argument("--horas", type=float, default=24, help="edad máxima, con --controlar")
    parser.add_argument("--cada", type=float, metavar="MINUTOS", help="repite, sin terminar")
    parser.add_argument(
        "--conservar", type=int, metavar="DÍAS", help="borra las copias automáticas que sobran"
    )
    args = parser.parse_args()
    if args.destino and not args.controlar and (args.cada or args.conservar):
        parser.error("--cada y --conservar van sin destino: usan la carpeta de siempre.")
    if (args.cada is not None and args.cada <= 0) or (
        args.conservar is not None and args.conservar < 1
    ):
        parser.error("--cada y --conservar tienen que ser mayores que cero.")

    origen = Path(Configuracion().ruta_base_datos)
    carpeta = origen.parent / "respaldos"
    if args.controlar:
        al_dia, texto = controlar(args.destino or carpeta, args.horas)
        print(texto)
        raise SystemExit(0 if al_dia else 1)
    if args.destino:
        print(f"Respaldo listo: {respaldar(origen, args.destino)}")
    elif args.cada:
        repetir(lambda: copia_nueva(origen, carpeta, args.conservar), args.cada)
    else:
        print(copia_nueva(origen, carpeta, args.conservar))


if __name__ == "__main__":
    main()
