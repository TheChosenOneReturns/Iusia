"""Comprueba la cadena de constancias de cada estudio (o de uno) y sale con 1 si algo no cierra.

Uso (desde backend/):
    python -m scripts.verificar_cadena                # todos los estudios
    python -m scripts.verificar_cadena --estudio est_x

Revisa el orden, el enlace de cada constancia con la anterior, la huella del registro, la firma con
la clave de IUSIA_CLAVE_FIRMA y, si el contenido sigue guardado, que se descifre con
IUSIA_CLAVE_DATOS y que sus huellas coincidan con las selladas.
"""

import argparse
import sys

from api.config import Configuracion
from api.sesion import clave_de_datos, clave_de_firma
from persistencia import Almacen, Cifrador
from persistencia.constancias import verificar_cadena
from persistencia.sellos import Sellador


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--estudio", help="id del estudio (por defecto, todos)")
    args = parser.parse_args()

    config = Configuracion()
    with Almacen(config.ruta_base_datos).transaccion() as con:
        revisadas, problemas = verificar_cadena(
            con,
            Sellador(clave_de_firma(config)),
            Cifrador(clave_de_datos(config)),
            args.estudio,
        )
    for problema in problemas:
        print(problema)
    if problemas:
        print(f"{len(problemas)} problemas en {revisadas} constancias.")
        return 1
    print(f"Las {revisadas} constancias están íntegras.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
