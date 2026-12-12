"""El promedio de las remuneraciones mes por mes (T-85 y T-86)."""

from decimal import Decimal

from tests.contrato import ejemplo, errores_contra


def _haber(cliente, solicitud):
    respuesta = cliente.post("/v1/haber-inicial", json=solicitud)
    assert respuesta.status_code == 200, respuesta.text
    cuerpo = respuesta.json()
    assert errores_contra("HaberInicialResultado", cuerpo) == []
    return cuerpo


def _detalle():
    return ejemplo("haber-inicial-detalle.solicitud.json")


def test_reproduce_el_ejemplo_dorado(cliente):
    assert _haber(cliente, _detalle()) == ejemplo("haber-inicial-detalle.resultado.json")


def test_sin_pedirlo_la_respuesta_no_cambia(cliente):
    con_detalle = _haber(cliente, _detalle())
    sin_detalle = _haber(cliente, {k: v for k, v in _detalle().items() if k != "detalle_promedio"})

    assert "detalle_promedio" not in sin_detalle
    assert sin_detalle == {k: v for k, v in con_detalle.items() if k != "detalle_promedio"}


def test_en_el_modo_simulacion_no_hay_detalle(cliente):
    cuerpo = _haber(cliente, ejemplo("haber-inicial.solicitud.json") | {"detalle_promedio": True})

    assert "detalle_promedio" not in cuerpo


def test_son_los_120_meses_del_periodo_y_el_promedio_es_el_del_haber(cliente):
    cuerpo = _haber(cliente, _detalle())
    detalle = cuerpo["detalle_promedio"]
    meses = detalle["meses"]

    assert [meses[0]["periodo"], meses[-1]["periodo"]] == [detalle["desde"], detalle["hasta"]]
    assert len(meses) == len({m["periodo"] for m in meses}) == 120
    assert detalle["promedio"] == cuerpo["promedio_actualizado"]
    # Un mes sin remuneración no trae importes y no entra en el divisor.
    assert meses[0] == {"periodo": "2016-11", "computa": False}
    computados = [m for m in meses if m["computa"]]
    assert detalle["meses_computados"] == len(computados) == 36
    # La columna redondeada al centavo da la suma exacta, con unos centavos de diferencia.
    columna = sum(Decimal(m["actualizada"]) for m in computados)
    assert abs(columna - Decimal(detalle["suma_actualizada"])) <= Decimal("0.36")


def test_cada_mes_resta_el_sac_y_toma_el_tope(cliente):
    meses = {m["periodo"]: m for m in _haber(cliente, _detalle())["detalle_promedio"]["meses"]}

    junio = meses["2026-06"]
    assert Decimal(junio["computable"]) == Decimal(junio["remuneracion"]) - Decimal(junio["sac"])
    assert "sac" not in meses["2026-05"]

    marzo = meses["2026-03"]
    assert marzo["topeada"] is True
    assert marzo["tomada"] == marzo["tope"] == "4045590.45"
    # Con 12 decimales, multiplicar las columnas da la actualizada al centavo.
    for mes in (m for m in meses.values() if m["computa"]):
        producto = Decimal(mes["tomada"]) * Decimal(mes["coeficiente"])
        assert abs(producto - Decimal(mes["actualizada"])) <= Decimal("0.005")


def test_suma_los_empleos_del_mismo_mes(cliente):
    solicitud = _detalle()
    solicitud["remuneraciones"] = [
        *solicitud["remuneraciones"],
        {"periodo": "2026-10", "monto": "100000.00", "tipo": "dependencia"},
    ]

    octubre = _haber(cliente, solicitud)["detalle_promedio"]["meses"][-1]

    original = next(r for r in _detalle()["remuneraciones"] if r["periodo"] == "2026-10")
    assert Decimal(octubre["remuneracion"]) == Decimal(original["monto"]) + Decimal("100000.00")


def test_antes_de_febrero_de_1994_no_hay_tope(cliente):
    solicitud = {
        "periodo_alta": "2004-01",
        "fecha_cese": "2003-12-31",
        "prestacion": "jubilacion_ordinaria",
        "criterio_actualizacion": "judicial_isbic",
        "afiliado": {"sexo": "varon", "fecha_nacimiento": "1938-05-20"},
        "servicios": [
            {"desde": "1970-01-01", "hasta": "2003-12-31", "tipo": "dependencia"},
        ],
        "remuneraciones": [
            {"periodo": periodo, "monto": "1000.00", "tipo": "dependencia"}
            for periodo in ["1994-01", "1994-02"]
        ],
        "detalle_promedio": True,
    }

    meses = {m["periodo"]: m for m in _haber(cliente, solicitud)["detalle_promedio"]["meses"]}

    assert "tope" not in meses["1994-01"]
    assert meses["1994-01"]["topeada"] is False
    assert meses["1994-02"]["tope"] == "3660.00"
