"""Años diferenciales equivalentes en la PC y la PAP, un reclamo posible (T-127 y T-128)."""

from datetime import date
from decimal import Decimal

import pytest

from motor.equivalencia_diferencial import LECTURAS, anios_equivalentes, texto_anios
from motor.servicios import Duracion, anios_por_dias
from motor.tipos import Servicio
from tests.contrato import ejemplo, errores_contra

TODOS, EXCEDENTE = LECTURAS
CRITERIO = "EQUIVALENCIA_DIFERENCIAL_PC_PAP"


def _haber(cliente, solicitud) -> dict:
    respuesta = cliente.post("/v1/haber-inicial", json=solicitud)
    assert respuesta.status_code == 200, respuesta.text
    cuerpo = respuesta.json()
    assert errores_contra("HaberInicialResultado", cuerpo) == []
    return cuerpo


def _servicio(desde: str, hasta: str, regimen: str | None = "tareas_penosas", **cambios) -> dict:
    servicio = {"desde": desde, "hasta": hasta, "tipo": "dependencia", "con_aportes": True}
    if regimen:
        servicio["regimen_diferencial"] = regimen
    return servicio | cambios


def _petrolero(*servicios: dict, **cambios) -> dict:
    solicitud = ejemplo("haber-inicial-equivalencia-diferencial.solicitud.json")
    if servicios:
        solicitud["servicios"] = list(servicios)
    return solicitud | cambios


def _reclamos(cuerpo: dict) -> dict[str, dict]:
    return {c["criterio"]: c for c in cuerpo.get("criterios_judiciales", [])}


def _anios(reclamo: dict) -> tuple[str, str]:
    """El total de años y su cuenta, del primer paso del reclamo."""
    paso = reclamo["trazabilidad"][0]
    assert paso["paso"] == "Años equivalentes para la PC y la PAP"
    return paso["valor"], paso["formula"]


def _ids(cuerpo: dict) -> list[str]:
    return [c["id"] for c in cuerpo["criterios"]]


# --- Las dos lecturas -------------------------------------------------------------------------


def test_reproduce_el_ejemplo_dorado(cliente):
    cuerpo = _haber(cliente, _petrolero())

    assert cuerpo == ejemplo("haber-inicial-equivalencia-diferencial.resultado.json")


def test_treinta_anios_en_boca_de_pozo_en_las_dos_lecturas(cliente):
    """El ejemplo de docs/regimenes-especiales.md, sección 5.5."""
    cuerpo = _haber(cliente, _petrolero())
    reclamos = _reclamos(cuerpo)

    assert cuerpo["componentes"]["pap"] == "450000.00"  # 1,5 % × 30 × 1.000.000
    assert list(reclamos) == [TODOS, EXCEDENTE]
    pap = {k: r["trazabilidad"][2]["valor"] for k, r in reclamos.items()}
    assert pap == {TODOS: "540000.00", EXCEDENTE: "465000.00"}
    assert {k: r["diferencia"] for k, r in reclamos.items()} == {
        TODOS: "90000.00",
        EXCEDENTE: "15000.00",
    }
    assert _anios(reclamos[TODOS]) == (
        "36",
        "Desde el 01/07/1994 (PAP): 30 años en el régimen × 30 / 25 = 36 años",
    )
    assert _anios(reclamos[EXCEDENTE]) == (
        "31",
        "Desde el 01/07/1994 (PAP): 25 años + 5 años de más × 30 / 25 = 31 años",
    )


def test_cada_lectura_dice_quien_la_sostiene_y_que_hay_en_contra(cliente):
    reclamos = _reclamos(_haber(cliente, _petrolero()))

    assert reclamos[TODOS]["respaldo"] == "camara_federal"
    assert "López" in reclamos[TODOS]["precedente"] and "Nieva" in reclamos[TODOS]["precedente"]
    assert reclamos[EXCEDENTE]["respaldo"] == "voto_en_disidencia"
    assert "disidencia" in reclamos[EXCEDENTE]["precedente"]
    assert (
        "No encontramos un fallo que la aplique por mayoría" in reclamos[EXCEDENTE]["descripcion"]
    )
    for reclamo in reclamos.values():
        assert "por mayoría rechazó la equivalencia" in reclamo["en_contra"]


def test_avisa_si_el_caso_es_el_que_rechazo_von_diezelski(cliente):
    """Solo si los servicios diferenciales alcanzan solos los años del régimen."""
    aviso = "Esta solicitud está en la situación de «Von Diezelski»"
    solo_diferenciales = _reclamos(_haber(cliente, _petrolero()))
    mixto = _reclamos(_haber(cliente, ejemplo("haber-inicial-petrolero.solicitud.json")))

    assert aviso in solo_diferenciales[TODOS]["en_contra"]
    assert aviso not in mixto[TODOS]["en_contra"]


def test_con_menos_anios_que_los_del_regimen_no_hay_excedente(cliente):
    cuerpo = _haber(cliente, ejemplo("haber-inicial-petrolero.solicitud.json"))
    reclamos = _reclamos(cuerpo)

    assert list(reclamos) == [TODOS]
    assert _anios(reclamos[TODOS]) == (
        "30",
        "Desde el 01/07/1994 (PAP): 12 años comunes + 15 años en el régimen × 30 / 25 = 30 años",
    )
    assert reclamos[TODOS]["diferencia"] == "67500.00"  # 1,5 % × 3 × 1.500.000


def test_no_cambia_el_haber_que_paga_anses(cliente):
    """El reclamo va aparte: ni el haber, ni los requisitos, ni la trazabilidad lo suman."""
    cuerpo = _haber(cliente, _petrolero())

    assert cuerpo["haber_inicial"] == "653182.22"
    assert cuerpo["anios_computados"] == {"pc": 0, "pap": 30, "total": 30}
    pasos_del_reclamo = {p["paso"] for p in _reclamos(cuerpo)[TODOS]["trazabilidad"]}
    assert len(pasos_del_reclamo) == 4
    assert not pasos_del_reclamo & {p["paso"] for p in cuerpo["trazabilidad"]}
    assert CRITERIO in _ids(cuerpo)
    assert "Años diferenciales equivalentes en la PC y la PAP" in cuerpo["advertencias"][-1]


# --- Cuenta de los años -----------------------------------------------------------------------


def test_una_fraccion_mayor_de_seis_meses_es_un_anio(cliente):
    """15 + 12 × 1,2 = 29,4: computa 29, como las fracciones reales (Ley 24.241 art. 24)."""
    reclamo = _reclamos(_haber(cliente, ejemplo("haber-inicial-tareas-penosas.solicitud.json")))

    assert _anios(reclamo[TODOS]) == (
        "29",
        "Desde el 01/07/1994 (PAP): 15 años comunes + 12 años en el régimen × 30 / 25 = 29,4, que "
        "computan 29 años",
    )


@pytest.mark.parametrize(
    ("dias", "anios"), [(0, 0), (180, 0), (181, 1), (359, 1), (360, 1), (540, 1), (541, 2)]
)
def test_anios_por_dias(dias, anios):
    assert anios_por_dias(dias) == anios
    assert Duracion(0, dias // 30, dias % 30).anios_computables == anios


def test_texto_anios():
    assert [texto_anios(d) for d in (0, 360, 3600, 5400, 900, 10357)] == [
        "0",
        "1",
        "10",
        "15",
        "2,5",
        "28,77",
    ]


def test_reparte_los_anios_entre_la_pc_y_la_pap(cliente):
    """De 07/1986 a 06/2018: 8 años antes de 07/1994 y 24 después. Los 7 que pasan de 25 son los
    últimos, así que en la segunda lectura la PC no cambia."""
    cuerpo = _haber(cliente, _petrolero(_servicio("1986-07-01", "2018-06-30")))
    reclamos = _reclamos(cuerpo)

    assert cuerpo["anios_computados"] == {"pc": 8, "pap": 24, "total": 32}
    # PC: 8 × 1,2 = 9,6, que computan 10. PAP: 24 × 1,2 = 28,8, que computan 29.
    assert _anios(reclamos[TODOS]) == (
        "39",
        "Antes del 01/07/1994 (PC): 8 años en el régimen × 30 / 25 = 9,6, que computan 10 años; "
        "desde el 01/07/1994 (PAP): 24 años en el régimen × 30 / 25 = 28,8, que computan 29 años",
    )
    # PAP: 17 + 7 × 1,2 = 25,4, que computan 25.
    assert _anios(reclamos[EXCEDENTE]) == (
        "33",
        "Antes del 01/07/1994 (PC): 8 años; desde el 01/07/1994 (PAP): 17 años + 7 años de más × "
        "30 / 25 = 25,4, que computan 25 años",
    )
    pasos = {p["paso"]: p["valor"] for p in reclamos[TODOS]["trazabilidad"]}
    assert pasos["PC con los años equivalentes"] == "150000.00"
    assert pasos["PAP con los años equivalentes"] == "435000.00"


def _servicios(*periodos: tuple[str, str, str | None, str]) -> tuple[Servicio, ...]:
    return tuple(
        Servicio(
            desde=date.fromisoformat(desde),
            hasta=date.fromisoformat(hasta),
            tipo=tipo,
            con_aportes=True,
            regimen_diferencial=regimen,
        )
        for desde, hasta, regimen, tipo in periodos
    )


def test_un_periodo_simultaneo_cuenta_una_vez_y_en_el_regimen():
    """Veinte años de los que diez tienen otro empleo común: son 20 diferenciales y ninguno más."""
    servicios = _servicios(
        ("2000-01-01", "2019-12-31", "tareas_penosas", "dependencia"),
        ("2005-01-01", "2014-12-31", None, "dependencia"),
        ("2010-01-01", "2019-12-31", "tareas_penosas", "dependencia"),
    )

    equivalentes = anios_equivalentes(servicios, 25, TODOS)

    assert equivalentes.pap.anios == 24
    assert equivalentes.dias_en_regimen == 20 * 360
    assert anios_equivalentes(servicios, 25, EXCEDENTE) is None


def test_el_excedente_se_cuenta_sobre_todo_el_regimen_aunque_haya_dos_tipos_de_servicio():
    """20 años en dependencia y 10 como autónomo: los 5 de más son los últimos, de autónomo."""
    servicios = _servicios(
        ("1995-01-01", "2014-12-31", "tareas_penosas", "dependencia"),
        ("2015-01-01", "2024-12-31", "tareas_penosas", "autonomo"),
    )

    excedente = anios_equivalentes(servicios, 25, EXCEDENTE).pap
    assert excedente.por_clase == {"dependencia": 20 * 360, "autonomo": 11 * 360}
    assert excedente.anios == 31
    todos = anios_equivalentes(servicios, 25, TODOS)
    assert todos.pap.por_clase == {"dependencia": 24 * 360, "autonomo": 12 * 360}
    assert todos.pap.anios == 36
    assert todos.formula.endswith("en total, con cada mes una vez, 36 años")


def test_los_servicios_sin_aportes_o_de_una_moratoria_no_suman():
    comunes = _servicios(("2000-01-01", "2019-12-31", "tareas_penosas", "dependencia"))
    sin_aportes = Servicio(
        date(2020, 1, 1), date(2024, 12, 31), "dependencia", False, "tareas_penosas"
    )

    assert anios_equivalentes((*comunes, sin_aportes), 25, TODOS).pap.anios == 24


def test_con_27_anios_la_proporcion_es_30_sobre_27(cliente):
    """Mujer en la industria de la carne (Decreto 3555/72): 27 años de servicios."""
    cuerpo = _haber(
        cliente,
        _petrolero(
            _servicio("1999-11-01", "2026-10-31"),
            afiliado={"sexo": "mujer", "fecha_nacimiento": "1970-04-15"},
            actividad_diferencial="decreto_3555_72",
        ),
    )
    reclamos = _reclamos(cuerpo)

    assert list(reclamos) == [TODOS]
    assert _anios(reclamos[TODOS])[0] == "30"
    assert "cada uno vale 1,11 años comunes" in reclamos[TODOS]["descripcion"]


# --- Topes ------------------------------------------------------------------------------------


def test_la_pc_sigue_con_el_tope_de_35_anios(cliente):
    """32 años en el régimen antes de 07/1994 × 1,2 = 38,4: la PC toma 35."""
    cuerpo = _haber(
        cliente,
        _petrolero(
            _servicio("1962-07-01", "1994-06-30"),
            periodo_alta="2026-11",
            afiliado={"sexo": "varon", "fecha_nacimiento": "1944-04-15"},
        ),
    )
    reclamos = _reclamos(cuerpo)

    valor, formula = _anios(reclamos[TODOS])
    assert valor == "35"
    assert formula.endswith("= 38,4, que computan 38 años; la PC toma 35")
    assert reclamos[TODOS]["trazabilidad"][1]["valor"] == "525000.00"  # 1,5 % × 35 × 1.000.000
    # Con Barrios aparte: acá no se quita ningún tope.
    assert "sin_tope_anios_pc" not in reclamos


def test_barrios_y_la_equivalencia_no_se_suman(cliente):
    """40 años antes de 07/1994: la PC ya está en 35 y la equivalencia no la mueve."""
    cuerpo = _haber(
        cliente,
        _petrolero(
            _servicio("1954-07-01", "1994-06-30"),
            afiliado={"sexo": "varon", "fecha_nacimiento": "1936-04-15"},
        ),
    )

    assert list(_reclamos(cuerpo)) == ["sin_tope_anios_pc"]
    assert CRITERIO not in _ids(cuerpo)


def test_la_pc_sigue_con_el_tope_del_art_26(cliente):
    """Con un promedio alto, el tope de 0,208 haberes mínimos por año se calcula con los años
    equivalentes: 24, en lugar de 20."""
    cuerpo = _haber(
        cliente,
        _petrolero(
            _servicio("1974-07-01", "1994-06-30"),
            afiliado={"sexo": "varon", "fecha_nacimiento": "1950-04-15"},
            promedio_actualizado="7000000.00",
        ),
    )
    reclamo = _reclamos(cuerpo)[TODOS]
    minimo = Decimal(cuerpo["haber_minimo"])

    assert cuerpo["componentes"]["pc"] == f"{Decimal('0.208') * minimo * 20:.2f}"
    assert reclamo["trazabilidad"][1]["valor"] == f"{Decimal('0.208') * minimo * 24:.2f}"
    assert "× 24 años)" in reclamo["trazabilidad"][1]["formula"]


def test_el_haber_sigue_acotado_por_el_maximo(cliente):
    """Con el haber ya en el máximo, los años equivalentes no lo mueven: no es un reclamo."""
    cuerpo = _haber(cliente, _petrolero(promedio_actualizado="8000000.00"))

    assert cuerpo["tope_aplicado"] == "maximo"
    assert list(_reclamos(cuerpo)) == ["sin_tope_maximo"]
    assert CRITERIO not in _ids(cuerpo)


def test_si_la_equivalencia_llega_al_maximo_la_diferencia_se_corta_ahi(cliente):
    cuerpo = _haber(cliente, _petrolero(promedio_actualizado="6000000.00"))
    reclamo = _reclamos(cuerpo)[TODOS]

    assert cuerpo["tope_aplicado"] == "ninguno"
    assert reclamo["haber"] == cuerpo["haber_maximo"]
    assert Decimal(reclamo["diferencia"]) < Decimal("540000.00")  # 1,5 % × 6 × 6.000.000


def test_con_el_haber_minimo_no_hay_reclamo_si_no_lo_supera(cliente):
    cuerpo = _haber(cliente, _petrolero(promedio_actualizado="100000.00"))

    assert cuerpo["tope_aplicado"] == "minimo"
    assert "criterios_judiciales" not in cuerpo


# --- Cuándo no viene --------------------------------------------------------------------------


@pytest.mark.parametrize(
    "nombre",
    [
        "haber-inicial",  # sin servicios diferenciales
        "haber-inicial-rural",
        "haber-inicial-construccion",
        "haber-inicial-insalubre",  # 30 años de servicios: la proporción es 1
        "haber-inicial-camionero-autonomo",  # 30 años de servicios
    ],
)
def test_solo_viene_en_tareas_penosas_con_menos_de_30_anios(cliente, nombre):
    cuerpo = _haber(cliente, ejemplo(f"{nombre}.solicitud.json"))

    assert not set(_reclamos(cuerpo)) & set(LECTURAS)
    assert CRITERIO not in _ids(cuerpo)


def test_con_requisitos_declarados_usa_esos_anios(cliente):
    solicitud = _petrolero(requisitos_diferenciales={"edad": 50, "anios_servicios": 20})
    del solicitud["actividad_diferencial"]

    reclamos = _reclamos(_haber(cliente, solicitud))

    assert _anios(reclamos[TODOS])[0] == "45"  # 30 × 30 / 20
    assert _anios(reclamos[EXCEDENTE])[0] == "35"  # 20 + 10 × 30 / 20


def test_tambien_viene_si_se_jubila_por_el_regimen_general(cliente):
    cuerpo = _haber(cliente, ejemplo("haber-inicial-tareas-penosas.solicitud.json"))

    assert cuerpo["regimen_diferencial"]["requisitos_aplicados"] == "regimen_general"
    assert TODOS in _reclamos(cuerpo)


def test_los_calculos_que_componen_el_haber_no_marcan_el_criterio(cliente):
    """El comparativo no muestra el reclamo: su criterio pendiente no tiene que figurar ahí."""
    solicitud = {"haber_inicial": _petrolero(), "fecha_liquidacion": "2026-11-30"}
    solicitud["haber_inicial"]["periodo_alta"] = "2026-11"

    respuesta = cliente.post("/v1/comparativo", json=solicitud)

    assert respuesta.status_code == 200, respuesta.text
    assert CRITERIO not in _ids(respuesta.json())
