"""Lo cobrado mes por mes desde los recibos (T-240 y T-241, guía del backend B-19)."""

import csv
import random
from decimal import ROUND_HALF_UP, Decimal
from fractions import Fraction

import pytest

from motor.haberes_cobrados import AVISO_DESCONOCIDO, AVISO_NO_COINCIDEN, AVISO_SUPUESTO
from tests.contrato import ejemplo, errores_contra

RUTA = "/v1/haberes-cobrados"
UN_RECIBO = "haberes-cobrados"
PARA_REVISAR = "haberes-cobrados-para-revisar"


def _pedir(cliente, recibos, desde, hasta, **mas) -> dict:
    cuerpo = {
        "recibos": [{"periodo": p, "haber": h} for p, h in recibos],
        "desde": desde,
        "hasta": hasta,
        **mas,
    }
    respuesta = cliente.post(RUTA, json=cuerpo)
    assert respuesta.status_code == 200, respuesta.text
    resultado = respuesta.json()
    assert errores_contra("HaberesCobradosResultado", resultado) == []
    return resultado


def _haberes(resultado: dict) -> dict[str, str | None]:
    return {m["periodo"]: m.get("haber") for m in resultado["meses"]}


# --- Los ejemplos del contrato ----------------------------------------------------------------


@pytest.mark.parametrize("nombre", [UN_RECIBO, PARA_REVISAR])
def test_los_ejemplos_cumplen_el_contrato(nombre):
    pedido, resultado = ejemplo(f"{nombre}.solicitud.json"), ejemplo(f"{nombre}.resultado.json")
    assert errores_contra("HaberesCobradosSolicitud", pedido) == []
    assert errores_contra("HaberesCobradosResultado", resultado) == []
    periodos = [m["periodo"] for m in resultado["meses"]]
    assert (periodos[0], periodos[-1]) == (pedido["desde"], pedido["hasta"])
    assert periodos == sorted(set(periodos))
    # Un mes trae su haber o dice por qué no.
    assert all(("haber" in m) != ("motivo" in m) for m in resultado["meses"])


def test_cada_mes_del_ejemplo_es_el_anterior_con_la_movilidad():
    """Leído para adelante, lo que se armó para atrás desde noviembre 2026 vuelve al recibo."""
    meses = ejemplo(f"{UN_RECIBO}.resultado.json")["meses"]
    for antes, mes in zip(meses, meses[1:], strict=False):
        esperado = Decimal(antes["haber"]) * (1 + Decimal(mes["movilidad"]) / 100)
        assert Decimal(mes["haber"]) == esperado.quantize(Decimal("0.01"), ROUND_HALF_UP)
    recibo = ejemplo("recibo.resultado.json")["cobrado"]
    assert {"periodo": "2026-11", "haber": recibo["monto"], "origen": "recibo"}.items() <= next(
        m for m in meses if m["periodo"] == recibo["periodo"]
    ).items()


@pytest.mark.parametrize("nombre", [UN_RECIBO, PARA_REVISAR])
def test_la_api_da_los_ejemplos(cliente, nombre):
    respuesta = cliente.post(RUTA, json=ejemplo(f"{nombre}.solicitud.json"))
    assert respuesta.status_code == 200
    assert respuesta.json() == ejemplo(f"{nombre}.resultado.json")


# --- Contra una historia armada aparte --------------------------------------------------------


def _filas(tabla: str) -> list[dict]:
    with open(f"data/{tabla}.csv", encoding="utf-8") as archivo:
        return list(csv.DictReader(archivo))


class _Historia:
    """La movilidad y el mínimo de cada mes, leídos de las tablas sin pasar por el motor."""

    def __init__(self) -> None:
        self.ajustes = {
            f["periodo"]: (
                Fraction(f["movilidad"]),
                Fraction(f["suma_fija"] or 0),
                Fraction(f["tope_aumento"]) if f["tope_aumento"] else None,
            )
            for f in _filas("movilidad_historica")
        }
        mensuales = _filas("montos_mensuales")
        for f in mensuales:
            if f["periodo"] >= "2024-07":
                self.ajustes[f["periodo"]] = (Fraction(f["movilidad"] or 0), Fraction(0), None)
        cambios = {
            f["periodo"]: Fraction(f["haber_minimo"])
            for tabla in ("montos_1995_2009", "montos_historicos", "montos_mensuales")
            for f in _filas(tabla)
            if f["haber_minimo"]
        }
        self.minimos, vigente, periodo = {}, None, "1995-04"
        while periodo <= mensuales[-1]["periodo"]:
            vigente = cambios.get(periodo, vigente)
            self.minimos[periodo] = vigente
            anio, mes = map(int, periodo.split("-"))
            periodo = f"{anio + mes // 12}-{mes % 12 + 1:02d}"

    def cadena(self, haber: Fraction, desde: str) -> dict[str, Fraction]:
        haberes = {}
        for periodo in self.minimos:
            if periodo > desde and periodo in self.ajustes:
                porcentaje, suma, tope = self.ajustes[periodo]
                nuevo = _centavo(haber * (1 + porcentaje / 100) + suma)
                haber = nuevo if tope is None or nuevo <= tope else max(haber, tope)
            if periodo >= desde:
                haberes[periodo] = haber
        return haberes


def _centavo(valor: Fraction) -> Fraction:
    return Fraction(int(valor * 100 + Fraction(1, 2)), 100)


def _texto(valor: Fraction) -> str:
    return f"{Decimal(valor.numerator) / Decimal(valor.denominator):.2f}"


@pytest.fixture(scope="module")
def historia() -> _Historia:
    return _Historia()


@pytest.mark.parametrize("semilla", range(4))
def test_lo_que_completa_es_lo_que_se_cobro(cliente, historia, semilla):
    """Se arma una vida de cobros, se dejan unos pocos recibos y se compara el resto."""
    azar = random.Random(semilla)
    meses = list(historia.minimos)
    completados = 0
    for _ in range(25):
        alta = azar.choice(meses[:-24])
        garantizado = azar.random() < 0.85
        veces = azar.choice([azar.uniform(0.3, 1), 1, azar.uniform(1, 1.3), azar.uniform(1, 7)])
        propio = historia.cadena(_centavo(historia.minimos[alta] * Fraction(veces)), alta)
        cobrado = {p: max(h, historia.minimos[p]) if garantizado else h for p, h in propio.items()}
        recibos = azar.sample(list(cobrado), azar.choice([1, 1, 2, 3]))
        resultado = _pedir(
            cliente,
            [(p, _texto(cobrado[p])) for p in recibos],
            alta,
            meses[-1],
            minimo_garantizado=garantizado,
        )
        assert all(c["coincide"] for c in resultado["controles"])
        for mes in resultado["meses"]:
            real = cobrado[mes["periodo"]]
            if "haber" in mes:
                assert mes["haber"] == _texto(real), (alta, recibos, mes)
                completados += 1
            else:
                assert mes["motivo"] == "haber_propio_desconocido"
                assert Fraction(mes["menor_posible"]) <= real <= Fraction(mes["mayor_posible"])
    assert completados > 3000


def test_para_adelante_es_la_misma_movilidad_de_siempre(cliente):
    base = {"haber": "2100.55", "periodo_base": "2010-05", "periodo_hasta": "2026-12"}
    movilidad = cliente.post(
        "/v1/movilidad",
        json=base | {"minimo_garantizado": True, "treinta_anios_efectivos": True},
    ).json()
    resultado = _pedir(
        cliente,
        [("2010-05", "2100.55")],
        "2010-06",
        "2026-12",
        treinta_anios_efectivos=True,
    )
    assert len(resultado["meses"]) == len(movilidad["meses"])
    for mes, otro in zip(resultado["meses"], movilidad["meses"], strict=True):
        assert mes["haber"] == otro["haber_garantizado"]
        for campo in (
            "periodo",
            "movilidad",
            "norma",
            "fuente",
            "haber_minimo",
            "suplemento_smvm",
            "bono_previsional",
        ):
            assert mes.get(campo) == otro.get(campo), (mes["periodo"], campo)


def test_el_resultado_sirve_para_la_liquidacion(cliente):
    meses = _pedir(cliente, [("2026-08", "900000.00")], "2024-01", "2026-10")["meses"]
    pedido = {
        "haber_inicial_judicial": "250000.00",
        "periodo_alta": "2024-01",
        "fecha_reclamo": "2026-01-15",
        "fecha_liquidacion": "2026-10-31",
        "cobrado": [{"periodo": m["periodo"], "monto": m["haber"]} for m in meses],
    }
    assert cliente.post("/v1/liquidacion", json=pedido).status_code == 200


# --- Lo que no se puede saber -----------------------------------------------------------------


def test_un_recibo_en_el_minimo_no_dice_el_haber_propio(cliente):
    """De 2007 a 2008 el mínimo y la movilidad no subieron igual."""
    resultado = _pedir(cliente, [("2008-08", "690.00")], "2005-07", "2026-12")
    haberes = _haberes(resultado)
    assert haberes["2008-07"] == "690.00" and haberes["2008-03"] == "655.00"
    assert haberes["2026-12"] == "453796.70"
    dudoso = next(m for m in resultado["meses"] if m["periodo"] == "2007-09")
    assert "haber" not in dudoso
    # $ 690 / 1,075 / 1,075, contra un mínimo de $ 596,20.
    assert (dudoso["menor_posible"], dudoso["mayor_posible"]) == ("596.20", "597.08")
    assert "está en el haber mínimo" in dudoso["detalle"]
    assert resultado["advertencias"][:2] == [AVISO_SUPUESTO, AVISO_DESCONOCIDO]


def test_un_recibo_por_encima_del_minimo_aclara_al_que_esta_en_el_minimo(cliente):
    """En julio 2008 la movilidad subió más que el mínimo: con $ 700 el propio ya se conoce."""
    solo = _haberes(_pedir(cliente, [("2008-05", "655.00")], "2007-09", "2008-08"))
    assert solo["2007-09"] is None and solo["2008-08"] is None
    con_otro = _pedir(cliente, [("2008-05", "655.00"), ("2008-08", "700.00")], "2007-09", "2008-08")
    assert con_otro["controles"][0]["coincide"]
    haberes = _haberes(con_otro)
    # Propio: 700 / 1,075 = 651,16, debajo de los $ 655 del mínimo; antes, 605,73.
    assert haberes["2008-04"] == "655.00" and haberes["2007-09"] == "605.73"
    assert None not in haberes.values()


@pytest.mark.parametrize(
    ("septiembre", "agosto"),
    [("999.99", "909.08"), ("1000.01", "1000.01"), ("880.00", "800.00"), ("2500.00", "2500.00")],
)
def test_el_aumento_de_septiembre_2004_para_atras(cliente, septiembre, agosto):
    haberes = _haberes(_pedir(cliente, [("2004-10", septiembre)], "2004-08", "2004-09"))
    assert haberes == {"2004-08": agosto, "2004-09": septiembre}


@pytest.mark.parametrize(
    ("agosto", "septiembre"), [("800.00", "880.00"), ("950.00", "1000.00"), ("1200.00", "1200.00")]
)
def test_el_aumento_de_septiembre_2004_para_adelante(cliente, agosto, septiembre):
    haberes = _haberes(_pedir(cliente, [("2004-08", agosto)], "2004-08", "2004-09"))
    assert haberes == {"2004-08": agosto, "2004-09": septiembre}


def test_justo_en_el_tope_de_septiembre_2004_no_se_sabe_el_anterior(cliente):
    resultado = _pedir(cliente, [("2005-01", "1000.00")], "2004-08", "2004-09")
    agosto, septiembre = resultado["meses"]
    assert septiembre["haber"] == "1000.00"
    assert (agosto["menor_posible"], agosto["mayor_posible"]) == ("909.09", "1000.00")
    assert "septiembre 2004" in agosto["detalle"]
    # Otro recibo de antes lo resuelve.
    con_otro = _pedir(
        cliente, [("2005-01", "1000.00"), ("2004-01", "950.00")], "2004-08", "2004-09"
    )
    assert _haberes(con_otro) == {"2004-08": "950.00", "2004-09": "1000.00"}


def test_un_haber_menor_que_la_suma_fija_de_marzo_2020(cliente):
    resultado = _pedir(
        cliente, [("2020-04", "1200.00")], "2020-01", "2020-05", minimo_garantizado=False
    )
    assert _haberes(resultado) == {
        "2020-01": None,
        "2020-02": None,
        "2020-03": "1200.00",
        "2020-04": "1200.00",
        "2020-05": "1200.00",
    }
    enero = resultado["meses"][0]
    assert "menor_posible" not in enero and "suma fija" in enero["detalle"]


def test_la_suma_fija_de_marzo_2020_se_deshace(cliente):
    # 20.000 × 1,023 + 1.500 = 21.960.
    haberes = _haberes(_pedir(cliente, [("2020-03", "21960.00")], "2020-02", "2020-03"))
    assert haberes["2020-02"] == "20000.00"


# --- Entre recibos ----------------------------------------------------------------------------


def test_dos_recibos_que_no_coinciden_dejan_sin_completar_el_medio(cliente):
    recibos = [("2025-08", "700000.00"), ("2025-01", "400000.00")]
    resultado = _pedir(cliente, recibos, "2024-12", "2025-10")
    (control,) = resultado["controles"]
    # 400.000 con la movilidad de febrero a agosto 2025.
    movilidad = cliente.post(
        "/v1/movilidad",
        json={"haber": "400000.00", "periodo_base": "2025-01", "periodo_hasta": "2025-08"},
    ).json()["haber_final"]
    assert not control["coincide"] and control["esperado"] == movilidad
    diferencia = Decimal("700000.00") - Decimal(movilidad)
    assert Decimal(control["diferencia"]) == diferencia
    assert Decimal(control["variacion"]) == (diferencia / Decimal(movilidad) * 100).quantize(
        Decimal("0.01"), ROUND_HALF_UP
    )
    assert " más (" in control["detalle"]
    haberes = _haberes(resultado)
    sin_haber = [p for p, h in haberes.items() if h is None]
    assert sin_haber == ["2025-02", "2025-03", "2025-04", "2025-05", "2025-06", "2025-07"]
    febrero = next(m for m in resultado["meses"] if m["periodo"] == "2025-02")
    assert febrero["motivo"] == "recibos_no_coinciden"
    assert Decimal(febrero["menor_posible"]) < Decimal(febrero["mayor_posible"])
    assert AVISO_NO_COINCIDEN in resultado["advertencias"]
    # Afuera de los dos recibos se completa con el más cercano.
    assert haberes["2024-12"] is not None and haberes["2025-10"] is not None


@pytest.mark.parametrize(("centavos", "coincide"), [(0, True), (1, True), (2, False), (-2, False)])
def test_un_centavo_de_margen_por_cada_ajuste(cliente, centavos, coincide):
    """De agosto a septiembre 2026 hay un ajuste."""
    septiembre = _haberes(_pedir(cliente, [("2026-08", "800000.00")], "2026-09", "2026-09"))
    corrido = Decimal(septiembre["2026-09"]) + Decimal(centavos) * Decimal("1.05") / 100
    corrido = f"{corrido.quantize(Decimal('0.01'), ROUND_HALF_UP)}"
    resultado = _pedir(
        cliente, [("2026-08", "800000.00"), ("2026-09", corrido)], "2026-08", "2026-09"
    )
    assert resultado["controles"][0]["coincide"] is coincide


def test_entre_dos_que_coinciden_por_centavos_manda_el_mas_cercano(cliente):
    exacto = _haberes(_pedir(cliente, [("2025-01", "500000.00")], "2025-01", "2026-12"))
    corrido = str(Decimal(exacto["2026-12"]) + Decimal("0.10"))
    resultado = _pedir(
        cliente, [("2025-01", "500000.00"), ("2026-12", corrido)], "2025-01", "2026-12"
    )
    recibo = {m["periodo"]: m["recibo"] for m in resultado["meses"]}
    assert recibo["2025-02"] == "2025-01" and recibo["2026-11"] == "2026-12"
    haberes = _haberes(resultado)
    assert haberes["2025-02"] == exacto["2025-02"]
    assert abs(Decimal(haberes["2026-11"]) - Decimal(exacto["2026-11"])) <= Decimal("0.10")


def test_el_orden_de_los_recibos_no_importa(cliente):
    recibos = [("2019-03", "15000.00"), ("2012-06", "2500.00"), ("2024-10", "480000.00")]
    uno = _pedir(cliente, recibos, "2010-01", "2026-12")
    assert uno == _pedir(cliente, recibos[::-1], "2010-01", "2026-12")
    assert [(c["desde"], c["hasta"]) for c in uno["controles"]] == [
        ("2012-06", "2019-03"),
        ("2019-03", "2024-10"),
    ]


# --- Trazabilidad, criterios y rechazos -------------------------------------------------------


def test_el_paso_lleva_solo_la_movilidad_que_uso(cliente):
    resultado = _pedir(cliente, [("2026-08", "900000.00")], "2026-06", "2026-09")
    (paso,) = resultado["trazabilidad"]
    assert paso["valor"] == "3 meses"
    (insumo,) = paso["insumos"]
    assert insumo["dato"] == "movilidad"
    # Junio queda un mes antes de julio: su propio ajuste no se usa.
    assert [v["desde"] for v in insumo["valores"]] == ["2026-07", "2026-08", "2026-09"]


def test_con_todos_los_recibos_no_se_estima_nada(cliente):
    resultado = _pedir(cliente, [("2026-08", "900000.00")], "2026-08", "2026-08")
    assert resultado["trazabilidad"] == [] and resultado["advertencias"] == []
    assert resultado["criterios"] == []


def test_los_criterios_que_usa(cliente):
    def criterios(resultado):
        return [c["id"] for c in resultado["criterios"]]

    por_encima = _pedir(cliente, [("2026-08", "900000.00")], "2026-07", "2026-08")
    assert criterios(por_encima) == ["HABER_COBRADO_RECONSTRUIDO"]
    minimo = next(m for m in por_encima["meses"] if m["periodo"] == "2026-08")["haber_minimo"]
    al_minimo = _pedir(cliente, [("2026-08", minimo)], "2026-07", "2026-08")
    assert set(criterios(al_minimo)) == {"HABER_COBRADO_RECONSTRUIDO", "MINIMO_GARANTIZADO"}
    assert al_minimo["trazabilidad"][0]["paso"] == "Meses al haber mínimo"


@pytest.mark.parametrize(
    ("cambios", "campo", "mensaje"),
    [
        ({"hasta": "2026-05"}, "hasta", "anterior al primero"),
        (
            {"recibos": [{"periodo": "2026-08", "haber": h} for h in ("900000.00", "1.00")]},
            "recibos.1.periodo",
            "dos recibos de agosto 2026",
        ),
        (
            {"recibos": [{"periodo": "2026-08", "haber": "0.00"}]},
            "recibos.0.haber",
            "mayor que cero",
        ),
        (
            {"recibos": [{"periodo": "2026-08", "haber": "-5.00"}]},
            "recibos.0.haber",
            "mayor que cero",
        ),
        (
            {
                "recibos": [
                    {"periodo": "2026-09", "haber": "900000.00"},
                    {"periodo": "2026-08", "haber": "300000.00"},
                ]
            },
            "recibos.1.haber",
            "por debajo del haber mínimo",
        ),
        ({"recibos": []}, "recibos", ""),
        ({"otro": 1}, "otro", ""),
    ],
)
def test_lo_que_rechaza(cliente, cambios, campo, mensaje):
    pedido = {
        "recibos": [{"periodo": "2026-08", "haber": "900000.00"}],
        "desde": "2026-06",
        "hasta": "2026-09",
    }
    respuesta = cliente.post(RUTA, json=pedido | cambios)
    assert respuesta.status_code == 422
    error = respuesta.json()
    assert error["detalles"][0]["campo"] == campo
    assert mensaje in error["mensaje"]


def test_sin_el_minimo_garantizado_un_haber_mas_bajo_vale(cliente):
    resultado = _pedir(
        cliente, [("2026-08", "300000.00")], "2026-07", "2026-08", minimo_garantizado=False
    )
    assert all("haber_minimo" not in m for m in resultado["meses"])
    assert resultado["meses"][0]["origen"] == "movilidad"


@pytest.mark.parametrize(
    ("desde", "hasta"), [("1995-03", "2026-08"), ("2026-07", "2030-01"), ("1950-01", "2099-12")]
)
def test_fuera_de_las_tablas_no_hay_datos(cliente, desde, hasta):
    respuesta = cliente.post(
        RUTA,
        json={
            "recibos": [{"periodo": "2026-08", "haber": "900000.00"}],
            "desde": desde,
            "hasta": hasta,
        },
    )
    assert respuesta.status_code == 404
    assert respuesta.json()["codigo"] == "SIN_DATOS"
