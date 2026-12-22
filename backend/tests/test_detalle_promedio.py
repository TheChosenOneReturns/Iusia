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


def test_son_los_meses_computables_del_promedio_y_coincide_con_el_haber(cliente):
    cuerpo = _haber(cliente, _detalle())
    detalle = cuerpo["detalle_promedio"]
    meses = detalle["meses"]

    assert [meses[0]["periodo"], meses[-1]["periodo"]] == [detalle["desde"], detalle["hasta"]]
    assert [detalle["desde"], detalle["hasta"]] == ["2023-11", "2026-10"]
    assert len(meses) == len({m["periodo"] for m in meses}) == 36
    assert all(m["computa"] is True for m in meses)
    assert detalle["promedio"] == cuerpo["promedio_actualizado"]
    assert detalle["meses_computados"] == 36
    # La columna redondeada al centavo da la suma exacta, con unos centavos de diferencia.
    columna = sum(Decimal(m["actualizada"]) for m in meses)
    assert abs(columna - Decimal(detalle["suma_actualizada"])) <= Decimal("0.36")


def test_toma_las_ultimas_120_remuneraciones_aunque_el_cese_sea_posterior(cliente):
    from tablas.periodos import sumar_meses

    solicitud = _detalle()
    solicitud["remuneraciones"] = [
        {"periodo": sumar_meses("2012-01", i), "monto": "10000.00", "tipo": "dependencia"}
        for i in range(144)
    ]

    cuerpo = _haber(cliente, solicitud)
    detalle = cuerpo["detalle_promedio"]
    meses = detalle["meses"]

    assert [detalle["desde"], detalle["hasta"]] == ["2014-01", "2023-12"]
    assert len(meses) == 120
    assert detalle["meses_computados"] == 120
    assert all(m["computa"] is True for m in meses)


def test_saltea_baches_intermedios_y_periodos_sin_remuneracion_computable(cliente):
    from tablas.periodos import sumar_meses

    solicitud = _detalle()
    solicitud["remuneraciones"] = [
        *[
            {"periodo": sumar_meses("2010-01", i), "monto": "5000.00", "tipo": "dependencia"}
            for i in range(80)
        ],
        *[
            {"periodo": sumar_meses("2019-01", i), "monto": "10000.00", "tipo": "dependencia"}
            for i in range(60)
        ],
        # Meses con computable cero después del último trabajo: no deben ocupar cupos.
        {"periodo": "2024-01", "monto": "0.00", "tipo": "dependencia"},
        {"periodo": "2024-02", "monto": "1000.00", "sac": "1000.00", "tipo": "dependencia"},
    ]

    cuerpo = _haber(cliente, solicitud)
    detalle = cuerpo["detalle_promedio"]
    periodos = [m["periodo"] for m in detalle["meses"]]

    assert [detalle["desde"], detalle["hasta"]] == ["2011-09", "2023-12"]
    assert len(periodos) == 120
    assert detalle["meses_computados"] == 120
    assert periodos[0] == "2011-09" and periodos[59] == "2016-08"
    assert periodos[60] == "2019-01" and periodos[-1] == "2023-12"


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
        # Si pasó el tope del cese, el producto es `actualizada_sin_tope` (T-151).
        producto_de = mes.get("actualizada_sin_tope", mes["actualizada"])
        assert abs(producto - Decimal(producto_de)) <= Decimal("0.005")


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


def test_modo_ultimos_10_anios_calendario_devuelve_120_meses_con_vacios(cliente):
    from tablas.periodos import sumar_meses

    cuerpo = _haber(cliente, _detalle() | {"modo_promedio": "ultimos_10_anios_calendario"})
    detalle = cuerpo["detalle_promedio"]

    assert (detalle["desde"], detalle["hasta"]) == ("2016-11", "2026-10")
    assert len(detalle["meses"]) == 120
    assert detalle["meses"][0] == {"periodo": "2016-11", "computa": False}
    assert detalle["meses_computados"] == 36

    # Con remuneraciones hasta 2023-12 y cese en 2026-10, en 10 años calendario computa solo 86.
    solicitud_144 = _detalle() | {
        "remuneraciones": [
            {"periodo": sumar_meses("2012-01", i), "monto": "10000.00", "tipo": "dependencia"}
            for i in range(144)
        ],
    }
    res_efectivas = _haber(cliente, solicitud_144)
    res_10_anios = _haber(cliente, solicitud_144 | {"modo_promedio": "ultimos_10_anios_calendario"})

    assert res_efectivas["detalle_promedio"]["meses_computados"] == 120
    assert (
        res_efectivas["detalle_promedio"]["desde"],
        res_efectivas["detalle_promedio"]["hasta"],
    ) == ("2014-01", "2023-12")
    assert res_10_anios["detalle_promedio"]["meses_computados"] == 86
    assert (
        res_10_anios["detalle_promedio"]["desde"],
        res_10_anios["detalle_promedio"]["hasta"],
    ) == ("2016-11", "2026-10")
    assert len(res_10_anios["detalle_promedio"]["meses"]) == 120
    assert res_10_anios["detalle_promedio"]["meses"][-1] == {
        "periodo": "2026-10",
        "computa": False,
    }


def test_modo_ultimos_10_anios_falla_422_si_todas_las_remuneraciones_son_anteriores(cliente):
    from tests.test_api_contrato import caso_cese_2015

    solicitud = caso_cese_2015("oficial") | {
        "fecha_cese": "2026-11-30",
        "periodo_alta": "2026-12",
        "modo_promedio": "ultimos_10_anios_calendario",
    }

    respuesta = cliente.post("/v1/haber-inicial", json=solicitud)

    assert respuesta.status_code == 422
    cuerpo = respuesta.json()
    assert errores_contra("Error", cuerpo) == []
    assert cuerpo["codigo"] == "SOLICITUD_INVALIDA"
    assert cuerpo["detalles"][0]["campo"] == "fecha_cese"
    assert "últimas 120 remuneraciones efectivas" in cuerpo["mensaje"]
