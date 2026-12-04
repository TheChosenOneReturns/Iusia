from datetime import date
from decimal import Decimal

import pytest

from motor import ErrorDeSolicitud
from motor.pension import (
    AVISO_REDONDEO,
    AVISO_REDONDEO_GRUPO,
    AVISO_SIN_DERECHO,
    AVISO_TOPE_GRUPO,
    Beneficiario,
    Causante,
    SolicitudPension,
    calcular_pension,
)
from tablas import cargar_montos
from tests.contrato import errores_contra

FALLECIMIENTO = date(2026, 10, 15)
JUBILADO = Causante("jubilado", haber=Decimal("1000000.00"))
CONYUGE = Beneficiario("conyuge")


def hijo(nacimiento: date, incapacitado=False, etiqueta=None) -> Beneficiario:
    return Beneficiario("hijo", etiqueta, nacimiento, incapacitado)


MENOR = hijo(date(2015, 1, 1))  # 11 años al fallecimiento
MAYOR = hijo(date(2000, 1, 1))  # 26 años, sin incapacidad


@pytest.fixture(scope="module")
def noviembre():
    return cargar_montos().de("2026-11")


def calcular(noviembre, *beneficiarios, causante=JUBILADO):
    solicitud = SolicitudPension("2026-11", FALLECIMIENTO, causante, tuple(beneficiarios))
    return calcular_pension(solicitud, noviembre)


def partes(resultado) -> list[tuple[str, str, str]]:
    """(porcentaje legal, porcentaje aplicado, haber) de cada beneficiario, como en el contrato."""
    return [
        (b["porcentaje_legal"], b["porcentaje_aplicado"], b["haber"])
        for b in resultado.a_contrato()["beneficiarios"]
    ]


# --- Reparto ----------------------------------------------------------------------------------


def test_conyuge_sin_hijos_cobra_el_70_por_ciento(noviembre):
    resultado = calcular(noviembre, CONYUGE)

    assert partes(resultado) == [("70", "70", "700000.00")]
    assert not resultado.prorrata_aplicada
    assert errores_contra("PensionResultado", resultado.a_contrato()) == []


def test_conyuge_con_hijos_cobra_el_50_y_cada_hijo_el_20(noviembre):
    resultado = calcular(noviembre, CONYUGE, MENOR, MENOR)

    assert partes(resultado) == [
        ("50", "50", "500000.00"),
        ("20", "20", "200000.00"),
        ("20", "20", "200000.00"),
    ]
    assert resultado.total_pensiones == Decimal("900000.00")


def test_sin_conyuge_el_50_se_reparte_entre_los_hijos(noviembre):
    resultado = calcular(noviembre, MENOR, MENOR)

    assert partes(resultado) == [("45", "45", "450000.00"), ("45", "45", "450000.00")]
    assert resultado.a_contrato()["trazabilidad"][1]["formula"] == (
        "2 hijos × 45 % (20 % + 50 % repartido entre 2 hijos)"
    )


def test_un_solo_hijo_sin_conyuge_cobra_el_70(noviembre):
    resultado = calcular(noviembre, MENOR)

    assert partes(resultado) == [("70", "70", "700000.00")]


def test_tres_hijos_sin_conyuge_superan_el_100_y_van_a_prorrata(noviembre):
    resultado = calcular(noviembre, MENOR, MENOR, MENOR)

    # Cada uno: 20 + 50 / 3 = 36,6667 %; suma 110 % → prorrata a 33,3333 %.
    assert resultado.prorrata_aplicada
    assert resultado.a_contrato()["porcentaje_legal_total"] == "110"
    assert partes(resultado) == [("36.6667", "33.3333", "333333.33")] * 3
    assert AVISO_REDONDEO.format(total="$ 999.999,99") in resultado.advertencias


def test_conyuge_con_tres_hijos_supera_el_100(noviembre):
    resultado = calcular(noviembre, CONYUGE, MENOR, MENOR, MENOR)

    assert partes(resultado)[0] == ("50", "45.4545", "454545.45")
    assert partes(resultado)[1] == ("20", "18.1818", "181818.18")


# --- Derecho de cada beneficiario -------------------------------------------------------------


def test_hijo_mayor_de_18_sin_incapacidad_no_tiene_derecho(noviembre):
    resultado = calcular(noviembre, CONYUGE, MAYOR)

    conyuge, mayor = resultado.partes
    assert not mayor.tiene_derecho
    assert mayor.haber == Decimal("0.00")
    assert mayor.detalle == (
        "26 años al fallecimiento, sin incapacidad; el derecho llega hasta los 18."
    )
    assert conyuge.porcentaje_legal == Decimal(70)  # sin hijos con derecho


def test_hijo_incapacitado_tiene_derecho_sin_limite_de_edad(noviembre):
    resultado = calcular(noviembre, hijo(date(1990, 6, 1), incapacitado=True))

    assert resultado.partes[0].tiene_derecho
    assert "con incapacidad" in resultado.partes[0].detalle


def test_hijo_que_cumplio_18_el_dia_del_fallecimiento_no_tiene_derecho(noviembre):
    resultado = calcular(noviembre, hijo(date(2008, 10, 15)))

    assert not resultado.partes[0].tiene_derecho


def test_hijo_nacido_despues_del_fallecimiento_tiene_derecho(noviembre):
    resultado = calcular(noviembre, CONYUGE, hijo(date(2027, 1, 20)))

    assert resultado.partes[1].tiene_derecho
    assert resultado.partes[1].detalle.startswith("Nacido después del fallecimiento")


@pytest.mark.parametrize(
    ("anios", "hijos_en_comun", "derecho"),
    [(5, False, True), (4, False, False), (2, True, True), (1, True, False)],
)
def test_plazo_de_convivencia(noviembre, anios, hijos_en_comun, derecho):
    conviviente = Beneficiario(
        "conviviente", anios_convivencia=anios, hijos_en_comun=hijos_en_comun
    )

    resultado = calcular(noviembre, conviviente)

    assert resultado.partes[0].tiene_derecho is derecho


def test_conviviente_sin_derecho_deja_a_los_hijos_el_reparto_sin_conyuge(noviembre):
    conviviente = Beneficiario("conviviente", anios_convivencia=1)

    resultado = calcular(noviembre, conviviente, MENOR, MENOR)

    assert partes(resultado) == [
        ("0", "0", "0.00"),
        ("45", "45", "450000.00"),
        ("45", "45", "450000.00"),
    ]


def test_sin_beneficiarios_con_derecho_responde_igual_y_lo_avisa(noviembre):
    resultado = calcular(noviembre, MAYOR)

    assert resultado.total_pensiones == Decimal("0.00")
    assert resultado.porcentaje_legal_total == 0
    assert AVISO_SIN_DERECHO in resultado.advertencias
    assert errores_contra("PensionResultado", resultado.a_contrato()) == []


def test_la_etiqueta_vuelve_sin_cambios(noviembre):
    resultado = calcular(noviembre, hijo(date(2015, 1, 1), etiqueta="Hijo menor"))

    assert resultado.a_contrato()["beneficiarios"][0]["etiqueta"] == "Hijo menor"


# --- Causante en actividad --------------------------------------------------------------------


@pytest.mark.parametrize(
    ("condicion", "base"), [("regular", "700000.01"), ("irregular_con_derecho", "500000.01")]
)
def test_en_actividad_el_haber_base_es_el_retiro(noviembre, condicion, base):
    causante = Causante(
        "en_actividad", condicion_aportante=condicion, ingreso_base=Decimal("1000000.01")
    )

    resultado = calcular(noviembre, CONYUGE, causante=causante)

    assert resultado.haber_base == Decimal(base)
    assert resultado.ingreso_base == Decimal("1000000.01")
    assert resultado.meses_computados is None
    assert not any(p.paso == "Haber base con topes" for p in resultado.trazabilidad)


# --- Topes del haber (#83, pedido #159) -------------------------------------------------------

MINIMO = Decimal("444158.46")  # noviembre 2026
MAXIMO = Decimal("2988765.82")
JUBILADO_MINIMO = Causante("jubilado", haber=MINIMO)
JUBILADO_ALTO = Causante("jubilado", haber=Decimal("5000000.00"))


def paso_grupo(resultado):
    return next(p for p in resultado.trazabilidad if p.paso == "Pensión del grupo con topes")


def test_entre_los_topes_el_reparto_no_cambia_y_se_ve_el_control(noviembre):
    resultado = calcular(noviembre, CONYUGE)

    assert partes(resultado) == [("70", "70", "700000.00")]
    paso = paso_grupo(resultado)
    assert paso.valor == "700000.00"
    assert paso.formula == (
        "70 % × $ 1.000.000,00 = $ 700.000,00; mín($ 2.988.765,82; máx($ 444.158,46; $ 700.000,00))"
    )
    assert paso.norma.startswith("Ley 24.241 art. 98 · Ley 24.241 art. 125 · Ley 24.463 art. 9")
    assert not any("pendiente de revisión" in a for a in resultado.advertencias)


def test_debajo_del_piso_sin_coparticipes_cobra_el_minimo(noviembre):
    """70 % del haber mínimo del causante ($ 310.910,92) sube al mínimo."""
    resultado = calcular(noviembre, CONYUGE, causante=JUBILADO_MINIMO)

    assert partes(resultado) == [("70", "70", "444158.46")]
    assert resultado.total_pensiones == MINIMO
    assert paso_grupo(resultado).valor == "444158.46"
    assert resultado.a_contrato()["beneficiarios"][0]["formula"] == (
        "70 % / 70 % × $ 444.158,46 (pensión del grupo con el haber mínimo)"
    )
    aviso = AVISO_TOPE_GRUPO["minimo"].format(sin_topes="$ 310.910,92", con_tope="$ 444.158,46")
    assert aviso in resultado.advertencias
    assert errores_contra("PensionResultado", resultado.a_contrato()) == []


def test_debajo_del_piso_con_coparticipes_se_reparte_el_minimo(noviembre):
    """Cónyuge 50 % e hijo 20 %: se reparte el mínimo (50/70 y 20/70), no se topea cada parte."""
    resultado = calcular(noviembre, CONYUGE, MENOR, causante=JUBILADO_MINIMO)

    assert partes(resultado) == [("50", "50", "317256.04"), ("20", "20", "126902.42")]
    assert resultado.total_pensiones == MINIMO
    assert not any(a.startswith("La suma de las partes") for a in resultado.advertencias)


def test_sobre_el_techo_sin_coparticipes_cobra_el_maximo(noviembre):
    """70 % de $ 5.000.000 ($ 3.500.000) supera el máximo."""
    resultado = calcular(noviembre, CONYUGE, causante=JUBILADO_ALTO)

    assert partes(resultado) == [("70", "70", "2988765.82")]
    aviso = AVISO_TOPE_GRUPO["maximo"].format(sin_topes="$ 3.500.000,00", con_tope="$ 2.988.765,82")
    assert aviso in resultado.advertencias


def test_sobre_el_techo_con_coparticipes_se_reparte_el_maximo(noviembre):
    resultado = calcular(noviembre, CONYUGE, MENOR, MENOR, causante=JUBILADO_ALTO)

    assert partes(resultado) == [
        ("50", "50", "1660425.46"),
        ("20", "20", "664170.18"),
        ("20", "20", "664170.18"),
    ]
    assert resultado.total_pensiones == MAXIMO


def test_tope_con_prorrata_avisa_el_redondeo_contra_la_pension_del_grupo(noviembre):
    """Cónyuge y tres hijos: 110 %, prorrata; el 100 % de $ 5.000.000 se topea al máximo."""
    resultado = calcular(noviembre, CONYUGE, MENOR, MENOR, MENOR, causante=JUBILADO_ALTO)

    assert resultado.prorrata_aplicada
    assert partes(resultado)[0] == ("50", "45.4545", "1358529.92")
    assert partes(resultado)[1] == ("20", "18.1818", "543411.97")
    assert resultado.total_pensiones == Decimal("2988765.83")
    aviso = AVISO_REDONDEO_GRUPO.format(total="$ 2.988.765,83", grupo="$ 2.988.765,82")
    assert aviso in resultado.advertencias
    assert AVISO_REDONDEO.format(total="$ 2.988.765,83") not in resultado.advertencias


def test_en_actividad_el_retiro_que_le_habria_correspondido_tiene_sus_topes(noviembre):
    """0,70 × $ 9.000.000 = $ 6.300.000 sube al máximo; la cónyuge cobra el 70 % del máximo."""
    causante = Causante(
        "en_actividad", condicion_aportante="regular", ingreso_base=Decimal("9000000")
    )
    resultado = calcular(noviembre, CONYUGE, causante=causante)

    assert resultado.haber_base == MAXIMO
    paso = next(p for p in resultado.trazabilidad if p.paso == "Haber base con topes")
    assert paso.formula == (
        "Retiro con topes: mín($ 2.988.765,82; máx($ 444.158,46; $ 6.300.000,00))"
    )
    assert partes(resultado) == [("70", "70", "2092136.07")]


def test_en_actividad_debajo_del_piso_cobra_el_minimo(noviembre):
    causante = Causante(
        "en_actividad", condicion_aportante="regular", ingreso_base=Decimal("100000")
    )
    resultado = calcular(noviembre, CONYUGE, causante=causante)

    assert resultado.haber_base == MINIMO  # el retiro de $ 70.000 sube al mínimo
    assert partes(resultado) == [("70", "70", "444158.46")]  # y la pensión del grupo también


# --- Solicitudes incoherentes -----------------------------------------------------------------


@pytest.mark.parametrize(
    ("causante", "mensaje"),
    [
        (Causante("jubilado"), "falta el haber"),
        (Causante("jubilado", haber=Decimal(1), ingreso_base=Decimal(1)), "no corresponde"),
        (Causante("jubilado", haber=Decimal(0)), "mayor que cero"),
        (Causante("en_actividad", haber=Decimal(1)), "no corresponde: haber"),
        (Causante("en_actividad", ingreso_base=Decimal(1)), "falta condicion_aportante"),
        (Causante("en_actividad", condicion_aportante="regular"), "ingreso_base o remuneraciones"),
    ],
)
def test_causante_incoherente(noviembre, causante, mensaje):
    with pytest.raises(ErrorDeSolicitud, match=mensaje):
        calcular(noviembre, CONYUGE, causante=causante)


@pytest.mark.parametrize(
    ("beneficiarios", "mensaje"),
    [
        ((CONYUGE, Beneficiario("conviviente", anios_convivencia=6)), "más de un cónyuge"),
        ((Beneficiario("hijo"),), "fecha_nacimiento"),
        ((Beneficiario("conviviente"),), "anios_convivencia"),
        ((), "beneficiarios"),
    ],
)
def test_beneficiarios_incoherentes(noviembre, beneficiarios, mensaje):
    with pytest.raises(ErrorDeSolicitud, match=mensaje):
        calcular(noviembre, *beneficiarios)
