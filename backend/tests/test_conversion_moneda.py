"""Conversor de monedas anteriores y aviso en el haber (T-235, guía del backend B-25)."""

import csv
from datetime import date, timedelta
from decimal import Decimal
from fractions import Fraction

import pytest

from api.problemas import MAXIMO_CIFRAS
from motor.actualizacion import DetallePromedio, MesDelPromedio, aviso_de_moneda_anterior
from motor.conversion_moneda import (
    AVISO_CONVERSION,
    AVISO_ESCALA,
    ImporteAConvertir,
    al_centavo,
    convertir_a_pesos,
    texto_exacto,
)
from tablas.monedas import COLUMNAS, MONEDAS, cargar_monedas
from tablas.montos import ErrorDeTabla
from tablas.remuneraciones import cargar_indice_remuneraciones
from tests.contrato import contrato, ejemplo, errores_contra

RUTA = "/v1/conversion-moneda"


@pytest.fixture(scope="module")
def monedas():
    return cargar_monedas()


def _convertir(monedas, *importes):
    return convertir_a_pesos(
        tuple(ImporteAConvertir(Decimal(m), *resto) for m, *resto in importes), monedas, "2026-12"
    ).a_contrato()


# --- La tabla -----------------------------------------------------------------------------------


def test_las_paridades_son_las_de_cada_norma(monedas):
    """Ley 18.188 art. 1, Ley 22.707 art. 1, Decreto 1096/85 art. 1 y Decreto 2128/91 art. 2."""
    assert [(m.moneda, m.desde.isoformat(), m.unidades_anterior) for m in monedas] == [
        ("pesos_moneda_nacional", "1881-11-05", None),
        ("pesos_ley", "1970-01-01", 100),
        ("pesos_argentinos", "1983-06-01", 10_000),
        ("australes", "1985-06-15", 1_000),
        ("pesos", "1992-01-01", 10_000),
    ]


def test_las_unidades_por_peso_encadenan_los_cambios(monedas):
    assert {m: monedas.unidades_por_peso(m) for m in MONEDAS} == {
        "pesos_moneda_nacional": 10**13,
        "pesos_ley": 10**11,
        "pesos_argentinos": 10**7,
        "australes": 10**4,
        "pesos": 1,
    }


def test_no_quedan_dias_sin_moneda_ni_con_dos(monedas):
    filas = list(monedas)
    for anterior, siguiente in zip(filas, filas[1:], strict=False):
        assert anterior.hasta + timedelta(days=1) == siguiente.desde
    assert filas[-1].hasta is None


def test_las_monedas_son_las_del_contrato():
    assert contrato()["components"]["schemas"]["Moneda"]["enum"] == list(MONEDAS)


@pytest.mark.parametrize(
    ("cambio", "error"),
    [
        ({"unidades_anterior": "150"}, "paridad inválida"),
        ({"unidades_anterior": ""}, "paridad inválida"),
        ({"desde": "1970-13-01"}, "fecha inválida"),
        ({"desde": "1990-01-01"}, "ordenadas"),
        ({"norma": " "}, "falta la norma"),
        ({"fuente_url": "http://ejemplo.gob.ar"}, "https"),
        ({"moneda": "patacones"}, "en orden"),
    ],
)
def test_una_fila_mal_cargada_no_arranca(tmp_path, monedas, cambio, error):
    filas = [
        {
            "desde": m.desde.isoformat(),
            "moneda": m.moneda,
            "unidades_anterior": format(m.unidades_anterior, "f") if m.unidades_anterior else "",
            "norma": m.norma,
            "fuente_url": m.fuente_url,
            "nota": m.nota,
        }
        for m in monedas
    ]
    filas[1] |= cambio
    ruta = tmp_path / "monedas.csv"
    with open(ruta, "w", encoding="utf-8", newline="") as archivo:
        escritor = csv.DictWriter(archivo, COLUMNAS)
        escritor.writeheader()
        escritor.writerows(filas)
    with pytest.raises(ErrorDeTabla, match=error):
        cargar_monedas(ruta)


# --- La conversión ------------------------------------------------------------------------------


def test_reproduce_el_ejemplo_dorado(cliente):
    respuesta = cliente.post(RUTA, json=ejemplo("conversion-moneda.solicitud.json"))

    assert respuesta.status_code == 200
    assert respuesta.json() == ejemplo("conversion-moneda.resultado.json")
    assert errores_contra("ConversionMonedaResultado", respuesta.json()) == []
    assert respuesta.headers["X-Iusia-Motor"]
    assert respuesta.headers["X-Iusia-Datos"].startswith("sha256:")


@pytest.mark.parametrize(
    ("periodo", "moneda"),
    [
        ("1881-11", "pesos_moneda_nacional"),
        ("1969-12", "pesos_moneda_nacional"),
        ("1970-01", "pesos_ley"),
        ("1983-05", "pesos_ley"),
        ("1983-06", "pesos_argentinos"),
        ("1985-05", "pesos_argentinos"),
        ("1985-07", "australes"),
        ("1991-12", "australes"),
        ("1992-01", "pesos"),
        ("2026-12", "pesos"),
    ],
)
def test_sin_moneda_rige_la_del_mes(monedas, periodo, moneda):
    (importe,) = _convertir(monedas, ("1000.00", None, periodo))["importes"]
    assert importe["moneda"] == moneda


@pytest.mark.parametrize(
    ("australes", "exacto", "pesos"),
    [
        ("50.00", "0.005", "0.00"),  # justo cinco décimas de centavo: se elimina
        ("50.01", "0.005001", "0.01"),
        ("150.00", "0.015", "0.01"),
        ("250.00", "0.025", "0.02"),
        ("9999.99", "0.999999", "1.00"),
        ("12500000.00", "1250.00", "1250.00"),
    ],
)
def test_redondea_como_el_decreto_2128(monedas, australes, exacto, pesos):
    (importe,) = _convertir(monedas, (australes, "australes"))["importes"]
    assert (importe["convertido_exacto"], importe["convertido"]) == (exacto, pesos)


def test_un_importe_muy_grande_no_pierde_cifras(cliente):
    """El mayor que admite la API. Con la precisión de siempre, de 28 cifras, se cortaría."""
    entero = "98765432109876543210987654"[:MAXIMO_CIFRAS]
    importes = [
        {"monto": f"{entero}.67", "moneda": "pesos_moneda_nacional"},
        {"monto": f"{entero}.67", "moneda": "pesos"},
    ]
    datos = cliente.post(RUTA, json={"importes": importes}).json()
    corrido = entero.rjust(14, "0")
    exacto = f"{corrido[:-13]}.{corrido[-13:]}67"
    assert datos["importes"][0]["convertido_exacto"] == exacto
    total = Fraction(f"{entero}.67") * (1 + Fraction(1, 10**13))
    assert Fraction(datos["totales"]["convertido_exacto"]) == total
    demasiado = [{"monto": f"1{'0' * MAXIMO_CIFRAS}.00", "moneda": "pesos"}]
    assert cliente.post(RUTA, json={"importes": demasiado}).status_code == 422


def test_el_total_suma_los_valores_exactos(monedas):
    """Tres importes de A 40 dan $ 0,00 cada uno y $ 0,01 en total: 0,012 al centavo."""
    datos = _convertir(monedas, *[("40.00", "australes")] * 3)
    assert [i["convertido"] for i in datos["importes"]] == ["0.00"] * 3
    assert datos["totales"] == {"convertido_exacto": "0.012", "convertido": "0.01"}
    assert datos["advertencias"][-1].startswith("3 importes dan menos de un centavo")


def test_solo_van_los_cambios_que_se_usaron(monedas):
    datos = _convertir(monedas, ("1000.00", "australes"), ("1000.00", "pesos"))
    assert [p["paso"] for p in datos["trazabilidad"]] == [
        "De australes a pesos",
        "Importes convertidos",
    ]
    assert datos["advertencias"] == [AVISO_CONVERSION]
    solo_pesos = _convertir(monedas, ("1000.00", "pesos"))
    assert [p["paso"] for p in solo_pesos["trazabilidad"]] == ["Importes convertidos"]
    assert "insumos" not in solo_pesos["trazabilidad"][0]
    assert solo_pesos["totales"] == {"convertido_exacto": "1000.00", "convertido": "1000.00"}


def test_avisa_de_la_escala_solo_si_pasa_por_el_austral(monedas):
    assert AVISO_ESCALA in _convertir(monedas, ("1.00", "pesos_ley"))["advertencias"]
    assert AVISO_ESCALA not in _convertir(monedas, ("1.00", "australes"))["advertencias"]


def test_avisa_si_la_moneda_no_era_la_del_mes(monedas):
    uno = _convertir(monedas, ("99000.00", "australes", "1980-03"))["advertencias"]
    assert uno[1] == (
        "El importe 1 es de marzo 1980 y está en australes, que rigieron del 15/06/1985 al "
        "31/12/1991. Revisá su moneda."
    )
    varios = _convertir(
        monedas, ("99000.00", "pesos", "1980-03"), ("99000.00", "pesos", "1981-03")
    )["advertencias"]
    assert varios[1].endswith("En total son 2 los que tienen otra moneda que la de su mes.")
    # En junio de 1985 rigieron las dos.
    for moneda in ("pesos_argentinos", "australes"):
        avisos = _convertir(monedas, ("99000.00", moneda, "1985-06"))["advertencias"]
        assert not any("Revisá su moneda" in a for a in avisos)


@pytest.mark.parametrize(
    ("importe", "estado", "campo", "texto"),
    [
        ({"monto": "10.00"}, 422, "importes.0.moneda", "Falta la moneda o el mes"),
        ({"monto": "10.00", "periodo": "1985-06"}, 422, "importes.0.moneda", "15/06/1985"),
        ({"monto": "0.00", "moneda": "pesos"}, 422, "importes.0.monto", "mayor que cero"),
        ({"monto": "10.00", "moneda": "patacones"}, 422, "importes.0.moneda", "no cumple"),
        ({"monto": "10.00", "periodo": "1881-10"}, 404, None, "05/11/1881"),
        ({"monto": "1.00", "moneda": "pesos", "periodo": "1881-10"}, 404, None, "05/11/1881"),
    ],
)
def test_rechazos(cliente, importe, estado, campo, texto):
    respuesta = cliente.post(RUTA, json={"importes": [importe]})
    assert respuesta.status_code == estado
    assert errores_contra("Error", respuesta.json()) == []
    assert texto in respuesta.json()["mensaje"]
    if campo:
        assert respuesta.json()["detalles"][0]["campo"] == campo


def test_hasta_600_importes(cliente):
    importe = {"monto": "10000.00", "moneda": "australes"}
    assert cliente.post(RUTA, json={"importes": []}).status_code == 422
    assert cliente.post(RUTA, json={"importes": [importe] * 601}).status_code == 422
    respuesta = cliente.post(RUTA, json={"importes": [importe] * 600})
    assert respuesta.json()["totales"]["convertido"] == "600.00"


def test_textos_de_los_valores():
    assert texto_exacto(Decimal("4.5E-9")) == "0.0000000045"
    assert texto_exacto(Decimal("5E+2")) == "500.00"
    assert texto_exacto(Decimal("0.10")) == "0.10"
    assert al_centavo(Decimal("0.0050000001")) == Decimal("0.01")


# --- El aviso del haber -------------------------------------------------------------------------


def _solicitud_con_sueldos(sueldo_1991: str) -> dict:
    """Persona ficticia con aportes de 1990 a 1994 y de 2010 a 2014, y cese el 31/12/2014."""

    def meses(anios, monto):
        return [{"periodo": f"{a}-{m:02d}", "monto": monto} for a in anios for m in range(1, 13)]

    return {
        "periodo_alta": "2015-01",
        "fecha_cese": "2014-12-31",
        "afiliado": {"sexo": "varon", "fecha_nacimiento": "1949-06-10"},
        "prestacion": "jubilacion_ordinaria",
        "servicios": [
            {"desde": "1980-01-01", "hasta": "1994-12-31", "tipo": "dependencia"},
            {"desde": "2000-01-01", "hasta": "2014-12-31", "tipo": "dependencia"},
        ],
        "remuneraciones": meses((1990, 1991), sueldo_1991)
        + meses((1992, 1993, 1994), "900.00")
        + meses(range(2010, 2015), "6000.00"),
    }


def test_el_haber_avisa_si_un_sueldo_parece_estar_en_australes(cliente):
    en_australes = cliente.post("/v1/haber-inicial", json=_solicitud_con_sueldos("5000000.00"))
    en_pesos = cliente.post("/v1/haber-inicial", json=_solicitud_con_sueldos("500.00"))

    assert en_australes.json()["advertencias"][0] == (
        "24 remuneraciones anteriores a 1992 parecen estar en la moneda de su época: la primera, "
        "$ 5.000.000,00 en 01/1990. El cálculo las toma en pesos, así que el promedio sale mucho "
        "mayor. Pasá esos importes a pesos con el conversor de monedas y volvé a calcular: "
        "A 10.000 son $ 1."
    )
    assert not any("moneda" in aviso for aviso in en_pesos.json()["advertencias"])
    assert en_pesos.json()["haber_inicial"] == "8021.28"


def test_el_umbral_separa_un_sueldo_en_australes_de_uno_en_pesos():
    """Mes a mes: el 1 % de la base máxima en australes avisa, y diez veces esa base en pesos no."""
    indice = cargar_indice_remuneraciones()
    base, al_cese = Decimal("41000.00"), indice.valor("2015-01")
    for anio in range(1985, 1992):
        for mes in range(7 if anio == 1985 else 1, 13):
            periodo = f"{anio}-{mes:02d}"
            coeficiente = al_cese / indice.valor(periodo)

            def aviso(actualizada, por_peso, periodo=periodo, coeficiente=coeficiente):
                sueldo = actualizada / coeficiente * por_peso
                mes_cargado = MesDelPromedio(periodo, sueldo, coeficiente=coeficiente)
                detalle = DetallePromedio(periodo, periodo, (mes_cargado,), None)
                return aviso_de_moneda_anterior(detalle, base)

            assert aviso(base * Decimal("0.011"), 10_000), periodo
            assert aviso(base * 10, 1) is None, periodo


def test_desde_1992_no_avisa():
    enero = MesDelPromedio("1992-01", Decimal("5000000.00"), coeficiente=Decimal("18"))
    detalle = DetallePromedio("1992-01", "1992-01", (enero,), None)
    assert aviso_de_moneda_anterior(detalle, Decimal("41000.00")) is None
    diciembre = MesDelPromedio("1991-12", Decimal("5000000.00"), coeficiente=Decimal("18"))
    detalle = DetallePromedio("1991-12", "1991-12", (diciembre,), None)
    assert aviso_de_moneda_anterior(detalle, Decimal("41000.00")) == (
        "Una remuneración anterior a 1992 parece estar en la moneda de su época: $ 5.000.000,00 en "
        "12/1991. El cálculo la toma en pesos, así que el promedio sale mucho mayor. Pasá esos "
        "importes a pesos con el conversor de monedas y volvé a calcular: A 10.000 son $ 1."
    )


def test_la_vigencia_de_cada_moneda(monedas):
    assert monedas.de("australes").hasta == date(1991, 12, 31)
    assert [m.moneda for m in monedas.del_mes("1985-06")] == ["pesos_argentinos", "australes"]
    assert monedas.del_mes("1881-10") == ()
