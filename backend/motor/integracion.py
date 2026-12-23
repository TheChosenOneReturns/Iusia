"""Los haberes de dos regímenes especiales simultáneos, integrados (T-188): un reclamo posible.

Quien fue docente universitario y, a la vez, trabajó en otro régimen especial encuentra dos normas
que se contradicen:

- la Ley 26.508 art. 1 inc. b niega la prestación por simultaneidad si los servicios fueron
  simultáneos con otros de regímenes especiales, y el inc. i lo encuadra en el más beneficioso «sin
  que pueda sumarse las remuneraciones» de los dos. El Decreto 1175/2009 no observó esas frases;
- la Res. SSS 33/2009 (anexo art. 1 inc. b, párrafo tercero) la liquida «conforme los requisitos y
  pautas de cada régimen», con la deducción del art. 9 de la Ley 24.463 sobre el haber integrado.

Dos cámaras federales reconocieron los dos haberes a investigadores que eran docentes
universitarios: *Chambouleyron* (Mendoza, Sala B, 05/12/2022) manda calcular el haber de cada
régimen por separado y sumarlos, con la deducción; *Menegotto* (Mar del Plata, 03/03/2026) reconoce
la movilidad de cada uno y descarta la deducción. Por eso no cambia ninguna vía del encuadre: se
informa aparte, con lo que hay a favor y en contra.
"""

from dataclasses import dataclass
from decimal import Decimal

from motor import criterios, formato, nombres
from motor.insumos import Montos
from motor.regimenes_diferenciales import meses_de, restar
from motor.regimenes_especiales import (
    URL_RES_33_2009,
    deduccion_art9,
    insumos_de_la_deduccion,
)
from motor.servicios import Periodo, texto_tiempo
from motor.tipos import Paso, RegimenEspecial, Requisito, ResultadoRegimenEspecial, texto_monto

UNIVERSITARIO: RegimenEspecial = "docente_universitario"
REQUISITO_ULTIMO_CESE = "Último cese en la universidad"
NORMA = "Res. SSS 33/2009 anexo art. 1 inc. b, párrafo tercero"
RESPALDO = "camara_federal"
A_FAVOR = (
    "La Res. SSS 33/2009 (anexo art. 1 inc. b, párrafo tercero) liquida cada régimen con sus "
    "requisitos y pautas, y aplica la deducción al haber integrado. Chambouleyron (Cámara Federal "
    "de Mendoza, Sala B, 05/12/2022) mandó calcular por separado los haberes de investigador y de "
    "docente universitario, y sumarlos. Menegotto (Cámara Federal de Mar del Plata, 03/03/2026) "
    "reconoció los dos regímenes con la movilidad de cada uno."
)
EN_CONTRA = (
    "La Ley 26.508 art. 1 inc. b dice que la prestación por simultaneidad no corresponde si los "
    "servicios fueron simultáneos con otros de regímenes especiales, y el inc. i encuadra en el "
    "más beneficioso, sin sumar las remuneraciones de los dos. Está por encima de la resolución."
)
NOTA_ULTIMO_CESE = (
    "El último cese no fue en la universidad, y la Ley 26.508 lo exige. Chambouleyron no lo exigió "
    "a quien tuvo que dejar la docencia por la edad y siguió como investigador."
)
NOTA_OTRO_REGIMEN = (
    "Los dos fallos son de investigadores. No se encontró ninguno con el régimen {regimen}."
)
NOTA_LEY_24016 = (
    "La Ley 26.508 art. 1 inc. i aclara que su régimen es distinto del de la Ley 24.016: la regla "
    "de no sumar alcanza también a los docentes de los demás niveles."
)
NOTA_ANSES = (
    "Este cálculo estima el haber si prospera el reclamo. Falta verificar qué criterio aplica "
    "ANSES en este caso."
)


@dataclass(frozen=True)
class HaberDelRegimen:
    regimen: RegimenEspecial
    haber: Decimal

    def a_contrato(self) -> dict:
        return {"regimen": self.regimen, "haber_regimen": texto_monto(self.haber)}


@dataclass(frozen=True)
class Integracion:
    regimenes: tuple[HaberDelRegimen, HaberDelRegimen]
    meses_simultaneos: int
    deduccion: Decimal
    diferencia: Decimal
    notas: tuple[str, ...]
    pasos: tuple[Paso, ...]

    @property
    def suma(self) -> Decimal:
        return sum((r.haber for r in self.regimenes), Decimal(0))

    @property
    def haber(self) -> Decimal:
        return self.suma - self.deduccion

    def a_contrato(self) -> dict:
        """Esquema IntegracionDeRegimenes de contracts/openapi.yaml."""
        return {
            "regimenes": [r.a_contrato() for r in self.regimenes],
            "meses_simultaneos": self.meses_simultaneos,
            "suma": texto_monto(self.suma),
            "deduccion": texto_monto(self.deduccion),
            "haber": texto_monto(self.haber),
            "diferencia": texto_monto(self.diferencia),
            "respaldo": RESPALDO,
            "a_favor": A_FAVOR,
            "en_contra": EN_CONTRA,
            "notas": list(self.notas),
            "norma": NORMA,
            "fuente_url": URL_RES_33_2009,
            "trazabilidad": [p.a_contrato() for p in self.pasos],
        }


@dataclass(frozen=True)
class Candidato:
    """Una vía de un régimen especial con su haber ya calculado."""

    regimen: RegimenEspecial
    requisitos: tuple[Requisito, ...]
    especial: ResultadoRegimenEspecial
    haber: Decimal
    norma: str
    periodos: list[Periodo]


def _cumple(c: Candidato) -> bool:
    """Solo para el reclamo se admite que el último cese haya sido fuera de la universidad."""
    return all(r.cumple or r.requisito == REQUISITO_ULTIMO_CESE for r in c.requisitos)


def _simultaneos(a: Candidato, b: Candidato) -> int:
    return meses_de(restar(a.periodos, restar(a.periodos, b.periodos)))


def _paso_del_haber(c: Candidato) -> Paso:
    e = c.especial
    porcentaje = format(e.porcentaje.normalize(), "f")
    formula = f"{porcentaje} % × {formato.pesos(e.base)}"
    if e.limite is not None and e.haber_regimen == e.limite:
        formula = f"mín({formula}; {formato.pesos(e.limite)})"
    return Paso(
        f"Haber del régimen {nombres.regimen(c.regimen)}",
        str(e.haber_regimen),
        "pesos",
        formula,
        c.norma,
    )


def integrar(candidatos: list[Candidato], periodo_alta: str, montos: Montos) -> Integracion | None:
    """El haber universitario más el del otro régimen simultáneo que más paga. None si no hay dos
    regímenes simultáneos que se cumplan, o si sumarlos no mejora la mejor de las dos vías."""
    posibles = [c for c in candidatos if c.especial.metodo == "suplemento" and _cumple(c)]
    universitario = next((c for c in posibles if c.regimen == UNIVERSITARIO), None)
    if universitario is None:
        return None
    otros = [c for c in posibles if c is not universitario and _simultaneos(c, universitario) > 0]
    if not otros:
        return None
    otro = max(otros, key=lambda c: c.especial.haber_regimen)
    haberes = (
        HaberDelRegimen(otro.regimen, otro.especial.haber_regimen),
        HaberDelRegimen(UNIVERSITARIO, universitario.especial.haber_regimen),
    )
    suma = haberes[0].haber + haberes[1].haber
    deduccion, escala, formula = deduccion_art9(suma, periodo_alta, montos.haber_maximo)
    haber = suma - deduccion
    diferencia = haber - max(otro.haber, universitario.haber)
    if diferencia <= 0:
        return None
    criterios.aplicar(criterios.INTEGRACION_DE_REGIMENES_ESPECIALES)
    norma_escala = "Res. SSS 6/2009 art. 9" if escala == "res_sss_6_2009" else "Ley 25.239 art. 25"
    pasos = (
        _paso_del_haber(otro),
        _paso_del_haber(universitario),
        Paso(
            "Haber integrado",
            str(suma),
            "pesos",
            f"{formato.pesos(haberes[0].haber)} + {formato.pesos(haberes[1].haber)}",
            NORMA,
            fuente_url=URL_RES_33_2009,
        ),
        Paso(
            "Deducción del art. 9 ap. 2 de la Ley 24.463",
            str(deduccion),
            "pesos",
            formula,
            f"Ley 24.463 art. 9 ap. 2 · {norma_escala} · {NORMA}",
            insumos=insumos_de_la_deduccion(escala, montos),
        ),
        Paso(
            "Haber con los dos regímenes",
            str(haber),
            "pesos",
            f"{formato.pesos(suma)} − {formato.pesos(deduccion)}",
            NORMA,
            fuente_url=URL_RES_33_2009,
        ),
    )
    notas = []
    if not all(r.cumple for r in universitario.requisitos):
        notas.append(NOTA_ULTIMO_CESE)
    if otro.regimen != "investigador":
        notas.append(NOTA_OTRO_REGIMEN.format(regimen=nombres.regimen(otro.regimen)))
    if otro.regimen == "docente":
        notas.append(NOTA_LEY_24016)
    if deduccion > 0:
        notas.append(f"Menegotto descartó la deducción: sin ella serían {formato.pesos(suma)}.")
    meses = _simultaneos(otro, universitario)
    notas.append(f"Hay {texto_tiempo(meses)} de servicios en los dos regímenes a la vez.")
    notas.append(NOTA_ANSES)
    return Integracion(haberes, meses, deduccion, diferencia, tuple(notas), pasos)


__all__ = ["Candidato", "HaberDelRegimen", "Integracion", "UNIVERSITARIO", "integrar"]
