"""Movilidad propia de los regímenes especiales (T-124 y T-125) en la movilidad, la liquidación y el
comparativo: el haber sigue la remuneración del cargo en actividad, no la movilidad general."""

from copy import deepcopy
from decimal import Decimal

import pytest
from motor.movilidad_especial import MovilidadRegimenEspecial, RegimenMovil

from tests.contrato import ejemplo, errores_contra

TOPE = "Mayor quita del tope del haber máximo"
DEL_REGIMEN = "Movilidad del régimen especial"


def _calcular(cliente, calculo: str, cuerpo: dict, estado: int = 200) -> dict:
    respuesta = cliente.post(f"/v1/{calculo}", json=cuerpo)
    assert respuesta.status_code == estado, respuesta.text
    datos = respuesta.json()
    if estado == 200:
        assert errores_contra(f"{calculo.capitalize()}Resultado", datos) == []
    return datos


def _solicitud(nombre: str, **regimen) -> dict:
    """La solicitud dorada, con cambios en `regimen_especial` (None quita el campo)."""
    solicitud = deepcopy(ejemplo(f"{nombre}.solicitud.json"))
    solicitud["regimen_especial"] |= regimen
    solicitud["regimen_especial"] = {
        k: v for k, v in solicitud["regimen_especial"].items() if v is not None
    }
    return solicitud


def _serie(*valores: tuple[str, str]) -> list[dict]:
    return [{"periodo": p, "monto": m} for p, m in valores]


def _ids(resultado: dict) -> set[str]:
    return {c["id"] for c in resultado["criterios"]}


def _pasos(resultado: dict) -> dict:
    return {p["paso"]: p for p in resultado["trazabilidad"]}


# --- Ejemplos dorados ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("calculo", "nombre"),
    [
        ("movilidad", "movilidad-docente"),
        ("movilidad", "movilidad-magistrado"),
        ("liquidacion", "liquidacion-docente"),
        ("comparativo", "comparativo-docente"),
    ],
)
def test_reproduce_los_ejemplos_dorados(cliente, calculo, nombre):
    solicitud = ejemplo(f"{nombre}.solicitud.json")
    assert errores_contra(f"{calculo.capitalize()}Solicitud", solicitud) == []
    assert _calcular(cliente, calculo, solicitud) == ejemplo(f"{nombre}.resultado.json")


@pytest.mark.parametrize(
    ("nombre", "esquema"),
    [
        ("movilidad-docente", "MovilidadResultado"),
        ("movilidad-magistrado", "MovilidadResultado"),
        ("liquidacion-docente", "LiquidacionResultado"),
    ],
)
def test_en_los_dorados_el_haber_es_general_mas_suplemento_menos_deduccion(nombre, esquema):
    resultado = ejemplo(f"{nombre}.resultado.json")
    assert errores_contra(esquema, resultado) == []
    for mes in (m for m in resultado["meses"] if "regimen_especial" in m):
        e = {k: Decimal(v) for k, v in mes["regimen_especial"].items()}
        assert e["suplemento"] == max(Decimal(0), e["haber_regimen"] - e["haber_general"])
        haber = e["haber_general"] + e["suplemento"] - e.get("deduccion", Decimal(0))
        assert Decimal(mes.get("haber") or mes["haber_reajustado"]) == haber


# --- El haber de cada mes -----------------------------------------------------------------------


def test_el_ejemplo_del_documento_de_diseno():
    """docs/regimenes-especiales.md 6.1: el cargo sube 10 % y el haber general, 4 %."""
    datos = MovilidadRegimenEspecial(
        "docente",
        Decimal("900000.00"),
        (("2026-03", Decimal("1500000.00")), ("2026-05", Decimal("1650000.00"))),
    )
    regimen = RegimenMovil(datos, "2026-03", {"2026-05": Decimal("2645689.38")})
    mes = regimen.mes("2026-05", Decimal("936000.00"))

    assert mes.haber_regimen == Decimal("1353000.00")
    assert mes.suplemento == Decimal("417000.00")
    assert mes.deduccion == Decimal("0.00")
    assert mes.haber == Decimal("1353000.00")


def test_con_el_cargo_constante_el_haber_docente_no_se_mueve(cliente):
    """La movilidad general sube el haber general y achica el suplemento en la misma medida."""
    solicitud = _solicitud(
        "movilidad-docente", remuneraciones_cargo=_serie(("2025-12", "2500000.00"))
    )
    resultado = _calcular(cliente, "movilidad", solicitud | {"haber": "2050000.00"})

    assert {m["haber"] for m in resultado["meses"]} == {"2050000.00"}
    assert resultado["variacion_acumulada"] == "0.00"
    suplementos = [Decimal(m["regimen_especial"]["suplemento"]) for m in resultado["meses"]]
    assert suplementos == sorted(suplementos, reverse=True)


def test_el_haber_general_de_cada_mes_lleva_la_movilidad_general(cliente):
    resultado = ejemplo("movilidad-docente.resultado.json")
    general = _calcular(
        cliente,
        "movilidad",
        {"haber": "1300000.00", "periodo_base": "2026-02", "periodo_hasta": "2026-08"},
    )
    for mes, sola in zip(resultado["meses"], general["meses"], strict=True):
        assert mes["regimen_especial"]["haber_general"] == sola["haber"]
        assert all(mes[c] == sola[c] for c in ("formula", "movilidad", "norma", "fuente"))


def test_si_el_haber_general_alcanza_al_del_regimen_no_hay_suplemento_ni_deduccion(cliente):
    """El haber general otorgado ya tiene su tope: la deducción es solo del suplemento."""
    solicitud = _solicitud(
        "movilidad-docente",
        haber_general_inicial="2417441.63",
        remuneraciones_cargo=_serie(("2026-02", "2900000.00")),
    )
    resultado = _calcular(cliente, "movilidad", solicitud | {"haber": "2417441.63"})

    for mes in resultado["meses"]:
        detalle = mes["regimen_especial"]
        assert (detalle["suplemento"], detalle["deduccion"]) == ("0.00", "0.00")
        assert mes["haber"] == detalle["haber_general"] == detalle["haber_maximo"]


def test_el_titulo_que_excluye_la_deduccion(cliente):
    sin = _calcular(cliente, "movilidad", _solicitud("movilidad-docente", deduccion=False))

    for mes in sin["meses"]:
        assert mes["regimen_especial"]["deduccion"] == "0.00"
        assert mes["haber"] == mes["regimen_especial"]["haber_regimen"]
    assert sin["haber_final"] == "2841300.00"


def test_antes_de_marzo_2009_la_deduccion_usa_la_escala_de_la_ley_25239(cliente):
    """82 % de $ 6.000 = $ 4.920: 10 % del excedente de $ 3.100 (Ley 25.239 art. 25)."""
    solicitud = {
        "haber": "4738.00",
        "periodo_base": "2008-04",
        "periodo_hasta": "2008-05",
        "regimen_especial": {
            "regimen": "docente",
            "haber_general_inicial": "1500.00",
            "remuneraciones_cargo": _serie(("2008-04", "6000.00")),
        },
    }
    mes = _calcular(cliente, "movilidad", solicitud)["meses"][0]

    assert mes["regimen_especial"]["haber_regimen"] == "4920.00"
    assert Decimal(mes["haber"]) == Decimal("4920.00") - Decimal(
        mes["regimen_especial"]["deduccion"]
    )
    assert Decimal(mes["regimen_especial"]["deduccion"]) > 0


def test_el_magistrado_sigue_la_variacion_del_cargo_y_conserva_el_limite(cliente):
    """Con el haber en el límite del cargo (82 % de la remuneración), sigue en él cada mes."""
    solicitud = _solicitud("movilidad-magistrado", haber_regimen_inicial="3936000.00")
    resultado = _calcular(cliente, "movilidad", solicitud | {"haber": "3936000.00"})

    for mes in resultado["meses"]:
        detalle = mes["regimen_especial"]
        assert mes["haber"] == detalle["haber_regimen"]
        assert Decimal(mes["haber"]) == Decimal(detalle["remuneracion_cargo"]) * Decimal("0.82")
        assert "deduccion" not in detalle and "haber_maximo" not in detalle


def test_investigador_al_85_por_ciento_y_servicio_exterior_como_magistrado(cliente):
    investigador = _solicitud(
        "movilidad-docente",
        regimen="investigador",
        remuneraciones_cargo=_serie(("2026-02", "2000000.00")),
    )
    resultado = _calcular(cliente, "movilidad", investigador | {"haber": "1700000.00"})
    assert resultado["haber_final"] == "1700000.00"
    assert "MOVILIDAD_DOCENTE_POR_EL_CARGO" not in _ids(resultado)

    exterior = _calcular(
        cliente, "movilidad", _solicitud("movilidad-magistrado", regimen="servicio_exterior")
    )
    dorado = ejemplo("movilidad-magistrado.resultado.json")
    assert [m["haber"] for m in exterior["meses"]] == [m["haber"] for m in dorado["meses"]]


def test_el_minimo_garantizado_se_compara_con_el_haber_del_regimen(cliente):
    """El haber general está debajo del mínimo y el del régimen, arriba: rige el del régimen."""
    solicitud = _solicitud(
        "movilidad-docente",
        haber_general_inicial="100000.00",
        remuneraciones_cargo=_serie(("2026-02", "2000000.00")),
    )
    resultado = _calcular(
        cliente, "movilidad", solicitud | {"haber": "1640000.00", "minimo_garantizado": True}
    )

    assert resultado["meses_con_minimo"] == 0
    for mes in resultado["meses"]:
        assert Decimal(mes["regimen_especial"]["haber_general"]) < Decimal(mes["haber_minimo"])
        assert mes["haber_garantizado"] == mes["haber"] == "1640000.00"


def test_los_criterios_de_la_movilidad_del_regimen(cliente):
    comunes = {
        "MOVILIDAD_ESPECIAL_SERIE_DEL_USUARIO",
        "SUPLEMENTO_MENSUAL_CONTRA_HABER_GENERAL_MOVIL",
        "APORTES_DIFERENCIALES_NO_VERIFICADOS",
    }
    docente = _calcular(cliente, "movilidad", _solicitud("movilidad-docente"))
    magistrado = _calcular(cliente, "movilidad", _solicitud("movilidad-magistrado"))

    assert _ids(docente) == comunes | {"MOVILIDAD_DOCENTE_POR_EL_CARGO"}
    assert _ids(magistrado) == comunes


# --- Solicitudes inválidas ----------------------------------------------------------------------


@pytest.mark.parametrize(
    ("nombre", "regimen", "mensaje"),
    [
        (
            "movilidad-magistrado",
            {"haber_regimen_inicial": None},
            "exige el haber del régimen en el mes base",
        ),
        ("movilidad-magistrado", {"haber_regimen_inicial": "0.00"}, "mayor que cero"),
        ("movilidad-magistrado", {"deduccion": False}, "no tiene la deducción"),
        ("movilidad-docente", {"haber_regimen_inicial": "1.00"}, "no va con el régimen docente"),
        ("movilidad-docente", {"haber_general_inicial": "0.00"}, "El haber general del mes base"),
        (
            "movilidad-docente",
            {"remuneraciones_cargo": _serie(("2026-03", "3000000.00"))},
            "falta la vigente en el mes base (2026-02)",
        ),
        (
            "movilidad-docente",
            {"remuneraciones_cargo": _serie(("2026-02", "1.00"), ("2026-02", "2.00"))},
            "sin meses repetidos",
        ),
        (
            "movilidad-docente",
            {"remuneraciones_cargo": _serie(("2026-02", "3000000.00"), ("2026-09", "1.00"))},
            "posterior al último mes del cálculo (2026-08)",
        ),
        (
            "movilidad-docente",
            {"remuneraciones_cargo": _serie(("2026-02", "0.00"))},
            "mayor que cero",
        ),
    ],
)
def test_datos_del_regimen_invalidos(cliente, nombre, regimen, mensaje):
    error = _calcular(cliente, "movilidad", _solicitud(nombre, **regimen), 422)
    assert mensaje in error["mensaje"]


@pytest.mark.parametrize(
    ("regimen", "base", "desde"),
    [
        ("docente", "2005-04", "2005-05"),
        ("investigador", "2005-05", "2005-06"),
        ("docente_universitario", "2009-09", "2009-10"),
        ("magistrado", "2020-03", "2020-04"),
        ("servicio_exterior", "2020-03", "2020-04"),
    ],
)
def test_cada_regimen_se_mueve_desde_la_norma_que_se_modela(cliente, regimen, base, desde):
    solicitud = {
        "haber": "1000.00",
        "periodo_base": base,
        "periodo_hasta": "2026-01",
        "regimen_especial": {
            "regimen": regimen,
            "haber_general_inicial": "500.00",
            "remuneraciones_cargo": _serie((base, "1200.00")),
        },
    }
    if regimen in ("magistrado", "servicio_exterior"):
        solicitud["regimen_especial"]["haber_regimen_inicial"] = "984.00"
    error = _calcular(cliente, "movilidad", solicitud, 422)
    assert f"se calcula desde {desde}" in error["mensaje"]


def test_no_va_con_tramos_de_sentencia_ni_con_el_regimen_general(cliente):
    tramo = {"desde": "2026-03", "hasta": "2026-04", "formula": "ley_27426"}
    solicitud = _solicitud("movilidad-docente") | {"tramos_sentencia": [tramo]}
    assert "tramos de la sentencia" in _calcular(cliente, "movilidad", solicitud, 422)["mensaje"]

    _calcular(cliente, "movilidad", _solicitud("movilidad-docente", regimen="general"), 422)


# --- Liquidación --------------------------------------------------------------------------------


def test_la_liquidacion_paga_el_haber_que_da_la_movilidad(cliente):
    solicitud = ejemplo("liquidacion-docente.solicitud.json")
    movilidad = _calcular(
        cliente,
        "movilidad",
        {
            "haber": solicitud["haber_inicial_judicial"],
            "periodo_base": solicitud["periodo_alta"],
            "periodo_hasta": "2026-08",
            "regimen_especial": solicitud["regimen_especial"],
        },
    )
    alta, *meses = ejemplo("liquidacion-docente.resultado.json")["meses"]

    assert "regimen_especial" not in alta
    assert alta["haber_reajustado"] == solicitud["haber_inicial_judicial"]
    assert [m["haber_reajustado"] for m in meses] == [m["haber"] for m in movilidad["meses"]]
    assert [m["regimen_especial"] for m in meses] == [
        m["regimen_especial"] for m in movilidad["meses"]
    ]


def test_el_haber_del_regimen_no_lleva_el_tope_del_haber_maximo(cliente):
    """Magistrado con un haber por encima del máximo: sin quita, sin tope y sin ese paso."""
    regimen = ejemplo("movilidad-magistrado.solicitud.json")["regimen_especial"]
    solicitud = {
        "periodo_alta": "2026-03",
        "fecha_reclamo": "2026-04-15",
        "fecha_liquidacion": "2026-09-30",
        "haber_inicial_judicial": "3690000.00",
        "cobrado": [{"periodo": f"2026-{mes:02d}", "monto": "3690000.00"} for mes in range(3, 9)],
        "regimen_especial": regimen,
    }
    resultado = _calcular(cliente, "liquidacion", solicitud)

    assert resultado["tope"] == {
        "quita_maxima": "0.00",
        "supera_umbral": False,
        "aplicado": False,
        "meses_con_quita": 0,
        "meses_sobre_umbral": 0,
    }
    assert [m["haber_reajustado"] for m in resultado["meses"]] == [
        "3690000.00",
        *(m["haber"] for m in ejemplo("movilidad-magistrado.resultado.json")["meses"]),
    ]
    pasos = _pasos(resultado)
    assert TOPE not in pasos
    assert not any(paso.startswith("Deducción") for paso in pasos)
    assert pasos["Haber reajustado a agosto 2026"]["valor"] == "4261950.00"
    assert any("no lleva el tope del haber máximo" in a for a in resultado["advertencias"])


def test_la_traza_de_la_liquidacion_rehace_el_haber_del_ultimo_mes():
    resultado = ejemplo("liquidacion-docente.resultado.json")
    pasos = _pasos(resultado)
    valor = {nombre: pasos[nombre]["valor"] for nombre in pasos}

    general = Decimal(valor["Haber general en agosto 2026"])
    suplemento = Decimal(valor["Suplemento del régimen en agosto 2026"])
    deduccion = Decimal(valor["Deducción del art. 9 ap. 2 en agosto 2026"])
    assert Decimal(valor["Haber reajustado a agosto 2026"]) == general + suplemento - deduccion
    assert general + suplemento == Decimal(valor["Haber del régimen en agosto 2026"])
    assert TOPE not in pasos


def test_la_liquidacion_del_solo_mes_del_alta_no_tiene_detalle(cliente):
    solicitud = _solicitud(
        "liquidacion-docente", remuneraciones_cargo=_serie(("2025-06", "1400000.00"))
    )
    solicitud["cobrado"] = [{"periodo": "2025-06", "monto": "1000000.00"}]
    resultado = _calcular(cliente, "liquidacion", solicitud)

    assert len(resultado["meses"]) == 1 and "regimen_especial" not in resultado["meses"][0]
    assert not any("del régimen en" in paso for paso in _pasos(resultado))


def test_el_tope_inconstitucional_no_va_con_el_regimen_especial(cliente):
    solicitud = _solicitud("liquidacion-docente") | {"tope_declarado_inconstitucional": True}
    error = _calcular(cliente, "liquidacion", solicitud, 422)
    assert "excluye la deducción del art. 9 ap. 2" in error["mensaje"]


# --- Comparativo --------------------------------------------------------------------------------


def _comparativo(**cambios) -> dict:
    return deepcopy(ejemplo("comparativo-docente.solicitud.json")) | cambios


def _escenario(resultado: dict, nombre: str = DEL_REGIMEN) -> dict:
    return next(e for e in resultado["escenarios"] if e["nombre"] == nombre)


def test_sin_la_serie_del_cargo_el_comparativo_no_cambia(cliente):
    solicitud = _comparativo()
    del solicitud["remuneraciones_cargo"]
    resultado = _calcular(cliente, "comparativo", solicitud)

    assert [e["nombre"] for e in resultado["escenarios"]] == ["Cálculo legal"]
    assert DEL_REGIMEN not in [n["nombre"] for n in resultado["no_aplican"]]
    assert "movilidad_regimen_especial" not in resultado["escenarios"][0]
    assert not any(DEL_REGIMEN in a for a in resultado["advertencias"])


def test_el_escenario_del_regimen_es_su_liquidacion(cliente):
    """El mismo cargo y lo mismo cobrado que `liquidacion-docente`: el mismo retroactivo."""
    cobrado = ejemplo("liquidacion-docente.solicitud.json")["cobrado"]
    resultado = _calcular(cliente, "comparativo", _comparativo(cobrado=cobrado))
    liquidacion = ejemplo("liquidacion-docente.resultado.json")

    assert _escenario(resultado)["totales"] == liquidacion["totales"]
    # Con lo cobrado informado, no avisa que se estimó con la movilidad general.
    assert not any("es contra la movilidad general" in a for a in resultado["advertencias"])


def test_el_titulo_del_haber_inicial_excluye_la_deduccion_del_escenario(cliente):
    """Cargo de $ 3.200.000: el haber supera el máximo y lleva la deducción, salvo el título."""
    solicitud = _comparativo(remuneraciones_cargo=_serie(("2025-05", "3200000.00")))
    especial = solicitud["haber_inicial"]["regimen_especial"]
    especial["cargos"][0]["remuneracion"] = "3200000.00"
    con = _escenario(_calcular(cliente, "comparativo", solicitud))
    titulo = ejemplo("haber-inicial-docente-titulo.solicitud.json")["regimen_especial"]
    especial["titulo_ejecucion"] = titulo["titulo_ejecucion"] | {
        "fecha_sentencia": "2024-05-15",
        "fecha_firmeza": "2024-08-01",
    }
    sin = _escenario(_calcular(cliente, "comparativo", solicitud))

    assert sin["haber_inicial"] == sin["haber_final"] == "2624000.00"
    assert Decimal(con["haber_inicial"]) < Decimal("2624000.00")


def test_sin_tope_sale_de_los_escenarios_que_lo_tienen(cliente):
    """El tope recorta el cálculo legal: «sin tope» va sobre él y no sobre el del régimen."""
    solicitud = _comparativo(
        remuneraciones_cargo=_serie(("2025-05", "3200000.00"), ("2025-07", "4000000.00"))
    )
    cargos = solicitud["haber_inicial"]["regimen_especial"]["cargos"]
    cargos[0]["remuneracion"] = "3200000.00"
    resultado = _calcular(cliente, "comparativo", solicitud)

    assert [e["nombre"] for e in resultado["escenarios"]] == [
        "Cálculo legal",
        DEL_REGIMEN,
        "Sin tope del haber máximo",
    ]
    assert "movilidad_regimen_especial" not in _escenario(resultado, "Sin tope del haber máximo")


def test_el_comparativo_de_un_magistrado_toma_el_haber_del_regimen(cliente):
    haber = deepcopy(ejemplo("haber-inicial-magistrado.solicitud.json"))
    haber |= {"periodo_alta": "2025-11", "fecha_cese": "2025-10-31"}
    for servicio in haber["servicios"]:
        servicio["hasta"] = min(servicio["hasta"], "2025-10-31")
    especial = haber["regimen_especial"]
    especial["cargos"][-1]["hasta"] = "2025-10-31"
    solicitud = {
        "haber_inicial": haber,
        "fecha_reclamo": "2026-01-15",
        "fecha_liquidacion": "2026-09-30",
        "remuneraciones_cargo": _serie(("2025-10", "11000000.00"), ("2026-03", "12100000.00")),
    }
    inicial = cliente.post("/v1/haber-inicial", json=haber).json()
    resultado = _calcular(cliente, "comparativo", solicitud)
    escenario = _escenario(resultado)

    assert escenario["haber_inicial"] == inicial["haber_inicial"]
    assert Decimal(escenario["haber_final"]) == Decimal(inicial["haber_inicial"]) * Decimal("1.1")
    assert any("puede mover este haber" in a for a in resultado["advertencias"])


def test_con_simultaneidad_no_hay_movilidad_del_regimen(cliente):
    haber = deepcopy(ejemplo("haber-inicial-universitaria-simultanea.solicitud.json"))
    solicitud = {
        "haber_inicial": haber,
        "fecha_liquidacion": "2026-11-30",
        "remuneraciones_cargo": _serie(("2026-10", "700000.00")),
    }
    propuesta = _calcular(cliente, "comparativo", solicitud)
    assert DEL_REGIMEN in [n["nombre"] for n in propuesta["no_aplican"]]

    solicitud["escenarios"] = [
        {"nombre": "Legal"},
        {"nombre": "Con el cargo", "movilidad_regimen_especial": True},
    ]
    escenario = _escenario(_calcular(cliente, "comparativo", solicitud), "Con el cargo")
    assert escenario["disponible"] is False
    assert "simultaneidad" in escenario["motivo"]


def test_un_escenario_propio_con_la_movilidad_del_regimen(cliente):
    solicitud = _comparativo(
        escenarios=[
            {"nombre": "Legal"},
            {"nombre": "Con el cargo", "movilidad_regimen_especial": True},
        ]
    )
    escenario = _escenario(_calcular(cliente, "comparativo", solicitud), "Con el cargo")
    dorado = _escenario(ejemplo("comparativo-docente.resultado.json"))

    assert escenario["movilidad_regimen_especial"] is True
    assert escenario["totales"] == dorado["totales"]
    assert "Movilidad propia del régimen especial" in escenario["descripcion"]


@pytest.mark.parametrize(
    ("escenario", "mensaje"),
    [
        (
            {
                "tramos_sentencia": [
                    {"desde": "2025-07", "hasta": "2025-08", "formula": "ley_27426"}
                ]
            },
            "con tramos de la sentencia",
        ),
        ({"tope_haber_maximo": False}, "quita el tope del haber máximo"),
    ],
)
def test_combinaciones_invalidas_del_escenario(cliente, escenario, mensaje):
    propio = {"nombre": "Con el cargo", "movilidad_regimen_especial": True} | escenario
    error = _calcular(cliente, "comparativo", _comparativo(escenarios=[propio]), 422)
    assert mensaje in error["mensaje"]


def test_la_serie_del_cargo_y_el_regimen_van_juntos(cliente):
    general = ejemplo("comparativo.solicitud.json")
    cargo = {"remuneraciones_cargo": _serie(("2015-09", "1.00"))}
    error = _calcular(cliente, "comparativo", general | cargo, 422)
    assert "van solo con un régimen especial" in error["mensaje"]

    propio = [{"nombre": "Con el cargo", "movilidad_regimen_especial": True}]
    error = _calcular(cliente, "comparativo", general | {"escenarios": propio}, 422)
    assert "el caso es del régimen general" in error["mensaje"]

    sin_serie = _comparativo(escenarios=propio)
    del sin_serie["remuneraciones_cargo"]
    error = _calcular(cliente, "comparativo", sin_serie, 422)
    assert "necesita las remuneraciones del cargo" in error["mensaje"]


def test_una_constancia_sella_la_movilidad_del_regimen():
    """El sello usa el mismo esquema de entrada que el endpoint: el campo nuevo pasa igual."""
    from api.constancias import CALCULOS

    entrada, _, _ = CALCULOS["movilidad"]
    datos = entrada.model_validate(ejemplo("movilidad-docente.solicitud.json"))
    assert datos.regimen_especial.regimen == "docente"
