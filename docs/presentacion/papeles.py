"""Pasa a imagen los papeles que se entregan, para la presentación.

    backend/.venv/Scripts/python.exe docs/presentacion/papeles.py <carpeta>

`capturar.mjs` deja `resumen.pdf` e `informe.pdf`. La constancia es la de ejemplo del contrato, hecha con el backend.
"""

import json
import sys
from pathlib import Path

import pypdfium2

RAIZ = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(RAIZ / "backend"))

from documentos.pdf import documento_pdf  # noqa: E402

carpeta = Path(sys.argv[1])
ejemplo = json.loads((RAIZ / "contracts/ejemplos/constancia.json").read_text(encoding="utf-8"))
(carpeta / "constancia.pdf").write_bytes(documento_pdf(ejemplo.get("value", ejemplo)))

for nombre, hojas in {"resumen": [0], "informe": [1, 2], "constancia": [0]}.items():
    documento = pypdfium2.PdfDocument(str(carpeta / f"{nombre}.pdf"))
    for hoja in hojas:
        imagen = documento[hoja].render(scale=2).to_pil().convert("RGB")
        imagen.save(carpeta / f"{nombre}-{hoja + 1}.jpg", quality=92)
