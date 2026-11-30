"""Actualiza backend/data/ipc_nacional.csv y ripte.csv desde Series de Tiempo (datos.gob.ar).

Uso, desde backend/:  python scripts/actualizar_series.py

- Descarga cada serie desde diciembre 2016 (inicio del IPC nacional con base dic-2016 = 100).
- Conserva las filas cargadas a mano (fuente que no empieza con "datos.gob.ar"): tienen prioridad,
  porque corrigen o adelantan datos de la API con la publicación oficial del organismo.
- Descarta el último dato de la API si repite exactamente un valor anterior (pasó con el RIPTE de
  agosto 2026, que repetía junio).
Después de actualizar, correr pytest: los tests validan las fórmulas contra la movilidad oficial.
"""

import csv
import json
import sys
from pathlib import Path
from urllib.request import Request, urlopen

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from tablas.indices import CARPETA_DATOS, SERIES  # noqa: E402

DESDE = "2016-12-01"
API = "https://apis.datos.gob.ar/series/api/series/?ids={id}&start_date={desde}&limit=5000&format=json"


def descargar(id_serie: str) -> dict[str, str]:
    # La API rechaza el user-agent por defecto de urllib.
    pedido = Request(API.format(id=id_serie, desde=DESDE), headers={"User-Agent": "iusia/1.0"})
    with urlopen(pedido, timeout=60) as respuesta:
        datos = json.load(respuesta)
    valores = {fila[0][:7]: str(fila[1]) for fila in datos["data"] if fila[1] is not None}
    ordenados = list(valores.items())
    if len(ordenados) > 1 and ordenados[-1][1] in {v for _, v in ordenados[:-1]}:
        periodo, valor = ordenados[-1]
        print(f"  aviso: se descarta {periodo} ({valor}), repite un valor anterior")
        del valores[periodo]
    return valores


def actualizar(nombre: str) -> None:
    definicion = SERIES[nombre]
    ruta = CARPETA_DATOS / definicion.archivo
    manuales: dict[str, tuple[str, str]] = {}
    if ruta.exists():
        with open(ruta, encoding="utf-8", newline="") as archivo:
            for fila in csv.DictReader(archivo):
                if not fila["fuente"].startswith("datos.gob.ar"):
                    manuales[fila["periodo"]] = (fila["valor"], fila["fuente"])

    fuente_api = f"datos.gob.ar {definicion.id_datos_gob}"
    filas = {p: (v, fuente_api) for p, v in descargar(definicion.id_datos_gob).items()}
    filas.update(manuales)

    with open(ruta, "w", encoding="utf-8", newline="") as archivo:
        escritor = csv.writer(archivo, lineterminator="\n")
        escritor.writerow(["periodo", "valor", "fuente"])
        for periodo in sorted(filas):
            escritor.writerow([periodo, *filas[periodo]])
    print(f"{definicion.archivo}: {len(filas)} meses, hasta {max(filas)}")


if __name__ == "__main__":
    for nombre in SERIES:
        actualizar(nombre)
