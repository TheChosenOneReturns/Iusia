"""Datos del mes: qué falta cargar, la fila que corresponde y cómo cargarla con un comando.

Uso, desde backend/:

    python -m scripts.datos_del_mes                    # informe en Markdown (sale con 3 si hay
                                                       # algo para cargar, con 0 si no)
    python -m scripts.datos_del_mes --hoy 2027-01-26
    python -m scripts.datos_del_mes montos --haber-minimo 463870.12 --norma "Res. ANSES 350/2026" \\
        --publicacion 2026-12-29 --fuente "Boletín Oficial" --fuente-url https://…
    python -m scripts.datos_del_mes bono --decreto 1520/2026 --fuente-url https://…
    python -m scripts.datos_del_mes disposicion --desde 2027-03 \\
        --disposicion "Disposición SSSS 3/2027 (DI-2027-3-APN-SSSS#MCH)" \\
        --anexo IF-2027-… --fuente-url https://…

Lo que se calcula sin esperar a la norma:

- Montos del mes siguiente (resolución mensual de ANSES): la movilidad es la variación del IPC de
  dos meses antes (DNU 274/2024 art. 2), con dos decimales y redondeo mitad hacia arriba; cada
  monto es el del mes anterior × (1 + movilidad), al centavo, y la PUAM, el 80 % del haber mínimo.
  Así salen las 30 resoluciones cargadas desde julio 2024.
- Bono del mes siguiente (decreto mensual): el mismo máximo que el mes anterior.
- Índice combinado (disposición trimestral de la SSSS): desde 2021, el valor de marzo, junio,
  septiembre y diciembre es el del trimestre anterior × la variación del RIPTE de los tres meses
  previos (Res. SSS 3/2021). Sirve para controlar la disposición; no se carga: la serie se importa
  del anexo con scripts/importar_indice_remuneraciones.py y la disposición se suma con
  `disposicion`, porque cada haber la cita.
- SMVM: hasta qué mes cubre.

Al cargar los montos, el haber mínimo que dice la resolución tiene que coincidir con el de la
cadena; si no, no escribe nada. Después de cargar, correr pytest.
"""

import argparse
import csv
import re
import sys
from dataclasses import dataclass
from datetime import date
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

from motor.formato import decimal_coma, pesos
from motor.movilidad import nombre_de_periodo
from persistencia import hoy as hoy_en_argentina
from tablas import SinDatos
from tablas.frescura import GRAVEDAD, evaluar_frescura
from tablas.garantias import cargar_smvm
from tablas.indices import cargar_serie
from tablas.manifiesto import CARPETA_DATOS, generar_manifiesto
from tablas.periodos import sumar_meses
from tablas.remuneraciones import (
    ARCHIVO_DISPOSICIONES,
    ErrorDeTabla,
    cargar_disposiciones_indice,
    cargar_indice_remuneraciones,
)

CENTAVO = Decimal("0.01")
DIGITOS_INDICE = Decimal("0.0001")
MONTOS = "montos_mensuales.csv"
BONOS = "bono_previsional.csv"
COLUMNAS_ENCADENADAS = (
    "haber_minimo",
    "haber_maximo",
    "base_imponible_minima",
    "base_imponible_maxima",
    "pbu",
)
MESES_DEL_ESCALON = ("03", "06", "09", "12")
PATRON_DECRETO = re.compile(r"^\d+/\d{4}$")
HAY_PENDIENTES = 3
FUENTES = (
    "- Resoluciones de ANSES: https://www.anses.gob.ar/transparencia/toda-la-informacion-sobre-"
    "transparencia/actos-administrativos",
    "- Boletín Oficial, primera sección: https://www.boletinoficial.gob.ar/seccion/primera",
    "- Indicadores Monetarios de la Seguridad Social (bono y SMVM de cada mes): "
    "https://www.argentina.gob.ar/trabajo/seguridadsocial/imss",
    "- RIPTE de la SSS: https://www.argentina.gob.ar/trabajo/seguridadsocial/ripte",
)


class ErrorDeCarga(ValueError):
    pass


def _redondear(valor: Decimal, digitos: Decimal = CENTAVO) -> Decimal:
    return valor.quantize(digitos, rounding=ROUND_HALF_UP)


def _leer(ruta: Path) -> tuple[list[str], list[dict[str, str]]]:
    with open(ruta, encoding="utf-8", newline="") as archivo:
        lector = csv.DictReader(archivo)
        return list(lector.fieldnames or ()), list(lector)


def _agregar(ruta: Path, columnas: list[str], fila: dict[str, str]) -> None:
    with open(ruta, "a", encoding="utf-8", newline="") as archivo:
        csv.DictWriter(archivo, columnas, lineterminator="\n").writerow(fila)


def proponer_montos(carpeta: Path = CARPETA_DATOS) -> dict[str, str]:
    """La fila de montos_mensuales.csv del mes siguiente al último, sin la norma.

    Si el IPC de dos meses antes todavía no está cargado, SinDatos.
    """
    columnas, filas = _leer(carpeta / MONTOS)
    anterior = filas[-1]
    periodo = sumar_meses(anterior["periodo"], 1)
    referencia = sumar_meses(periodo, -2)
    ipc = cargar_serie("ipc", carpeta)
    variacion = ipc.valor(referencia) / ipc.valor(sumar_meses(referencia, -1)) - 1
    movilidad = _redondear(variacion * 100)
    factor = 1 + movilidad / 100
    fila = dict.fromkeys(columnas, "")
    fila |= {"periodo": periodo, "movilidad": str(movilidad), "ipc_referencia": referencia}
    for columna in COLUMNAS_ENCADENADAS:
        fila[columna] = str(_redondear(Decimal(anterior[columna]) * factor))
    fila["puam"] = str(_redondear(Decimal(fila["haber_minimo"]) * Decimal("0.8")))
    return fila


def proponer_bono(carpeta: Path = CARPETA_DATOS) -> dict[str, str]:
    """La fila de bono_previsional.csv del mes siguiente, con el máximo del mes anterior."""
    columnas, filas = _leer(carpeta / BONOS)
    anterior = filas[-1]
    fila = dict.fromkeys(columnas, "")
    fila |= {
        "periodo": sumar_meses(anterior["periodo"], 1),
        "maximo": anterior["maximo"],
        "articulos": anterior["articulos"],
    }
    return fila


@dataclass(frozen=True)
class Escalon:
    """El próximo valor trimestral del índice combinado, calculado con el RIPTE."""

    periodo: str
    ripte_desde: str
    ripte_hasta: str
    variacion: Decimal | None
    valor: Decimal | None


def escalon_del_indice(carpeta: Path = CARPETA_DATOS) -> Escalon:
    indice = cargar_indice_remuneraciones(carpeta)
    periodo = sumar_meses(indice.ultimo_periodo, 1)
    while periodo[5:] not in MESES_DEL_ESCALON:
        periodo = sumar_meses(periodo, 1)
    base = sumar_meses(periodo, -3)
    desde = sumar_meses(periodo, -6)
    ripte = cargar_serie("ripte", carpeta)
    try:
        variacion = ripte.valor(base) / ripte.valor(desde)
    except SinDatos:
        return Escalon(periodo, desde, base, None, None)
    return Escalon(
        periodo, desde, base, variacion, _redondear(indice.valor(base) * variacion, DIGITOS_INDICE)
    )


def _fila_csv(fila: dict[str, str]) -> str:
    return ",".join(f'"{v}"' if "," in v else v for v in fila.values())


def informe(carpeta: Path, hoy: date) -> tuple[str, bool]:
    """(Markdown, si hay algo que cargar o revisar): para la consola y para el issue del job."""
    frescuras = evaluar_frescura(generar_manifiesto(carpeta), hoy)
    pendientes = [f for f in frescuras if GRAVEDAD[f.estado] > 0]
    lineas = [f"## Datos de Iusia al {hoy:%d/%m/%Y}", ""]
    if pendientes:
        lineas += ["| Tabla | Estado | Detalle |", "| --- | --- | --- |"]
        lineas += [f"| `{f.archivo}` | {f.estado} | {f.detalle} |" for f in pendientes]
    else:
        lineas.append("Todas las tablas están al día.")

    try:
        montos = proponer_montos(carpeta)
        lineas += [
            "",
            f"### Montos de {nombre_de_periodo(montos['periodo'])} (resolución de ANSES)",
            "",
            f"Movilidad de {decimal_coma(Decimal(montos['movilidad']))} % (IPC de "
            f"{nombre_de_periodo(montos['ipc_referencia'])}). Haber mínimo "
            f"{pesos(Decimal(montos['haber_minimo']))}, máximo "
            f"{pesos(Decimal(montos['haber_maximo']))}, PBU {pesos(Decimal(montos['pbu']))} y "
            f"PUAM {pesos(Decimal(montos['puam']))}. Fila propuesta, sin la norma:",
            "",
            "```csv",
            _fila_csv(montos),
            "```",
            "",
            "Con la resolución publicada, se carga con el haber mínimo de su artículo 1, que tiene "
            "que coincidir:",
            "",
            "```sh",
            f"python -m scripts.datos_del_mes montos --haber-minimo {montos['haber_minimo']} \\",
            '  --norma "Res. ANSES N/AAAA" --publicacion AAAA-MM-DD --fuente "Boletín Oficial" \\',
            "  --fuente-url https://…",
            "```",
        ]
    except SinDatos as falta:
        lineas += ["", "### Montos del mes siguiente", "", f"Todavía no se puede calcular: {falta}"]

    bono = proponer_bono(carpeta)
    lineas += [
        "",
        f"### Bono de {nombre_de_periodo(bono['periodo'])} (decreto)",
        "",
        f"Máximo propuesto: {pesos(Decimal(bono['maximo']))}, el del mes anterior. Con el "
        "decreto publicado:",
        "",
        "```sh",
        "python -m scripts.datos_del_mes bono --decreto N/AAAA --fuente-url https://…",
        "```",
    ]

    escalon = escalon_del_indice(carpeta)
    lineas += ["", f"### Índice combinado de {nombre_de_periodo(escalon.periodo)}", ""]
    if escalon.valor is None:
        lineas.append(
            f"Falta el RIPTE de {nombre_de_periodo(escalon.ripte_hasta)} para calcular el "
            "escalón. La disposición de la SSSS lo trae con los meses del trimestre."
        )
    else:
        porcentaje = _redondear((escalon.variacion - 1) * 100)
        lineas.append(
            f"RIPTE de {nombre_de_periodo(escalon.ripte_desde)} a "
            f"{nombre_de_periodo(escalon.ripte_hasta)}: {decimal_coma(porcentaje)} %. El valor de "
            f"{nombre_de_periodo(escalon.periodo)} tendría que ser {escalon.valor}; si la "
            "disposición dice otro número, revisarla antes de importar."
        )
    lineas += [
        "",
        "Se importa con `pdftotext -raw anexo.pdf anexo.txt` y "
        "`python scripts/importar_indice_remuneraciones.py anexo.txt`. La disposición se suma "
        "con el primer mes de adquisición del derecho para el que rige (lo dice la resolución de "
        "ANSES que manda usarla):",
        "",
        "```sh",
        "python -m scripts.datos_del_mes disposicion --desde AAAA-MM \\",
        '  --disposicion "Disposición SSSS N/AAAA (DI-…)" --anexo IF-… --fuente-url https://…',
        "```",
    ]

    ultimo_smvm = list(cargar_smvm(carpeta / "smvm.csv"))[-1]
    lineas += [
        "",
        "### SMVM",
        "",
        f"Cargado hasta {nombre_de_periodo(ultimo_smvm.periodo)} ({ultimo_smvm.norma}).",
        "",
        "### Dónde buscar",
        "",
        *FUENTES,
    ]
    return "\n".join(lineas) + "\n", bool(pendientes)


def cargar_montos(
    carpeta: Path,
    haber_minimo: Decimal,
    norma: str,
    publicacion: date,
    fuente: str,
    fuente_url: str,
) -> dict[str, str]:
    """Agrega la fila de montos del mes siguiente si el haber mínimo coincide con la cadena."""
    _validar_url(fuente_url)
    fila = proponer_montos(carpeta)
    if Decimal(fila["haber_minimo"]) != haber_minimo:
        raise ErrorDeCarga(
            f"La resolución dice $ {haber_minimo}, pero la movilidad de {fila['movilidad']} % "
            f"(IPC de {fila['ipc_referencia']}) da $ {fila['haber_minimo']}. Revisá el número "
            "o el IPC antes de cargar: no se escribió nada."
        )
    fila |= {
        "norma": norma,
        "publicacion_bo": publicacion.isoformat(),
        "fuente": fuente,
        "fuente_url": fuente_url,
    }
    columnas, _ = _leer(carpeta / MONTOS)
    _agregar(carpeta / MONTOS, columnas, fila)
    return fila


def cargar_bono(
    carpeta: Path,
    decreto: str,
    fuente_url: str,
    maximo: Decimal | None = None,
    articulos: str | None = None,
) -> dict[str, str]:
    """Agrega la fila del bono del mes siguiente."""
    _validar_url(fuente_url)
    if not PATRON_DECRETO.match(decreto):
        raise ErrorDeCarga(f"El decreto va como número/año (1432/2026), no «{decreto}».")
    fila = proponer_bono(carpeta)
    if maximo is not None:
        fila["maximo"] = str(_redondear(maximo))
    if articulos:
        fila["articulos"] = articulos
    fila |= {"decreto": decreto, "fuente_url": fuente_url}
    columnas, _ = _leer(carpeta / BONOS)
    _agregar(carpeta / BONOS, columnas, fila)
    return fila


def cargar_disposicion(
    carpeta: Path, desde: str, disposicion: str, anexo: str, fuente_url: str
) -> None:
    """Agrega la disposición a disposiciones_indice.csv; si la tabla queda inválida, la deja como
    estaba."""
    _validar_url(fuente_url)
    ruta = carpeta / ARCHIVO_DISPOSICIONES
    antes = ruta.read_bytes()
    columnas, _ = _leer(ruta)
    fila = {"desde": desde, "disposicion": disposicion, "anexo": anexo, "fuente_url": fuente_url}
    _agregar(ruta, columnas, fila)
    try:
        cargar_disposiciones_indice(ruta)
    except ErrorDeTabla as error:
        ruta.write_bytes(antes)
        raise ErrorDeCarga(f"{error}. No se escribió nada.") from error


def _validar_url(url: str) -> None:
    if not url.startswith("https://"):
        raise ErrorDeCarga(f"La fuente tiene que ser un enlace https://, no «{url}».")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument(
        "accion", nargs="?", default="informe", choices=("informe", "montos", "bono", "disposicion")
    )
    parser.add_argument("--hoy", type=date.fromisoformat, help="AAAA-MM-DD (por defecto, hoy)")
    parser.add_argument("--haber-minimo", type=Decimal, help="el del art. 1 de la resolución")
    parser.add_argument("--norma", help='por ejemplo "Res. ANSES 350/2026"')
    parser.add_argument("--publicacion", type=date.fromisoformat, help="fecha del Boletín Oficial")
    parser.add_argument("--fuente", default="Boletín Oficial", help="dónde se leyó el texto")
    parser.add_argument("--fuente-url", help="enlace al texto oficial")
    parser.add_argument("--decreto", help="número/año del decreto del bono")
    parser.add_argument("--maximo", type=Decimal, help="máximo del bono, si cambia")
    parser.add_argument("--articulos", help="artículos del decreto, si cambian")
    parser.add_argument("--desde", help="AAAA-MM: primer mes de adquisición en que rige")
    parser.add_argument("--disposicion", help='por ejemplo "Disposición SSSS 3/2027 (DI-…)"')
    parser.add_argument("--anexo", help="número IF del anexo")
    args = parser.parse_args(argv)

    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")  # la consola de Windows usa cp1252
    try:
        if args.accion == "montos":
            faltan = [
                n
                for n in ("haber_minimo", "norma", "publicacion", "fuente_url")
                if not getattr(args, n)
            ]
            if faltan:
                parser.error("para cargar los montos faltan: " + ", ".join(faltan))
            fila = cargar_montos(
                CARPETA_DATOS,
                args.haber_minimo,
                args.norma,
                args.publicacion,
                args.fuente,
                args.fuente_url,
            )
            print(f"{MONTOS}: se agregó {fila['periodo']}. Corré pytest.")
            return 0
        if args.accion == "bono":
            if not args.decreto or not args.fuente_url:
                parser.error("para cargar el bono faltan --decreto y --fuente-url")
            fila = cargar_bono(
                CARPETA_DATOS, args.decreto, args.fuente_url, args.maximo, args.articulos
            )
            print(f"{BONOS}: se agregó {fila['periodo']}. Corré pytest.")
            return 0
        if args.accion == "disposicion":
            faltan = [
                n for n in ("desde", "disposicion", "anexo", "fuente_url") if not getattr(args, n)
            ]
            if faltan:
                parser.error("para cargar la disposición faltan: " + ", ".join(faltan))
            cargar_disposicion(
                CARPETA_DATOS, args.desde, args.disposicion, args.anexo, args.fuente_url
            )
            print(f"{ARCHIVO_DISPOSICIONES}: rige desde {args.desde}. Corré pytest.")
            return 0
    except (ErrorDeCarga, SinDatos) as error:
        print(f"Error: {error}", file=sys.stderr)
        return 1
    texto, pendientes = informe(CARPETA_DATOS, args.hoy or hoy_en_argentina())
    print(texto, end="")
    return HAY_PENDIENTES if pendientes else 0


if __name__ == "__main__":
    sys.exit(main())
