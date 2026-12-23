"""Actualiza las series oficiales de backend/data/.

- ipc_nacional.csv y ripte.csv, desde Series de Tiempo (datos.gob.ar).
- salarios_indec.csv, desde el archivo del INDEC (o Series de Tiempo, si no responde).
- tasa_pasiva_bcra.csv, desde la API de estadísticas del BCRA (variable 43, Comunicado P 14.290).

Uso, desde backend/:  python scripts/actualizar_series.py

IPC y RIPTE:

- Descarga cada serie desde diciembre 2016 (inicio del IPC nacional con base dic-2016 = 100).
- Conserva las filas cargadas a mano (fuente que no empieza con "datos.gob.ar"): tienen prioridad,
  porque corrigen o adelantan datos de la API con la publicación oficial del organismo.
- Descarta el último dato de la API si repite exactamente un valor anterior (pasó con el RIPTE de
  agosto 2026, que repetía junio).

Índice de salarios: se toma del INDEC porque Series de Tiempo lo suma unos dos meses después. La
serie anterior (salarios_indec_2001.csv) está cerrada y no se actualiza.

Tasa pasiva: se descarga entera, día por día, desde abril 1995 (primer mes con movilidad
cargada). La API pagina de a 3.000 registros.

Cada tabla se actualiza por separado y se escribe solo con la descarga completa: si una API no
responde, esa tabla queda como estaba, las demás se actualizan igual y el script sale con 1.

Después de actualizar, correr pytest: los tests validan las fórmulas contra la movilidad oficial.
"""

import csv
import io
import json
import re
import sys
from pathlib import Path
from urllib.request import Request, urlopen

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from tablas.indices import CARPETA_DATOS, SERIES  # noqa: E402
from tablas.tasa_pasiva import API_BCRA, ARCHIVO, VARIABLE_BCRA  # noqa: E402

DESDE = "2016-12-01"
API = "https://apis.datos.gob.ar/series/api/series/?ids={id}&start_date={desde}&limit=5000&format=json"
DESDE_TASA = "1995-04-01"
PAGINA_BCRA = 3000
FUENTE_SALARIOS = "INDEC indice_salarios.csv"


def _leer(url: str) -> bytes:
    # Las APIs rechazan el user-agent por defecto de urllib.
    with urlopen(Request(url, headers={"User-Agent": "iusia/1.0"}), timeout=60) as respuesta:
        return respuesta.read()


def _json(url: str) -> dict:
    return json.loads(_leer(url))


def _texto(url: str) -> str:
    return _leer(url).decode("cp1252")


def descargar(id_serie: str) -> dict[str, str]:
    datos = _json(API.format(id=id_serie, desde=DESDE))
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
    descargados = descargar(definicion.id_datos_gob)
    if not descargados:
        raise ValueError(f"datos.gob.ar no devolvió datos de {definicion.id_datos_gob}")
    filas = {p: (v, fuente_api) for p, v in descargados.items()}
    filas.update(manuales)

    _escribir(definicion.archivo, filas)


def _escribir(nombre: str, filas: dict[str, tuple[str, str]]) -> None:
    with open(CARPETA_DATOS / nombre, "w", encoding="utf-8", newline="") as archivo:
        escritor = csv.writer(archivo, lineterminator="\n")
        escritor.writerow(["periodo", "valor", "fuente"])
        for periodo in sorted(filas):
            escritor.writerow([periodo, *filas[periodo]])
    print(f"{nombre}: {len(filas)} meses, hasta {max(filas)}")


def descargar_salarios() -> dict[str, str]:
    """El total del índice de salarios, del archivo del INDEC.

    El sitio responde 200 con una página web aunque el archivo no exista: por eso se controla el
    encabezado. El total empieza en octubre 2016; antes el archivo dice NA.
    """
    lector = csv.DictReader(io.StringIO(_texto(SERIES["salarios_indec"].fuente_url)), delimiter=";")
    if not {"periodo", "IS_indice_total"} <= set(lector.fieldnames or ()):
        raise ValueError("el INDEC no devolvió el archivo del índice de salarios")
    valores = {}
    for fila in lector:
        fecha = re.fullmatch(r"1/(\d{1,2})/(\d{4})", fila["periodo"] or "")
        valor = (fila["IS_indice_total"] or "").strip()
        if not fecha or not re.fullmatch(r"NA|\d+(,\d+)?", valor):
            raise ValueError(f"fila inesperada en el índice de salarios: {fila}")
        if valor != "NA":
            valores[f"{fecha[2]}-{int(fecha[1]):02d}"] = valor.replace(",", ".")
    return valores


def actualizar_salarios() -> None:
    definicion = SERIES["salarios_indec"]
    try:
        descargados = descargar_salarios()
        with open(CARPETA_DATOS / definicion.archivo, encoding="utf-8", newline="") as archivo:
            cargados = {fila["periodo"] for fila in csv.DictReader(archivo)}
        if faltan := cargados - set(descargados):
            raise ValueError(f"el INDEC no trae meses que ya estaban cargados: {sorted(faltan)}")
    except (OSError, ValueError) as error:
        print(f"  aviso: se usa datos.gob.ar, porque falló el INDEC ({error!r})", file=sys.stderr)
        # Las filas del INDEC ya cargadas quedan: tienen prioridad, como las cargadas a mano.
        return actualizar("salarios_indec")
    _escribir(definicion.archivo, {p: (v, FUENTE_SALARIOS) for p, v in descargados.items()})


def actualizar_tasa_pasiva() -> None:
    base = API_BCRA.format(variable=VARIABLE_BCRA)
    valores: dict[str, float] = {}
    offset = 0
    while True:
        datos = _json(f"{base}?desde={DESDE_TASA}&limit={PAGINA_BCRA}&offset={offset}")
        detalle = datos["results"][0]["detalle"] if datos["results"] else []
        valores.update({fila["fecha"]: fila["valor"] for fila in detalle})
        offset += PAGINA_BCRA
        if not detalle or offset >= datos["metadata"]["resultset"]["count"]:
            break
    if not valores:
        raise ValueError(f"el BCRA no devolvió datos de la variable {VARIABLE_BCRA}")
    with open(CARPETA_DATOS / ARCHIVO, "w", encoding="utf-8", newline="") as archivo:
        escritor = csv.writer(archivo, lineterminator="\n")
        escritor.writerow(["fecha", "valor"])
        for fecha in sorted(valores):
            escritor.writerow([fecha, f"{valores[fecha]:.4f}"])
    print(f"{ARCHIVO}: {len(valores)} días, hasta {max(valores)}")


def main() -> int:
    tareas = [
        (SERIES[nombre].archivo, lambda nombre=nombre: actualizar(nombre))
        for nombre in ("ipc", "ripte")
    ]
    tareas.append((SERIES["salarios_indec"].archivo, actualizar_salarios))
    tareas.append((ARCHIVO, actualizar_tasa_pasiva))
    fallidas = []
    for archivo, tarea in tareas:
        try:
            tarea()
        except (OSError, ValueError, KeyError) as error:  # red, HTTP, JSON o respuesta inesperada
            print(
                f"{archivo}: no se pudo actualizar, queda como estaba ({error!r})", file=sys.stderr
            )
            fallidas.append(archivo)
    if fallidas:
        print(f"Sin actualizar: {', '.join(fallidas)}.", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
