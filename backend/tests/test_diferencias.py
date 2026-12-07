"""Diferencias entre documentos del motor (T-62, #205): la lógica pura de `api/diferencias.py`."""

from api.diferencias import (
    cambios,
    diferencia,
    diferencias_de_datos,
    diferencias_de_meses,
    diferencias_de_pasos,
    diferencias_de_respuesta,
    total_principal,
)


def _paso(nombre: str, valor: str, unidad: str = "pesos", formula: str = "f") -> dict:
    return {"paso": nombre, "valor": valor, "unidad": unidad, "formula": formula, "norma": "n"}


# --- Valores ----------------------------------------------------------------------------------


def test_la_diferencia_es_exacta_y_viaja_como_texto():
    assert diferencia("1253182.22", "1254182.20") == "999.98"
    assert diferencia("0.10", "0.30") == "0.20"  # con float daría 0.19999999999999998
    assert diferencia("1.0193", "1.02") == "0.0007"
    assert diferencia(360, 348) == "-12"


def test_sin_diferencia_entre_valores_que_no_son_numeros():
    assert diferencia("2024-06", "2023-12") is None  # un período no es un número
    assert diferencia("20123456789", "20123456780") is None  # un CUIL tampoco
    assert diferencia(True, False) is None
    assert diferencia("1000.00", None) is None


def test_uno_y_verdadero_no_son_lo_mismo():
    assert cambios({"x": 1}, {"x": True}) == [
        {"ruta": "x", "tipo": "cambiado", "antes": 1, "despues": True}
    ]


# --- Documentos ---------------------------------------------------------------------------------


def test_un_campo_que_cambia_dentro_de_una_lista():
    antes = {"tramos_sentencia": [{"desde": "2021-01", "hasta": "2024-06", "formula": "ley_27426"}]}
    despues = {
        "tramos_sentencia": [{"desde": "2021-01", "hasta": "2023-12", "formula": "ley_27426"}]
    }

    assert cambios(antes, despues) == [
        {
            "ruta": "tramos_sentencia[0].hasta",
            "tipo": "cambiado",
            "antes": "2024-06",
            "despues": "2023-12",
        }
    ]


def test_lo_que_se_agrega_entero_va_campo_por_campo():
    resultado = cambios(
        {"haber": "1000.00"},
        {"haber": "1000.00", "tramos_sentencia": [{"desde": "2021-01", "formula": "legal"}]},
    )

    assert resultado == [
        {
            "ruta": "tramos_sentencia[0].desde",
            "tipo": "agregado",
            "antes": None,
            "despues": "2021-01",
        },
        {
            "ruta": "tramos_sentencia[0].formula",
            "tipo": "agregado",
            "antes": None,
            "despues": "legal",
        },
    ]


def test_una_lista_vacia_que_aparece_es_una_hoja():
    assert cambios({}, {"pagos": []}) == [
        {"ruta": "pagos", "tipo": "agregado", "antes": None, "despues": []}
    ]


def test_los_meses_de_una_lista_se_emparejan_por_periodo():
    """Un mes agregado en medio no corre los demás: solo cambia lo que cambió."""
    antes = {
        "cobrado": [
            {"periodo": "2024-02", "monto": "132470.97"},
            {"periodo": "2024-04", "monto": "170000.00"},
        ]
    }
    despues = {
        "cobrado": [
            {"periodo": "2024-02", "monto": "132470.97"},
            {"periodo": "2024-03", "monto": "168476.58"},
            {"periodo": "2024-04", "monto": "170500.00"},
        ]
    }

    assert cambios(antes, despues) == [
        {
            "ruta": "cobrado[2024-03].periodo",
            "tipo": "agregado",
            "antes": None,
            "despues": "2024-03",
        },
        {
            "ruta": "cobrado[2024-03].monto",
            "tipo": "agregado",
            "antes": None,
            "despues": "168476.58",
        },
        {
            "ruta": "cobrado[2024-04].monto",
            "tipo": "cambiado",
            "antes": "170000.00",
            "despues": "170500.00",
            "diferencia": "500.00",
        },
    ]


def test_sin_clave_unica_se_emparejan_por_contenido():
    servicio = {"desde": "1990-01-01", "hasta": "1999-12-31", "tipo": "dependencia"}
    otro = {"desde": "2000-01-01", "hasta": "2009-12-31", "tipo": "dependencia"}
    nuevo = {"desde": "1995-01-01", "hasta": "1996-12-31", "tipo": "autonomo"}

    resultado = cambios({"servicios": [servicio, otro]}, {"servicios": [servicio, nuevo, otro]})

    assert {c["ruta"] for c in resultado} == {
        "servicios[1].desde",
        "servicios[1].hasta",
        "servicios[1].tipo",
    }
    assert {c["tipo"] for c in resultado} == {"agregado"}


def test_las_remuneraciones_repetidas_en_un_mes_no_rompen_el_emparejamiento():
    """Dos empleos el mismo mes: `periodo` se repite y la lista se compara por contenido."""
    antes = [
        {"periodo": "2020-01", "monto": "100.00"},
        {"periodo": "2020-01", "monto": "50.00"},
        {"periodo": "2020-02", "monto": "100.00"},
    ]
    despues = [antes[0], {"periodo": "2020-01", "monto": "60.00"}, antes[2]]

    assert cambios({"r": antes}, {"r": despues}) == [
        {
            "ruta": "r[1].monto",
            "tipo": "cambiado",
            "antes": "50.00",
            "despues": "60.00",
            "diferencia": "10.00",
        }
    ]


def test_las_advertencias_se_comparan_como_conjunto():
    antes = {"advertencias": ["Uno.", "Dos."]}
    despues = {"advertencias": ["Dos.", "Tres."]}

    assert cambios(antes, despues) == [
        {"ruta": "advertencias[]", "tipo": "quitado", "antes": "Uno.", "despues": None},
        {"ruta": "advertencias[]", "tipo": "agregado", "antes": None, "despues": "Tres."},
    ]
    assert cambios({"advertencias": ["A", "B"]}, {"advertencias": ["B", "A"]}) == []


def test_un_valor_que_pasa_de_objeto_a_texto():
    resultado = cambios({"x": {"monto": "1.00"}}, {"x": "nada"})

    assert resultado == [
        {"ruta": "x.monto", "tipo": "quitado", "antes": "1.00", "despues": None},
        {"ruta": "x", "tipo": "agregado", "antes": None, "despues": "nada"},
    ]


# --- Pasos, meses y total -----------------------------------------------------------------------


def test_los_pasos_se_emparejan_por_nombre():
    antes = [_paso("PBU", "300.00"), _paso("PC", "500.00"), _paso("PAP", "200.00")]
    despues = [_paso("PBU", "300.00"), _paso("PC", "520.00", formula="g"), _paso("PAP", "200.00")]

    pasos, iguales = diferencias_de_pasos(antes, despues)

    assert iguales == 2
    assert pasos == [
        {
            "paso": "PC",
            "tipo": "cambiado",
            "antes": antes[1],
            "despues": despues[1],
            "campos": ["valor", "formula"],
            "diferencia": "20.00",
        }
    ]


def test_un_paso_quitado_queda_donde_estaba():
    antes = [_paso("Uno", "1.00"), _paso("Dos", "2.00"), _paso("Tres", "3.00")]
    despues = [_paso("Uno", "1.00"), _paso("Tres", "3.50"), _paso("Cuatro", "4.00")]

    pasos, iguales = diferencias_de_pasos(antes, despues)

    assert iguales == 1
    assert [(p["paso"], p["tipo"]) for p in pasos] == [
        ("Dos", "quitado"),
        ("Tres", "cambiado"),
        ("Cuatro", "agregado"),
    ]
    assert pasos[0]["campos"] == [] and pasos[0]["despues"] is None


def test_los_pasos_repetidos_se_emparejan_en_orden():
    antes = [_paso("Movilidad", "1.00"), _paso("Movilidad", "2.00")]
    despues = [_paso("Movilidad", "1.00"), _paso("Movilidad", "2.50")]

    pasos, iguales = diferencias_de_pasos(antes, despues)

    assert iguales == 1
    assert [p["antes"]["valor"] for p in pasos] == ["2.00"]


def test_un_paso_de_texto_no_lleva_diferencia():
    pasos, _ = diferencias_de_pasos(
        [_paso("Ajustes", "16", "texto")], [_paso("Ajustes", "12", "texto")]
    )

    assert "diferencia" not in pasos[0]
    assert pasos[0]["campos"] == ["valor"]


def test_los_meses_que_cambian_aparecen_y_quedan_contados_los_iguales():
    antes = [
        {"periodo": "2024-01", "haber": "100.00"},
        {"periodo": "2024-02", "haber": "110.00"},
        {"periodo": "2024-03", "haber": "120.00"},
    ]
    despues = [
        {"periodo": "2024-02", "haber": "110.00"},
        {"periodo": "2024-03", "haber": "125.00"},
        {"periodo": "2024-04", "haber": "130.00"},
    ]

    meses, iguales = diferencias_de_meses(antes, despues)

    assert iguales == 1
    assert meses == [
        {
            "periodo": "2024-01",
            "tipo": "quitado",
            "campos": [{"ruta": "haber", "tipo": "quitado", "antes": "100.00", "despues": None}],
        },
        {
            "periodo": "2024-03",
            "tipo": "cambiado",
            "campos": [
                {
                    "ruta": "haber",
                    "tipo": "cambiado",
                    "antes": "120.00",
                    "despues": "125.00",
                    "diferencia": "5.00",
                }
            ],
        },
        {
            "periodo": "2024-04",
            "tipo": "agregado",
            "campos": [{"ruta": "haber", "tipo": "agregado", "antes": None, "despues": "130.00"}],
        },
    ]


def test_el_total_principal_de_cada_calculo():
    assert total_principal(
        "liquidacion", {"totales": {"total": "1.00"}}, {"totales": {"total": "3.50"}}
    ) == {
        "ruta": "totales.total",
        "antes": "1.00",
        "despues": "3.50",
        "diferencia": "2.50",
    }
    assert (
        total_principal("movilidad", {"haber_final": "2.00"}, {"haber_final": "2.00"})["diferencia"]
        == "0.00"
    )
    assert (
        total_principal("pension", {"total_pensiones": "9.00"}, {"total_pensiones": "8.00"})["ruta"]
        == "total_pensiones"
    )
    assert total_principal("moratoria", {}, {}) is None


def test_la_respuesta_separa_trazabilidad_y_meses_del_resto():
    antes = {
        "haber_final": "100.00",
        "meses": [{"periodo": "2026-11", "haber": "100.00"}],
        "trazabilidad": [_paso("Haber", "100.00")],
    }
    despues = {
        "haber_final": "101.00",
        "meses": [{"periodo": "2026-11", "haber": "101.00"}],
        "trazabilidad": [_paso("Haber", "101.00")],
    }

    respuesta = diferencias_de_respuesta("movilidad", antes, despues)

    assert [c["ruta"] for c in respuesta["campos"]] == ["haber_final"]
    assert [p["paso"] for p in respuesta["pasos"]] == ["Haber"]
    assert [m["periodo"] for m in respuesta["meses"]] == ["2026-11"]
    assert respuesta["igual"] is False and respuesta["total"]["diferencia"] == "1.00"


# --- Datos ------------------------------------------------------------------------------------


def _tabla(archivo: str, sha: str, filas: int = 10) -> dict:
    return {
        "archivo": archivo,
        "sha256": sha * 64,
        "filas": filas,
        "desde": "2024-07",
        "hasta": "2026-12",
    }


def test_las_tablas_que_cambiaron_entre_dos_manifiestos():
    antes = [_tabla("a.csv", "1"), _tabla("b.csv", "2"), _tabla("c.csv", "3")]
    despues = [_tabla("a.csv", "1"), _tabla("b.csv", "4", filas=11), _tabla("d.csv", "5")]

    datos = diferencias_de_datos("sha256:x", "sha256:y", antes, despues)

    assert datos["igual"] is False and datos["conocidas"] is True
    assert [(t["archivo"], t["cambio"]) for t in datos["tablas"]] == [
        ("b.csv", "modificada"),
        ("c.csv", "quitada"),
        ("d.csv", "agregada"),
    ]
    assert datos["tablas"][1]["despues"] is None and datos["tablas"][2]["antes"] is None


def test_con_la_misma_huella_los_datos_son_iguales_sin_mirar_tablas():
    assert diferencias_de_datos("sha256:x", "sha256:x", None, None) == {
        "igual": True,
        "conocidas": True,
        "tablas": [],
    }
    assert diferencias_de_datos("sha256:x", "sha256:y", None, [])["conocidas"] is False
