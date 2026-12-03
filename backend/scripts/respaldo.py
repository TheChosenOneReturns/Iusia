"""Copia de seguridad consistente de la base de sesiones y casos, con el servicio andando.

Uso (desde backend/):
    python -m scripts.respaldo                    # en var/respaldos/iusia-AAAAMMDD-HHMMSS.sqlite3
    python -m scripts.respaldo D:/respaldos/iusia.sqlite3

Usa la API de copia de SQLite, que respeta las transacciones en curso. El contenido de los casos
sigue cifrado en la copia: sin IUSIA_CLAVE_DATOS no se puede leer, así que la clave se guarda
aparte, nunca junto al respaldo. Usa IUSIA_BASE_DATOS.
"""

import argparse
import sqlite3
from pathlib import Path

from api.config import Configuracion
from persistencia import ahora


def respaldar(origen: Path, destino: Path) -> Path:
    if not origen.exists():
        raise SystemExit(f"No existe la base {origen}.")
    if destino.exists():
        raise SystemExit(f"Ya existe {destino}: elegí otro nombre.")
    destino.parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(origen) as fuente, sqlite3.connect(destino) as copia:
        fuente.backup(copia)
    with sqlite3.connect(destino) as copia:
        if copia.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
            raise SystemExit(f"La copia {destino} no pasó el control de integridad.")
    return destino


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("destino", nargs="?", type=Path)
    args = parser.parse_args()

    origen = Path(Configuracion().ruta_base_datos)
    marca = ahora().strftime("%Y%m%d-%H%M%S")
    destino = args.destino or origen.parent / "respaldos" / f"iusia-{marca}.sqlite3"
    print(f"Respaldo listo: {respaldar(origen, destino)}")


if __name__ == "__main__":
    main()
