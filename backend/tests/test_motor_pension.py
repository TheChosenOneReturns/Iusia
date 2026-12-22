from datetime import date
from decimal import Decimal

import pytest
from motor import ErrorDeSolicitud
from motor.pension import (
    AVISO_CONCURRENCIA,
    AVISO_SIN_DERECHO,
    AVISO_TOPE_GRUPO,
    SIN_SUPLEMENTO,
    Beneficiario,
    Causante,
    SolicitudPension,
    calcular_pension,
)
from tablas import cargar_montos
from tablas.garantias import cargar_bonos, cargar_smvm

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
    # El 100 % del haber base se reparte sin perder el centavo: va a la primera parte (igual resto).
    assert partes(resultado) == [
        ("36.6667", "33.3333", "333333.34"),
        ("36.6667", "33.3333", "333333.33"),
        ("36.6667", "33.3333", "333333.33"),
    ]
    assert resultado.total_pensiones == Decimal("1000000.00")
    assert not any(a.startswith("La suma de las partes") for a in resultado.advertencias)


def test_conyuge_con_tres_hijos_supera_el_100(noviembre):
    resultado = calcular(noviembre, CONYUGE, MENOR, MENOR, MENOR)

    # 454.545,4545 y 181.818,1818: el centavo que falta va a la cónyuge, de mayor resto.
    assert partes(resultado)[0] == ("50", "45.4545", "454545.46")
    assert partes(resultado)[1] == ("20", "18.1818", "181818.18")
    assert resultado.total_pensiones == Decimal("1000000.00")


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


def test_tope_con_prorrata_reparte_el_maximo_sin_pasarlo(noviembre):
    """Cónyuge y tres hijos: 110 %, prorrata; el 100 % de $ 5.000.000 se topea al máximo.

    Redondeada cada parte, la suma daba $ 2.988.765,83, un centavo sobre el máximo. Truncadas, las
    partes suman $ 2.988.765,79: los 3 centavos van a la cónyuge (resto 0,82) y a los dos primeros
    hijos (0,73, a igual resto, por orden).
    """
    resultado = calcular(noviembre, CONYUGE, MENOR, MENOR, MENOR, causante=JUBILADO_ALTO)

    assert resultado.prorrata_aplicada
    assert [p[2] for p in partes(resultado)] == [
        "1358529.92",
        "543411.97",
        "543411.97",
        "543411.96",
    ]
    assert resultado.total_pensiones == MAXIMO
    assert not any(a.startswith("La suma de las partes") for a in resultado.advertencias)


def test_en_actividad_los_porcentajes_van_sobre_la_prestacion_de_referencia_sin_topes(noviembre):
    """Art. 98 ap. 2: 0,70 × $ 9.000.000 = $ 6.300.000 es la referencia, sin topes.

    La cónyuge sola tiene el 70 %: $ 4.410.000, que se acota al máximo ($ 2.988.765,82). Acotar
    antes la referencia daba $ 2.092.136,07 (#83).
    """
    causante = Causante(
        "en_actividad", condicion_aportante="regular", ingreso_base=Decimal("9000000")
    )
    resultado = calcular(noviembre, CONYUGE, causante=causante)

    assert resultado.haber_base == Decimal("6300000.00")
    base = next(p for p in resultado.trazabilidad if p.paso == "Haber base")
    assert base.formula == (
        "Prestación de referencia del causante, sin topes: 0,70 × $ 9.000.000,00 "
        "(aportante regular)"
    )
    assert base.norma == "Ley 24.241 arts. 97 y 98 ap. 2"
    assert not any(p.paso == "Haber base con topes" for p in resultado.trazabilidad)
    assert paso_grupo(resultado).formula == (
        "70 % × $ 6.300.000,00 = $ 4.410.000,00; mín($ 2.988.765,82; máx($ 444.158,46; "
        "$ 4.410.000,00))"
    )
    assert partes(resultado) == [("70", "70", "2988765.82")]


def test_en_actividad_debajo_del_piso_cobra_el_minimo(noviembre):
    causante = Causante(
        "en_actividad", condicion_aportante="regular", ingreso_base=Decimal("100000")
    )
    resultado = calcular(noviembre, CONYUGE, causante=causante)

    assert resultado.haber_base == Decimal("70000.00")  # la referencia, sin el mínimo
    assert partes(resultado) == [("70", "70", "444158.46")]  # la pensión del grupo sube al mínimo


# --- Solicitudes incoherentes -----------------------------------------------------------------


@pytest.mark.parametrize(
    ("causante", "mensaje"),
    [
        (Causante("jubilado"), "Falta el haber"),
        (Causante("jubilado", haber=Decimal(1), ingreso_base=Decimal(1)), "no corresponde"),
        (Causante("jubilado", haber=Decimal(0)), "mayor que cero"),
        (Causante("en_actividad", haber=Decimal(1)), "no corresponde informar el haber"),
        (Causante("en_actividad", ingreso_base=Decimal(1)), "Falta la condición de aportante"),
        (
            Causante("en_actividad", condicion_aportante="regular"),
            "remuneraciones o el ingreso base",
        ),
    ],
)
def test_causante_incoherente(noviembre, causante, mensaje):
    with pytest.raises(ErrorDeSolicitud, match=mensaje):
        calcular(noviembre, CONYUGE, causante=causante)


@pytest.mark.parametrize(
    ("beneficiarios", "mensaje"),
    [
        ((CONYUGE, Beneficiario("conviviente", anios_convivencia=6)), "más de un cónyuge"),
        ((Beneficiario("hijo"),), "le falta la fecha de nacimiento"),
        ((Beneficiario("conviviente"),), "le faltan los años de convivencia"),
        ((), "beneficiarios"),
    ],
)
def test_beneficiarios_incoherentes(noviembre, beneficiarios, mensaje):
    with pytest.raises(ErrorDeSolicitud, match=mensaje):
        calcular(noviembre, *beneficiarios)


# --- Suplemento del art. 125 bis y bono (T-45, #110) ------------------------------------------


def con_garantias(noviembre, *beneficiarios, causante=JUBILADO, otras_prestaciones=None):
    smvm, bono = cargar_smvm().vigente("2026-11"), cargar_bonos().de("2026-11")
    solicitud = SolicitudPension(
        "2026-11", FALLECIMIENTO, causante, tuple(beneficiarios), otras_prestaciones
    )
    return calcular_pension(solicitud, noviembre, smvm=smvm, bono=bono)


def test_el_grupo_es_un_unico_titular_para_el_bono(noviembre):
    """Mínimo repartido entre cónyuge e hijo: el grupo cobra el bono completo, no cada uno."""
    r = con_garantias(noviembre, CONYUGE, MENOR, causante=JUBILADO_MINIMO)
    datos = r.a_contrato()

    assert r.garantias.bono.haber_considerado == MINIMO
    assert r.garantias.bono.monto == Decimal("70000.00")
    assert [b["bono_previsional"] for b in datos["beneficiarios"]] == ["50000.00", "20000.00"]
    assert datos["total_mensual"] == "514158.46"
    assert errores_contra("PensionResultado", datos) == []


def test_la_pension_de_un_jubilado_sin_moratoria_tiene_el_suplemento(noviembre):
    causante = Causante("jubilado", haber=Decimal("700000.00"), accedio_sin_moratoria=True)
    r = con_garantias(noviembre, CONYUGE, causante=causante)

    assert r.garantias.suplemento.aplica
    assert r.garantias.suplemento.monto == 0  # el 82 % del SMVM queda debajo del mínimo


def test_sin_accedio_sin_moratoria_la_pension_no_tiene_el_suplemento(noviembre):
    r = con_garantias(noviembre, CONYUGE)

    assert not r.garantias.suplemento.aplica
    assert r.garantias.suplemento.formula == SIN_SUPLEMENTO["jubilado"]


@pytest.mark.parametrize(
    ("condicion", "aplica"), [("regular", True), ("irregular_con_derecho", False)]
)
def test_en_actividad_el_suplemento_sigue_la_condicion_de_aportante(noviembre, condicion, aplica):
    causante = Causante("en_actividad", condicion_aportante=condicion, ingreso_base=Decimal("1e6"))
    r = con_garantias(noviembre, CONYUGE, causante=causante)

    assert r.garantias.suplemento.aplica is aplica


def test_sin_beneficiarios_con_derecho_no_hay_garantias(noviembre):
    datos = con_garantias(noviembre, MAYOR).a_contrato()

    assert "suplemento_smvm" not in datos and "bono_previsional" not in datos
    assert datos["total_mensual"] == "0.00"
    assert "bono_previsional" not in datos["beneficiarios"][0]


def test_el_bono_se_reparte_al_centavo_sin_perder_centavos(noviembre):
    """El mínimo entre tres hijos: $ 70.000 / 3 no es exacto y las partes suman el bono."""
    r = con_garantias(noviembre, MENOR, MENOR, MENOR, causante=JUBILADO_MINIMO)
    bonos = [b["bono_previsional"] for b in r.a_contrato()["beneficiarios"]]

    assert r.garantias.bono.monto == Decimal("70000.00")
    assert bonos == ["23333.34", "23333.33", "23333.33"]  # el centavo va a la primera parte
    assert sum(map(Decimal, bonos)) == r.garantias.bono.monto


def test_el_suplemento_se_reparte_al_centavo_sin_perder_centavos(noviembre):
    """Un haber debajo del 82 % del SMVM (criterio de reparto proporcional, #110)."""
    causante = Causante("jubilado", haber=Decimal("100000.00"), accedio_sin_moratoria=True)
    r = con_garantias(noviembre, MENOR, MENOR, MENOR, causante=causante)
    suplementos = [Decimal(b["suplemento_smvm"]) for b in r.a_contrato()["beneficiarios"]]

    assert sum(suplementos) == r.garantias.suplemento.monto


def test_otras_prestaciones_del_unico_beneficiario_entran_en_el_h_del_bono(noviembre):
    """Concurrencia: la cónyuge cobra el mínimo de pensión y $ 30.000 de jubilación propia."""
    r = con_garantias(
        noviembre, CONYUGE, MAYOR, causante=JUBILADO_MINIMO, otras_prestaciones=Decimal("30000")
    )

    assert r.garantias.bono.haber_considerado == MINIMO + 30000
    assert r.garantias.bono.monto == Decimal("40000.00")
    assert "(otras prestaciones)" in r.garantias.bono.formula
    assert AVISO_CONCURRENCIA not in r.advertencias  # el hijo mayor no tiene derecho


def test_otras_prestaciones_con_varios_beneficiarios_con_derecho_es_un_error(noviembre):
    with pytest.raises(ErrorDeSolicitud, match="un beneficiario con derecho y hay 2"):
        con_garantias(
            noviembre, CONYUGE, MENOR, causante=JUBILADO_MINIMO, otras_prestaciones=Decimal(0)
        )


def test_otras_prestaciones_negativas_en_la_pension_son_un_error(noviembre):
    with pytest.raises(ErrorDeSolicitud, match="otras prestaciones no puede ser negativo"):
        con_garantias(noviembre, CONYUGE, otras_prestaciones=Decimal("-0.01"))


def test_con_varios_beneficiarios_con_derecho_advierte_la_concurrencia(noviembre):
    varios = con_garantias(noviembre, CONYUGE, MENOR, causante=JUBILADO_MINIMO)
    sin_bono = calcular(noviembre, CONYUGE, MENOR, causante=JUBILADO_MINIMO)

    assert varios.advertencias[-1] == AVISO_CONCURRENCIA
    assert AVISO_CONCURRENCIA not in sin_bono.advertencias  # sin bono informado no hay aviso
