"""Los valores oficiales de cada paso (B-12, T-229): con ellos y los datos del caso, la cuenta tiene
que dar lo mismo que informa el paso. Las cuentas de este archivo no usan el motor ni las tablas."""

import json
from datetime import date
from decimal import ROUND_HALF_UP, Decimal

import pytest

from documentos import contenido
from documentos.planilla import libro
from motor.insumos import Insumo, Uso, insumo, reunir
from motor.movilidad import haberes_maximos
from tablas.montos_historicos import montos_del_mes
from tablas.periodos import sumar_meses
from tests.contrato import RAIZ_CONTRATOS, ejemplo, errores_contra

EJEMPLOS = sorted(p.name for p in (RAIZ_CONTRATOS / "ejemplos").glob("*.resultado.json"))
CENTAVO = Decimal("0.01")


def _centavos(valor: Decimal) -> Decimal:
    return valor.quantize(CENTAVO, ROUND_HALF_UP)


def _paso(respuesta: dict, comienzo: str) -> dict:
    return next(p for p in respuesta["trazabilidad"] if p["paso"].startswith(comienzo))


def _valores(paso: dict, dato: str) -> dict[str, Decimal]:
    """Los valores de un dato por mes o día. Los de varios meses seguidos, en cada uno."""
    [usado] = [i for i in paso["insumos"] if i["dato"] == dato]
    todos = {}
    for v in usado["valores"]:
        clave, hasta = v["desde"], v.get("hasta", v["desde"])
        todos[clave] = Decimal(v["valor"])
        while len(clave) == 7 and clave < hasta:
            clave = sumar_meses(clave, 1)
            todos[clave] = Decimal(v["valor"])
    return todos


RUTAS = {
    "haber-inicial": "haber-inicial",
    "retiro-invalidez": "retiro-invalidez",
    "liquidacion": "liquidacion",
    "movilidad": "movilidad",
    "intereses": "intereses",
    "actualizacion": "actualizacion",
    "fechas-de-cese": "haber-inicial/fechas-de-cese",
    "comparativo": "comparativo",
}


@pytest.fixture
def calculado(cliente):
    """La respuesta de la API a la solicitud de un ejemplo, no el ejemplo guardado."""

    def calcular(nombre: str) -> dict:
        ruta = next(r for clave, r in RUTAS.items() if nombre.startswith(clave))
        return cliente.post(f"/v1/{ruta}", json=ejemplo(f"{nombre}.solicitud.json")).json()

    return calcular


def _con_insumos(dato: object):
    """Todos los pasos y los meses con valores oficiales, en cualquier lugar de la respuesta."""
    if isinstance(dato, dict):
        if "insumos" in dato:
            yield dato
        for valor in dato.values():
            yield from _con_insumos(valor)
    elif isinstance(dato, list):
        for valor in dato:
            yield from _con_insumos(valor)


# --- Cada valor dice de dónde sale ----------------------------------------------------------------


@pytest.mark.parametrize("nombre", EJEMPLOS)
def test_cada_valor_de_los_ejemplos_tiene_norma_o_fuente(nombre):
    for paso in _con_insumos(ejemplo(nombre)):
        for usado in paso["insumos"]:
            assert errores_contra("InsumoOficial", usado) == []
            claves = [v["desde"] for v in usado["valores"]]
            assert claves == sorted(set(claves)), usado["concepto"]
            for valor in usado["valores"]:
                assert usado.get("norma") or usado.get("fuente") or valor.get("norma")
                assert "norma" not in valor or "norma" not in usado
                assert valor.get("hasta", "9") > valor["desde"]


# --- La cuenta, solo con lo que informa el paso ---------------------------------------------------


def test_la_pbu_y_los_topes_del_haber(calculado):
    resultado = calculado("haber-inicial-topes")

    basica = _paso(resultado, "Prestación Básica")
    [pbu] = _valores(basica, "pbu").values()
    assert pbu == Decimal(resultado["componentes"]["pbu"])
    assert basica["insumos"][0]["norma"] == "Res. ANSES 304/2026 art. 4"

    paso = _paso(resultado, "Haber inicial")
    [minimo] = _valores(paso, "haber_minimo").values()
    [maximo] = _valores(paso, "haber_maximo").values()
    sin_topes = Decimal(resultado["haber_sin_topes"])
    assert min(maximo, max(minimo, sin_topes)) == Decimal(paso["valor"])
    assert Decimal(paso["valor"]) == maximo < sin_topes


def test_el_tope_de_la_pc_sale_del_haber_minimo(calculado):
    resultado = calculado("haber-inicial-topes")
    paso = _paso(resultado, "Prestación Compensatoria")

    [minimo] = _valores(paso, "haber_minimo").values()

    anios = resultado["anios_computados"]["pc"]
    assert Decimal(paso["valor"]) == _centavos(minimo * Decimal("0.208") * anios)


def test_el_promedio_de_las_remuneraciones(calculado):
    resultado = calculado("haber-inicial-detalle")
    solicitud = ejemplo("haber-inicial-detalle.solicitud.json")
    paso = _paso(resultado, "Promedio de remuneraciones")
    indice, bases = _valores(paso, "indice_remuneraciones"), _valores(paso, "base_imponible_maxima")
    cese = max(indice)

    # Un solo empleo por mes. Las bases que faltan son de meses que no limitaron.
    actualizadas = []
    for r in solicitud["remuneraciones"]:
        periodo = r["periodo"]
        if periodo not in indice:
            continue
        tomada = min(
            Decimal(r["monto"]) - Decimal(r.get("sac", 0)), bases.get(periodo, Decimal("inf"))
        )
        actualizadas.append(min(tomada * indice[cese] / indice[periodo], bases[cese]))

    assert len(actualizadas) == resultado["detalle_promedio"]["meses_computados"]
    assert _centavos(sum(actualizadas) / len(actualizadas)) == Decimal(paso["valor"])


def test_las_bases_son_solo_las_que_limitaron(calculado):
    resultado = calculado("haber-inicial-detalle")
    paso = _paso(resultado, "Promedio de remuneraciones")

    detalle = resultado["detalle_promedio"]
    limitados = {m["periodo"] for m in detalle["meses"] if m.get("topeada")}
    del_cese = max(_valores(paso, "indice_remuneraciones"))
    assert set(_valores(paso, "base_imponible_maxima")) == limitados | {del_cese}


def test_el_promedio_judicial_encadena_el_isbic_con_el_indice_oficial(cliente):
    meses = [sumar_meses("2005-09", n) for n in range(120)]
    solicitud = {
        "periodo_alta": "2015-09",
        "fecha_cese": "2015-08-31",
        "prestacion": "jubilacion_ordinaria",
        "criterio_actualizacion": "judicial_isbic",
        "afiliado": {"sexo": "varon", "fecha_nacimiento": "1950-01-10"},
        "servicios": [
            {"desde": "1980-01-01", "hasta": "2015-08-31", "tipo": "dependencia"}
            | {"con_aportes": True}
        ],
        "remuneraciones": [
            {"periodo": p, "monto": "2000.00", "tipo": "dependencia"} for p in meses
        ],
    }

    respuesta = cliente.post("/v1/haber-inicial", json=solicitud)

    assert respuesta.status_code == 200, respuesta.text
    paso = _paso(respuesta.json(), "Promedio de remuneraciones")
    isbic, oficial = _valores(paso, "isbic"), _valores(paso, "indice_remuneraciones")
    # Hasta 02/2009, ISBIC; desde ahí, el índice del mes que sigue al cese.
    empalme = oficial["2015-09"] / oficial["2009-02"]
    total = sum(
        2000 * (isbic["2009-02"] / isbic[p] * empalme)
        if p <= "2009-02"
        else 2000 * oficial["2015-09"] / oficial[p]
        for p in meses
    )
    assert _centavos(total / 120) == Decimal(paso["valor"])


def test_sin_criterio_judicial_no_se_informa_el_isbic(calculado):
    paso = _paso(calculado("haber-inicial-detalle"), "Promedio de remuneraciones")
    assert "isbic" not in {i["dato"] for i in paso["insumos"]}


def test_el_ingreso_base_del_retiro(calculado):
    resultado = calculado("retiro-invalidez")
    solicitud = ejemplo("retiro-invalidez.solicitud.json")
    paso = _paso(resultado, "Ingreso base")
    indice, bases = _valores(paso, "indice_remuneraciones"), _valores(paso, "base_imponible_maxima")
    cese = max(indice)
    limite = bases.get(cese, Decimal("inf"))

    actualizadas = [
        min(min(Decimal(r["monto"]), bases.get(r["periodo"], limite)) * indice[cese], limite * i)
        / i
        for r in solicitud["remuneraciones"]
        if (i := indice.get(r["periodo"])) is not None
    ]

    assert len(actualizadas) == resultado["meses_computados"]
    assert _centavos(sum(actualizadas) / len(actualizadas)) == Decimal(paso["valor"])


def test_la_movilidad_de_la_liquidacion_lleva_el_haber_a_su_valor(calculado):
    solicitud = ejemplo("liquidacion-pagos.solicitud.json")
    paso = _paso(calculado("liquidacion-pagos"), "Haber reajustado")

    haber = Decimal(solicitud["haber_inicial_judicial"])
    for _, porcentaje in sorted(_valores(paso, "movilidad").items()):
        haber = _centavos(haber * (1 + porcentaje / 100))

    assert haber == Decimal(paso["valor"])


def test_la_formula_recalculada_sale_del_ipc_y_del_ripte(cliente):
    solicitud = {
        "haber": "100000.00",
        "periodo_base": "2020-12",
        "periodo_hasta": "2021-12",
        "tramos_sentencia": [{"desde": "2021-01", "hasta": "2021-12", "formula": "ley_27426"}],
    }

    meses = cliente.post("/v1/movilidad", json=solicitud).json()["meses"]

    recalculados = [m for m in meses if "insumos" in m]
    assert [m["periodo"] for m in recalculados] == ["2021-03", "2021-06", "2021-09", "2021-12"]
    for mes in recalculados:
        assert errores_contra("MesMovilidad", mes) == []
        variacion = {}
        for dato in ("ipc", "ripte"):
            (desde, inicial), (hasta, final) = sorted(_valores(mes, dato).items())
            assert (desde, hasta) == (
                sumar_meses(mes["periodo"], -9),
                sumar_meses(mes["periodo"], -6),
            )
            variacion[dato] = final / inicial - 1
        ajuste = Decimal("0.7") * variacion["ipc"] + Decimal("0.3") * variacion["ripte"]
        assert _centavos(ajuste * 100) == Decimal(mes["movilidad"])


def test_la_movilidad_oficial_no_repite_su_porcentaje_como_insumo(calculado):
    assert not any("insumos" in m for m in calculado("movilidad")["meses"])


def test_badaro_multiplica_por_el_indice_de_salarios(calculado):
    resultado = calculado("movilidad-badaro")
    meses = resultado["meses"]
    enero = next(m for m in meses if m["periodo"] == "2006-01")
    antes = Decimal(resultado["haber_base"])

    (_, inicial), (_, final) = sorted(_valores(enero, "indice_salarios").items())

    assert _centavos(antes * final / inicial) == Decimal(enero["haber"])


def test_los_intereses_salen_del_indice_de_la_tasa_pasiva(calculado):
    solicitud = ejemplo("intereses.solicitud.json")
    paso = _paso(calculado("intereses"), "Intereses")
    indice = _valores(paso, "tasa_pasiva_bcra")

    total = Decimal(0)
    for i in solicitud["importes"]:
        coeficiente = (indice[solicitud["fecha_liquidacion"]] / indice[i["fecha"]]).quantize(
            Decimal("0.000001"), ROUND_HALF_UP
        )
        total += _centavos(Decimal(i["monto"]) * (coeficiente - 1))

    assert total == Decimal(paso["valor"])


def test_las_tasas_de_arca_cubren_sin_huecos_hasta_la_liquidacion(calculado):
    solicitud = ejemplo("intereses-arca.solicitud.json")
    paso = _paso(calculado("intereses-arca"), "Intereses")
    [tasas] = paso["insumos"]

    valores = tasas["valores"]
    primera = min(i["fecha"] for i in solicitud["importes"])
    assert valores[0]["desde"] <= date.fromisoformat(primera).isoformat() or (
        (date.fromisoformat(valores[0]["desde"]) - date.fromisoformat(primera)).days == 1
    )
    assert valores[-1]["hasta"] == solicitud["fecha_liquidacion"]
    for a, b in zip(valores, valores[1:], strict=False):
        siguiente = date.fromisoformat(b["desde"]) - date.fromisoformat(a["hasta"])
        assert siguiente.days == 1


def test_los_intereses_de_la_liquidacion(calculado):
    resultado = calculado("liquidacion-badaro")
    solicitud = ejemplo("liquidacion-badaro.solicitud.json")
    indice = _valores(_paso(resultado, "Intereses"), "tasa_pasiva_bcra")
    final = indice[solicitud["fecha_liquidacion"]]

    por_mes = {f[:7]: v for f, v in indice.items() if f != solicitud["fecha_liquidacion"]}
    vigentes = [m for m in resultado["meses"] if not m["prescripto"]]
    assert set(por_mes) == {m["periodo"] for m in vigentes}
    for mes in vigentes:
        coeficiente = (final / por_mes[mes["periodo"]]).quantize(Decimal("0.000001"), ROUND_HALF_UP)
        assert coeficiente == Decimal(mes["coeficiente_interes"])


def test_los_pagos_a_cuenta_informan_el_indice_de_cada_pago(calculado):
    solicitud = ejemplo("liquidacion-pagos.solicitud.json")
    resultado = calculado("liquidacion-pagos")

    paso = next(p for p in resultado["trazabilidad"] if "pagos a cuenta" in p["paso"].lower())

    pagos = {p["fecha"] for p in solicitud["pagos_a_cuenta"]}
    assert set(_valores(paso, "tasa_pasiva_bcra")) == pagos | {solicitud["fecha_liquidacion"]}


def test_el_aporte_al_inssjp_informa_el_minimo_de_cada_mes_con_aporte(cliente):
    solicitud = ejemplo("liquidacion-pagos.solicitud.json")
    # En el último mes ANSES pagó de más: sin diferencia, no hay aporte.
    solicitud["cobrado"][-1]["monto"] = "9000000.00"
    resultado = cliente.post("/v1/liquidacion", json=solicitud).json()
    paso = _paso(resultado, "Aporte")

    con_aporte = [m["periodo"] for m in resultado["meses"] if Decimal(m.get("aporte_inssjp", 0))]
    minimos = _valores(paso, "haber_minimo")

    assert len(con_aporte) == len(resultado["meses"]) - 1
    assert set(minimos) == set(con_aporte)


def test_el_actualizador_informa_cada_mes_que_dividio(calculado):
    for nombre in ("actualizacion", "actualizacion-remuneraciones"):
        solicitud = ejemplo(f"{nombre}.solicitud.json")
        paso = _paso(calculado(nombre), "Importes actualizados")
        [usado] = paso["insumos"]
        serie = _valores(paso, usado["dato"])
        total = sum(
            _centavos(
                Decimal(i["monto"])
                * (serie[solicitud["periodo_destino"]] / serie[i["periodo"]]).quantize(
                    Decimal("0.000001"), ROUND_HALF_UP
                )
            )
            for i in solicitud["importes"]
        )
        assert total == Decimal(paso["valor"]), nombre


def test_la_deuda_de_la_moratoria_sale_de_la_base_minima(cliente):
    solicitud = {
        "fecha_solicitud": "2024-11-15",
        "afiliado": {"sexo": "mujer", "fecha_nacimiento": "1962-03-10"},
        "servicios": [
            {"desde": "1995-01-01", "hasta": "2014-12-31", "tipo": "dependencia"}
            | {"con_aportes": True}
        ],
    }

    respuesta = cliente.post("/v1/moratoria", json=solicitud)

    assert respuesta.status_code == 200, respuesta.text
    pasos = [p for p in respuesta.json()["trazabilidad"] if "insumos" in p]
    assert pasos, "la Unidad de Pago estaba abierta en 11/2024"
    opciones = {o["regimen"]: o for o in respuesta.json()["opciones"]}
    [base] = _valores(pasos[0], "base_imponible_minima").values()
    unidad = opciones["ley_27705_unidad_pago"]
    assert _centavos(base * Decimal("0.29")) == Decimal(unidad["valor_unidad"])


def test_el_haber_de_cada_fecha_de_cese_llega_al_mes_comun(calculado):
    resultado = calculado("fechas-de-cese")
    comparados = 0
    for fecha in resultado["fechas"]:
        haber = Decimal(fecha["haber_inicial"])
        for paso in fecha["trazabilidad"]:
            movidos = [i for i in paso.get("insumos", []) if i["dato"] == "movilidad"]
            if movidos:
                for _, porcentaje in sorted(_valores(paso, "movilidad").items()):
                    haber = _centavos(haber * (1 + porcentaje / 100))
                comparados += 1
        assert haber == Decimal(fecha["haber_comparable"])
    assert comparados


def test_la_zona_austral_informa_su_coeficiente(calculado):
    paso = _paso(calculado("liquidacion-zona-austral"), "Bonificación por zona")
    assert set(_valores(paso, "zona_austral").values()) == {Decimal("1.40")}


# --- Las tablas que se citan ----------------------------------------------------------------------


def test_el_maximo_encadenado_es_el_que_fija_la_norma_que_se_cita(app):
    """La liquidación encadena el haber máximo con la movilidad y cita la norma de cada mes: tienen
    que decir lo mismo."""
    estado = app.state
    ultimo = estado.montos.ultimo_periodo
    maximos = haberes_maximos("1995-04", ultimo, estado.montos, estado.movilidad_historica)

    distintos = {
        p: (m, oficial)
        for p, m in maximos.items()
        if (
            oficial := montos_del_mes(
                p, estado.montos, estado.montos_historicos, estado.montos_anteriores
            ).haber_maximo
        )
        != m
    }

    assert distintos == {}


# --- Cómo se juntan los valores -------------------------------------------------------------------


def _contrato(*usos: Uso, **comunes) -> dict:
    [uno] = insumo("ipc", usos, **comunes)
    return uno.a_contrato()


def test_los_meses_seguidos_con_el_mismo_valor_van_en_un_renglon():
    datos = _contrato(
        Uso("2026-03", Decimal("2")),
        Uso("2026-01", Decimal("1")),
        Uso("2026-02", Decimal("1")),
        Uso("2026-05", Decimal("2")),
        fuente="INDEC",
    )

    # Abril no se usó: no se dice que valía lo mismo.
    assert datos["valores"] == [
        {"desde": "2026-01", "hasta": "2026-02", "valor": "1"},
        {"desde": "2026-03", "valor": "2"},
        {"desde": "2026-05", "valor": "2"},
    ]


def test_la_norma_comun_va_una_vez_y_las_distintas_en_cada_valor():
    comun = _contrato(
        Uso("2026-01", Decimal("1"), "Res. 1"), Uso("2026-03", Decimal("2"), "Res. 1")
    )
    assert comun["norma"] == "Res. 1"
    assert all("norma" not in v for v in comun["valores"])

    propias = _contrato(
        Uso("2026-01", Decimal("1"), "Res. 1"), Uso("2026-03", Decimal("2"), "Res. 2")
    )
    assert "norma" not in propias
    assert [v["norma"] for v in propias["valores"]] == ["Res. 1", "Res. 2"]


def test_sin_valores_no_hay_insumo_y_los_de_varios_meses_se_reunen():
    assert insumo("ipc", []) == ()

    [uno] = reunir(
        [
            Insumo("ipc", (Uso("2026-01", Decimal("1")),), fuente="INDEC"),
            Insumo("ipc", (Uso("2026-02", Decimal("3")),), fuente="INDEC"),
        ]
    )

    assert [u.desde for u in uno.usos] == ["2026-01", "2026-02"]


# --- Lo que se guarda y lo que se entrega ---------------------------------------------------------


@pytest.mark.parametrize("nombre", ["comparativo", "comparativo-docente", "comparativo-tope"])
def test_el_comparativo_no_los_repite_en_cada_escenario(nombre, calculado):
    resultado = calculado(nombre)
    assert resultado["escenarios"]
    assert list(_con_insumos(resultado)) == []


def test_el_documento_sellado_lista_cada_valor_con_su_norma():
    resultado = ejemplo("haber-inicial-detalle.resultado.json")
    paso = _paso(resultado, "Haber inicial")

    assert [contenido.texto_del_insumo(i) for i in paso["insumos"]] == [
        "Haber mínimo (Res. ANSES 304/2026 arts. 1 y 2). 11/2026: $ 444.158,46",
        "Haber máximo (Res. ANSES 304/2026 arts. 1 y 2). 11/2026: $ 2.988.765,82",
    ]
    promedio = contenido.texto_del_insumo(
        _paso(resultado, "Promedio de remuneraciones")["insumos"][0]
    )
    assert "12/2023 a 02/2024: 46462,0265625426" in promedio


def test_la_planilla_sellada_tiene_un_renglon_por_valor():
    with open(RAIZ_CONTRATOS / "ejemplos" / "constancia.json", encoding="utf-8") as archivo:
        constancia = json.load(archivo)["value"]
    resultado = ejemplo("liquidacion-galleta.resultado.json")

    hojas = {
        h.nombre: h for h in libro(constancia | {"calculo": "liquidacion", "resultado": resultado})
    }

    filas = hojas["Valores oficiales"].filas[1:]
    esperados = sum(
        len(i["valores"]) for p in resultado["trazabilidad"] for i in p.get("insumos", [])
    )
    assert len(filas) == esperados
    assert all(f[5].valor or f[6].valor for f in filas), "cada valor lleva norma o fuente"
