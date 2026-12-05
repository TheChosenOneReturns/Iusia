"""Estado de los datos: qué tablas de backend/data están al día, cuáles avisan y cuáles vencieron.

Uso (desde backend/):
    python -m scripts.estado_datos                 # tabla legible; sale con 1 si hay alguna vencida
    python -m scripts.estado_datos --json          # para un cron o un monitor
    python -m scripts.estado_datos --estricto      # también sale con 1 si hay avisos
    python -m scripts.estado_datos --hoy 2027-01-26

Las reglas están en tablas/frescura.py. La huella es la del manifiesto (tablas/manifiesto.py): la
misma que el servicio registra al arrancar.
"""

import argparse
import json
import sys
from datetime import date

from persistencia import hoy as hoy_en_argentina
from tablas.frescura import estado_general, evaluar_frescura
from tablas.manifiesto import CARPETA_DATOS, generar_manifiesto

ETIQUETAS = {"historica": "histórica", "al_dia": "al día", "aviso": "AVISO", "vencido": "VENCIDA"}


def informe(hoy: date) -> dict:
    manifiesto = generar_manifiesto(CARPETA_DATOS)
    frescuras = evaluar_frescura(manifiesto, hoy)
    return {
        "hoy": hoy.isoformat(),
        "estado": estado_general(frescuras),
        "huella": manifiesto.huella,
        "tablas": [f.a_dict() for f in frescuras],
    }


def texto(datos: dict) -> str:
    ancho = max(len(t["archivo"]) for t in datos["tablas"])
    lineas = [f"Datos al {datos['hoy']} · huella {datos['huella'][:16]}…", ""]
    for tabla in datos["tablas"]:
        etiqueta = ETIQUETAS[tabla["estado"]]
        lineas.append(f"{tabla['archivo']:<{ancho}}  {etiqueta:<9}  {tabla['detalle']}")
    lineas += ["", f"Estado general: {ETIQUETAS.get(datos['estado'], datos['estado'])}"]
    return "\n".join(lineas)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--hoy", type=date.fromisoformat, help="AAAA-MM-DD (por defecto, hoy)")
    parser.add_argument("--json", action="store_true", help="salida en JSON")
    parser.add_argument("--estricto", action="store_true", help="los avisos también fallan")
    args = parser.parse_args(argv)

    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")  # la consola de Windows usa cp1252
    datos = informe(args.hoy or hoy_en_argentina())
    print(json.dumps(datos, ensure_ascii=False, indent=2) if args.json else texto(datos))
    fallan = ("vencido", "aviso") if args.estricto else ("vencido",)
    return 1 if datos["estado"] in fallan else 0


if __name__ == "__main__":
    sys.exit(main())
