"""Cambia la suscripción de un estudio. Mientras no haya cobro integrado, la administra una persona.

Uso (desde backend/):
    python -m scripts.suscripcion laura@ejemplo.test activa 2027-12-31
    python -m scripts.suscripcion laura@ejemplo.test cancelada

El estudio se busca por el correo de cualquiera de sus integrantes. Usa IUSIA_BASE_DATOS.
"""

import argparse
from datetime import date

from api.config import Configuracion
from persistencia import Almacen

ESTADOS = ("prueba", "activa", "vencida", "cancelada")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("correo")
    parser.add_argument("estado", choices=ESTADOS)
    parser.add_argument("vence", nargs="?", type=date.fromisoformat, help="AAAA-MM-DD")
    args = parser.parse_args()

    almacen = Almacen(Configuracion().ruta_base_datos)
    with almacen.transaccion() as con:
        fila = con.execute(
            "SELECT e.* FROM estudios e JOIN usuarios u ON u.estudio_id = e.id WHERE u.correo = ?",
            (args.correo.strip().lower(),),
        ).fetchone()
        if fila is None:
            raise SystemExit(f"No hay ninguna cuenta con el correo {args.correo}.")
        vence = (args.vence or date.fromisoformat(fila["suscripcion_vence"])).isoformat()
        con.execute(
            "UPDATE estudios SET suscripcion_estado = ?, suscripcion_vence = ? WHERE id = ?",
            (args.estado, vence, fila["id"]),
        )
    print(f"{fila['nombre']} ({fila['id']}): {args.estado}, vence {vence}.")


if __name__ == "__main__":
    main()
