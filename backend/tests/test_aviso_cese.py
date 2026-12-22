"""Aviso cuando no hay remuneraciones computables hasta el cese (T-64): dice qué dato revisar y
lo informa en `detalles` para que la pantalla lleve al campo."""

from datetime import date
from decimal import Decimal

import pytest

from motor import ErrorDeSolicitud
from motor.actualizacion import promedio_dependencia
from motor.tipos import Remuneracion
from tests.contrato import ejemplo, errores_contra


def _remuneraciones(*periodos: str, tipo: str = "dependencia") -> tuple[Remuneracion, ...]:
    return tuple(Remuneracion(periodo=p, monto=Decimal("1000.00"), tipo=tipo) for p in periodos)


def test_cese_posterior_toma_las_ultimas_120_remuneraciones_cargadas(cliente):
    from tests.test_api_contrato import caso_cese_2015

    # Remuneraciones de 2005-09 a 2015-08 y cese en 2026-11-30: toma las 120 cargadas y actualiza.
    solicitud = caso_cese_2015("oficial") | {
        "fecha_cese": "2026-11-30",
        "periodo_alta": "2026-12",
        "detalle_promedio": True,
    }

    respuesta = cliente.post("/v1/haber-inicial", json=solicitud)

    assert respuesta.status_code == 200, respuesta.text
    cuerpo = respuesta.json()
    assert errores_contra("HaberInicialResultado", cuerpo) == []
    detalle = cuerpo["detalle_promedio"]
    assert (detalle["desde"], detalle["hasta"]) == ("2005-09", "2015-08")
    assert detalle["meses_computados"] == len(detalle["meses"]) == 120


def test_remuneraciones_solo_posteriores_al_cese_lleva_a_la_fecha_de_cese(cliente):
    from tests.test_api_contrato import caso_cese_2015

    solicitud = caso_cese_2015("oficial") | {"fecha_cese": "2004-12-31", "periodo_alta": "2005-01"}

    respuesta = cliente.post("/v1/haber-inicial", json=solicitud)

    assert respuesta.status_code == 422
    cuerpo = respuesta.json()
    assert errores_contra("Error", cuerpo) == []
    assert cuerpo["codigo"] == "SOLICITUD_INVALIDA"
    assert cuerpo["mensaje"] == (
        "No hay remuneraciones en relación de dependencia hasta el cese (2004-12): "
        "la primera es de 2005-09, posterior al cese. Revisá la fecha de cese."
    )
    assert cuerpo["detalles"] == [{"campo": "fecha_cese", "problema": cuerpo["mensaje"]}]


def test_remuneraciones_posteriores_al_cese():
    with pytest.raises(ErrorDeSolicitud) as error:
        promedio_dependencia(
            _remuneraciones("2016-03", "2016-04"), date(2004, 12, 31), None, "oficial"
        )

    assert str(error.value) == (
        "No hay remuneraciones en relación de dependencia hasta el cese (2004-12): "
        "la primera es de 2016-03, posterior al cese. Revisá la fecha de cese."
    )
    assert error.value.campo == "fecha_cese"


def test_sin_remuneraciones_en_relacion_de_dependencia():
    with pytest.raises(ErrorDeSolicitud) as error:
        promedio_dependencia(
            _remuneraciones("2020-01", tipo="autonomo"), date(2020, 6, 30), None, "oficial"
        )

    assert str(error.value) == (
        "No hay remuneraciones en relación de dependencia hasta el cese (2020-06). "
        "Cargá las remuneraciones o calculá con el promedio ya actualizado."
    )
    assert error.value.campo == "remuneraciones"


def test_un_error_que_depende_de_varios_datos_no_trae_detalles(cliente):
    solicitud = ejemplo("haber-inicial-docente-deduccion.solicitud.json")
    assert solicitud["regimen_especial"]["cargos"]
    solicitud["regimen_especial"]["remuneracion_cargo"] = "1600000.00"  # dos bases: ¿cuál sobra?

    cuerpo = cliente.post("/v1/haber-inicial", json=solicitud).json()

    assert cuerpo["codigo"] == "SOLICITUD_INVALIDA"
    assert "detalles" not in cuerpo
