"""Control aparte del haber con trabajo en dependencia y como autónomo (#410, punto 2).

Compara el motor con la Res. SSS 3/2021 art. 4 ap. 7 y su anexo III, que es la regla del Decreto
679/95 art. 24 ap. 5 y anexo I. La cuenta de la norma está escrita acá, sin usar el motor.

Uso, desde `backend/`: `python ../docs/servicios_simultaneos.py`. Los datos son ficticios.
"""

import csv
import logging
import sys
import tempfile
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

sys.path.insert(0, ".")

from api.config import Configuracion  # noqa: E402
from api.main import crear_app  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

D = Decimal
CESE, ADQUIERE, CORTE = "2026-10", "2026-11", "1994-07"
CENTAVO = D("0.01")


def num(periodo):
    return int(periodo[:4]) * 12 + int(periodo[5:]) - 1


def mes(n):
    return f"{n // 12:04d}-{n % 12 + 1:02d}"


def rango(desde, hasta):
    return [mes(n) for n in range(num(desde), num(hasta) + 1)]


def filas(nombre):
    with open(Path("data") / f"{nombre}.csv", encoding="utf-8", newline="") as archivo:
        return list(csv.DictReader(archivo))


INDICE = {f["periodo"]: D(f["indice"]) for f in filas("indice_remuneraciones")}
MONTOS = next(f for f in filas("montos_mensuales") if f["periodo"] == ADQUIERE)
BASE, MINIMO, MAXIMO, PBU = (
    D(MONTOS[c]) for c in ("base_imponible_maxima", "haber_minimo", "haber_maximo", "pbu")
)


def anios(meses):
    """Más de seis meses sobrantes suman un año (Ley 24.241 art. 24)."""
    return meses // 12 + (1 if meses % 12 > 6 else 0)


def segun_la_norma(dep, aut, w, r, con_excedente=True):
    """PBU + PC + PAP con el apartado 7 y el anexo III. `w` y `r`, a valores del cese."""
    dep, aut = set(dep), set(aut)
    por_dep = {p: w for p in sorted(dep)[-120:]}
    por_aut = {p: r for p in aut}
    if con_excedente:  # inc. c): solo en los meses de dependencia que se promedian
        for p in set(por_dep) & aut:
            suma = por_dep[p] + por_aut[p]
            if p >= "1994-02" and suma > BASE:
                por_dep[p], por_aut[p] = (x * BASE / suma for x in (por_dep[p], por_aut[p]))
    prom_w = sum(por_dep.values()) / len(por_dep)
    prom_r = sum(por_aut.values()) / len(por_aut)

    def componente(meses):
        d, a = dep & meses, aut & meses
        todos = len(d | a)
        if not todos:
            return D(0)
        return D("0.015") * anios(todos) * (len(d) * prom_w + len(a) * prom_r) / todos

    antes = {p for p in dep | aut if p < CORTE}
    assert len(antes) <= 420, "falta la quita de los meses menos favorables (inc. d)"
    pc = min(componente(antes), D("0.208") * MINIMO * anios(len(antes)))
    pap = componente((dep | aut) - antes)
    return min(MAXIMO, max(MINIMO, (PBU + pc + pap).quantize(CENTAVO, ROUND_HALF_UP)))


def con_el_motor(cliente, dep, aut, w, r):
    """El mismo caso por la API. Cada remuneración es la que, actualizada al cese, da `w`."""
    adquiere = INDICE[ADQUIERE]
    remuneraciones = [
        {
            "periodo": p,
            "tipo": "dependencia",
            "monto": str((w * INDICE[p] / adquiere).quantize(CENTAVO)),
        }
        for p in sorted(dep)[-120:]
    ] + [{"periodo": p, "tipo": "autonomo", "monto": f"{r:.2f}"} for p in sorted(aut)]
    respuesta = cliente.post(
        "/v1/haber-inicial",
        json={
            "periodo_alta": ADQUIERE,
            "fecha_cese": "2026-10-31",
            "prestacion": "jubilacion_ordinaria",
            "afiliado": {"sexo": "varon", "fecha_nacimiento": "1958-03-10"},
            "servicios": [
                {
                    "desde": f"{d[0]}-01",
                    "hasta": f"{d[-1]}-{31 if d[-1] == CESE else 30}",
                    "tipo": t,
                }
                for d, t in ((sorted(dep), "dependencia"), (sorted(aut), "autonomo"))
            ],
            "remuneraciones": remuneraciones,
        },
    )
    assert respuesta.status_code == 200, respuesta.text
    return D(respuesta.json()["haber_inicial"])


CASOS = [
    (
        "Todo simultáneo, la suma no llega a la base máxima",
        ("1990-07", CESE),
        ("1990-07", CESE),
        1500000,
        1000000,
    ),
    (
        "Todo simultáneo, la suma pasa la base máxima",
        ("1990-07", CESE),
        ("1990-07", CESE),
        3000000,
        2500000,
    ),
    (
        "Dependencia toda la vida y autónomo los últimos 5 años, pasa la base",
        ("1990-07", CESE),
        ("2021-11", CESE),
        4000000,
        2000000,
    ),
    (
        "Dependencia toda la vida y autónomo 6 años y 7 meses, no pasa la base",
        ("1990-07", CESE),
        ("2020-04", CESE),
        2000000,
        1500000,
    ),
    (
        "Dependencia toda la vida y autónomo 6 años y 6 meses, no pasa la base",
        ("1990-07", CESE),
        ("2020-05", CESE),
        2000000,
        1500000,
    ),
    (
        "Las dos actividades desde 07/1976: 18 + 18 años en la PC",
        ("1976-07", CESE),
        ("1976-07", CESE),
        600000,
        500000,
    ),
    (
        "Sucesivos, sin ningún mes simultáneo",
        ("1990-07", "2010-06"),
        ("2010-07", CESE),
        1500000,
        1000000,
    ),
]


def pesos(x):
    return f"{x:,.2f}".replace(",", "_").replace(".", ",").replace("_", ".")


def main():
    logging.disable(logging.CRITICAL)
    sys.stdout.reconfigure(encoding="utf-8")
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as carpeta:
        config = Configuracion(ruta_base_datos=Path(carpeta) / "x.sqlite3")
        cliente = TestClient(crear_app(config))
        print("| Caso | Iusia | Norma | Diferencia |\n| --- | --- | --- | --- |")
        for titulo, d, a, w, r in CASOS:
            dep, aut = rango(*d), rango(*a)
            motor = con_el_motor(cliente, dep, aut, D(w), D(r))
            norma = segun_la_norma(dep, aut, D(w), D(r))
            dif = ((norma / motor - 1) * 100).quantize(CENTAVO) + 0
            print(f"| {titulo} | $ {pesos(motor)} | $ {pesos(norma)} | {pesos(dif)} % |")


if __name__ == "__main__":
    main()
