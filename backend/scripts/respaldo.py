"""Copia de seguridad consistente de la base de sesiones y casos, con el servicio andando.

Uso (desde backend/):
    python -m scripts.respaldo                    # en var/respaldos/iusia-AAAAMMDD-HHMMSS.sqlite3
    python -m scripts.respaldo D:/respaldos/iusia.sqlite3
    python -m scripts.respaldo --controlar --horas 24   # sale con 1 si la última copia es vieja

Usa la API de copia de SQLite, que respeta las transacciones en curso. El contenido de los casos
sigue cifrado en la copia: sin IUSIA_CLAVE_DATOS no se puede leer, así que la clave se guarda
aparte, nunca junto al respaldo. Usa IUSIA_BASE_DATOS.

Junto a la copia deja su ficha (`<copia>.json`): la huella del archivo, cuándo se hizo y cuántas
filas tiene cada tabla. No lleva datos de nadie. `scripts.restaurar` la usa para comprobarla.
"""

import argparse
import hashlib
import json
import sqlite3
from contextlib import closing
from datetime import datetime, timedelta
from pathlib import Path

from api.config import Configuracion
from persistencia import ahora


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
    return destino


def hace(edad: timedelta) -> str:
    minutos = max(0, round(edad / timedelta(minutes=1)))
    if minutos < 120:
        return f"hace {minutos} minuto{'' if minutos == 1 else 's'}"
    horas = round(minutos / 60)
    return f"hace {horas} horas" if horas < 48 else f"hace {round(horas / 24)} días"


def controlar(carpeta: Path, horas: float) -> tuple[bool, str]:
    """Si la última copia de la carpeta tiene menos de `horas`. Sirve para un cron o un monitor."""
    fichas = [
        (datetime.fromisoformat(leer_ficha(copia)["creada"]), copia)
        for copia in carpeta.glob("*.sqlite3")
        if ruta_de_la_ficha(copia).exists()
    ]
    if not fichas:
        return False, f"No hay ninguna copia en {carpeta}."
    creada, copia = max(fichas)
    edad = ahora() - creada
    return edad <= timedelta(hours=horas), f"La última copia es {copia.name}, de {hace(edad)}."


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("destino", nargs="?", type=Path, help="el archivo de la copia")
    parser.add_argument(
        "--controlar", action="store_true", help="no copia: mira la edad de la última"
    )
    parser.add_argument("--horas", type=float, default=24, help="edad máxima, con --controlar")
    args = parser.parse_args()

    origen = Path(Configuracion().ruta_base_datos)
    if args.controlar:
        al_dia, texto = controlar(args.destino or origen.parent / "respaldos", args.horas)
        print(texto)
        raise SystemExit(0 if al_dia else 1)
    marca = ahora().strftime("%Y%m%d-%H%M%S")
    destino = args.destino or origen.parent / "respaldos" / f"iusia-{marca}.sqlite3"
    print(f"Respaldo listo: {respaldar(origen, destino)}")


if __name__ == "__main__":
    main()
