"""T-191: el detalle del beneficio de ANSES contra el haber del caso (E2-04)."""

import random
from copy import deepcopy
from decimal import ROUND_HALF_UP, Decimal

import pytest

from tests.contrato import ejemplo, errores_contra, sin_criterios
from tests.textos import nombres_internos, textos_de

RUTA = "/v1/conciliacion"
D = Decimal


def pesos(valor) -> str:
    return str(D(valor).quantize(D("0.01"), ROUND_HALF_UP))


def _haber(cliente, caso) -> dict:
    respuesta = cliente.post("/v1/haber-inicial", json=caso | {"detalle_promedio": True})
    assert respuesta.status_code == 200, respuesta.json()
    return respuesta.json()


def _conciliar(cliente, caso, detalle) -> dict:
    respuesta = cliente.post(RUTA, json={"haber_inicial": caso, "detalle_beneficio": detalle})
    assert respuesta.status_code == 200, respuesta.json()
    cuerpo = respuesta.json()
    assert errores_contra("ConciliacionResultado", cuerpo) == []
    assert [n for t in textos_de(sin_criterios(cuerpo)) if (n := nombres_internos(t))] == []
    return cuerpo


def _caso(**cambios) -> dict:
    caso = deepcopy(ejemplo("haber-inicial-detalle.solicitud.json"))
    caso.pop("detalle_promedio")
    return caso | cambios


def _como_iusia(haber: dict, decimales: int = 6) -> dict:
    """Un detalle del beneficio que hizo la misma cuenta, con el coeficiente redondeado."""
    paso = D(1).scaleb(-decimales)
    return {
        "haber_inicial": haber["haber_inicial"],
        **haber["componentes"],
        "anios_pc": haber["anios_computados"]["pc"],
        "anios_pap": haber["anios_computados"]["pap"],
        "promedio_dependencia": haber["detalle_promedio"]["promedio"],
        "meses": [
            {
                "periodo": m["periodo"],
                "remuneracion": m["tomada"],
                "coeficiente": str(D(m["coeficiente"]).quantize(paso, ROUND_HALF_UP)),
                "actualizada": m["actualizada"],
            }
            for m in haber["detalle_promedio"]["meses"]
        ],
    }


def _rehacer(detalle: dict, haber: dict) -> dict:
    """El promedio, la PC, la PAP y el haber que salen de los meses y los años del documento.

    Es una cuenta aparte, sin el motor. Vale para una sola clase de servicio y sin el tope de la PC.
    """
    meses = detalle["meses"]
    promedio = sum(D(m["actualizada"]) for m in meses) / len(meses)
    pc = D(pesos(D("0.015") * detalle["anios_pc"] * promedio))
    pap = D(pesos(D("0.015") * detalle["anios_pap"] * promedio))
    suma = D(detalle["pbu"]) + pc + pap
    acotado = min(D(haber["haber_maximo"]), max(D(haber["haber_minimo"]), suma))
    return detalle | {
        "promedio_dependencia": pesos(promedio),
        "pc": pesos(pc),
        "pap": pesos(pap),
        "haber_inicial": pesos(acotado),
    }


def _causas(cuerpo) -> dict:
    return {c["causa"]: c for c in cuerpo["explicacion"]["causas"]}


def _mes(cuerpo, periodo) -> dict:
    return next(m for m in cuerpo["meses"] if m["periodo"] == periodo)


def _cierra(cuerpo) -> None:
    """Las causas y lo que queda sin explicar suman exactamente la diferencia."""
    e = cuerpo["explicacion"]
    suma = sum((D(c["importe"]) for c in e["causas"]), D(e["sin_explicar"]))
    assert suma == D(e["diferencia"]) == D(e["haber_calculado"]) - D(e["haber_informado"])


@pytest.mark.parametrize("nombre", ["conciliacion", "conciliacion-simulado"])
def test_los_ejemplos_dorados_salen_exactos(cliente, nombre):
    solicitud = ejemplo(f"{nombre}.solicitud.json")
    assert errores_contra("ConciliacionSolicitud", solicitud) == []

    cuerpo = _conciliar(cliente, solicitud["haber_inicial"], solicitud["detalle_beneficio"])

    assert cuerpo == ejemplo(f"{nombre}.resultado.json")
    _cierra(cuerpo)


def test_informa_con_que_motor_y_datos_se_hizo(cliente):
    respuesta = cliente.post(RUTA, json=ejemplo("conciliacion.solicitud.json"))

    assert respuesta.headers["X-Iusia-Motor"]
    assert respuesta.headers["X-Iusia-Datos"].startswith("sha256:")


# --- La misma cuenta ---------------------------------------------------------------------------


@pytest.mark.parametrize("decimales", [4, 6, 12])
def test_un_documento_con_la_misma_cuenta_coincide(cliente, decimales):
    haber = _haber(cliente, _caso())

    cuerpo = _conciliar(cliente, _caso(), _como_iusia(haber, decimales))

    assert cuerpo["estado"] == "coincide"
    assert cuerpo["resumen_meses"] == {
        "coinciden": 36,
        "difieren": 0,
        "solo_en_el_documento": 0,
        "solo_en_el_caso": 0,
    }
    assert "primera_diferencia" not in cuerpo
    assert D(cuerpo["explicacion"]["diferencia"]) == 0
    assert all(c["coincide"] for c in cuerpo["controles_del_documento"])
    _cierra(cuerpo)


def test_sin_la_actualizada_se_la_calcula_con_los_mismos_topes(cliente):
    haber = _haber(cliente, _caso())
    detalle = _como_iusia(haber)
    for mes in detalle["meses"]:
        del mes["actualizada"]

    cuerpo = _conciliar(cliente, _caso(), detalle)

    assert cuerpo["estado"] == "coincide"
    for mes in detalle["meses"]:
        del mes["coeficiente"]
    assert _conciliar(cliente, _caso(), detalle)["estado"] == "coincide"


def test_dos_empleos_del_mismo_mes_se_suman(cliente):
    haber = _haber(cliente, _caso())
    detalle = _como_iusia(haber)
    primero = detalle["meses"].pop(10)
    mitad = pesos(D(primero["actualizada"]) / 2)
    resto = pesos(D(primero["actualizada"]) - D(mitad))
    detalle["meses"] += [
        {"periodo": primero["periodo"], "actualizada": mitad},
        {"periodo": primero["periodo"], "actualizada": resto},
    ]

    assert _conciliar(cliente, _caso(), detalle)["estado"] == "coincide"


# --- La causa de cada mes ----------------------------------------------------------------------


def _con_mes(cliente, periodo, cambio, caso=None):
    """El documento con un mes cambiado, rehecho para que cierre."""
    caso = caso or _caso()
    haber = _haber(cliente, caso)
    detalle = _como_iusia(haber)
    mes = next(m for m in haber["detalle_promedio"]["meses"] if m["periodo"] == periodo)
    fila = next(m for m in detalle["meses"] if m["periodo"] == periodo)
    fila |= cambio(mes, D(haber["detalle_promedio"]["tope_al_cese"]))
    cuerpo = _conciliar(cliente, caso, _rehacer(detalle, haber))
    _cierra(cuerpo)
    assert cuerpo["primera_diferencia"] == periodo
    assert cuerpo["resumen_meses"]["difieren"] == 1
    assert D(cuerpo["explicacion"]["sin_explicar"]) == 0
    assert _causas(cuerpo)[_mes(cuerpo, periodo)["causa"]]["periodos"] == [periodo]
    return _mes(cuerpo, periodo)


def test_reconoce_el_sac_sin_restar(cliente):
    mes = _con_mes(
        cliente,
        "2025-06",
        lambda m, _: {
            "remuneracion": m["remuneracion"],
            "actualizada": pesos(D(m["remuneracion"]) * D(m["coeficiente"])),
        },
    )

    assert mes["causa"] == "sac"
    assert D(mes["diferencia"]) == -(
        D(pesos(D(mes["calculado"]["sac"]) * D(mes["calculado"]["coeficiente"])))
    )


def test_reconoce_el_tope_de_la_remuneracion_actualizada(cliente):
    mes = _con_mes(
        cliente,
        "2023-11",
        lambda m, _: {"actualizada": m["actualizada_sin_tope"]},
    )

    assert mes["causa"] == "tope_al_cese"


def test_reconoce_el_tope_del_mes(cliente):
    caso = _caso()
    fila = next(r for r in caso["remuneraciones"] if r["periodo"] == "2026-03")
    fila["monto"] = "9000000.00"

    def sin_el_tope_del_mes(mes, al_cese):
        assert mes["topeada"]
        return {"actualizada": pesos(min(D(mes["computable"]) * D(mes["coeficiente"]), al_cese))}

    def sin_ninguno(mes, _):
        return {"actualizada": pesos(D(mes["computable"]) * D(mes["coeficiente"]))}

    assert _con_mes(cliente, "2026-03", sin_el_tope_del_mes, caso)["causa"] == "tope_mensual"
    mes = _con_mes(cliente, "2026-03", sin_ninguno, caso)
    assert mes["causa"] == "tope_mensual"
    assert "ningún tope" in mes["detalle"]


def test_reconoce_una_remuneracion_distinta(cliente):
    mes = _con_mes(
        cliente,
        "2025-02",
        lambda m, _: {
            "remuneracion": "500000.00",
            "actualizada": pesos(D("500000.00") * D(m["coeficiente"])),
        },
    )

    assert mes["causa"] == "remuneracion"
    assert "$ 500.000,00 en el documento" in mes["detalle"]


def test_reconoce_un_coeficiente_distinto(cliente):
    mes = _con_mes(
        cliente,
        "2025-02",
        lambda m, _: {
            "coeficiente": "1.500000",
            "actualizada": pesos(D(m["tomada"]) * D("1.5")),
        },
    )

    assert mes["causa"] == "coeficiente"
    assert "1,500000 en el documento" in mes["detalle"]


def test_sin_la_remuneracion_no_inventa_la_causa(cliente):
    haber = _haber(cliente, _caso())
    detalle = _como_iusia(haber)
    detalle["meses"][5] = {"periodo": detalle["meses"][5]["periodo"], "actualizada": "1000000.00"}

    cuerpo = _conciliar(cliente, _caso(), _rehacer(detalle, haber))

    assert _mes(cuerpo, detalle["meses"][5]["periodo"])["causa"] == "sin_identificar"


def test_reconoce_un_mes_cargado_dos_veces(cliente):
    detalle = _como_iusia(_haber(cliente, _caso()))
    caso = _caso()
    caso["remuneraciones"].append(caso["remuneraciones"][15])

    cuerpo = _conciliar(cliente, caso, detalle)

    mes = _mes(cuerpo, caso["remuneraciones"][15]["periodo"])
    assert mes["causa"] == "fila_repetida"
    assert mes["detalle"].startswith("El caso tiene 2 filas iguales")
    _cierra(cuerpo)

    repetido = detalle | {"meses": [*detalle["meses"], detalle["meses"][15]]}
    mes = _mes(_conciliar(cliente, _caso(), repetido), detalle["meses"][15]["periodo"])
    assert mes["causa"] == "fila_repetida"
    assert mes["detalle"].startswith("El documento trae 2 filas iguales")


# --- Qué meses toma cada cuenta ----------------------------------------------------------------


def test_un_periodo_omitido_por_anses_explica_la_diferencia(cliente):
    """El cierre de B-16: la diferencia se atribuye al período que falta."""
    haber = _haber(cliente, _caso())
    detalle = _como_iusia(haber)
    omitidos = ["2024-03", "2024-04"]
    detalle["meses"] = [m for m in detalle["meses"] if m["periodo"] not in omitidos]

    cuerpo = _conciliar(cliente, _caso(), _rehacer(detalle, haber))

    causas = _causas(cuerpo)
    assert set(causas) <= {"falta_en_el_documento", "redondeo"}
    assert causas["falta_en_el_documento"]["periodos"] == omitidos
    assert "Marzo 2024 y abril 2024." in causas["falta_en_el_documento"]["detalle"]
    assert cuerpo["resumen_meses"]["solo_en_el_caso"] == 2
    _cierra(cuerpo)


def test_un_mes_que_falta_en_el_caso(cliente):
    detalle = _como_iusia(_haber(cliente, _caso()))
    caso = _caso()
    quitado = caso["remuneraciones"].pop(3)

    cuerpo = _conciliar(cliente, caso, detalle)

    mes = _mes(cuerpo, quitado["periodo"])
    assert (mes["estado"], mes["causa"]) == ("solo_en_el_documento", "falta_en_la_carga")
    assert "calculado" not in mes and "diferencia" not in mes
    assert "falta_en_la_carga" in _causas(cuerpo)
    _cierra(cuerpo)


def test_un_mes_cargado_que_no_entra_en_los_120(cliente):
    """ANSES omite un mes y, para llegar a 120, toma uno más viejo."""
    base = _caso()["remuneraciones"][0]
    periodos = [f"{a}-{m:02d}" for a in range(2014, 2027) for m in range(1, 13)]
    periodos = [p for p in periodos if p <= "2026-10"]
    caso = _caso(remuneraciones=[base | {"periodo": p, "monto": "100000.00"} for p in periodos])
    haber = _haber(cliente, caso)
    detalle = _como_iusia(haber)
    primero = detalle["meses"][0]["periodo"]
    anterior = periodos[periodos.index(primero) - 1]
    detalle["meses"] = [m for m in detalle["meses"] if m["periodo"] != "2020-05"]
    detalle["meses"].append({"periodo": anterior, "remuneracion": "100000.00"})

    cuerpo = _conciliar(cliente, caso, detalle | {"promedio_dependencia": None})

    assert _mes(cuerpo, anterior)["causa"] == "fuera_del_promedio"
    assert _mes(cuerpo, "2020-05")["causa"] == "falta_en_el_documento"
    assert cuerpo["resumen_meses"]["coinciden"] == 119
    assert any("puede" in a and "página" in a for a in cuerpo["advertencias"])
    _cierra(cuerpo)


def test_si_faltan_paginas_no_reparte_por_mes(cliente):
    haber = _haber(cliente, _caso())
    detalle = _como_iusia(haber) | {"promedio_dependencia": "2000000.00"}
    detalle["meses"] = detalle["meses"][:12]

    cuerpo = _conciliar(cliente, _caso(), detalle)

    assert "promedio" in _causas(cuerpo)
    assert not {c for c in _causas(cuerpo) if "falta" in c}
    control = next(c for c in cuerpo["controles_del_documento"] if c["control"] == "promedio")
    assert not control["coincide"] and control["detalle"].startswith("12 meses")
    assert any("puede faltar una página" in a for a in cuerpo["advertencias"])
    _cierra(cuerpo)


# --- El índice de otro cese --------------------------------------------------------------------


def test_dice_de_que_mes_es_el_indice_del_documento(cliente):
    haber = _haber(cliente, _caso())
    otro = _haber(cliente, _caso(fecha_cese="2026-05-30"))
    coeficientes = {m["periodo"]: m["coeficiente"] for m in otro["detalle_promedio"]["meses"]}
    detalle = _como_iusia(haber)
    for mes in detalle["meses"]:
        if mes["periodo"] in coeficientes:
            mes["coeficiente"] = coeficientes[mes["periodo"]]
            mes["actualizada"] = pesos(D(mes["remuneracion"]) * D(mes["coeficiente"]))

    cuerpo = _conciliar(cliente, _caso(), _rehacer(detalle, haber))

    detalle_causa = _causas(cuerpo)["coeficiente"]["detalle"]
    assert "Son los coeficientes de mayo 2026 y no los de noviembre 2026" in detalle_causa
    _cierra(cuerpo)


# --- Conceptos, controles y avisos -------------------------------------------------------------


def test_los_anios_y_la_pbu_distintos(cliente):
    haber = _haber(cliente, _caso())
    detalle = _como_iusia(haber) | {"anios_pc": 3, "anios_pap": 30, "pbu": "200000.00"}

    cuerpo = _conciliar(cliente, _caso(), _rehacer(detalle, haber))

    causas = _causas(cuerpo)
    promedio = D(haber["detalle_promedio"]["promedio"])
    por_anio = D("0.015") * promedio
    assert abs(D(causas["anios_pc"]["importe"]) - por_anio) <= D("0.02")
    assert abs(D(causas["anios_pap"]["importe"]) - 2 * por_anio) <= D("0.02")
    assert D(causas["pbu"]["importe"]) == D(haber["componentes"]["pbu"]) - 200000
    assert causas["anios_pc"]["detalle"].startswith("3 años en el documento y 4 años en Iusia")
    _cierra(cuerpo)


def test_lo_que_el_documento_no_trae_queda_a_la_vista(cliente):
    cuerpo = _conciliar(cliente, _caso(), {"pc": "100000.00", "haber_inicial": "1000000.00"})

    estados = {c["concepto"]: c["estado"] for c in cuerpo["conceptos"]}
    assert estados["pc"] == estados["haber_inicial"] == "difiere"
    assert {estados[c] for c in ("pbu", "pap", "anios_pc", "promedio_dependencia")} == {"sin_dato"}
    assert "promedio_autonomo" not in estados
    assert "meses" not in cuerpo
    e = cuerpo["explicacion"]
    assert e["causas"] == [] and e["sin_explicar"] == e["diferencia"]
    assert e["notas"][0].endswith(
        "Sin el promedio ni los meses del documento no se puede saber por qué."
    )


def test_un_haber_que_no_sale_de_sus_componentes(cliente):
    haber = _haber(cliente, _caso())
    detalle = _como_iusia(haber) | {"haber_inicial": "1000000.00"}

    cuerpo = _conciliar(cliente, _caso(), detalle)

    control = cuerpo["controles_del_documento"][0]
    assert control["control"] == "haber" and not control["coincide"]
    assert D(cuerpo["explicacion"]["sin_explicar"]) == D(haber["haber_inicial"]) - 1000000
    _cierra(cuerpo)


def test_avisa_un_dato_mal_leido(cliente):
    detalle = _como_iusia(_haber(cliente, _caso()))
    detalle["meses"][7]["coeficiente"] = "35.2"

    cuerpo = _conciliar(cliente, _caso(), detalle)

    control = next(c for c in cuerpo["controles_del_documento"] if c["control"] == "meses")
    assert not control["coincide"]
    assert control["periodos"] == [detalle["meses"][7]["periodo"]]


def test_avisa_si_el_alta_o_el_cese_son_otros(cliente):
    detalle = {"haber_inicial": "1.00", "periodo_alta": "2026-08", "fecha_cese": "2026-07-31"}

    avisos = " ".join(_conciliar(cliente, _caso(), detalle)["advertencias"])

    assert "el cese fue el 31/07/2026 y el caso, el 31/10/2026" in avisos
    assert "el alta es de agosto 2026 y el caso, de noviembre 2026" in avisos


def test_con_el_criterio_judicial_avisa(cliente):
    caso = _caso(criterio_actualizacion="judicial_isbic")

    avisos = _conciliar(cliente, caso, {"haber_inicial": "1.00"})["advertencias"]

    assert any("criterio judicial del ISBIC" in a for a in avisos)


def test_con_un_promedio_simulado_compara_el_promedio_entero(cliente):
    solicitud = ejemplo("conciliacion-simulado.solicitud.json")
    detalle = solicitud["detalle_beneficio"] | {
        "meses": [{"periodo": "2026-09", "remuneracion": "1.00"}]
    }

    cuerpo = _conciliar(cliente, solicitud["haber_inicial"], detalle)

    assert cuerpo["origen_promedio"] == "simulado"
    assert "meses" not in cuerpo
    assert set(_causas(cuerpo)) == {"promedio"}


def test_sin_el_haber_no_hay_explicacion(cliente):
    cuerpo = _conciliar(cliente, _caso(), {"pbu": "1.00"})

    assert "explicacion" not in cuerpo
    assert cuerpo["trazabilidad"] == []
    assert any("no informa el haber inicial" in a for a in cuerpo["advertencias"])


@pytest.mark.parametrize("nombre", ["haber-inicial-docente", "haber-inicial-caja-profesional"])
def test_donde_el_haber_no_es_la_suma_de_los_tres_compara_solo_los_conceptos(cliente, nombre):
    caso = ejemplo(f"{nombre}.solicitud.json")
    haber = _haber(cliente, caso)

    cuerpo = _conciliar(cliente, caso, {"haber_inicial": haber["haber_inicial"]})

    assert "explicacion" not in cuerpo
    assert cuerpo["estado"] == "coincide"
    assert any("no se reparte por causa" in a for a in cuerpo["advertencias"])


# --- Dependencia y autónomo --------------------------------------------------------------------

MIXTO = "haber-inicial-simultaneos"


def _mixto(cliente):
    caso = ejemplo(f"{MIXTO}.solicitud.json")
    caso.pop("detalle_promedio", None)
    haber = _haber(cliente, caso)
    detalle = _como_iusia(haber)
    rentas = {
        r["periodo"]: r["monto"] for r in caso["remuneraciones"] if r.get("tipo") == "autonomo"
    }
    excedente = {}
    for m in haber["detalle_promedio"]["meses"]:
        if "excedente_descontado" in m:
            suma = D(m["actualizada"]) + D(m["excedente_descontado"]) + D(m["renta_autonoma"])
            tope = D(haber["detalle_promedio"]["tope_al_cese"])
            excedente[m["periodo"]] = pesos(D(m["renta_autonoma"]) * tope / suma)
    detalle["meses"] += [
        {
            "periodo": p,
            "tipo": "autonomo",
            "remuneracion": renta,
            "actualizada": excedente.get(p, renta),
        }
        for p, renta in rentas.items()
    ]
    return caso, haber, detalle, rentas, excedente


def test_compara_las_dos_clases_de_servicio(cliente):
    caso, _, detalle, rentas, excedente = _mixto(cliente)
    assert excedente, "el ejemplo tiene que tener meses con excedente"

    cuerpo = _conciliar(cliente, caso, detalle)

    assert cuerpo["resumen_meses"]["difieren"] == 0
    assert sum(m["tipo"] == "autonomo" for m in cuerpo["meses"]) == len(rentas)
    assert D(cuerpo["explicacion"]["sin_explicar"]).copy_abs() <= 1
    _cierra(cuerpo)


def test_reconoce_el_excedente_sin_descontar(cliente):
    caso, _, detalle, rentas, excedente = _mixto(cliente)
    for fila in detalle["meses"]:
        if fila.get("tipo") == "autonomo":
            fila["actualizada"] = rentas[fila["periodo"]]

    cuerpo = _conciliar(cliente, caso, detalle | {"promedio_dependencia": None})

    distintos = [m for m in cuerpo["meses"] if m["estado"] != "coincide"]
    assert {m["periodo"] for m in distintos} == set(excedente)
    assert {m["causa"] for m in distintos} == {"servicios_simultaneos"}
    causa = _causas(cuerpo)["servicios_simultaneos"]
    assert causa["tipo"] == "autonomo" and causa["nombre"].endswith("(autónomo)")
    _cierra(cuerpo)


def test_una_renta_distinta(cliente):
    caso, _, detalle, _, _ = _mixto(cliente)
    fila = next(f for f in detalle["meses"] if f.get("tipo") == "autonomo")
    fila |= {"remuneracion": "1.00", "actualizada": "1.00"}

    cuerpo = _conciliar(cliente, caso, detalle)

    mes = next(m for m in cuerpo["meses"] if m["estado"] == "difiere")
    assert (mes["periodo"], mes["tipo"]) == (fila["periodo"], "autonomo")
    assert mes["causa"] == "remuneracion"
    assert mes["detalle"].startswith("La renta es $ 1,00 en el documento")


# --- Al azar -----------------------------------------------------------------------------------


@pytest.mark.parametrize("semilla", range(12))
def test_documentos_al_azar_cierran_al_centavo(cliente, semilla):
    """Documentos con varios cambios a la vez, rehechos con una cuenta aparte."""
    azar = random.Random(semilla)
    haber = _haber(cliente, _caso())
    detalle = _como_iusia(haber)
    originales = {m["periodo"]: m for m in haber["detalle_promedio"]["meses"]}
    omitidos = set(azar.sample(list(originales), azar.randint(0, 4)))
    detalle["meses"] = [m for m in detalle["meses"] if m["periodo"] not in omitidos]
    cambiados = {}
    for fila in azar.sample(detalle["meses"], azar.randint(0, 6)):
        original = originales[fila["periodo"]]
        coeficiente = D(original["coeficiente"])
        if "sac" in original and azar.random() < 0.7:
            fila |= {
                "remuneracion": original["remuneracion"],
                "actualizada": pesos(D(original["remuneracion"]) * coeficiente),
            }
            cambiados[fila["periodo"]] = "sac"
        elif azar.random() < 0.5:
            fila["remuneracion"] = pesos(D(original["tomada"]) / 2)
            fila["actualizada"] = pesos(D(fila["remuneracion"]) * coeficiente)
            cambiados[fila["periodo"]] = "remuneracion"
        else:
            fila["coeficiente"] = pesos(coeficiente / 3)
            fila["actualizada"] = pesos(D(original["tomada"]) * D(fila["coeficiente"]))
            cambiados[fila["periodo"]] = "coeficiente"
    detalle["anios_pc"] = azar.randint(0, 4)
    detalle["anios_pap"] = azar.randint(20, 34)
    detalle = _rehacer(detalle, haber)

    cuerpo = _conciliar(cliente, _caso(), detalle)

    _cierra(cuerpo)
    assert abs(D(cuerpo["explicacion"]["sin_explicar"])) <= D("0.02")
    distintos = {m["periodo"]: m["causa"] for m in cuerpo["meses"] if m["estado"] != "coincide"}
    assert distintos == cambiados | dict.fromkeys(omitidos, "falta_en_el_documento")
