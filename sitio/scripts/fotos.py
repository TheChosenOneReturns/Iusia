"""Pasa a WebP las capturas de la aplicación que muestra el sitio.

    backend/.venv/Scripts/python.exe sitio/scripts/fotos.py <carpeta>

La carpeta es la de `docs/presentacion/capturar.mjs` y `papeles.py`. Solo muestran casos ficticios.
"""

import sys
from pathlib import Path

from PIL import Image

FOTOS = """haber fundamento derecho encuadre moratoria retiro pension-partes anses-causas movilidad comparativo
liquidacion-meses calculadoras indices agenda resumen-1 informe-2 constancia-1""".split()

origen = Path(sys.argv[1])
destino = Path(__file__).resolve().parents[1] / "src/imagenes"
for nombre in FOTOS:
    imagen = Image.open(origen / f"{nombre}.jpg").convert("RGB")
    if imagen.width > 1400:
        imagen = imagen.resize((1400, round(imagen.height * 1400 / imagen.width)), Image.LANCZOS)
    imagen.save(destino / f"{nombre}.webp", quality=84, method=6)
    print(nombre, imagen.size, f"{(destino / f'{nombre}.webp').stat().st_size / 1024:.0f} kB")
