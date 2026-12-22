"""Cada rechazo 422 le dice al usuario, en español, qué dato corregir (T-143).

`CASOS` recorre los rechazos del motor y de la API con los ejemplos del contrato: cambia un dato y
espera la ruta del que hay que corregir. `test_rechazos_en_el_codigo.py` mira los que no están acá.
"""

import copy

import pytest

from tests.contrato import (
    ejemplo,
    errores_contra,
    esquema_de_solicitud,
    existe_en_el_contrato,
)
from tests.textos import nombres_internos

QUITAR = object()
IGUAL = "el dato que se cambió"
"""El campo esperado es la ruta del primer cambio."""

RUTAS = {
    "haber-inicial": "/v1/haber-inicial",
    "fechas-de-cese": "/v1/haber-inicial/fechas-de-cese",
    "derecho": "/v1/derecho",
    "encuadre": "/v1/encuadre",
    "conciliacion": "/v1/conciliacion",
    "retiro-invalidez": "/v1/retiro-invalidez",
    "pension": "/v1/pension",
    "movilidad": "/v1/movilidad",
    "liquidacion": "/v1/liquidacion",
    "comparativo": "/v1/comparativo",
    "intereses": "/v1/intereses",
    "actualizacion": "/v1/actualizacion",
    "moratoria": "/v1/moratoria",
    "recibo": "/v1/recibo",
}
"""La operación de cada ejemplo, por el principio de su nombre."""

CERO = "0.00"
ESPECIAL = "regimen_especial"
DETALLE = "detalle_beneficio"
TRAMO = "tramos_sentencia.0"
SIMULTANEA = f"{ESPECIAL}.simultaneidad"
CARGO = {"cargo": "Cargo", "desde": "2016-03-01", "hasta": "2026-10-31", "remuneracion": "1.00"}
TITULO = ejemplo("haber-inicial-docente-titulo.solicitud.json")[ESPECIAL]["titulo_ejecucion"]
DECLARACION = {"fecha": "2010-03-01", "norma": "Res. ficticia"}
DECLARADOS = {"edad": 50, "anios_servicios": 25}
HORAS = [{"categoria": "piloto_solo", "horas": 100}]
SERVICIO = {"desde": "2000-11-01", "hasta": "2026-10-31", "tipo": "dependencia"}
ADICIONAL = {"porcentaje_mensual": "1", "sentencia": "Fallo ficticio"}
PAGO = {"periodo": "2026-09", "monto": "1.00", "concepto": "Pago"}
CALENDARIO = {"modo_promedio": "ultimos_10_anios_calendario"}


def mes(periodo: str, monto: str = "1.00") -> dict:
    return {"periodo": periodo, "monto": monto}


def tramo(desde: str, hasta: str, formula: str = "legal") -> dict:
    return {"desde": desde, "hasta": hasta, "formula": formula}


def del_regimen(**datos) -> dict:
    """Un escenario con la movilidad propia del régimen especial."""
    return {"nombre": "Con el cargo", "movilidad_regimen_especial": True} | datos


# fmt: off
CASOS: dict[str, list[tuple[dict, str | None]]] = {
    "haber-inicial": [
        ({"servicios.1.hasta": "1999-01-01"}, IGUAL),
        ({"servicios.1.hasta": "1999-01-01", "servicios.1.con_aportes": False}, IGUAL),
        ({"fecha_solicitud": "1950-01-01"}, IGUAL),
        ({"fecha_diagnostico": "2014-03-15"}, IGUAL),
        ({ESPECIAL: {}}, IGUAL),
        ({"regimen": "docente"}, ESPECIAL),
        ({"requisitos_diferenciales": DECLARADOS}, IGUAL),
        ({"actividad_diferencial": "ley_20888"}, IGUAL),
        # Un dato del servicio que no va con otro del mismo servicio.
        ({"servicios.1.regimen_moratoria": "ley_24476"}, IGUAL),
        ({"servicios.1.declaracion_insalubridad": DECLARACION}, IGUAL),
        ({"servicios.1.actividad_diferencial": "ley_20888"}, IGUAL),
        ({"servicios.1.horas_vuelo": HORAS}, IGUAL),
        ({"promedio_autonomo": "1.00"}, IGUAL),
    ],
    "haber-inicial-dos-promedios": [
        ({"promedio_actualizado": QUITAR}, IGUAL),
        ({"promedio_autonomo": "-1.00"}, IGUAL),
        ({"servicios.0.tipo": "autonomo"}, "promedio_autonomo"),
        ({"servicios.1.tipo": "dependencia"}, "promedio_autonomo"),
        ({"servicios.1.con_aportes": False}, "promedio_autonomo"),
    ],
    "haber-inicial-detalle": [
        ({"fecha_cese": "2020-10-31"}, IGUAL),
        ({"remuneraciones": []}, IGUAL),
        ({"remuneraciones": []} | CALENDARIO, IGUAL),
        ({"remuneraciones": [mes("2010-01")]} | CALENDARIO, "fecha_cese"),
        ({"remuneraciones": [mes("2026-12")]} | CALENDARIO, "fecha_cese"),
        ({"servicios.0.con_aportes": False}, "servicios"),
        ({"servicios.0.tipo": "autonomo"}, "remuneraciones"),
        ({"remuneraciones.1.tipo": "autonomo"}, "remuneraciones.1.sac"),
        ({"remuneraciones.1.sac": "9999999.00"}, IGUAL),
    ],
    "conciliacion": [
        ({DETALLE: {}}, IGUAL),
        ({f"{DETALLE}.meses.3": {"periodo": "2024-03"}}, f"{DETALLE}.meses.3.remuneracion"),
        ({f"{DETALLE}.meses.3.coeficiente": "-1.5"}, IGUAL),
        ({f"{DETALLE}.pbu": "-1.00"}, IGUAL),
        ({f"{DETALLE}.anios_pap": 71}, IGUAL),
        ({"haber_inicial.fecha_cese": "2020-10-31"}, IGUAL),
        ({"haber_inicial.regimen": "docente"}, f"haber_inicial.{ESPECIAL}"),
        ({"haber_inicial.actividad_diferencial": "ley_20888"}, IGUAL),
        ({"haber_inicial.promedio_actualizado": "1.00", "haber_inicial.promedio_autonomo": "1.00"},
         "haber_inicial.promedio_autonomo"),
    ],
    "encuadre": [
        ({"fecha_diagnostico": "2010-01-01"}, "fecha_solicitud"),
        ({"regimenes.0.datos.remuneracion_cargo": CERO}, IGUAL),
        ({"regimenes.0.datos.promedio_remuneraciones": "1.00"}, IGUAL),
        ({"regimenes.0.datos.cargos": [CARGO]}, None),
        ({"servicios.3.hasta": "2010-01-01"}, IGUAL),
        ({"servicios.1.regimen_especial": "docente"}, IGUAL),
        ({"servicios.2.moratoria": True}, "servicios.2.regimen_especial"),
        ({"servicios.2.tipo": "autonomo"}, "servicios.2.regimen_especial"),
        ({"servicios.0.frente_a_alumnos": True}, IGUAL),
        ({"servicios.0.escuela_desfavorable": True}, IGUAL),
        ({"actividad_diferencial": "ley_20888"}, IGUAL),
        ({"promedio_actualizado": QUITAR}, "remuneraciones"),
        ({"promedio_autonomo": "1.00"}, IGUAL),
    ],
    "haber-inicial-ley-27675": [
        ({"fecha_solicitud": QUITAR}, IGUAL),
        ({"fecha_diagnostico": QUITAR}, IGUAL),
        ({"fecha_diagnostico": "2026-11-01"}, IGUAL),
        ({"fecha_diagnostico": "1970-01-01"}, IGUAL),
    ],
    "haber-inicial-docente": [
        ({"prestacion": "edad_avanzada"}, IGUAL),
        ({"periodo_alta": "2004-01"}, IGUAL),
        ({f"{ESPECIAL}.promedio_remuneraciones": "1.00"}, IGUAL),
        ({f"{ESPECIAL}.remuneracion_cargo": QUITAR}, IGUAL),
        ({f"{ESPECIAL}.remuneracion_cargo": CERO}, IGUAL),
        ({f"{ESPECIAL}.cargos": [CARGO]}, None),
        ({f"{ESPECIAL}.anios_servicios_regimen": QUITAR}, IGUAL),
        ({f"{ESPECIAL}.anios_frente_a_alumnos": QUITAR}, IGUAL),
        ({f"{ESPECIAL}.anios_frente_a_alumnos": 28}, IGUAL),
        ({f"{ESPECIAL}.anios_continuos_regimen": 5}, IGUAL),
        ({f"{ESPECIAL}.anios_escuelas_desfavorables": 28}, IGUAL),
        ({f"{ESPECIAL}.ultimos_cinco_anios_en_el_pais": True}, IGUAL),
        ({f"{ESPECIAL}.ultimo_cese_en_regimen": True}, IGUAL),
        ({"regimen": "docente_universitario"}, f"{ESPECIAL}.ultimo_cese_en_regimen"),
    ],
    "haber-inicial-docente-deduccion": [
        ({f"{ESPECIAL}.cargos.1.hasta": "2019-01-01"}, IGUAL),
        ({f"{ESPECIAL}.cargos.1.hasta": "2026-11-30"}, IGUAL),
        ({f"{ESPECIAL}.cargos.1.remuneracion": CERO}, IGUAL),
        ({f"{ESPECIAL}.cargos": [CARGO | {"hasta": "2025-12-31"}]}, IGUAL),
        (  # Las filas de un cargo se miran por fecha: la que comparte meses es la primera cargada.
            {f"{ESPECIAL}.cargos": [
                CARGO | {"desde": "2020-01-01"},
                CARGO | {"desde": "2010-01-01", "hasta": "2020-01-31"},
            ]},
            f"{ESPECIAL}.cargos.0.desde",
        ),
        (
            {"regimen": "investigador", f"{ESPECIAL}.anios_frente_a_alumnos": QUITAR},
            f"{ESPECIAL}.cargos",
        ),
        (
            {f"{ESPECIAL}.cargos": [CARGO | {"desde": "2026-01-01"}], "regimen": "investigador"},
            IGUAL,
        ),
    ],
    "haber-inicial-docente-titulo": [
        ({f"{ESPECIAL}.titulo_ejecucion.fecha_firmeza": "2026-01-01"}, IGUAL),
        ({f"{ESPECIAL}.titulo_ejecucion.alcance": ["sin_deduccion", "sin_deduccion"]}, IGUAL),
    ],
    "haber-inicial-magistrado": [
        ({"fecha_cese": "2020-01-31"}, IGUAL),
        ({f"{ESPECIAL}.cargos": QUITAR}, f"{ESPECIAL}.promedio_remuneraciones"),
        ({f"{ESPECIAL}.promedio_remuneraciones": "1.00"}, None),
        ({f"{ESPECIAL}.promedio_remuneraciones": CERO, f"{ESPECIAL}.cargos": QUITAR}, IGUAL),
        (
            {
                f"{ESPECIAL}.remuneracion_cargo": CERO,
                f"{ESPECIAL}.promedio_remuneraciones": "1.00",
                f"{ESPECIAL}.cargos": QUITAR,
            },
            IGUAL,
        ),
        ({f"{ESPECIAL}.anios_continuos_regimen": 13}, IGUAL),
        ({f"{ESPECIAL}.anios_escuelas_desfavorables": 2}, IGUAL),
        ({f"{ESPECIAL}.titulo_ejecucion": TITULO}, f"{ESPECIAL}.titulo_ejecucion.alcance"),
    ],
    "haber-inicial-universitaria-simultanea": [
        (
            {"regimen": "docente", f"{ESPECIAL}.ultimo_cese_en_regimen": QUITAR},
            SIMULTANEA,
        ),
        ({f"{SIMULTANEA}.mejor_cargo.hasta": "2027-01-31"}, IGUAL),
        ({f"{SIMULTANEA}.mejor_cargo.remuneracion": CERO}, IGUAL),
        (
            {f"{SIMULTANEA}.periodos.1": {"desde": "2026-01-01", "hasta": "2026-12-31"}},
            f"{SIMULTANEA}.periodos.1.hasta",
        ),
    ],
    "haber-inicial-rural": [
        ({"actividad_diferencial": "ley_20888"}, IGUAL),
        ({"requisitos_diferenciales": DECLARADOS}, IGUAL),
        ({"servicios.1.moratoria": True}, "servicios.1.regimen_diferencial"),
        ({"servicios.1.tipo": "autonomo"}, "servicios.1.regimen_diferencial"),
        ({"servicios.0.regimen_diferencial": "rural", "servicios.0.tipo": "autonomo"}, None),
    ],
    "haber-inicial-construccion": [({"fecha_cese": "2009-03-31"}, IGUAL)],
    "haber-inicial-insalubre": [
        (
            {"actividad_diferencial": "decreto_2136_74"},
            "servicios.1.declaracion_insalubridad",
        ),
    ],
    "haber-inicial-tareas-penosas": [
        ({"actividad_diferencial": QUITAR}, IGUAL),
        ({"actividad_diferencial": "decreto_4645_72"}, IGUAL),
        ({"actividad_diferencial": "ley_20740_autonomo"}, IGUAL),
        (
            {
                "servicios.1.actividad_diferencial": "decreto_4645_72",
                "actividad_diferencial": QUITAR,
            },
            IGUAL,
        ),
        ({"requisitos_diferenciales": DECLARADOS}, IGUAL),
        (
            {
                "requisitos_diferenciales": DECLARADOS | {"edad": 70},
                "actividad_diferencial": QUITAR,
            },
            "requisitos_diferenciales.edad",
        ),
        ({"servicios.1.horas_vuelo": HORAS}, IGUAL),
    ],
    "haber-inicial-dos-diferenciales": [
        ({"servicios.1.actividad_diferencial": "ley_20740_autonomo"}, IGUAL),
        ({"servicios.2.actividad_diferencial": QUITAR}, IGUAL),
        ({"servicios.2.regimen_diferencial": "rural"}, "servicios.2.actividad_diferencial"),
        ({"servicios.2.moratoria": True}, "servicios.2.regimen_diferencial"),
        ({"servicios.1.horas_vuelo": HORAS}, IGUAL),
        ({"actividad_diferencial": "ley_20888"}, IGUAL),
        ({"requisitos_diferenciales": DECLARADOS}, IGUAL),
        (
            {
                "requisitos_diferenciales": DECLARADOS,
                "actividad_diferencial": "decreto_4257_art2_b",
            },
            IGUAL,
        ),
        (
            {
                "servicios.1.actividad_diferencial": QUITAR,
                "servicios.2.actividad_diferencial": QUITAR,
                "servicios.2.regimen_diferencial": "ceguera",
                "requisitos_diferenciales": DECLARADOS,
            },
            IGUAL,
        ),
        (
            {
                "servicios.2.regimen_diferencial": "ceguera",
                "servicios.2.actividad_diferencial": "ley_20888",
            },
            None,
        ),
    ],
    "fechas-de-cese": [
        ({"hasta": "2026-12"}, IGUAL),
        ({"hasta": "2026-04"}, "desde"),
        ({"desde": "2010-01"}, IGUAL),
        ({"haber_inicial.promedio_actualizado": "1.00"}, IGUAL),
        ({"haber_inicial.remuneraciones": []}, IGUAL),
        ({"haber_inicial.remuneraciones.0.tipo": "autonomo"}, "haber_inicial.remuneraciones"),
        ({"haber_inicial.regimen": "docente"}, f"haber_inicial.{ESPECIAL}"),
        (
            {"haber_inicial": ejemplo("haber-inicial-docente.solicitud.json")},
            "haber_inicial.regimen",
        ),
        ({"haber_inicial.servicios.0.desde": "2026-08-01"}, "desde"),
        (  # Con el cese en mayo queda afuera el segundo servicio: la posición es la cargada.
            {
                "haber_inicial.servicios.1": SERVICIO | {"desde": "2026-11-01"},
                "haber_inicial.servicios.2": SERVICIO | {"hasta": "1999-12-31"},
                "haber_inicial.servicios.1.hasta": "2026-11-27",
            },
            "haber_inicial.servicios.2.hasta",
        ),
        (  # En una fecha que no es la cargada, el cese sale del rango.
            {
                "desde": "2026-05",
                "haber_inicial.remuneraciones": [mes("2026-10", "1000.00")],
            },
            IGUAL,
        ),
    ],
    "derecho": [
        ({"fecha_evaluacion": "1950-01-01"}, IGUAL),
        ({"fecha_diagnostico": "2014-03-15"}, IGUAL),
        ({"servicios.1.hasta": "1999-01-01"}, IGUAL),
        ({"servicios.0.regimen_diferencial": "ceguera"}, "actividad_diferencial"),
        (
            {"fecha_evaluacion": "2009-03-31", "servicios.0.regimen_diferencial": "construccion"},
            IGUAL,
        ),
    ],
    "retiro-invalidez": [
        ({"porcentaje_incapacidad": "101"}, IGUAL),
        ({"remuneraciones": []}, IGUAL),
        ({"fecha_invalidez": "2010-01-31"}, "remuneraciones"),
        ({ESPECIAL: {}}, IGUAL),
        ({"regimen": "docente"}, ESPECIAL),
    ],
    "retiro-invalidez-docente": [
        ({"periodo_alta": "2004-01"}, IGUAL),
        ({f"{ESPECIAL}.en_funciones": QUITAR}, IGUAL),
        ({f"{ESPECIAL}.suplemento": "1.00"}, IGUAL),
        ({f"{ESPECIAL}.fecha_cese": "2026-10-31"}, IGUAL),
        ({f"{ESPECIAL}.promedio_remuneraciones": "1.00"}, IGUAL),
        ({f"{ESPECIAL}.remuneracion_cargo": QUITAR}, IGUAL),
        ({f"{ESPECIAL}.remuneracion_cargo": CERO}, IGUAL),
        ({f"{ESPECIAL}.cargos": [CARGO]}, None),
    ],
    "retiro-invalidez-magistrado": [
        ({"fecha_invalidez": "2019-08-20"}, IGUAL),
        ({"regimen": "servicio_exterior"}, IGUAL),
        ({f"{ESPECIAL}.fecha_cese": "2026-08-01"}, IGUAL),
        ({f"{ESPECIAL}.cargos.1.remuneracion": CERO}, IGUAL),
        ({f"{ESPECIAL}.titulo_ejecucion": TITULO}, f"{ESPECIAL}.titulo_ejecucion.alcance"),
    ],
    "pension": [
        ({"causante.haber": QUITAR}, IGUAL),
        ({"causante.haber": CERO}, IGUAL),
        ({"causante.condicion_aportante": "regular"}, IGUAL),
        ({"causante.remuneraciones": [mes("2020-01")]}, IGUAL),
        ({"causante.ingreso_base": "1.00"}, IGUAL),
        ({f"causante.{ESPECIAL}": {}}, IGUAL),
        ({"beneficiarios.2.fecha_nacimiento": QUITAR}, IGUAL),
        ({"beneficiarios.5": {"tipo": "conyuge"}}, "beneficiarios.5.tipo"),
        ({"otras_prestaciones": "1.00"}, IGUAL),
    ],
    "pension-en-actividad": [
        ({"causante.haber": "1.00"}, IGUAL),
        ({"causante.condicion_aportante": QUITAR}, IGUAL),
        ({"causante.ingreso_base": QUITAR}, "causante.remuneraciones"),
        (
            {"causante.remuneraciones": [mes("2010-01")], "causante.ingreso_base": QUITAR},
            IGUAL,
        ),
        ({"causante.accedio_sin_moratoria": True}, IGUAL),
        ({"beneficiarios.0.anios_convivencia": QUITAR}, IGUAL),
    ],
    "pension-docente": [
        ({"periodo_alta": "2004-01"}, IGUAL),
        ({"causante.regimen": "investigador"}, f"causante.{ESPECIAL}.cargos"),
        ({f"causante.{ESPECIAL}": QUITAR}, IGUAL),
        ({f"causante.{ESPECIAL}.promedio_remuneraciones": "1.00"}, IGUAL),
        ({f"causante.{ESPECIAL}.cargos.1.hasta": "2026-10-16"}, IGUAL),
    ],
    "pension-magistrado": [
        ({"fecha_fallecimiento": "2019-10-15"}, IGUAL),
        ({"causante.regimen": "docente"}, f"causante.{ESPECIAL}.suplemento"),
        *(
            ({f"causante.{ESPECIAL}": {dato: valor}}, f"causante.{ESPECIAL}.{dato}")
            for dato, valor in (
                ("suplemento", CERO),
                ("en_funciones", True),
                ("promedio_remuneraciones", "1.00"),
                ("cargos", [CARGO]),
                ("fecha_cese", "2026-10-15"),
            )
        ),
        *(
            (
                {f"causante.{ESPECIAL}": {"titulo_ejecucion": TITULO | {"alcance": [alcance]}}},
                f"causante.{ESPECIAL}.titulo_ejecucion.alcance",
            )
            for alcance in ("sin_deduccion", "sin_tope_maximo")
        ),
    ],
    "movilidad": [
        ({"periodo_hasta": "2026-09"}, IGUAL),
        (
            {ESPECIAL: {
                "regimen": "docente", "haber_general_inicial": "1.00",
                "remuneraciones_cargo": [mes("2026-10")] * 2,
            }},
            f"{ESPECIAL}.remuneraciones_cargo.1.periodo",
        ),
    ],
    "movilidad-titulo": [
        ({f"{TRAMO}.hasta": "1993-12"}, IGUAL),
        ({f"{TRAMO}.norma": "  "}, IGUAL),
        ({f"{TRAMO}.fuente": QUITAR}, IGUAL),
        ({f"{TRAMO}.formula": "ley_27426"}, f"{TRAMO}.ajustes"),
        ({f"{TRAMO}.indice_badaro": "indec"}, IGUAL),
        ({f"{TRAMO}.ajustes.0.periodo": "1996-01"}, IGUAL),
        ({f"{TRAMO}.ajustes.0.porcentaje": "-1"}, IGUAL),
        (
            {f"{TRAMO}.ajustes.1": {"periodo": "1994-04", "porcentaje": "1"}},
            f"{TRAMO}.ajustes.1.periodo",
        ),
    ],
    "movilidad-badaro": [
        ({f"{TRAMO}.hasta": "2007-12"}, IGUAL),
        ({f"{TRAMO}.desde": "2001-01"}, IGUAL),
        # Los tramos se miran por fecha: el que se superpone es el primero de la solicitud.
        ({"tramos_sentencia.1": tramo("2001-01", "2002-06")}, f"{TRAMO}.desde"),
    ],
    "movilidad-docente": [
        ({"periodo_base": "2004-01"}, IGUAL),
        ({"tramos_sentencia": [tramo("2026-03", "2026-04")]}, IGUAL),
        ({f"{ESPECIAL}.haber_general_inicial": CERO}, IGUAL),
        ({f"{ESPECIAL}.haber_regimen_inicial": "1.00"}, IGUAL),
        ({f"{ESPECIAL}.remuneraciones_cargo.1.periodo": "2026-01"}, IGUAL),
        ({f"{ESPECIAL}.remuneraciones_cargo.2.monto": CERO}, IGUAL),
        ({f"{ESPECIAL}.remuneraciones_cargo.0.periodo": "2026-03"}, IGUAL),
        ({f"{ESPECIAL}.remuneraciones_cargo.2.periodo": "2026-09"}, IGUAL),
    ],
    "movilidad-magistrado": [
        ({f"{ESPECIAL}.haber_regimen_inicial": QUITAR}, IGUAL),
        ({f"{ESPECIAL}.haber_regimen_inicial": CERO}, IGUAL),
        ({f"{ESPECIAL}.deduccion": False}, IGUAL),
    ],
    "liquidacion": [
        ({"haber_inicial_judicial": CERO}, IGUAL),
        ({"fecha_reclamo": "2026-12-01"}, IGUAL),
        ({"cobrado.0.monto": "-1.00"}, IGUAL),
        ({"cobrado.1": mes("2026-09", "2000000.00")}, "cobrado.1.periodo"),
        ({"cobrado.1": mes("2026-08")}, "cobrado.1.periodo"),
        ({"cobrado.1": mes("2026-12")}, "cobrado.1.periodo"),
        ({"cobrado.1": mes("2026-11")}, "cobrado"),
        ({"pagos_reconocidos": [PAGO, PAGO]}, "pagos_reconocidos.1.periodo"),
        (
            {"pagos_reconocidos": [PAGO | {"periodo": "2026-08"}]},
            "pagos_reconocidos.0.periodo",
        ),
        ({"pagos_reconocidos": [PAGO | {"monto": CERO}]}, "pagos_reconocidos.0.monto"),
        ({"pagos_reconocidos": [PAGO | {"concepto": " "}]}, "pagos_reconocidos.0.concepto"),
        ({"adicional_titulo": ADICIONAL, "tasa": "arca_resarcitorio"}, IGUAL),
    ],
    "liquidacion-pagos": [
        ({"pagos_a_cuenta.1.monto": CERO}, IGUAL),
        ({"pagos_a_cuenta.1.fecha": "2026-12-01"}, IGUAL),
        ({"pagos_a_cuenta.1.fecha": "2025-12-01"}, IGUAL),
    ],
    "liquidacion-galleta": [
        ({"cobrado.2.subsidios": "-1.00"}, IGUAL),
        ({f"{TRAMO}.hasta": "2020-12"}, IGUAL),
    ],
    "liquidacion-docente": [
        # La movilidad de la sentencia empieza en el alta: su mes base no es un dato aparte.
        ({"periodo_alta": "2004-06"}, IGUAL),
        ({"tope_declarado_inconstitucional": True}, IGUAL),
        ({f"{ESPECIAL}.remuneraciones_cargo.1.monto": CERO}, IGUAL),
    ],
    "comparativo": [
        ({"fecha_reclamo": "2026-12-01"}, IGUAL),
        ({"fecha_liquidacion": "2014-06-30", "fecha_reclamo": "2014-01-01"}, IGUAL),
        ({"remuneraciones_cargo": [mes("2015-09")]}, IGUAL),
        ({"haber_inicial.servicios.1.hasta": "1990-01-01"}, IGUAL),
        ({"haber_inicial.actividad_diferencial": "ley_20888"}, IGUAL),
        ({"escenarios": [{"nombre": n} for n in "ABA"]}, "escenarios.2.nombre"),
        (
            {"escenarios": [{"nombre": "A"}, del_regimen()]},
            "escenarios.1.movilidad_regimen_especial",
        ),
        (
            {"escenarios": [
                {"nombre": "A"},
                {"nombre": "B", "tramos_sentencia": [tramo("2021-01", "2020-01")]},
            ]},
            "escenarios.1.tramos_sentencia.0.hasta",
        ),
        ({"cobrado": [mes("2014-06")]}, IGUAL),
        ({"cobrado": [mes("2015-11"), mes("2015-09")]}, IGUAL),
        # Un mes repetido: es la segunda fila cargada, sea cual sea el importe mayor.
        ({"cobrado": [mes("2015-09", "5000.00"), mes("2015-09", "9000.00")]}, "cobrado.1.periodo"),
        (
            {"cobrado": [mes("2015-10", "9000.00"), mes("2015-09"), mes("2015-10", "5000.00")]},
            "cobrado.2.periodo",
        ),
        (  # La liquidación de cada escenario ordena los meses: la posición es la cargada.
            {"cobrado": [mes("2015-11"), mes("2015-09"), mes("2015-10", "-1.00")]},
            "cobrado.2.monto",
        ),
        (
            {
                "cobrado": [mes("2015-09"), mes("2015-10")],
                "fecha_reclamo": "2015-09-15",
                "fecha_liquidacion": "2015-09-30",
            },
            "cobrado.1.periodo",
        ),
    ],
    "comparativo-docente": [
        ({"remuneraciones_cargo": [], "escenarios": [del_regimen()]}, IGUAL),
        ({"remuneraciones_cargo.1.monto": CERO}, IGUAL),
        (
            {"escenarios": [del_regimen(tramos_sentencia=[tramo("2025-07", "2025-08")])]},
            "escenarios.0.tramos_sentencia",
        ),
        (
            {"escenarios": [del_regimen(tope_haber_maximo=False)]},
            "escenarios.0.tope_haber_maximo",
        ),
    ],
    "intereses": [
        ({"importes.1.monto": CERO}, IGUAL),
        ({"importes.1.fecha": "2026-12-01"}, IGUAL),
    ],
    "intereses-adicional-titulo": [
        ({"tasa": "arca_punitorio"}, "adicional_titulo"),
        ({"adicional_titulo.porcentaje_mensual": "11"}, IGUAL),
        ({"adicional_titulo.sentencia": "    "}, IGUAL),
    ],
    "actualizacion": [({"importes.0.monto": CERO}, IGUAL)],
    "moratoria": [
        ({"fecha_solicitud": "1950-01-01"}, IGUAL),
        ({"haber_estimado": CERO}, IGUAL),
        ({"servicios.1.hasta": "2010-12-31"}, IGUAL),
        # Dentro del mismo mes, y sin aportes: ocupa meses que no se pueden regularizar.
        ({"servicios.1": SERVICIO | {"desde": "2010-05-20", "hasta": "2010-05-10"}},
         "servicios.1.hasta"),
        ({"servicios.1.hasta": "2010-12-31", "servicios.1.con_aportes": False}, IGUAL),
    ],
}
# fmt: on


def con(solicitud: dict, cambios: dict) -> dict:
    """La solicitud con cada dato de `cambios` en su ruta. Una posición nueva agrega a la lista."""
    solicitud = copy.deepcopy(solicitud)
    for ruta, valor in cambios.items():
        destino = solicitud
        *previas, ultima = (int(p) if p.isdigit() else p for p in ruta.split("."))
        for parte in previas:
            destino = destino[parte]
        if valor is QUITAR:
            del destino[ultima]
        elif isinstance(destino, list) and ultima == len(destino):
            destino.append(copy.deepcopy(valor))
        else:
            destino[ultima] = copy.deepcopy(valor)
    return solicitud


def _casos():
    for nombre, casos in CASOS.items():
        for cambios, campo in casos:
            primero = next(iter(cambios))
            esperado = primero if campo == IGUAL else campo
            yield pytest.param(nombre, cambios, esperado, id=f"{nombre}-{primero}-{esperado}")


def ruta_de(nombre: str) -> str:
    return next(ruta for inicio, ruta in RUTAS.items() if nombre.startswith(inicio))


@pytest.mark.parametrize(("nombre", "cambios", "campo"), list(_casos()))
def test_cada_rechazo_dice_que_dato_corregir(cliente, nombre, cambios, campo):
    ruta = ruta_de(nombre)

    respuesta = cliente.post(ruta, json=con(ejemplo(f"{nombre}.solicitud.json"), cambios))

    assert respuesta.status_code == 422, respuesta.text
    cuerpo = respuesta.json()
    assert errores_contra("Error", cuerpo) == []
    detalles = cuerpo.get("detalles", [])
    assert [d["campo"] for d in detalles] == ([campo] if campo else []), cuerpo["mensaje"]
    for texto in (cuerpo["mensaje"], *(d["problema"] for d in detalles)):
        assert nombres_internos(texto) == []
        assert texto.endswith(".")
    if campo:
        assert existe_en_el_contrato(esquema_de_solicitud(ruta), campo)


def test_el_rango_de_un_indice_invertido_senala_hasta(cliente):
    respuesta = cliente.get("/v1/indices/ipc", params={"desde": "2026-02", "hasta": "2026-01"})

    assert respuesta.status_code == 422
    assert [d["campo"] for d in respuesta.json()["detalles"]] == ["hasta"]


def test_existe_en_el_contrato_distingue_una_ruta_inventada():
    esquema = esquema_de_solicitud("/v1/liquidacion")

    assert existe_en_el_contrato(esquema, "cobrado.3.monto")
    assert not existe_en_el_contrato(esquema, "cobrado.monto")
    assert not existe_en_el_contrato(esquema, "cobrados.3.monto")
