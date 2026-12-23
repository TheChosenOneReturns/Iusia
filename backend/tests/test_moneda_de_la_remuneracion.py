"""La moneda de cada remuneración (T-237 y T-238, #579)."""

import json
from decimal import Decimal

import pytest

from documentos.pdf import documento_pdf
from documentos.planilla import documento_xlsx, libro
from tests.contrato import RAIZ_CONTRATOS, ejemplo, errores_contra

SOLICITUD = "haber-inicial-monedas.solicitud.json"
RESULTADO = "haber-inicial-monedas.resultado.json"


def test_el_ejemplo_cumple_el_contrato():
    assert errores_contra("HaberInicialSolicitud", ejemplo(SOLICITUD)) == []
    assert errores_contra("HaberInicialResultado", ejemplo(RESULTADO)) == []


def test_el_detalle_del_ejemplo_se_puede_rehacer():
    """tomada_exacta × coeficiente da la actualizada: con el valor al centavo daría cero."""
    meses = ejemplo(RESULTADO)["detalle_promedio"]["meses"]
    assert [m["periodo"] for m in meses if "originales" not in m] == ["1992-03"]
    for mes in meses[:-1]:
        exacta = Decimal(mes["tomada_exacta"])
        original = sum(
            (Decimal(o["remuneracion"]) - Decimal(o.get("sac", 0)))
            / Decimal(o["unidades_por_peso"])
            for o in mes["originales"]
        )
        assert exacta == original, mes["periodo"]
        actualizada = exacta * Decimal(mes["coeficiente"])
        assert abs(actualizada - Decimal(mes["actualizada"])) <= Decimal("0.005"), mes["periodo"]


@pytest.mark.parametrize(("moneda", "valido"), [("australes", True), ("dolares", False)])
def test_la_moneda_es_una_del_contrato(moneda, valido):
    fila = {"periodo": "1988-05", "monto": "3500.00", "moneda": moneda}
    assert (errores_contra("Remuneracion", fila) == []) is valido


# --- El motor (T-238) ---------------------------------------------------------------------------


def calcular(cliente, ruta: str, cuerpo: dict) -> dict:
    respuesta = cliente.post(ruta, json=cuerpo)
    assert respuesta.status_code == 200, respuesta.json()
    return respuesta.json()


def haber(cliente, cuerpo: dict) -> dict:
    return calcular(cliente, "/v1/haber-inicial", cuerpo)


def con(*remuneraciones: dict, **cambios) -> dict:
    """El caso del ejemplo con otras remuneraciones."""
    return ejemplo(SOLICITUD) | {"remuneraciones": list(remuneraciones)} | cambios


def fila(periodo: str, monto: str, moneda: str | None = None, **mas) -> dict:
    return {"periodo": periodo, "monto": monto} | ({"moneda": moneda} if moneda else {}) | mas


def paso_del_promedio(resultado: dict) -> dict:
    return next(p for p in resultado["trazabilidad"] if p["paso"].startswith("Promedio de remun"))


def test_reproduce_el_ejemplo_dorado(cliente):
    assert haber(cliente, ejemplo(SOLICITUD)) == ejemplo(RESULTADO)


def test_en_su_moneda_o_ya_en_pesos_da_lo_mismo(cliente):
    """A 5.000.000 son $ 500 justos: el haber no depende de quién hizo la conversión."""
    en_australes = haber(cliente, con(fila("1991-06", "5000000.00", "australes")))
    en_pesos = haber(cliente, con(fila("1991-06", "500.00")))
    assert en_australes["haber_inicial"] == en_pesos["haber_inicial"]
    assert en_australes["promedio_actualizado"] == en_pesos["promedio_actualizado"]
    mes = en_australes["detalle_promedio"]["meses"][0]
    assert mes["remuneracion"] == mes["computable"] == mes["tomada"] == "500.00"
    assert mes["tomada_exacta"] == "500.00"


def test_pesos_es_lo_mismo_que_no_decirla(cliente):
    sin_moneda = haber(cliente, con(fila("1991-06", "500.00"), fila("2005-03", "900.00")))
    con_pesos = haber(
        cliente, con(fila("1991-06", "500.00", "pesos"), fila("2005-03", "900.00", "pesos"))
    )
    assert sin_moneda == con_pesos
    assert "originales" not in sin_moneda["detalle_promedio"]["meses"][0]
    assert "a pesos, sin redondear" not in paso_del_promedio(sin_moneda)["formula"]


def test_un_sueldo_que_al_centavo_da_cero(cliente):
    """$a 27.000 de 1984 son $ 0,0027. Antes de T-238 el mes se descartaba."""
    al_centavo = cliente.post("/v1/haber-inicial", json=con(fila("1984-06", "0.00")))
    assert al_centavo.status_code == 422
    resultado = haber(cliente, con(fila("1984-06", "27000.00", "pesos_argentinos")))
    assert resultado["promedio_actualizado"] == "2601791.71"


def test_dos_empleos_en_junio_de_1985_con_monedas_distintas(cliente):
    resultado = haber(
        cliente,
        con(
            fila("1985-06", "120.00", "australes", sac="20.00"),
            fila("1985-06", "80000.00", "pesos_argentinos"),
            fila("1985-06", "30.00", "australes"),
        ),
    )
    mes = resultado["detalle_promedio"]["meses"][0]
    assert mes["originales"] == [
        {
            "moneda": "pesos_argentinos",
            "remuneracion": "80000.00",
            "unidades_por_peso": "10000000",
        },
        {
            "moneda": "australes",
            "remuneracion": "150.00",
            "sac": "20.00",
            "unidades_por_peso": "10000",
        },
    ]
    # 80.000 / 10.000.000 + (150 - 20) / 10.000
    assert mes["tomada_exacta"] == "0.021"
    assert errores_contra("HaberInicialResultado", resultado) == []


def test_un_mes_con_una_moneda_y_pesos_muestra_las_dos(cliente):
    resultado = haber(
        cliente, con(fila("1991-06", "5000000.00", "australes"), fila("1991-06", "100.00"))
    )
    mes = resultado["detalle_promedio"]["meses"][0]
    assert [(o["moneda"], o["remuneracion"]) for o in mes["originales"]] == [
        ("australes", "5000000.00"),
        ("pesos", "100.00"),
    ]
    assert mes["tomada_exacta"] == "600.00"


def test_la_formula_la_norma_y_las_paridades(cliente):
    un_mes = paso_del_promedio(haber(cliente, con(fila("1991-06", "5000000.00", "australes"))))
    assert "; las de 1 mes se pasaron de australes a pesos, sin redondear;" in un_mes["formula"]
    assert un_mes["norma"].endswith("Res. SSS 3/2021 · Decreto 2128/91 arts. 1 y 2")
    (paridad,) = [i for i in un_mes["insumos"] if i["dato"] == "paridad_monetaria"]
    assert [(v["desde"], v["valor"]) for v in paridad["valores"]] == [("1992-01-01", "10000")]

    varias = paso_del_promedio(haber(cliente, ejemplo(SOLICITUD)))
    assert "de pesos ley, pesos argentinos y australes a pesos" in varias["formula"]
    (paridad,) = [i for i in varias["insumos"] if i["dato"] == "paridad_monetaria"]
    assert [v["valor"] for v in paridad["valores"]] == ["10000", "1000", "10000"]


def test_los_10_anios_calendario_y_el_criterio_judicial(cliente):
    cuerpo = con(
        fila("1988-05", "2960.00", "australes"),
        fila("1991-06", "5000000.00", "australes"),
        fecha_cese="2009-06-30",
        periodo_alta="2009-07",
        criterio_actualizacion="judicial_isbic",
    )
    ultimas = haber(cliente, cuerpo)
    assert [len(m.get("originales", [])) for m in ultimas["detalle_promedio"]["meses"]] == [1, 1]

    calendario = haber(
        cliente,
        con(
            fila("1991-06", "5000000.00", "australes"),
            fecha_cese="1998-12-31",
            periodo_alta="1999-01",
            criterio_actualizacion="judicial_isbic",
            modo_promedio="ultimos_10_anios_calendario",
        ),
    )
    meses = calendario["detalle_promedio"]["meses"]
    assert len(meses) == 120
    assert [m["periodo"] for m in meses if "originales" in m] == ["1991-06"]


def test_el_coeficiente_de_1950_entra_con_sus_doce_decimales(cliente):
    cuerpo = con(fila("1950-06", "900.00", "pesos_moneda_nacional"))
    mes = haber(cliente, cuerpo)["detalle_promedio"]["meses"][0]
    assert mes["coeficiente"] == "16075928703214707.782510565150"
    assert mes["tomada_exacta"] == "0.00000000009"
    assert mes["actualizada"] == "1446833.58"


@pytest.mark.parametrize(
    ("periodo", "moneda", "texto"),
    [
        ("1994-03", "australes", "En 03/1994 no regían los australes, sino los pesos."),
        ("1985-05", "australes", "no regían los australes, sino los pesos argentinos."),
        ("1985-07", "pesos_argentinos", "no regían los pesos argentinos, sino los australes."),
        ("1983-06", "pesos_ley", "no regían los pesos ley, sino los pesos argentinos."),
        ("1970-01", "pesos_moneda_nacional", "sino los pesos ley."),
    ],
)
def test_una_moneda_que_no_regia_en_el_mes(cliente, periodo, moneda, texto):
    cuerpo = con(fila("1991-06", "500.00"), fila(periodo, "500.00", moneda))
    respuesta = cliente.post("/v1/haber-inicial", json=cuerpo)
    assert respuesta.status_code == 422
    (detalle,) = respuesta.json()["detalles"]
    assert detalle["campo"] == "remuneraciones.1.moneda"
    assert texto in detalle["problema"]


@pytest.mark.parametrize(
    ("periodo", "moneda"),
    [
        ("1969-12", "pesos_moneda_nacional"),
        ("1970-01", "pesos_ley"),
        ("1983-05", "pesos_ley"),
        ("1983-06", "pesos_argentinos"),
        ("1985-06", "pesos_argentinos"),
        ("1985-06", "australes"),
        ("1991-12", "australes"),
    ],
)
def test_los_bordes_de_cada_moneda(cliente, periodo, moneda):
    assert haber(cliente, con(fila(periodo, "50000.00", moneda)))["promedio_actualizado"]


def test_la_renta_de_un_autonomo_va_en_pesos(cliente):
    renta = fila("1990-05", "300000.00", "australes", tipo="autonomo")
    respuesta = cliente.post("/v1/haber-inicial", json=con(fila("1991-06", "500.00"), renta))
    assert respuesta.status_code == 422
    (detalle,) = respuesta.json()["detalles"]
    assert detalle["campo"] == "remuneraciones.1.moneda"
    assert "a valores del cese" in detalle["problema"]


def test_el_sac_se_compara_en_la_misma_moneda(cliente):
    cuerpo = con(fila("1991-12", "100.00", "australes", sac="150.00"))
    respuesta = cliente.post("/v1/haber-inicial", json=cuerpo)
    assert respuesta.status_code == 422
    assert respuesta.json()["detalles"][0]["campo"] == "remuneraciones.0.sac"


def test_el_aviso_es_solo_para_lo_que_se_cargo_sin_moneda(cliente):
    sin_moneda = haber(cliente, con(fila("1991-06", "5000000.00")))
    con_moneda = haber(cliente, con(fila("1991-06", "5000000.00", "australes")))
    assert "parece estar en la moneda de su época" in sin_moneda["advertencias"][0]
    assert not any("moneda" in aviso for aviso in con_moneda["advertencias"])


# --- Los demás cálculos -------------------------------------------------------------------------

AFILIADO = {"sexo": "varon", "fecha_nacimiento": "1950-03-10"}
SUELDOS_1991 = [fila(f"1991-{m:02d}", "6000000.00", "australes") for m in range(6, 13)]
SUELDOS_1992 = [fila(f"{a}-{m:02d}", "700.00") for a in range(1992, 1996) for m in range(1, 13)]
EN_ACTIVIDAD = {
    "criterio_actualizacion": "judicial_isbic",
    "condicion_aportante": "regular",
}


def _retiro(sueldos: list[dict]) -> dict:
    return EN_ACTIVIDAD | {
        "periodo_alta": "1996-06",
        "fecha_invalidez": "1996-05-10",
        "porcentaje_incapacidad": "80.00",
        "afiliado": AFILIADO,
        "remuneraciones": sueldos + SUELDOS_1992,
    }


def _pension(sueldos: list[dict]) -> dict:
    causante = {"situacion": "en_actividad", "remuneraciones": sueldos + SUELDOS_1992}
    return {
        "periodo_alta": "1996-06",
        "fecha_fallecimiento": "1996-05-10",
        "causante": EN_ACTIVIDAD | causante,
        "beneficiarios": [{"tipo": "conyuge"}],
    }


@pytest.mark.parametrize(
    ("ruta", "armar", "esquema", "haber_del", "campo"),
    [
        (
            "/v1/retiro-invalidez",
            _retiro,
            "RetiroInvalidezResultado",
            "haber_inicial",
            "remuneraciones.0.moneda",
        ),
        (
            "/v1/pension",
            _pension,
            "PensionResultado",
            "total_pensiones",
            "causante.remuneraciones.0.moneda",
        ),
    ],
)
def test_el_ingreso_base_del_retiro_y_la_pension(cliente, ruta, armar, esquema, haber_del, campo):
    en_australes = calcular(cliente, ruta, armar(SUELDOS_1991))
    en_pesos = calcular(
        cliente, ruta, armar([f | {"monto": "600.00", "moneda": "pesos"} for f in SUELDOS_1991])
    )
    assert errores_contra(esquema, en_australes) == []
    assert en_australes[haber_del] == en_pesos[haber_del]
    assert en_australes["advertencias"] == en_pesos["advertencias"]
    paso = next(p for p in en_australes["trazabilidad"] if p["paso"] == "Ingreso base (IB)")
    assert "; las de 7 meses se pasaron de australes a pesos, sin redondear;" in paso["formula"]
    assert "Decreto 2128/91" in paso["norma"]
    assert paso["insumos"][-1]["dato"] == "paridad_monetaria"

    sin_moneda = calcular(
        cliente, ruta, armar([fila(f["periodo"], f["monto"]) for f in SUELDOS_1991])
    )
    assert sum("en la moneda de su época" in aviso for aviso in sin_moneda["advertencias"]) == 1

    mala = cliente.post(ruta, json=armar([fila("1991-06", "600.00", "pesos_ley"), *SUELDOS_1991]))
    assert mala.status_code == 422
    assert mala.json()["detalles"][0]["campo"] == campo


def test_el_encuadre_el_comparativo_y_las_fechas_de_cese(cliente):
    cuerpo = ejemplo(SOLICITUD)
    esperado = ejemplo(RESULTADO)["haber_inicial"]

    comun = {k: v for k, v in cuerpo.items() if k not in ("prestacion", "detalle_promedio")}
    encuadre = calcular(cliente, "/v1/encuadre", comun)
    general = next(v for v in encuadre["vias"] if v["codigo"] == "general")
    assert general["haber"] == esperado
    assert general["solicitud"]["remuneraciones"] == cuerpo["remuneraciones"]
    assert haber(cliente, general["solicitud"])["haber_inicial"] == esperado

    comparativo = calcular(cliente, "/v1/comparativo", {"haber_inicial": cuerpo})
    assert comparativo["escenarios"][0]["haber_inicial"] == esperado

    fechas = calcular(cliente, "/v1/haber-inicial/fechas-de-cese", {"haber_inicial": cuerpo})
    cargada = next(f for f in fechas["fechas"] if f["cargada"])
    assert cargada["haber_inicial"] == esperado

    for ruta, mala in (
        ("/v1/comparativo", {"haber_inicial": con(fila("1994-03", "1.00", "australes"))}),
        (
            "/v1/haber-inicial/fechas-de-cese",
            {"haber_inicial": con(fila("1994-03", "1.00", "australes"))},
        ),
    ):
        respuesta = cliente.post(ruta, json=mala)
        assert respuesta.status_code == 422, ruta
        assert respuesta.json()["detalles"][0]["campo"] == "haber_inicial.remuneraciones.0.moneda"


def test_la_conciliacion_reconoce_el_importe_en_su_moneda(cliente):
    """El detalle puede traer el sueldo en pesos o en la moneda de su época: es el mismo."""
    caso = con(fila("1988-05", "2960.00", "australes"), fila("1991-12", "8070000.00", "australes"))
    meses = haber(cliente, caso)["detalle_promedio"]["meses"]

    def conciliar(mayo: dict) -> dict:
        diciembre = {"periodo": "1991-12", "remuneracion": "807.00"}
        documento = {"meses": [{"periodo": "1988-05"} | mayo, diciembre]}
        cuerpo = {"haber_inicial": caso, "detalle_beneficio": documento}
        return calcular(cliente, "/v1/conciliacion", cuerpo)["meses"][0]

    for remuneracion in ("2960.00", "0.30"):
        mes = conciliar({"remuneracion": remuneracion})
        assert mes["estado"] == "coincide", mes
        propio = {k: meses[0][k] for k in mes["calculado"]}
        assert mes["calculado"] == propio
        assert propio["tomada_exacta"] == "0.296"

    otra = conciliar({"remuneracion": "1500.00", "actualizada": "1300000.00"})
    assert otra["causa"] == "remuneracion"
    assert otra["detalle"] == (
        "La remuneración es $ 1.500,00 en el documento y 2.960,00 australes en el caso."
    )


def test_la_constancia_en_pdf_y_en_excel():
    """Los documentos sellados imprimen las paridades, que tienen día y no mes."""
    detalle = json.loads((RAIZ_CONTRATOS / "ejemplos/constancia.json").read_text("utf-8"))["value"]
    detalle |= {
        "calculo": "haber_inicial",
        "solicitud": ejemplo(SOLICITUD),
        "resultado": ejemplo(RESULTADO),
    }
    assert documento_pdf(detalle).startswith(b"%PDF-")
    assert documento_xlsx(detalle).startswith(b"PK")
    textos = [str(celda.valor) for hoja in libro(detalle) for fila in hoja.filas for celda in fila]
    assert "15/06/1985" in textos
    assert any("de pesos ley, pesos argentinos y australes a pesos" in t for t in textos)
