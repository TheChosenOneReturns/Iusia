"""Los PDF sellados que valida veraPDF en el CI (B-15): uno por cada ejemplo del contrato.

Uso (desde backend/):
    python -m scripts.pdf_de_muestra <carpeta>

Deja dos carpetas:
- cumplen/: el PDF de cada ejemplo de un cálculo que se sella, uno de 360 meses, uno sin autor y uno
  con los caracteres raros que una persona puede pegar. Todos tienen que ser PDF/A-3B.
- no-cumplen/: el mismo PDF sin su intento de salida de color. El validador tiene que rechazarlo:
  así se sabe que el control funciona.

Son datos ficticios, los de contracts/ejemplos/.
"""

import json
import sys
from pathlib import Path

from documentos.pdf import documento_pdf

EJEMPLOS = Path(__file__).resolve().parents[2] / "contracts" / "ejemplos"
CALCULOS = {
    "haber-inicial": "haber_inicial",
    "retiro-invalidez": "retiro_invalidez",
    "pension": "pension",
    "movilidad": "movilidad",
    "liquidacion": "liquidacion",
    "moratoria": "moratoria",
}
"""El comienzo del nombre del ejemplo y el cálculo de su constancia."""

TEXTO_RARO = (
    "Autos “Badaro” n.º 5 y № 6: ≥ 30 años, o\ufb01cial, a‑b\ta\u202fb a\u200bb\ufeff\u2060 "
    "movi\u00adlidad, tilde suelta: liquidacio\u0301n, √ ✓ 😀 李 Иван محمد"
)


def _leer(nombre: str) -> dict:
    return json.loads((EJEMPLOS / nombre).read_text(encoding="utf-8"))["value"]


def muestras() -> dict[str, dict]:
    """El nombre de cada PDF y la constancia (`ConstanciaDetalle`) de la que sale."""
    base = _leer("constancia.json")
    constancias = {"constancia": base}
    for archivo in sorted(EJEMPLOS.glob("*.resultado.json")):
        nombre = archivo.name.removesuffix(".resultado.json")
        for comienzo, calculo in CALCULOS.items():
            if nombre == comienzo or nombre.startswith(f"{comienzo}-"):
                constancias[nombre] = base | {
                    "calculo": calculo,
                    "resultado": _leer(archivo.name),
                }
    larga = constancias["liquidacion-badaro"]
    meses = larga["resultado"]["meses"]
    constancias["largo-360-meses"] = larga | {
        "resultado": larga["resultado"] | {"meses": (meses * 360)[:360]}
    }
    constancias["sin-autor"] = base | {"calculado_por": None}
    pasos = base["resultado"]["trazabilidad"]
    constancias["texto-raro"] = base | {
        "calculado_por": {"id": "usr_ficticio", "nombre": TEXTO_RARO},
        "resultado": base["resultado"]
        | {"trazabilidad": [p | {"paso": TEXTO_RARO, "norma": TEXTO_RARO} for p in pasos]},
    }
    return constancias


def sin_intento_de_salida(pdf: bytes) -> bytes:
    """El PDF con el nombre de la clave cambiado, del mismo largo: deja de ser PDF/A."""
    if pdf.count(b"/OutputIntents") != 1:
        raise ValueError("El PDF tendría que declarar un intento de salida.")
    return pdf.replace(b"/OutputIntents", b"/SinIntentoXXX")


def main(carpeta: str) -> int:
    cumplen, no_cumplen = Path(carpeta) / "cumplen", Path(carpeta) / "no-cumplen"
    cumplen.mkdir(parents=True, exist_ok=True)
    no_cumplen.mkdir(parents=True, exist_ok=True)
    constancias = muestras()
    for nombre, detalle in constancias.items():
        (cumplen / f"{nombre}.pdf").write_bytes(documento_pdf(detalle))
    roto = sin_intento_de_salida(documento_pdf(constancias["constancia"]))
    (no_cumplen / "sin-intento-de-salida.pdf").write_bytes(roto)
    print(f"{len(constancias)} PDF en {cumplen} y 1 en {no_cumplen}")
    return 0


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    sys.exit(main(sys.argv[1]))
