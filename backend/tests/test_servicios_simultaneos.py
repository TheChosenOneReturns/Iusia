"""Servicios en dependencia y como autónomo (T-154 a T-156): anexo III de la Res. SSS 3/2021.

Los importes esperados salen de `docs/servicios_simultaneos.py`, que rehace la cuenta sin el motor.
"""

import csv
from datetime import date
from decimal import Decimal
from pathlib import Path

import pytest

from motor.actualizacion import con_norma_del_tope, norma_servicios_simultaneos
from motor.servicios import TiempoDelTramo, texto_meses
from tests.contrato import ejemplo, errores_contra

BASE_11_2026 = Decimal("4861685.38")
DATOS = Path(__file__).parents[1] / "data"


def _indices():
    with open(DATOS / "indice_remuneraciones.csv", encoding="utf-8", newline="") as archivo:
        return {f["periodo"]: Decimal(f["indice"]) for f in csv.DictReader(archivo)}


def _periodo(n: int) -> str:
    return f"{n // 12:04d}-{n % 12 + 1:02d}"


def meses(desde: str, hasta: str) -> list[str]:
    inicio, fin = (int(p[:4]) * 12 + int(p[5:]) - 1 for p in (desde, hasta))
    return [_periodo(n) for n in range(inicio, fin + 1)]


def dependencia(importe, desde="2016-11"):
    """Remuneraciones que, actualizadas al cese, dan siempre `importe`."""
    indices = _indices()
    return [
        {
            "periodo": p,
            "tipo": "dependencia",
            "monto": f"{Decimal(importe) * indices[p] / indices['2026-11']:.2f}",
        }
        for p in meses(desde, "2026-10")
    ]


def autonomo(importe, desde, hasta="2026-10"):
    return [
        {"periodo": p, "tipo": "autonomo", "monto": f"{importe}.00"} for p in meses(desde, hasta)
    ]


def caso(remuneraciones, *servicios, **cambios):
    return {
        "periodo_alta": "2026-11",
        "fecha_cese": "2026-10-31",
        "prestacion": "jubilacion_ordinaria",
        "afiliado": {"sexo": "varon", "fecha_nacimiento": "1958-03-10"},
        "servicios": [
            {"desde": desde, "hasta": hasta, "tipo": tipo} for tipo, desde, hasta in servicios
        ],
        "remuneraciones": remuneraciones,
        "detalle_promedio": True,
    } | cambios


def haber(cliente, cuerpo):
    respuesta = cliente.post("/v1/haber-inicial", json=cuerpo)
    assert respuesta.status_code == 200, respuesta.text
    assert errores_contra("HaberInicialResultado", respuesta.json()) == []
    return respuesta.json()


def paso(resultado, nombre):
    return next(p for p in resultado["trazabilidad"] if p["paso"].startswith(nombre))


def reclamo(resultado, criterio="sin_tope_servicios_simultaneos"):
    reclamos = resultado.get("criterios_judiciales", [])
    return next((c for c in reclamos if c["criterio"] == criterio), None)


DEPENDENCIA = ("dependencia", "1990-07-01", "2026-10-31")


@pytest.mark.parametrize(
    ("servicios", "w", "r", "desde_r", "esperado"),
    [
        # Todo simultáneo, por debajo y por encima de la base.
        ((DEPENDENCIA, ("autonomo", "1990-07-01", "2026-10-31")), 1500000, 1000000, "1990-07",
         "1553182.22"),
        ((DEPENDENCIA, ("autonomo", "1990-07-01", "2026-10-31")), 3000000, 2500000, "1990-07",
         "2942047.38"),
        # Autónomo los últimos cinco años, y 6 años con 7 y con 6 meses.
        ((DEPENDENCIA, ("autonomo", "2021-11-01", "2026-10-31")), 4000000, 2000000, "2021-11",
         "2278574.71"),
        ((DEPENDENCIA, ("autonomo", "2020-04-01", "2026-10-31")), 2000000, 1500000, "2020-04",
         "1429780.16"),
        ((DEPENDENCIA, ("autonomo", "2020-05-01", "2026-10-31")), 2000000, 1500000, "2020-05",
         "1427924.49"),
    ],
)  # fmt: skip
def test_los_casos_medidos_dan_el_importe_de_la_norma(cliente, servicios, w, r, desde_r, esperado):
    resultado = haber(cliente, caso(dependencia(w) + autonomo(r, desde_r), *servicios))

    # Las remuneraciones de entrada llevan dos decimales: de ahí los centavos.
    assert abs(Decimal(resultado["haber_inicial"]) - Decimal(esperado)) <= Decimal("0.05")


def test_el_ejemplo_del_contrato(cliente):
    cuerpo = ejemplo("haber-inicial-simultaneos.solicitud.json")

    assert haber(cliente, cuerpo) == ejemplo("haber-inicial-simultaneos.resultado.json")


def test_cada_mes_cuenta_una_vez_y_pesa_en_las_dos_clases(cliente):
    resultado = haber(
        cliente,
        caso(
            dependencia(2000000) + autonomo(1500000, "2020-04"),
            DEPENDENCIA,
            ("autonomo", "2020-04-01", "2026-10-31"),
        ),
    )
    pap = paso(resultado, "Prestación Adicional")

    assert resultado["anios_computados"] == {"pc": 4, "pap": 32, "total": 36}
    # Las remuneraciones de entrada llevan dos decimales: el promedio puede diferir en centavos.
    assert pap["formula"].startswith("0,015 × 32 años × (388 meses en dependencia × $ 2.000.000,0")
    assert pap["formula"].endswith("79 meses como autónomo × $ 1.500.000,00) / 388 meses")
    assert pap["norma"] == "Ley 24.241 art. 30 · Res. SSS 3/2021 art. 4 (ap. 7)"
    assert (
        "79 meses en dependencia y como autónomo a la vez, contados una sola vez"
        in (paso(resultado, "Años computados")["formula"])
    )
    # La PC no tiene servicios como autónomo: sigue igual que con una sola clase.
    assert paso(resultado, "Prestación Compensatoria")["formula"].startswith(
        "0,015 × 4 años × $ 2.000.000,0"
    )


def test_el_excedente_se_descuenta_de_las_dos_en_proporcion(cliente):
    cuerpo = caso(
        dependencia(4000000) + autonomo(2000000, "2025-11"),
        DEPENDENCIA,
        ("autonomo", "2025-11-01", "2026-10-31"),
    )
    resultado = haber(cliente, cuerpo)
    detalle = resultado["detalle_promedio"]
    octubre, anterior = detalle["meses"][-1], detalle["meses"][-13]

    # 4.000.000 + 2.000.000 pasan la base: a la dependencia le quedan dos tercios de ella.
    esperada = (BASE_11_2026 * 2 / 3).quantize(Decimal("0.01"))
    assert octubre["renta_autonoma"] == "2000000.00"
    assert abs(Decimal(octubre["actualizada"]) - esperada) <= Decimal("0.01")
    assert Decimal(octubre["excedente_descontado"]) + Decimal(octubre["actualizada"]) == 4000000
    assert "renta_autonoma" not in anterior
    assert "excedente_descontado" not in anterior
    assert detalle["meses_con_excedente"] == 12
    renta = paso(resultado, "Promedio de rentas")
    assert abs(Decimal(renta["valor"]) - BASE_11_2026 / 3) <= Decimal("0.01")
    assert "sin su parte del excedente" in renta["formula"]
    promedio = paso(resultado, "Promedio de remuneraciones")
    assert "en 12 meses la suma con la renta de autónomo pasó" in promedio["formula"]
    assert promedio["norma"].endswith("Res. SSS 3/2021 art. 4 (ap. 7)")


def test_si_la_suma_no_pasa_la_base_no_se_descuenta_nada(cliente):
    resultado = haber(
        cliente,
        caso(
            dependencia(1500000) + autonomo(1000000, "2025-11"),
            DEPENDENCIA,
            ("autonomo", "2025-11-01", "2026-10-31"),
        ),
    )

    assert resultado["detalle_promedio"]["meses_con_excedente"] == 0
    assert "excedente_descontado" not in resultado["detalle_promedio"]["meses"][-1]
    assert reclamo(resultado) is None


def test_los_dos_topes_citan_una_sola_vez_la_resolucion(cliente):
    """La remuneración sola ya pasa la base y, además, hay renta de autónomo."""
    resultado = haber(
        cliente,
        caso(
            dependencia(5500000) + autonomo(1000000, "2025-11"),
            DEPENDENCIA,
            ("autonomo", "2025-11-01", "2026-10-31"),
        ),
    )
    norma = paso(resultado, "Promedio de remuneraciones")["norma"]

    assert norma.endswith("Res. SSS 3/2021 art. 4 (ap. 4, 5 y 7)")
    assert norma.count("Res. SSS 3/2021") == 1
    # El reclamo de «Scataglini» quita solo el tope a la actualizada: el de la suma sigue.
    assert reclamo(resultado, "sin_tope_remuneracion_actualizada") is not None
    assert reclamo(resultado) is not None


# --- El reclamo de «Lohle» --------------------------------------------------------------------


def test_lohle_toma_cada_trabajo_con_su_propio_tope(cliente):
    cuerpo = caso(
        dependencia(4000000) + autonomo(2000000, "2016-11"),
        DEPENDENCIA,
        ("autonomo", "2016-11-01", "2026-10-31"),
    )
    r = reclamo(haber(cliente, cuerpo))
    pbu, pc = Decimal("203182.22"), Decimal("0.015") * 4 * 4000000
    pap = Decimal("0.015") * 32 * (388 * 4000000 + 120 * 2000000) / 388

    assert r["precedente"] == "CSJN, «Lohle, María Teresa Inés c/ ANSES» (15/10/2015)"
    assert "respaldo" not in r  # es de la Corte
    assert "Hay que acreditar los aportes" in r["descripcion"]
    assert abs(Decimal(r["haber"]) - (pbu + pc + pap)) <= Decimal("1.00")


def test_lohle_tambien_alcanza_a_dos_empleos_en_dependencia(cliente):
    """El tope de cada mes limita la suma; por separado, ninguno de los dos llega."""
    dos = dependencia(3000000) + dependencia(2500000)
    resultado = haber(cliente, caso(dos, DEPENDENCIA))
    uno = haber(cliente, caso(dependencia(5500000), DEPENDENCIA))

    assert resultado["haber_inicial"] == uno["haber_inicial"]
    assert Decimal(reclamo(resultado)["haber"]) > Decimal(resultado["haber_inicial"])
    assert "Promedio de rentas" not in str(resultado["trazabilidad"])
    # Con un solo empleo no hay ninguna suma que separar.
    assert reclamo(uno) is None


# --- Tiempo de cada clase ---------------------------------------------------------------------


def test_la_pc_quita_primero_los_meses_menos_favorables():
    """420 meses como máximo: sale la clase de menor promedio y, al final, lo simultáneo."""
    tiempo = TiempoDelTramo({"dependencia": 300 * 30, "autonomo": 200 * 30}, 460 * 30)
    promedios = {"dependencia": Decimal(1000), "autonomo": Decimal(400)}

    limitado = tiempo.hasta(420 * 30, promedios)

    assert limitado.total == 420 * 30
    assert limitado.por_clase == {"dependencia": 300 * 30, "autonomo": 160 * 30}
    assert limitado.simultaneo == tiempo.simultaneo == 40 * 30


def test_si_todo_es_simultaneo_se_quita_de_las_dos():
    tiempo = TiempoDelTramo({"dependencia": 450 * 30, "autonomo": 450 * 30}, 450 * 30)

    limitado = tiempo.hasta(420 * 30, {"dependencia": Decimal(2), "autonomo": Decimal(1)})

    assert limitado == TiempoDelTramo({"dependencia": 420 * 30, "autonomo": 420 * 30}, 420 * 30)


def test_dieciocho_anios_en_las_dos_actividades_no_son_treinta_y_seis(cliente):
    """Antes contaban dos veces, pasaban de 35 y la PC perdía un año."""
    resultado = haber(
        cliente,
        caso(
            dependencia(600000) + autonomo(500000, "1976-07"),
            ("dependencia", "1976-07-01", "2026-10-31"),
            ("autonomo", "1976-07-01", "2026-10-31"),
        ),
    )

    assert resultado["anios_computados"]["pc"] == 18
    assert not any("35 años" in a for a in resultado["advertencias"])
    assert abs(Decimal(resultado["haber_inicial"]) - Decimal("1028182.22")) <= Decimal("0.05")


def test_unos_meses_sueltos_sin_renta_no_frenan_el_calculo(cliente):
    sin_autonomo = haber(cliente, caso(dependencia(2000000), DEPENDENCIA))
    resultado = haber(
        cliente,
        caso(dependencia(2000000), DEPENDENCIA, ("autonomo", "2026-05-01", "2026-10-31")),
    )

    assert resultado["haber_inicial"] == sin_autonomo["haber_inicial"]
    assert any("menos de siete meses" in a for a in resultado["advertencias"])


def test_con_siete_meses_la_renta_es_obligatoria(cliente):
    cuerpo = caso(dependencia(2000000), DEPENDENCIA, ("autonomo", "2026-04-01", "2026-10-31"))
    respuesta = cliente.post("/v1/haber-inicial", json=cuerpo)

    assert respuesta.status_code == 422
    assert "ninguna renta de referencia" in respuesta.json()["mensaje"]


@pytest.mark.parametrize(
    ("cese", "norma"),
    [
        (date(2026, 10, 31), "Res. SSS 3/2021 art. 4 (ap. 7)"),
        (date(2015, 8, 31), "Res. SSS 6/2009 art. 14 (ap. 5)"),
        (date(2003, 5, 31), "Decreto 679/95 art. 24 (ap. 5)"),
    ],
)
def test_la_norma_depende_del_cese(cese, norma):
    assert norma_servicios_simultaneos(cese) == norma
    assert con_norma_del_tope("Ley X", cese, False, True) == f"Ley X · {norma}"
    assert con_norma_del_tope("Ley X", cese, False, False) == "Ley X"


@pytest.mark.parametrize(
    ("dias", "texto"),
    [(30, "1 mes"), (388 * 30, "388 meses"), (195, "6,5 meses"), (1, "0,03 meses")],
)
def test_los_meses_se_escriben_con_coma_y_sin_ceros(dias, texto):
    assert texto_meses(dias) == texto
