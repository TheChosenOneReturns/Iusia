"""Lo cobrado en un mes, desde los renglones del recibo de ANSES (E2-02)."""

import random
from decimal import Decimal

import pytest
from motor import criterios
from motor.recibo import (
    DESTINOS,
    REGLAS,
    ConceptoDelRecibo,
    SolicitudRecibo,
    clasificar,
    leer_recibo,
    normalizar,
)

from tests.contrato import contrato, ejemplo, errores_contra, sin_criterios

EJEMPLOS = ("recibo", "recibo-para-revisar")


def concepto(descripcion, monto, signo="suma", destino=None, codigo=None):
    return ConceptoDelRecibo(descripcion, Decimal(monto), signo, codigo, destino)


def leer(*conceptos, neto=None, periodo="2026-11"):
    neto = None if neto is None else Decimal(neto)
    return leer_recibo(SolicitudRecibo(periodo, conceptos, neto), "2026-12").a_contrato()


# --- Contrato ---------------------------------------------------------------------------------


@pytest.mark.parametrize("nombre", EJEMPLOS)
def test_los_ejemplos_salen_exactos(cliente, nombre):
    solicitud = ejemplo(f"{nombre}.solicitud.json")

    respuesta = cliente.post("/v1/recibo", json=solicitud)

    assert respuesta.status_code == 200
    assert respuesta.json() == ejemplo(f"{nombre}.resultado.json")
    assert errores_contra("ReciboResultado", respuesta.json()) == []
    assert respuesta.headers["X-Iusia-Motor"]


def test_lo_cobrado_entra_en_la_liquidacion(cliente):
    """El `cobrado` de la respuesta se puede mandar sin tocar."""
    cobrado = cliente.post("/v1/recibo", json=ejemplo("recibo.solicitud.json")).json()["cobrado"]

    respuesta = cliente.post(
        "/v1/liquidacion",
        json={
            "haber_inicial_judicial": "700000.00",
            "periodo_alta": "2026-11",
            "fecha_reclamo": "2026-12-01",
            "fecha_liquidacion": "2026-12-15",
            "cobrado": [cobrado],
        },
    )

    assert respuesta.status_code == 200, respuesta.text
    mes = respuesta.json()["meses"][0]
    assert mes["haber_cobrado"] == cobrado["monto"] == "608182.22"


@pytest.mark.parametrize(
    ("cambio", "campo"),
    [
        ({"conceptos": []}, "conceptos"),
        ({"periodo": "2026-13"}, "periodo"),
        ({"neto": "565016"}, "neto"),
        ({"conceptos": [{"descripcion": "PBU", "monto": "-1.00", "signo": "suma"}]}, "monto"),
        ({"conceptos": [{"descripcion": "", "monto": "1.00", "signo": "suma"}]}, "descripcion"),
        ({"conceptos": [{"descripcion": "PBU", "monto": "1.00"}]}, "signo"),
        (
            {
                "conceptos": [
                    {
                        "descripcion": "PBU",
                        "monto": "1.00",
                        "signo": "suma",
                        "destino": "sin_clasificar",
                    }
                ]
            },
            "destino",
        ),
    ],
)
def test_una_solicitud_invalida_dice_que_dato_corregir(cliente, cambio, campo):
    respuesta = cliente.post("/v1/recibo", json=ejemplo("recibo.solicitud.json") | cambio)

    assert respuesta.status_code == 422
    assert campo in respuesta.json()["detalles"][0]["campo"]


def test_los_destinos_son_los_del_contrato():
    esquemas = contrato()["components"]["schemas"]

    assert tuple(esquemas["DestinoConcepto"]["enum"]) == DESTINOS
    assert tuple(esquemas["TotalesRecibo"]["required"]) == DESTINOS


# --- Clasificación ----------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("descripcion", "signo", "destino"),
    [
        # Los nombres que usa ANSES en su página del recibo.
        ("Prestación Básica Universal (PBU)", "suma", "haber_ordinario"),
        ("Prestación Compensatoria (PC)", "suma", "haber_ordinario"),
        ("Prestación Adicional por Permanencia (PAP)", "suma", "haber_ordinario"),
        ("Reparación Histórica", "suma", "sin_clasificar"),
        ("Prestación anual complementaria", "suma", "aguinaldo"),
        ("Bono extraordinario previsional", "suma", "subsidios"),
        ("Ayuda económica previsional", "suma", "subsidios"),
        ("Retro Suplemento dinerario", "suma", "suplemento"),
        ("Bonificación por zona austral", "suma", "zona_austral"),
        ("Complemento al haber mínimo", "suma", "haber_ordinario"),
        ("Asignación por hijo", "suma", "asignaciones"),
        ("Asignación por cónyuge", "suma", "asignaciones"),
        ("Aguinaldo Reparación Histórica", "suma", "aguinaldo"),
        ("Obra social", "resta", "descuentos"),
        ("Descuento prestación anual complementaria", "resta", "descuentos"),
        ("Créditos ANSES", "resta", "descuentos"),
        ("Cuota moratoria", "resta", "descuentos"),
        ("Retroactivo cuotas moratoria", "resta", "descuentos"),
        ("Ajuste cuota moratoria", "resta", "descuentos"),
        ("Impuesto a las Ganancias", "resta", "descuentos"),
        # Abreviaturas y variantes.
        ("P.B.U", "suma", "haber_ordinario"),
        ("P. B. U. - LEY 24.241", "suma", "haber_ordinario"),
        ("P.C – PRESTACIÓN COMPENSATORIA", "suma", "haber_ordinario"),
        ("PRESTACIÓN ADIC.P/PERMANENC- LEY 24241", "suma", "haber_ordinario"),
        ("DIFERENCIA AL HABER MÍNIMO", "suma", "haber_ordinario"),
        ("COMPL. A LA MINIMA", "suma", "haber_ordinario"),
        ("HABER MENSUAL", "suma", "haber_ordinario"),
        ("PRESTACIÓN POR EDAD AVANZADA", "suma", "haber_ordinario"),
        ("RETIRO TRANSITORIO POR INVALIDEZ", "suma", "haber_ordinario"),
        ("PENSIÓN POR FALLECIMIENTO", "suma", "haber_ordinario"),
        ("PENSIÓN UNIVERSAL PARA EL ADULTO MAYOR", "suma", "haber_ordinario"),
        ("S.A.C.", "suma", "aguinaldo"),
        ("AGUINALDO DE LA DIFERENCIA AL HABER MINIMO", "suma", "aguinaldo"),
        ("RETROACTIVO PRESTACIÓN ANUAL COMPLEMENTARIA", "suma", "retroactivos"),
        ("RETROACTIVO PRESTACIÓN BÁSICA UNIVERSAL", "suma", "retroactivos"),
        ("RETROACTIVIDAD POR SENTENCIA JUDICIAL", "suma", "retroactivos"),
        ("ASIGNACIÓN FAMILIAR BONIFICACIÓN ZONA AUSTRAL", "suma", "asignaciones"),
        # La quita baja el haber; no es un descuento.
        ("LEY 24.463 ART. 9", "resta", "haber_ordinario"),
        ("DESCUENTO LEY 24463 ART.9 INC.3", "resta", "haber_ordinario"),
        ("TOPE HABER MÁXIMO", "resta", "haber_ordinario"),
    ],
)
def test_cada_concepto_va_a_su_lugar(descripcion, signo, destino):
    assert clasificar(descripcion, signo)[0] == destino


@pytest.mark.parametrize(
    ("descripcion", "signo", "motivo"),
    [
        ("ENTIDAD FICTICIA 0123", "resta", "una quita del haber"),
        ("MOVILIDAD LEY 26.417", "suma", "No está entre los conceptos"),
        ("SUBSIDIO POR FALLECIMIENTO", "suma", "No está entre los conceptos"),
        ("HABER REAJUSTADO", "suma", "ya reajustado o una suma de otros meses"),
        ("SENTENCIA JUDICIAL", "suma", "ya reajustado o una suma de otros meses"),
        ("TOTAL HABERES", "suma", "Parece un total"),
        ("Haber bruto", "suma", "Parece un total"),
        ("NETO A COBRAR", "suma", "Parece un total"),
        # El signo contrario al que define ANSES.
        ("P.B.U.", "resta", "lo define como un cobro"),
        ("RETROACTIVO PBU", "resta", "lo define como un cobro"),
        ("OBRA SOCIAL", "suma", "lo define como un descuento"),
        ("LEY 24.463 ART. 9", "suma", "lo define como un descuento"),
    ],
)
def test_lo_dudoso_queda_sin_clasificar_con_su_motivo(descripcion, signo, motivo):
    destino, explicacion, _ = clasificar(descripcion, signo)

    assert destino == "sin_clasificar"
    assert motivo in explicacion


def test_normalizar_junta_las_siglas_y_los_numeros_de_ley():
    assert normalizar("  P.B.U. – Ley 24.241 ") == "pbu ley 24241"
    assert normalizar("P. A. P.") == "pap"
    assert normalizar("Ret. Def. por Invalidez") == "ret def por invalidez"


def test_cada_motivo_es_una_frase_para_el_usuario():
    for regla in REGLAS:
        assert regla.motivo.endswith("."), regla.patron.pattern
        assert "_" not in regla.motivo


# --- Lo cobrado del mes -----------------------------------------------------------------------


def test_la_quita_baja_el_haber_y_los_descuentos_no():
    resultado = leer(
        concepto("PBU", "200000.00"),
        concepto("PAP", "3000000.00"),
        concepto("LEY 24.463 ART. 9", "211234.18", "resta"),
        concepto("OBRA SOCIAL", "166000.00", "resta"),
    )

    assert resultado["cobrado"] == {"periodo": "2026-11", "monto": "2988765.82"}
    assert resultado["totales"]["descuentos"] == "166000.00"
    assert resultado["trazabilidad"][0]["formula"] == (
        "PBU $ 200.000,00 + PAP $ 3.000.000,00 − LEY 24.463 ART. 9 $ 211.234,18"
    )


def test_el_suplemento_y_el_bono_van_aparte_y_solo_si_estan():
    resultado = leer(
        concepto("HABER MENSUAL", "171283.31"),
        concepto("RETRO SUPLEMENTO DINERARIO", "9979.33"),
        concepto("BONO EXTRAORDINARIO PREVISIONAL", "60020.67"),
        periodo="2024-04",
    )

    assert resultado["cobrado"] == {
        "periodo": "2024-04",
        "monto": "171283.31",
        "suplemento": "9979.33",
        "subsidios": "60020.67",
    }
    assert errores_contra("HaberCobrado", resultado["cobrado"]) == []


def test_lo_que_no_es_el_haber_del_mes_queda_afuera_y_se_avisa():
    resultado = leer(
        concepto("PBU", "500000.00"),
        concepto("PRESTACIÓN ANUAL COMPLEMENTARIA", "250000.00"),
        concepto("ZONA AUSTRAL", "200000.00"),
        concepto("ASIGNACIÓN POR HIJO", "50000.00"),
        concepto("RETROACTIVO PBU", "90000.00"),
        periodo="2026-06",
    )

    assert resultado["cobrado"]["monto"] == "500000.00"
    avisos = " ".join(resultado["advertencias"])
    assert "$ 90.000,00" in avisos and "pago reconocido" in avisos
    assert "$ 250.000,00" in avisos and "$ 200.000,00" in avisos


def test_un_concepto_sin_clasificar_deja_el_mes_pendiente_hasta_que_alguien_decide():
    fijo = (concepto("PBU", "500000.00"),)
    pendiente = leer(*fijo, concepto("REPARACIÓN HISTÓRICA", "80000.00"), neto="580000.00")
    incluida = leer(*fijo, concepto("REPARACIÓN HISTÓRICA", "80000.00", destino="haber_ordinario"))
    afuera = leer(*fijo, concepto("REPARACIÓN HISTÓRICA", "80000.00", destino="otros"))

    assert "cobrado" not in pendiente
    assert pendiente["a_confirmar"][0].startswith("«REPARACIÓN HISTÓRICA»: ")
    assert incluida["cobrado"]["monto"] == "580000.00"
    assert afuera["cobrado"]["monto"] == "500000.00"
    assert (
        incluida["conceptos"][1] | {"propuesto": False, "motivo": "Lo elegiste vos."}
        == (incluida["conceptos"][1])
    )


def test_confirmar_el_destino_propuesto_conserva_el_motivo():
    resultado = leer(concepto("PBU", "500000.00", destino="haber_ordinario"))

    assert resultado["conceptos"][0]["motivo"].startswith("Prestación Básica Universal")
    assert resultado["conceptos"][0]["propuesto"] is False


def test_un_total_no_se_cuenta_dos_veces():
    resultado = leer(concepto("PBU", "500000.00"), concepto("TOTAL HABERES", "500000.00"))

    assert "cobrado" not in resultado
    assert "Quitalo" in resultado["a_confirmar"][0]


@pytest.mark.parametrize(
    ("conceptos", "motivo"),
    [
        ((concepto("AGUINALDO", "1.00"),), "ningún concepto quedó como haber"),
        ((concepto("PBU", "0.00"),), "no dan un importe mayor que cero"),
        (
            (concepto("PBU", "100.00"), concepto("LEY 24.463 ART. 9", "100.00", "resta")),
            "no dan un importe mayor que cero",
        ),
        (
            (concepto("PBU", "100.00"), concepto("X", "5.00", "resta", "subsidios")),
            "El bono da un importe negativo",
        ),
    ],
)
def test_sin_un_haber_del_mes_dice_por_que(conceptos, motivo):
    resultado = leer(*conceptos)

    assert "cobrado" not in resultado
    assert motivo in resultado["a_confirmar"][0]


# --- Control de la lectura --------------------------------------------------------------------


def test_un_digito_mal_leido_no_cierra_con_el_neto():
    bien = leer(
        concepto("PBU", "500000.00"), concepto("OBRA SOCIAL", "17000.00", "resta"), neto="483000.00"
    )
    mal = leer(
        concepto("PBU", "600000.00"), concepto("OBRA SOCIAL", "17000.00", "resta"), neto="483000.00"
    )

    assert bien["control_neto"]["coincide"] and bien["a_confirmar"] == []
    assert mal["control_neto"]["diferencia"] == "-100000.00"
    assert "$ 100.000,00 de diferencia" in mal["a_confirmar"][0]


def test_sin_neto_avisa_que_no_hay_control():
    resultado = leer(concepto("PBU", "500000.00"))

    assert "control_neto" not in resultado
    assert resultado["a_confirmar"] == [
        "Sin el neto del recibo no se puede controlar que los importes estén bien leídos."
    ]


def test_un_renglon_repetido_se_avisa_una_vez():
    repetido = concepto("Crédito ANSES", "20000.00", "resta")
    resultado = leer(concepto("PBU", "500000.00"), repetido, repetido, repetido, neto="440000.00")

    assert len(resultado["a_confirmar"]) == 1
    assert "está más de una vez" in resultado["a_confirmar"][0]


def test_el_criterio_aparece_cuando_hay_haber():
    with criterios.registrar() as usados:
        leer(concepto("PBU", "1.00"))
    with criterios.registrar() as sin_haber:
        leer(concepto("AGUINALDO", "1.00"))

    assert usados == {criterios.HABER_COBRADO_DEL_RECIBO}
    assert sin_haber == set()


def test_al_azar_coincide_con_una_cuenta_hecha_aparte(cliente):
    """Importes en centavos enteros, sumados acá sin usar el motor."""
    azar = random.Random(20261219)
    nombres = {
        "haber_ordinario": [("P.B.U.", 1), ("P.A.P.", 1), ("LEY 24.463 ART. 9", -1)],
        "suplemento": [("SUPLEMENTO DINERARIO", 1)],
        "subsidios": [("BONO EXTRAORDINARIO", 1)],
        "aguinaldo": [("AGUINALDO", 1)],
        "descuentos": [("OBRA SOCIAL", -1), ("MUTUAL FICTICIA", -1)],
        "retroactivos": [("RETROACTIVO PBU", 1)],
    }
    con_haber = 0
    for _ in range(300):
        elegidos = []
        for _ in range(azar.randint(1, 12)):
            destino = azar.choice(list(nombres))
            descripcion, signo = azar.choice(nombres[destino])
            elegidos.append((destino, descripcion, signo * azar.randint(1, 400_000_000)))
        neto = sum(c for *_, c in elegidos)
        resultado = cliente.post(
            "/v1/recibo",
            json={
                "periodo": "2026-11",
                "conceptos": [
                    {
                        "descripcion": d,
                        "monto": f"{abs(c) // 100}.{abs(c) % 100:02}",
                        "signo": "suma" if c > 0 else "resta",
                    }
                    for _, d, c in elegidos
                ],
                "neto": f"{'-' if neto < 0 else ''}{abs(neto) // 100}.{abs(neto) % 100:02}",
            },
        ).json()
        esperado = {d: sum(c for e, _, c in elegidos if e == d) for d in nombres}
        for destino, centavos in esperado.items():
            signo = -1 if destino == "descuentos" else 1
            assert Decimal(resultado["totales"][destino]) * 100 == signo * centavos
        assert resultado["control_neto"]["coincide"]
        assert ("cobrado" in resultado) == (esperado["haber_ordinario"] > 0)
        if "cobrado" in resultado:
            con_haber += 1
            assert Decimal(resultado["cobrado"]["monto"]) * 100 == esperado["haber_ordinario"]
        assert errores_contra("ReciboResultado", resultado) == []
        assert sin_criterios(resultado)["version_datos"] == "2026-12"
    assert con_haber > 100
