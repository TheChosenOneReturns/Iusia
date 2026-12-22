"""Diferencias entre dos cálculos (guía del backend, B-14; contrato T-61).

Compara dos solicitudes, dos respuestas del motor o dos manifiestos de datos y devuelve qué
cambió, hoja por hoja. Es lógica pura, sin HTTP ni base de datos: la usan la reproducción y la
comparación de constancias.

- **Rutas:** `tramos_sentencia[0].hasta`, `totales.total`, `cobrado[2024-03].monto`. Las listas
  de objetos con un `periodo` (o un `regimen`) único se emparejan por ese valor; las demás, por su
  contenido, así lo que se agregó o se quitó en medio no corre los índices de lo que sigue. El
  índice es el de B; en lo quitado, el de A. En las listas de valores simples (las advertencias),
  cada elemento que aparece o desaparece va con `lista[]`.
- **Hojas:** lo que se agrega o se quita entero se informa campo por campo, así cada cambio tiene
  un valor simple.
- **Diferencia:** B − A, solo si los dos lados son números o texto decimal (montos, porcentajes,
  coeficientes). Se calcula con `Decimal` y viaja como texto: la interfaz no resta.
- **Respuesta:** la trazabilidad se compara paso por paso (por nombre) y `meses`, mes por mes
  (por período).
"""

import difflib
import re
from collections import Counter
from decimal import Decimal

from persistencia.sellos import canonico

TEXTO_DECIMAL = re.compile(r"-?\d+\.\d+")
"""Montos, porcentajes y coeficientes: con punto, para no tomar un DNI o un año como número."""

CLAVES_DE_LISTA = ("periodo", "regimen")
"""Campos que identifican un elemento de una lista si no se repiten."""

TOTAL_PRINCIPAL: dict[str, tuple[str, ...] | None] = {
    "haber_inicial": ("haber_inicial",),
    "retiro_invalidez": ("haber_inicial",),
    "pension": ("total_pensiones",),
    "movilidad": ("haber_final",),
    "liquidacion": ("totales", "total"),
    "moratoria": None,
}
"""El importe que resume cada cálculo. La moratoria no tiene uno solo."""

UNIDADES_NUMERICAS = frozenset({"pesos", "anios", "coeficiente", "porcentaje"})
APARTADOS_PROPIOS = ("trazabilidad", "meses")
"""Partes de la respuesta que se comparan aparte, paso por paso y mes por mes."""


# --- Valores --------------------------------------------------------------------------------------


def _iguales(a: object, b: object) -> bool:
    """Sin confundir `1` con `True` ni `1` con `1.0`: lo mismo que compara la huella."""
    return canonico(a) == canonico(b)


def _numero(valor: object) -> Decimal | None:
    if isinstance(valor, bool):
        return None
    if isinstance(valor, int):
        return Decimal(valor)
    if isinstance(valor, str) and TEXTO_DECIMAL.fullmatch(valor):
        return Decimal(valor)
    return None


def diferencia(antes: object, despues: object) -> str | None:
    """`despues − antes` como texto decimal, o `None` si alguno no es un número."""
    a, b = _numero(antes), _numero(despues)
    if a is None or b is None:
        return None
    return format(b - a, "f")


def _cambio(ruta: str, tipo: str, antes: object, despues: object) -> dict:
    cambio = {"ruta": ruta, "tipo": tipo, "antes": antes, "despues": despues}
    resta = diferencia(antes, despues) if tipo == "cambiado" else None
    if resta is not None:
        cambio["diferencia"] = resta
    return cambio


def _unir(ruta: str, clave: str) -> str:
    return f"{ruta}.{clave}" if ruta else clave


def _hojas(valor: object, ruta: str):
    """Cada hoja de `valor` con su ruta. Una lista o un objeto vacíos son una hoja."""
    if isinstance(valor, dict) and valor:
        for clave, hijo in valor.items():
            yield from _hojas(hijo, _unir(ruta, clave))
    elif isinstance(valor, list) and valor:
        for indice, hijo in enumerate(valor):
            yield from _hojas(hijo, f"{ruta}[{indice}]")
    else:
        yield ruta, valor


def _entero(valor: object, ruta: str, tipo: str) -> list[dict]:
    """Lo agregado o quitado entero, campo por campo."""
    if tipo == "agregado":
        return [_cambio(r, "agregado", None, v) for r, v in _hojas(valor, ruta)]
    return [_cambio(r, "quitado", v, None) for r, v in _hojas(valor, ruta)]


# --- Documentos -----------------------------------------------------------------------------------


def cambios(antes: object, despues: object, ruta: str = "") -> list[dict]:
    """Los cambios de cada hoja entre dos documentos JSON (esquema `CambioCampo`)."""
    if _iguales(antes, despues):
        return []
    if isinstance(antes, dict) and isinstance(despues, dict):
        resultado: list[dict] = []
        for clave, valor in antes.items():
            if clave in despues:
                resultado += cambios(valor, despues[clave], _unir(ruta, clave))
            else:
                resultado += _entero(valor, _unir(ruta, clave), "quitado")
        for clave, valor in despues.items():
            if clave not in antes:
                resultado += _entero(valor, _unir(ruta, clave), "agregado")
        return resultado
    if isinstance(antes, list) and isinstance(despues, list):
        return _cambios_de_lista(antes, despues, ruta)
    contenedor = (dict, list)
    if isinstance(antes, contenedor) or isinstance(despues, contenedor):
        return _entero(antes, ruta, "quitado") + _entero(despues, ruta, "agregado")
    return [_cambio(ruta, "cambiado", antes, despues)]


def _clave_comun(antes: list, despues: list) -> str | None:
    elementos = antes + despues
    if not elementos or not all(isinstance(e, dict) for e in elementos):
        return None
    for clave in CLAVES_DE_LISTA:
        valores_a = [e.get(clave) for e in antes]
        valores_b = [e.get(clave) for e in despues]
        validos = all(isinstance(v, str) for v in valores_a + valores_b)
        if validos and len(set(valores_a)) == len(antes) and len(set(valores_b)) == len(despues):
            return clave
    return None


def _cambios_de_lista(antes: list, despues: list, ruta: str) -> list[dict]:
    clave = _clave_comun(antes, despues)
    if clave is not None:
        de_a = {e[clave]: e for e in antes}
        de_b = {e[clave]: e for e in despues}
        resultado: list[dict] = []
        for valor, elemento in de_b.items():
            lugar = f"{ruta}[{valor}]"
            if valor in de_a:
                resultado += cambios(de_a[valor], elemento, lugar)
            else:
                resultado += _entero(elemento, lugar, "agregado")
        for valor, elemento in de_a.items():
            if valor not in de_b:
                resultado += _entero(elemento, f"{ruta}[{valor}]", "quitado")
        return resultado

    if not any(isinstance(e, (dict, list)) for e in antes + despues):
        # Valores simples (las advertencias): lo que aparece y lo que desaparece, sin orden.
        sobran = Counter(canonico(e) for e in antes) - Counter(canonico(e) for e in despues)
        faltan = Counter(canonico(e) for e in despues) - Counter(canonico(e) for e in antes)
        resultado = []
        for elemento in antes:
            if sobran[canonico(elemento)] > 0:
                sobran[canonico(elemento)] -= 1
                resultado.append(_cambio(f"{ruta}[]", "quitado", elemento, None))
        for elemento in despues:
            if faltan[canonico(elemento)] > 0:
                faltan[canonico(elemento)] -= 1
                resultado.append(_cambio(f"{ruta}[]", "agregado", None, elemento))
        return resultado

    resultado = []
    comparador = difflib.SequenceMatcher(
        None, [canonico(e) for e in antes], [canonico(e) for e in despues], autojunk=False
    )
    for operacion, i1, i2, j1, j2 in comparador.get_opcodes():
        if operacion == "equal":
            continue
        for k in range(max(i2 - i1, j2 - j1)):
            i, j = i1 + k, j1 + k
            if i < i2 and j < j2:
                resultado += cambios(antes[i], despues[j], f"{ruta}[{j}]")
            elif i < i2:
                resultado += _entero(antes[i], f"{ruta}[{i}]", "quitado")
            else:
                resultado += _entero(despues[j], f"{ruta}[{j}]", "agregado")
    return resultado


def diferencias_de_solicitud(antes: dict, despues: dict) -> dict:
    """Esquema `DiferenciasSolicitud`."""
    lista = cambios(antes, despues)
    return {"igual": not lista, "campos": lista}


# --- Respuesta: pasos, meses y total --------------------------------------------------------------


def _con_ocurrencia(pasos: list) -> list[tuple[tuple[str, int], dict]]:
    """Cada paso con su nombre y su número de aparición: así se emparejan los repetidos."""
    vistos: Counter = Counter()
    resultado = []
    for paso in pasos:
        nombre = str(paso.get("paso", ""))
        resultado.append(((nombre, vistos[nombre]), paso))
        vistos[nombre] += 1
    return resultado


def diferencias_de_pasos(antes: list, despues: list) -> tuple[list[dict], int]:
    """Los pasos de la trazabilidad que cambian (esquema `CambioPaso`) y cuántos quedan iguales.

    Se emparejan por nombre. El orden es el de B; cada paso quitado va después del último paso
    de A que sigue en B.
    """
    de_a = _con_ocurrencia(antes)
    de_b = _con_ocurrencia(despues)
    lugar_en_b = {clave: indice for indice, (clave, _) in enumerate(de_b)}
    ordenados: list[tuple[tuple[float, int], dict]] = []
    iguales = 0
    ultimo = -1.0
    for orden, (clave, paso_a) in enumerate(de_a):
        if clave in lugar_en_b:
            ultimo = float(lugar_en_b[clave])
            continue
        quitado = _cambio_de_paso("quitado", clave[0], paso_a, None)
        ordenados.append(((ultimo + 0.5, orden), quitado))
    claves_a = {clave: paso for clave, paso in de_a}
    for indice, (clave, paso_b) in enumerate(de_b):
        paso_a = claves_a.get(clave)
        if paso_a is not None and _iguales(paso_a, paso_b):
            iguales += 1
            continue
        tipo = "agregado" if paso_a is None else "cambiado"
        ordenados.append(((float(indice), 0), _cambio_de_paso(tipo, clave[0], paso_a, paso_b)))
    ordenados.sort(key=lambda par: par[0])
    return [cambio for _, cambio in ordenados], iguales


def _cambio_de_paso(tipo: str, nombre: str, antes: dict | None, despues: dict | None) -> dict:
    cambio: dict = {"paso": nombre, "tipo": tipo, "antes": antes, "despues": despues}
    if antes is not None and despues is not None:
        claves = list(antes) + [c for c in despues if c not in antes]
        cambio["campos"] = [c for c in claves if not _iguales(antes.get(c), despues.get(c))]
        misma_unidad = antes.get("unidad") == despues.get("unidad")
        if misma_unidad and antes.get("unidad") in UNIDADES_NUMERICAS:
            resta = diferencia(antes.get("valor"), despues.get("valor"))
            if resta is not None:
                cambio["diferencia"] = resta
    else:
        cambio["campos"] = []
    return cambio


NO_SE_COMPARAN = ("periodo", "insumos")
"""El período empareja los meses. Los índices de un ajuste recalculado no son un cambio aparte: si
cambian, cambian la movilidad y el haber del mes."""


def diferencias_de_meses(antes: list, despues: list) -> tuple[list[dict], int]:
    """Los meses que cambian (esquema `CambioMes`), por período, y cuántos quedan iguales."""
    de_a = {m["periodo"]: m for m in antes if isinstance(m, dict) and "periodo" in m}
    de_b = {m["periodo"]: m for m in despues if isinstance(m, dict) and "periodo" in m}
    resultado = []
    iguales = 0
    for periodo in sorted(set(de_a) | set(de_b)):
        mes_a = {k: v for k, v in de_a.get(periodo, {}).items() if k not in NO_SE_COMPARAN}
        mes_b = {k: v for k, v in de_b.get(periodo, {}).items() if k not in NO_SE_COMPARAN}
        if periodo not in de_b:
            tipo, campos = "quitado", _entero(mes_a, "", "quitado")
        elif periodo not in de_a:
            tipo, campos = "agregado", _entero(mes_b, "", "agregado")
        elif _iguales(mes_a, mes_b):
            iguales += 1
            continue
        else:
            tipo, campos = "cambiado", cambios(mes_a, mes_b)
        resultado.append({"periodo": periodo, "tipo": tipo, "campos": campos})
    return resultado, iguales


def _leer(documento: dict, ruta: tuple[str, ...]) -> object:
    valor: object = documento
    for clave in ruta:
        if not isinstance(valor, dict):
            return None
        valor = valor.get(clave)
    return valor


def total_principal(calculo: str, antes: dict, despues: dict) -> dict | None:
    """Esquema `CambioTotal`: el importe que resume el cálculo, de los dos lados."""
    ruta = TOTAL_PRINCIPAL.get(calculo)
    if ruta is None:
        return None
    valor_a, valor_b = _leer(antes, ruta), _leer(despues, ruta)
    resta = diferencia(valor_a, valor_b)
    if resta is None:
        return None
    return {"ruta": ".".join(ruta), "antes": valor_a, "despues": valor_b, "diferencia": resta}


def _lista_de_meses(respuesta: dict) -> list | None:
    meses = respuesta.get("meses")
    if isinstance(meses, list) and all(isinstance(m, dict) and "periodo" in m for m in meses):
        return meses
    return None


def diferencias_de_respuesta(calculo: str, antes: dict, despues: dict) -> dict:
    """Esquema `DiferenciasRespuesta`."""
    meses_a, meses_b = _lista_de_meses(antes), _lista_de_meses(despues)
    por_mes = meses_a is not None and meses_b is not None
    aparte = {"trazabilidad"} | ({"meses"} if por_mes else set())
    resto_a = {k: v for k, v in antes.items() if k not in aparte}
    resto_b = {k: v for k, v in despues.items() if k not in aparte}
    pasos, pasos_iguales = diferencias_de_pasos(
        antes.get("trazabilidad") or [], despues.get("trazabilidad") or []
    )
    meses, meses_iguales = diferencias_de_meses(meses_a, meses_b) if por_mes else ([], 0)
    return {
        "igual": _iguales(antes, despues),
        "total": total_principal(calculo, antes, despues),
        "campos": cambios(resto_a, resto_b),
        "pasos": pasos,
        "pasos_iguales": pasos_iguales,
        "meses": meses,
        "meses_iguales": meses_iguales,
    }


# --- Motor y datos --------------------------------------------------------------------------------


def diferencias_de_motor(antes: str, despues: str) -> dict:
    """Esquema `DiferenciasMotor`."""
    return {"igual": antes == despues, "antes": antes, "despues": despues}


def diferencias_de_datos(
    huella_a: str, huella_b: str, tablas_a: list[dict] | None, tablas_b: list[dict] | None
) -> dict:
    """Esquema `DiferenciasDatos`: las tablas cuya huella cambió, si se conocen los manifiestos."""
    if huella_a == huella_b:
        return {"igual": True, "conocidas": True, "tablas": []}
    if tablas_a is None or tablas_b is None:
        return {"igual": False, "conocidas": False, "tablas": []}
    de_a = {t["archivo"]: t for t in tablas_a}
    de_b = {t["archivo"]: t for t in tablas_b}
    tablas = []
    for archivo in sorted(set(de_a) | set(de_b)):
        tabla_a, tabla_b = de_a.get(archivo), de_b.get(archivo)
        if tabla_a is None:
            cambio = "agregada"
        elif tabla_b is None:
            cambio = "quitada"
        elif tabla_a["sha256"] != tabla_b["sha256"]:
            cambio = "modificada"
        else:
            continue
        tablas.append({"archivo": archivo, "cambio": cambio, "antes": tabla_a, "despues": tabla_b})
    return {"igual": False, "conocidas": True, "tablas": tablas}
