"""El bono previsional en las dos partes del comparativo de escenarios (T-222, B48)."""

from decimal import Decimal

import pytest

from tablas.garantias import TablaBonos
from tests.contrato import ejemplo, errores_contra
from tests.test_reciprocidad import ANSES, COMUN, PROFESION

FECHAS = {"fecha_reclamo": "2026-03-31", "fecha_liquidacion": "2026-11-30"}
EN_2020 = "Ley 27.426 en 2020"
CERO = Decimal(0)


def _caso(promedio: str = "18000.00", alta: str = "2019-12", cese: str = "2019-11-30", **cambios):
    return {
        "periodo_alta": alta,
        "fecha_cese": cese,
        "prestacion": "jubilacion_ordinaria",
        "afiliado": {"sexo": "mujer", "fecha_nacimiento": "1955-02-10"},
        "servicios": [
            {"desde": "1985-03-01", "hasta": cese, "tipo": "dependencia", "con_aportes": True}
        ],
        "promedio_actualizado": promedio,
    } | cambios


def _comparar(cliente, haber: dict, **cambios) -> dict:
    respuesta = cliente.post("/v1/comparativo", json={"haber_inicial": haber} | FECHAS | cambios)
    assert respuesta.status_code == 200, respuesta.text
    datos = respuesta.json()
    assert errores_contra("ComparativoResultado", datos) == []
    return datos


def _escenario(resultado: dict, nombre: str = EN_2020) -> dict:
    return next(e for e in resultado["escenarios"] if e["nombre"] == nombre)


def _cobrado(*meses: tuple[str, str]) -> list[dict]:
    return [{"periodo": p, "monto": m} for p, m in meses]


def _mes(resultado: dict, periodo: str) -> dict:
    return next(m for m in resultado["bono"]["meses"] if m["periodo"] == periodo)


@pytest.mark.parametrize("nombre", ["comparativo-bono", "comparativo-tope", "comparativo-docente"])
def test_reproduce_los_ejemplos_dorados(cliente, nombre):
    respuesta = cliente.post("/v1/comparativo", json=ejemplo(f"{nombre}.solicitud.json"))
    assert respuesta.json() == ejemplo(f"{nombre}.resultado.json")


def test_el_aumento_de_la_sentencia_puede_no_notarse_en_lo_que_se_cobra(cliente):
    """El haber sube $ 27.953,52 y el bono baja lo mismo: cada peso bajo el límite sale del bono."""
    solicitud = ejemplo("comparativo-bono.solicitud.json")
    resultado = cliente.post("/v1/comparativo", json=solicitud).json()
    escenario = _escenario(resultado)
    assert escenario["diferencia_mensual"] == "27953.52"
    assert resultado["bono"]["total_mensual"] == "514158.46"
    assert escenario["bono"]["total_mensual"] == "514158.46"
    assert escenario["bono"]["diferencia_total_mensual"] == "0.00"
    assert escenario["bono"]["meses"][-1]["diferencia"] == "-27953.52"


def test_el_bono_de_lo_cobrado_es_el_de_la_movilidad_de_ese_haber(cliente):
    """Lo cobrado se estima con la movilidad legal, que ya informa el bono de cada mes."""
    haber = _caso()
    resultado = _comparar(cliente, haber)
    inicial = cliente.post("/v1/haber-inicial", json=haber).json()["haber_inicial"]
    movilidad = cliente.post(
        "/v1/movilidad",
        json={
            "haber": inicial,
            "periodo_base": "2019-12",
            "periodo_hasta": "2026-11",
            "treinta_anios_efectivos": True,
        },
    ).json()
    por_mes = {m["periodo"]: m for m in movilidad["meses"]}
    meses = resultado["bono"]["meses"]
    # El reclamo del 31/03/2026 toma dos años: 33 meses, todos con decreto.
    assert [meses[0]["periodo"], meses[-1]["periodo"], len(meses)] == ["2024-03", "2026-11", 33]
    for mes in meses:
        esperado = por_mes[mes["periodo"]]
        assert mes["bono"]["monto"] == esperado["bono_previsional"]
        assert Decimal(mes["bono"]["haber_considerado"]) == Decimal(esperado["haber"]) + Decimal(
            esperado.get("suplemento_smvm", "0")
        )
    ultimo = por_mes["2026-11"]
    assert Decimal(resultado["bono"]["total_mensual"]) == sum(
        Decimal(ultimo[k]) for k in ("haber", "suplemento_smvm", "bono_previsional")
    )


@pytest.mark.parametrize("promedio", ["15000.00", "19000.00", "24000.00"])
def test_cada_mes_del_escenario_rehace_la_cuenta_del_decreto(cliente, promedio):
    """Con los haberes de la liquidación y los montos oficiales de cada mes, sin usar el motor."""
    haber = _caso(promedio)
    resultado = _comparar(cliente, haber)
    escenario = _escenario(resultado)
    cobrado = _cobrado(
        *((m["periodo"], m["bono"]["haber_considerado"]) for m in resultado["bono"]["meses"])
    )
    liquidacion = cliente.post(
        "/v1/liquidacion",
        json=FECHAS
        | {
            "periodo_alta": "2019-12",
            "haber_inicial_judicial": escenario["haber_inicial"],
            "tramos_sentencia": escenario["tramos_sentencia"],
            "cobrado": cobrado,
        },
    ).json()
    total, distintos = CERO, 0
    en_la_respuesta = {m["periodo"]: m for m in escenario["bono"]["meses"]}
    for mes in liquidacion["meses"]:
        periodo = mes["periodo"]
        montos = cliente.get(f"/v1/montos/{periodo}").json()
        h = Decimal(mes["haber_reajustado"])
        if "smvm" in montos:
            piso = (Decimal(montos["smvm"]["monto"]) * 82 / 100).quantize(Decimal("0.01"))
            h = max(h, piso)
        maximo = Decimal(montos["bono_previsional"]["monto"])
        limite = Decimal(montos["haber_minimo"]) + maximo
        monto = max(CERO, min(maximo, limite - h))
        total += monto
        de_anses = _mes(resultado, periodo)
        assert Decimal(de_anses["limite"]) == limite
        diferencia = monto - Decimal(de_anses["bono"]["monto"])
        if periodo not in en_la_respuesta:
            assert monto == Decimal(de_anses["bono"]["monto"]) == CERO
            continue
        informado = en_la_respuesta[periodo]
        assert [Decimal(informado[k]) for k in ("haber_considerado", "monto", "diferencia")] == [
            h,
            monto,
            diferencia,
        ]
        distintos += diferencia != 0
    assert distintos
    assert Decimal(escenario["bono"]["total"]) == total
    assert Decimal(escenario["bono"]["diferencia"]) == total - Decimal(resultado["bono"]["total"])


def test_el_bono_no_entra_en_la_diferencia_ni_en_el_retroactivo(cliente):
    """Con otras prestaciones no hay bono que comparar, y los importes del escenario son iguales."""
    con = _comparar(cliente, _caso())
    sin = _comparar(cliente, _caso(otras_prestaciones="100000.00"))
    assert "bono" in con and "bono" not in sin
    for uno, otro in zip(con["escenarios"], sin["escenarios"], strict=True):
        assert "bono" in uno and "bono" not in otro
        for campo in ("haber_final", "diferencia_mensual", "totales", "trazabilidad"):
            assert uno[campo] == otro[campo]
    assert con["mayor_total"] == sin["mayor_total"]


def test_con_haberes_altos_no_lista_los_meses_de_cada_escenario(cliente):
    resultado = _comparar(cliente, _caso("60000.00"))
    assert resultado["bono"]["total"] == "0.00"
    assert len(resultado["bono"]["meses"]) == 33
    for escenario in resultado["escenarios"]:
        assert escenario["bono"]["meses"] == []
        assert escenario["bono"]["total_mensual"] == escenario["haber_final"]
        assert escenario["bono"]["diferencia_total_mensual"] == escenario["diferencia_mensual"]


# --- El suplemento del 82 % del SMVM ------------------------------------------------------------

ABRIL_2024 = {
    "cobrado": _cobrado(("2024-04", "171283.31")),
    "fecha_reclamo": "2024-04-30",
    "fecha_liquidacion": "2024-05-31",
}
"""En abril 2024 el 82 % del SMVM ($ 181.262,64) pasaba el haber mínimo ($ 171.283,31)."""


@pytest.mark.parametrize("alta, cese", [("2015-09", "2015-08-31"), ("2019-12", "2019-11-30")])
def test_el_bono_mira_el_haber_con_el_suplemento_tambien_en_altas_anteriores_a_2018(
    cliente, alta, cese
):
    resultado = _comparar(cliente, _caso("4000.00", alta, cese), **ABRIL_2024)
    bono = _mes(resultado, "2024-04")["bono"]
    assert bono["haber_considerado"] == "181262.64"
    assert bono["monto"] == "60020.67"
    assert resultado["bono"]["total_mensual"] == "241283.31"
    assert "BONO_SOBRE_HABER_CON_SUPLEMENTO" in {c["id"] for c in resultado["criterios"]}


def test_con_moratoria_no_hay_suplemento(cliente):
    servicios = [
        {"desde": "1985-03-01", "hasta": "1989-12-31", "tipo": "autonomo", "con_aportes": True}
        | {"moratoria": True, "regimen_moratoria": "ley_24476"},
        {"desde": "1993-01-01", "hasta": "2019-11-30", "tipo": "dependencia", "con_aportes": True},
    ]
    resultado = _comparar(cliente, _caso("4000.00", servicios=servicios), **ABRIL_2024)
    bono = _mes(resultado, "2024-04")["bono"]
    assert (bono["haber_considerado"], bono["monto"]) == ("171283.31", "70000.00")
    assert resultado["bono"]["total_mensual"] == "241283.31"


def test_el_criterio_del_suplemento_va_en_los_escenarios_que_lo_usan(cliente):
    """El escenario con un haber sobre el 82 % del SMVM no lo aplica; lo cobrado, sí."""
    resultado = _comparar(cliente, _caso("60000.00"), **ABRIL_2024)
    criterio = "BONO_SOBRE_HABER_CON_SUPLEMENTO"
    assert criterio in {c["id"] for c in resultado["criterios"]}
    assert all(criterio not in e["criterios_aplicados"] for e in resultado["escenarios"])
    bajo = _comparar(cliente, _caso("4000.00"), **ABRIL_2024)
    assert criterio in bajo["escenarios"][0]["criterios_aplicados"]


# --- Decretos de otras épocas --------------------------------------------------------------------


@pytest.mark.parametrize(
    "cobrado, monto, limite",
    [
        # Dos tramos (Decreto 532/2022): $ 7.000 hasta el mínimo y $ 4.000 hasta dos mínimos.
        ("40000.00", "7000.00", "90705.18"),
        ("60000.00", "4000.00", "90705.18"),
        ("90000.00", "705.18", "90705.18"),
    ],
)
def test_un_mes_con_dos_tramos(cliente, cobrado, monto, limite):
    resultado = _comparar(
        cliente,
        _caso(),
        cobrado=_cobrado(("2022-09", cobrado)),
        fecha_reclamo="2022-10-31",
        fecha_liquidacion="2022-12-31",
    )
    mes = _mes(resultado, "2022-09")
    assert (mes["bono"]["monto"], mes["limite"]) == (monto, limite)
    assert mes["bono"]["norma"].startswith("Decreto 532/2022")


def test_solo_entran_los_meses_que_se_reclaman_y_tienen_decreto(cliente):
    """De 2020 solo abril tuvo bono; diciembre de 2019 a febrero de 2020 no tuvo ninguno."""
    meses = [(f"2020-{m:02d}", "20000.00") for m in range(1, 7)]
    resultado = _comparar(
        cliente,
        _caso(),
        cobrado=_cobrado(*meses),
        fecha_reclamo="2020-07-31",
        fecha_liquidacion="2020-12-31",
    )
    assert [m["periodo"] for m in resultado["bono"]["meses"]] == ["2020-04"]
    # Junio no tuvo bono: ese mes se cobra el haber.
    assert resultado["bono"]["total_mensual"] == "20000.00"

    antes = _comparar(
        cliente,
        _caso(),
        cobrado=_cobrado(*meses[:3]),
        fecha_reclamo="2020-03-31",
        fecha_liquidacion="2020-12-31",
    )
    assert "bono" not in antes
    assert all("bono" not in e for e in antes["escenarios"])


def test_si_todo_prescribio_no_hay_meses_que_comparar(cliente):
    resultado = _comparar(cliente, _caso(), cobrado=_cobrado(("2022-09", "50000.00")))
    assert "bono" not in resultado
    assert all("bono" not in e for e in resultado["escenarios"])


# --- Lo que no se puede comparar -----------------------------------------------------------------


def _avisos_del_bono(resultado: dict) -> list[str]:
    return [a for a in resultado["advertencias"] if "bono" in a and "criterios" not in a]


def test_con_otras_prestaciones_dice_por_que_no_compara_el_bono(cliente):
    con = _comparar(cliente, _caso(otras_prestaciones="100000.00"))
    assert _avisos_del_bono(con) == [
        "No se compara el bono: el caso informa otras prestaciones y el decreto mira la suma de "
        "todas (arts. 3 y 4). Acá falta su importe de cada mes."
    ]
    # Cero es una declaración: no cobra otra.
    ninguna = _comparar(cliente, _caso(otras_prestaciones="0.00"))
    assert "bono" in ninguna and _avisos_del_bono(ninguna) == []


def test_con_una_caja_profesional_dice_por_que_no_compara_el_bono(cliente):
    haber = COMUN | {"prestacion": "jubilacion_ordinaria", "servicios": [PROFESION, ANSES]}
    resultado = cliente.post("/v1/comparativo", json={"haber_inicial": haber}).json()
    assert "bono" not in resultado
    aviso = "No se compara el bono: el haber es la parte de ANSES"
    assert any(a.startswith(aviso) for a in resultado["advertencias"])


def test_un_decreto_sin_cargar_no_se_toma_como_un_mes_sin_bono(app, cliente):
    app.state.bonos = TablaBonos([b for b in app.state.bonos if b.periodo <= "2026-10"])
    resultado = _comparar(cliente, _caso())
    assert resultado["bono"]["meses"][-1]["periodo"] == "2026-10"
    assert "total_mensual" not in resultado["bono"]
    for escenario in resultado["escenarios"]:
        assert not {"total_mensual", "diferencia_total_mensual"} & set(escenario["bono"])
    assert _avisos_del_bono(resultado) == [
        "El bono está cargado hasta 10/2026: los meses siguientes no entran en la comparación del "
        "bono."
    ]


def test_un_escenario_que_no_se_calcula_no_trae_bono(cliente):
    """Con cese en 2008 falta el índice oficial: queda el ISBIC, y el bono sale de ese haber."""
    solicitud = ejemplo("comparativo.solicitud.json")["haber_inicial"]
    remuneraciones = [
        {"periodo": f"{a}-{m:02d}", "monto": "1500.00"} for a in range(1999, 2008) for m in (3, 9)
    ]
    haber = solicitud | {
        "periodo_alta": "2008-01",
        "fecha_cese": "2007-12-31",
        "afiliado": {"sexo": "varon", "fecha_nacimiento": "1940-01-01"},
        "servicios": [
            {"desde": "1970-01-01", "hasta": "2007-12-31", "tipo": "dependencia"}
            | {"con_aportes": True}
        ],
        "remuneraciones": remuneraciones,
    }
    resultado = _comparar(cliente, haber, cobrado=_cobrado(("2026-11", "460000.00")))
    legal, *otros = resultado["escenarios"]
    assert not legal["disponible"] and "bono" not in legal
    assert otros and all("bono" in e for e in otros)
    assert resultado["bono"]["total"] == "54158.46"
