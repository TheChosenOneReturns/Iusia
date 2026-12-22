"""T-182: el magistrado sin los años en el cargo cobra el suplemento a prorrata tempore (Ley 24.018
art. 10 bis, Res. SSS 10/2020 anexo I pt. 4)."""

from dataclasses import replace
from datetime import date
from decimal import Decimal

import pytest

from motor import calcular_haber_inicial
from motor.criterios import PRORRATA_TEMPORE_MAGISTRADOS, registrar
from motor.prorrata_tempore import AVISO
from motor.tipos import (
    Afiliado,
    CargoEspecial,
    DatosRegimenEspecial,
    Servicio,
    SolicitudHaberInicial,
)
from tablas import cargar_montos
from tablas.montos_historicos import (
    cargar_bases_anteriores,
    cargar_montos_anteriores,
    cargar_montos_historicos,
    montos_del_mes,
)
from tests.contrato import ejemplo, errores_contra

CESE = date(2026, 10, 31)
DORADO = "haber-inicial-magistrado-prorrata"
CAMARA = CargoEspecial("Juez de Cámara", date(2020, 11, 1), CESE, Decimal(11_000_000))


@pytest.fixture(scope="module")
def noviembre():
    return cargar_montos().de("2026-11")


def juez(anios=6, continuos=6, cese=CESE, nacimiento=date(1960, 5, 20), sexo="varon", **otros):
    """Un juez con 36 años de servicios hasta el cese y `anios` en cargos del régimen."""
    datos = DatosRegimenEspecial(
        cargos=(replace(CAMARA, hasta=cese),),
        anios_servicios_regimen=anios,
        anios_continuos_regimen=continuos,
        ultimo_cese_en_regimen=True,
    )
    base = SolicitudHaberInicial(
        periodo_alta=f"{cese.year}-{cese.month + 1:02d}",
        fecha_cese=cese,
        prestacion="jubilacion_ordinaria",
        afiliado=Afiliado(sexo, nacimiento),
        servicios=(Servicio(date(cese.year - 36, cese.month, 1), cese, "dependencia"),),
        promedio_actualizado=Decimal("3000000.00"),
        regimen="magistrado",
        regimen_especial=datos,
    )
    return replace(base, **otros)


def requisitos(resultado) -> dict[str, bool]:
    return {r.requisito: r.cumple for r in resultado.requisitos}


def test_el_ejemplo_sale_exacto(cliente):
    respuesta = cliente.post("/v1/haber-inicial", json=ejemplo(f"{DORADO}.solicitud.json"))

    assert respuesta.status_code == 200, respuesta.text
    assert respuesta.json() == ejemplo(f"{DORADO}.resultado.json")
    assert errores_contra("HaberInicialResultado", respuesta.json()) == []


def test_el_suplemento_va_en_proporcion_a_los_anios_en_el_cargo(noviembre):
    with registrar() as usados:
        resultado = calcular_haber_inicial(juez(), noviembre)
    especial = resultado.regimen_especial
    prorrata = especial.prorrata_tempore

    assert especial.metodo == "prorrata_tempore"
    assert prorrata.porcentaje == Decimal("16.67")
    assert especial.suplemento == (prorrata.suplemento_pleno / 6).quantize(Decimal("0.01"))
    assert resultado.haber_inicial == especial.haber_general + especial.suplemento
    assert resultado.cumple_requisitos
    assert list(requisitos(resultado)) == [
        "Edad",
        "Servicios con aportes",
        "Prorrata tempore",
        "Último cese en los cargos del régimen",
    ]
    assert PRORRATA_TEMPORE_MAGISTRADOS in usados
    assert AVISO in resultado.advertencias


@pytest.mark.parametrize(
    ("anios", "continuos"),
    [(10, 10), (15, 0), (12, 11)],
)
def test_con_los_anios_del_articulo_9_no_hay_prorrata(noviembre, anios, continuos):
    resultado = calcular_haber_inicial(juez(anios, continuos), noviembre)

    assert resultado.regimen_especial.metodo == "suplemento"
    assert resultado.regimen_especial.prorrata_tempore is None
    assert requisitos(resultado)["Servicios en cargos del régimen"]


def test_catorce_anios_con_nueve_continuos_van_a_prorrata(noviembre):
    resultado = calcular_haber_inicial(juez(14, 9), noviembre)
    detalle = {r.requisito: r.detalle for r in resultado.requisitos}["Prorrata tempore"]

    assert resultado.regimen_especial.prorrata_tempore.porcentaje == Decimal("38.89")
    assert detalle.startswith("14 años, 9 continuos; se exigen 10 continuos o 15 discontinuos")
    assert "38,89 %" in detalle


def test_sin_saber_cuantos_son_continuos_no_se_prorratea(noviembre):
    """Con 12 años pueden ser 10 continuos: falta el dato y no se baja el haber."""
    resultado = calcular_haber_inicial(juez(12, None), noviembre)

    assert resultado.regimen_especial.prorrata_tempore is None
    assert not requisitos(resultado)["Servicios en cargos del régimen"]


def test_con_menos_de_diez_anios_no_hace_falta_saber_los_continuos(noviembre):
    resultado = calcular_haber_inicial(juez(8, None), noviembre)

    assert resultado.regimen_especial.prorrata_tempore.porcentaje == Decimal("22.22")


def test_sin_anios_en_el_cargo_no_hay_prorrata(noviembre):
    sin = juez()
    datos = replace(sin.regimen_especial, anios_servicios_regimen=0, anios_continuos_regimen=0)
    sin = replace(sin, regimen_especial=datos)

    resultado = calcular_haber_inicial(sin, noviembre)

    assert resultado.regimen_especial.prorrata_tempore is None
    assert not resultado.cumple_requisitos


def test_la_edad_es_el_promedio_de_la_del_regimen_y_la_del_general():
    """Cese en 2022: el régimen pide 62 al varón y el general 65. Con 6 de 36 años, 64 y medio."""
    cese = date(2022, 10, 31)
    montos = montos_del_mes(
        "2022-11",
        cargar_montos(),
        cargar_montos_historicos(),
        cargar_montos_anteriores(cargar_bases_anteriores()),
    )
    justo = calcular_haber_inicial(juez(cese=cese, nacimiento=date(1958, 4, 30)), montos)
    falta = calcular_haber_inicial(juez(cese=cese, nacimiento=date(1958, 5, 1)), montos)

    assert justo.regimen_especial.prorrata_tempore.edad_exigida == Decimal("64.50")
    assert requisitos(justo)["Edad"]
    assert not requisitos(falta)["Edad"]
    assert "64 años y 6 meses" in justo.requisitos[0].detalle


def test_los_servicios_simultaneos_van_por_mitades(noviembre):
    """Seis años de juez mientras seguía el otro trabajo: tres para cada régimen."""
    marcado = juez(None, None)
    servicios = (
        Servicio(date(1990, 11, 1), CESE, "dependencia"),
        Servicio(date(2020, 11, 1), CESE, "dependencia", regimen_especial="magistrado"),
    )
    datos = replace(marcado.regimen_especial, anios_servicios_regimen=None)

    resultado = calcular_haber_inicial(
        replace(marcado, servicios=servicios, regimen_especial=datos), noviembre
    )
    prorrata = resultado.regimen_especial.prorrata_tempore

    assert (prorrata.anios_regimen, prorrata.anios_general) == (Decimal("3.00"), Decimal("33.00"))
    assert prorrata.porcentaje == Decimal("8.33")


def test_el_comparativo_no_mueve_la_prorrata_con_el_cargo(cliente):
    """Con el régimen general con más años rige la movilidad general (pt. 4 g)."""
    solicitud = {
        "haber_inicial": ejemplo(f"{DORADO}.solicitud.json"),
        "fecha_liquidacion": "2026-11-30",
        "remuneraciones_cargo": [{"periodo": "2026-10", "monto": "11000000.00"}],
    }
    propuesta = cliente.post("/v1/comparativo", json=solicitud).json()

    assert propuesta["no_aplican"][0]["nombre"] == "Movilidad del régimen especial"
    assert "prorrata tempore" in propuesta["no_aplican"][0]["motivo"]
    assert not any(e.get("movilidad_regimen_especial") for e in propuesta["escenarios"])
    assert propuesta["escenarios"][0]["haber_inicial"] == "3022651.85"

    solicitud["escenarios"] = [
        {"nombre": "Legal"},
        {"nombre": "Con el cargo", "movilidad_regimen_especial": True},
    ]
    propio = cliente.post("/v1/comparativo", json=solicitud).json()["escenarios"][1]
    assert propio["disponible"] is False
    assert "prorrata tempore" in propio["motivo"]


def test_el_servicio_exterior_no_tiene_prorrata(noviembre):
    datos = DatosRegimenEspecial(
        base=Decimal(5_000_000), anios_servicios_regimen=8, anios_continuos_regimen=8
    )
    resultado = calcular_haber_inicial(
        replace(juez(), regimen="servicio_exterior", regimen_especial=datos), noviembre
    )

    assert resultado.regimen_especial.prorrata_tempore is None
    assert not resultado.cumple_requisitos
