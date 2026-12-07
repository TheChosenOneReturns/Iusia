"""Aviso cuando los 120 meses anteriores al cese no tienen remuneraciones (T-64): dice dónde están
las que se cargaron y qué dato revisar, y lo informa en `detalles` para que la pantalla lleve al
campo."""

from datetime import date
from decimal import Decimal

import pytest

from motor import ErrorDeSolicitud
from motor.actualizacion import promedio_dependencia
from motor.tipos import Remuneracion
from tests.contrato import errores_contra


def _remuneraciones(*periodos: str, tipo: str = "dependencia") -> tuple[Remuneracion, ...]:
    return tuple(Remuneracion(periodo=p, monto=Decimal("1000.00"), tipo=tipo) for p in periodos)


def test_cese_posterior_a_la_ultima_remuneracion_lleva_a_la_fecha_de_cese(cliente):
    from tests.test_api_contrato import caso_cese_2015

    # Remuneraciones de 2005-09 a 2015-08, pero el cese es de hoy: el caso típico de quien dejó de
    # trabajar hace años y carga la fecha del pedido como fecha de cese.
    solicitud = caso_cese_2015("oficial") | {"fecha_cese": "2026-11-30", "periodo_alta": "2026-12"}

    respuesta = cliente.post("/v1/haber-inicial", json=solicitud)

    assert respuesta.status_code == 422
    cuerpo = respuesta.json()
    assert errores_contra("Error", cuerpo) == []
    assert cuerpo["codigo"] == "SOLICITUD_INVALIDA"
    assert cuerpo["mensaje"] == (
        "No hay remuneraciones en relación de dependencia entre 2016-12 y 2026-11, los 120 meses "
        "anteriores al cese: la última es de 2015-08. "
        "Si el cese fue entonces, corregí la fecha de cese."
    )
    assert cuerpo["detalles"] == [{"campo": "fecha_cese", "problema": cuerpo["mensaje"]}]


def test_remuneraciones_posteriores_al_cese():
    with pytest.raises(ErrorDeSolicitud) as error:
        promedio_dependencia(
            _remuneraciones("2016-03", "2016-04"), date(2004, 12, 31), None, "oficial"
        )

    assert str(error.value).endswith(
        "la primera es de 2016-03, posterior al cese. Revisá la fecha de cese."
    )
    assert error.value.campo == "fecha_cese"


def test_sin_remuneraciones_en_relacion_de_dependencia():
    with pytest.raises(ErrorDeSolicitud) as error:
        promedio_dependencia(
            _remuneraciones("2020-01", tipo="autonomo"), date(2020, 6, 30), None, "oficial"
        )

    assert str(error.value) == (
        "No hay remuneraciones en relación de dependencia entre 2010-07 y 2020-06, los 120 meses "
        "anteriores al cese. Cargá las remuneraciones o calculá con el promedio ya actualizado."
    )
    assert error.value.campo == "remuneraciones"


def test_un_error_sin_campo_no_trae_detalles(cliente):
    from tests.test_api_contrato import caso_cese_2015

    solicitud = caso_cese_2015("oficial")
    solicitud["servicios"][0] |= {"desde": "2000-01-01", "hasta": "1999-01-01"}

    cuerpo = cliente.post("/v1/haber-inicial", json=solicitud).json()

    assert cuerpo["codigo"] == "SOLICITUD_INVALIDA"
    assert "detalles" not in cuerpo
