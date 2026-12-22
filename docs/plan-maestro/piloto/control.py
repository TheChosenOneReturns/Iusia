"""Control aparte del piloto E1-09: rehace cada cuenta sin usar el motor de Iusia.

Lee `casos.json` y las tablas oficiales de `backend/data/` y escribe `esperado.json`. Usa solo la
biblioteca estándar y no importa nada de `backend/`: si el motor y este archivo coinciden, coinciden
dos cuentas escritas por separado. Las tablas sí son las mismas: un dato mal cargado no se ve acá.

No es un dictamen. Aplica las fórmulas de `docs/informe-tecnico-haber-jubilatorio.md`, y los
criterios de interpretación siguen pendientes en #15.

Uso, desde la raíz del repositorio: `python docs/plan-maestro/piloto/control.py`
"""

import csv
import json
from calendar import monthrange
from datetime import date
from decimal import ROUND_DOWN, ROUND_HALF_UP, Decimal
from pathlib import Path

AQUI = Path(__file__).parent
DATOS = AQUI.parents[2] / "backend" / "data"
D = Decimal
CENTAVO = D("0.01")


def tabla(nombre):
    with open(DATOS / f"{nombre}.csv", encoding="utf-8", newline="") as archivo:
        return list(csv.DictReader(archivo))


def centavos(x):
    return D(x).quantize(CENTAVO, ROUND_HALF_UP)


# --- Meses -------------------------------------------------------------------------------------


def num(periodo):
    anio, mes = map(int, periodo[:7].split("-"))
    return anio * 12 + mes - 1


def mes(n):
    return f"{n // 12}-{n % 12 + 1:02d}"


def rango(desde, hasta):
    return [mes(n) for n in range(num(desde), num(hasta) + 1)]


def fin_de_mes(periodo):
    anio, m = map(int, periodo.split("-"))
    return date(anio, m, monthrange(anio, m)[1])


def vigente(filas, periodo, campo):
    """El valor de la última fila que empezó a regir en `periodo` o antes."""
    valor = None
    for fila in filas:
        if fila["periodo"] <= periodo and fila[campo]:
            valor = D(fila[campo])
    if valor is None:
        raise LookupError(f"{campo} en {periodo}")
    return valor


MENSUALES, HISTORICOS = tabla("montos_mensuales"), tabla("montos_historicos")
MONTOS = HISTORICOS + MENSUALES
BASES = tabla("bases_imponibles_1994_2009") + MONTOS
INDICE = {f["periodo"]: D(f["indice"]) for f in tabla("indice_remuneraciones")}
ISBIC = {f["periodo"]: D(f["indice"]) for f in tabla("isbic")}
IPC = {f["periodo"]: D(f["valor"]) for f in tabla("ipc_nacional")}
RIPTE = {f["periodo"]: D(f["valor"]) for f in tabla("ripte")}
AJUSTES = {
    f["periodo"]: (D(f["movilidad"]), D(f["suma_fija"] or 0)) for f in tabla("movilidad_historica")
} | {f["periodo"]: (D(f["movilidad"] or 0), D(0)) for f in MENSUALES}
TASA = {f["fecha"]: D(f["valor"]) for f in tabla("tasa_pasiva_bcra")}
BONOS = {f["periodo"]: D(f["maximo"]) for f in tabla("bono_previsional") if not f["maximo_2"]}


# --- Haber inicial -----------------------------------------------------------------------------


def anios(servicios, desde, hasta):
    """Años del tramo [desde, hasta): meses enteros; más de 6 meses sobrantes suman un año."""
    meses = sum(
        max(0, min(num(s["hasta"]) + 1, num(hasta)) - max(num(s["desde"]), num(desde)))
        for s in servicios
    )
    return meses // 12 + (1 if meses % 12 > 6 else 0)


def promedio_de(caso, criterio="oficial"):
    """Promedio de las últimas 120 remuneraciones, con los dos topes y actualizadas al cese.

    El primero es el de cada mes (Ley 24.241 art. 25). El segundo, sobre lo ya actualizado, es la base
    imponible máxima del mes en que se adquiere el derecho (Res. SSS 3/2021 art. 4 ap. 5).
    """
    if "promedio" in caso:
        return D(caso["promedio"])
    cese = caso["cese"][:7]
    adquisicion = mes(num(cese) + 1)
    destino, techo = INDICE[adquisicion], vigente(BASES, adquisicion, "base_imponible_maxima")
    total, cuenta = D(0), 0
    por_mes = {p: D(t["monto"]) for t in caso["remuneraciones"] for p in rango(t["desde"], t["hasta"])}
    for periodo in sorted(por_mes)[-120:]:
        tomada = min(por_mes[periodo], vigente(BASES, periodo, "base_imponible_maxima"))
        if criterio == "judicial_isbic" and periodo < "2009-02":
            coeficiente = ISBIC["2009-02"] / ISBIC[periodo] * destino / INDICE["2009-02"]
        else:
            coeficiente = destino / INDICE[periodo]
        total += min(tomada * coeficiente, techo)
        cuenta += 1
    return total / cuenta


def general(caso, criterio="oficial"):
    """PBU + PC + PAP del régimen general, acotado por el haber mínimo y el máximo del alta."""
    alta = caso["alta"]
    minimo, maximo = (vigente(MONTOS, alta, c) for c in ("haber_minimo", "haber_maximo"))
    promedio = promedio_de(caso, criterio)
    pc_anios = min(35, anios(caso["servicios"], "1950-01", "1994-07"))
    pap_anios = anios(caso["servicios"], "1994-07", "2100-01")
    pbu = vigente(MONTOS, alta, "pbu")
    if caso.get("prestacion") == "edad_avanzada":
        pbu = centavos(pbu * D("0.70"))
    pc = min(centavos(D("0.015") * pc_anios * promedio), centavos(D("0.208") * minimo * pc_anios))
    pap = centavos(D("0.015") * pap_anios * promedio)
    sin_topes = pbu + pc + pap
    haber = min(maximo, max(minimo, sin_topes))
    bono = max(D(0), min(BONOS[alta], minimo + BONOS[alta] - haber)) if alta in BONOS else None
    return {
        "promedio_actualizado": centavos(promedio),
        "pbu": pbu,
        "pc": pc,
        "pap": pap,
        "haber_sin_topes": sin_topes,
        "haber_inicial": haber,
        "tope": "minimo" if haber > sin_topes else "maximo" if haber < sin_topes else "ninguno",
        **({"bono": centavos(bono)} if bono is not None else {}),
    }


def docente(caso):
    """82 % de la remuneración del cargo (Ley 24.016 art. 4): suplemento sobre el haber general."""
    base = general(caso)
    total = max(base["haber_inicial"], centavos(D("0.82") * D(caso["remuneracion_cargo"])))
    return {
        "haber_general": base["haber_inicial"],
        "suplemento": total - base["haber_inicial"],
        "haber_inicial": total,
    }


def diferencial(caso):
    """Prorrateo: cada año vale 30 / N y la edad baja en proporción (Decreto 4257/68 art. 7)."""
    comunes = anios([s for s in caso["servicios"] if not s.get("regimen_diferencial")], "1950-01", "2100-01")
    propios = anios([s for s in caso["servicios"] if s.get("regimen_diferencial")], "1950-01", "2100-01")
    regla = caso["regla_diferencial"]
    edad_general = 65 if caso["sexo"] == "varon" else 60
    baja = D(edad_general - regla["edad"]) * propios / regla["anios"]
    return {
        **general(caso),
        "anios_equivalentes": centavos(comunes + D(propios) * 30 / regla["anios"]),
        "edad_exigida": centavos(edad_general - baja),
    }


def repartir(total, pesos):
    """Al centavo: los que sobran van a las partes de mayor resto."""
    exactas = [total * p / sum(pesos) for p in pesos]
    partes = [x.quantize(CENTAVO, ROUND_DOWN) for x in exactas]
    faltan = int((total - sum(partes)) / CENTAVO)
    for i in sorted(range(len(pesos)), key=lambda i: partes[i] - exactas[i])[:faltan]:
        partes[i] += CENTAVO
    return partes


def pension(caso):
    """50 % al cónyuge si hay hijos con derecho (70 % si no) y 20 % a cada hijo menor de 18."""
    fallecimiento = date.fromisoformat(caso["fallecimiento"])

    def edad(nacimiento):
        n = date.fromisoformat(nacimiento)
        return fallecimiento.year - n.year - ((fallecimiento.month, fallecimiento.day) < (n.month, n.day))

    con_derecho = [b for b in caso["beneficiarios"] if b["tipo"] == "conyuge" or edad(b["nacimiento"]) < 18]
    hijos = sum(b["tipo"] == "hijo" for b in con_derecho)
    pesos = [D(20) if b["tipo"] == "hijo" else D(50 if hijos else 70) for b in con_derecho]
    minimo, maximo = (vigente(MONTOS, caso["alta"], c) for c in ("haber_minimo", "haber_maximo"))
    grupo = min(maximo, max(minimo, centavos(D(caso["haber_causante"]) * min(D(100), sum(pesos)) / 100)))
    partes = iter(repartir(grupo, pesos))
    return {
        "total_pensiones": grupo,
        "partes": [next(partes) if b in con_derecho else centavos(0) for b in caso["beneficiarios"]],
    }


# --- Movilidad ---------------------------------------------------------------------------------


def ley_27426(periodo):
    """70 % IPC + 30 % RIPTE del trimestre cerrado seis meses antes, en marzo, junio, etcétera."""
    if int(periodo[5:]) % 3:
        return D(0)
    cierre, previo = mes(num(periodo) - 6), mes(num(periodo) - 9)
    variacion = D("0.7") * (IPC[cierre] / IPC[previo] - 1) + D("0.3") * (RIPTE[cierre] / RIPTE[previo] - 1)
    return centavos(variacion * 100)


def mover(haber, base, hasta, tramo=None):
    """El haber de cada mes: el ajuste del mes sobre el haber del anterior, al centavo."""
    haber, meses = D(haber), {base: D(haber)}
    for periodo in rango(mes(num(base) + 1), hasta):
        if tramo and tramo["desde"] <= periodo <= tramo["hasta"]:
            porcentaje, suma = ley_27426(periodo), D(0)
        else:
            porcentaje, suma = AJUSTES.get(periodo, (D(0), D(0)))
        haber = centavos(centavos(haber * (1 + porcentaje / 100)) + suma)
        meses[periodo] = haber
    return meses


# --- Liquidación -------------------------------------------------------------------------------


def coeficiente(desde, hasta):
    """Tasa pasiva del BCRA: el índice publicado es un porcentaje acumulado."""
    if desde >= hasta:
        return D(1)
    cociente = (100 + TASA[hasta.isoformat()]) / (100 + TASA[desde.isoformat()])
    return cociente.quantize(D("0.000001"), ROUND_HALF_UP)


def aporte(haber, minimo):
    """Aporte al INSSJP: 3 % hasta el haber mínimo y 6 % sobre lo que lo excede."""
    return D("0.03") * min(haber, minimo) + D("0.06") * max(D(0), haber - minimo)


def liquidar(caso):
    cierre = date.fromisoformat(caso["liquidacion"])
    reclamo = mes(num(caso["reclamo"]) - 24)
    debido = mover(caso["haber_judicial"], caso["alta"], caso["hasta"])
    cobrado = mover(caso["cobrado_al_alta"], caso["alta"], caso["hasta"])
    filas, descuento = [], D(0)
    for periodo in rango(max(caso["alta"], reclamo), caso["hasta"]):
        minimo, maximo = (vigente(MONTOS, periodo, c) for c in ("haber_minimo", "haber_maximo"))
        del_mes = max(D(0), min(debido[periodo], maximo) - cobrado[periodo])
        parte = D(0)
        if periodo[5:] in ("06", "12"):
            parte = D(min(6, num(periodo) - num(caso["alta"]) + 1)) / 12
        capital = del_mes + centavos(del_mes * parte)
        vence = min(fin_de_mes(periodo), cierre)
        filas.append([vence, capital])
        descuento += centavos(
            aporte(cobrado[periodo] + del_mes, minimo)
            - aporte(cobrado[periodo], minimo)
            + aporte((cobrado[periodo] + del_mes) * parte, minimo * parte)
            - aporte(cobrado[periodo] * parte, minimo * parte)
        )
    capital = sum(f[1] for f in filas)
    intereses = sum(centavos(c * (coeficiente(v, cierre) - 1)) for v, c in filas)
    resultado = {
        "primer_mes": max(caso["alta"], reclamo),
        "capital": capital,
        "intereses": intereses,
        "total": capital + intereses,
    }
    if "pagos" not in caso:
        return resultado
    saldo, pagado = imputar(filas, caso["pagos"], cierre)
    descuento = centavos(descuento)
    return resultado | {
        "pagos_a_cuenta": pagado,
        "saldo": saldo,
        "aporte_inssjp": descuento,
        "neto": saldo - descuento,
    }


def imputar(filas, pagos, cierre):
    """Cada pago: primero a los intereses devengados y después al capital vencido, a prorrata."""
    deudas = [{"desde": v, "capital": c} for v, c in filas]
    pendientes = D(0)
    for pago in [*pagos, None]:
        hasta = date.fromisoformat(pago["fecha"]) if pago else cierre
        vencidas = [d for d in deudas if d["desde"] <= hasta and d["capital"]]
        for d in vencidas:
            pendientes += centavos(d["capital"] * (coeficiente(d["desde"], hasta) - 1))
            d["desde"] = hasta
        if not pago:
            break
        monto = D(pago["monto"])
        a_intereses = min(monto, pendientes)
        pendientes -= a_intereses
        a_capital = min(monto - a_intereses, sum(d["capital"] for d in vencidas))
        if a_capital:
            for d, parte in zip(vencidas, repartir(a_capital, [d["capital"] for d in vencidas]), strict=True):
                d["capital"] -= parte
    return sum(d["capital"] for d in deudas) + pendientes, sum(D(p["monto"]) for p in pagos)


# --- Casos -------------------------------------------------------------------------------------


def esperado(caso):
    tipo = caso.get("calculo")
    if tipo == "general":
        return general(caso)
    if tipo == "comparacion":
        return {c: general(caso, c) for c in ("oficial", "judicial_isbic")}
    if tipo == "docente":
        return docente(caso)
    if tipo == "diferencial":
        return diferencial(caso)
    if tipo == "pension":
        return pension(caso)
    if tipo == "movilidad":
        legal = mover(caso["haber"], caso["base"], caso["hasta"])[caso["hasta"]]
        tramo = caso.get("tramo")
        judicial = tramo and mover(caso["haber"], caso["base"], caso["hasta"], tramo)[caso["hasta"]]
        return {"legal": legal} | ({"judicial": judicial} if judicial else {})
    if tipo == "liquidacion":
        return liquidar(caso)
    if tipo == "completo":
        haber = general(caso)
        final = mover(haber["haber_inicial"], caso["alta"], caso["movilidad_hasta"])
        juicio = caso["liquidacion"] | {"alta": caso["alta"], "haber_judicial": haber["haber_inicial"]}
        return {
            "haber_inicial": haber["haber_inicial"],
            "movilidad": final[caso["movilidad_hasta"]],
            "liquidacion": liquidar(juicio),
        }
    return None


def texto(x):
    if isinstance(x, dict):
        return {k: texto(v) for k, v in x.items()}
    if isinstance(x, list):
        return [texto(v) for v in x]
    return str(x)


def main():
    casos = json.loads((AQUI / "casos.json").read_text(encoding="utf-8"))["casos"]
    salida = {c["id"]: texto(r) for c in casos if (r := esperado(c))}
    (AQUI / "esperado.json").write_text(
        json.dumps(salida, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n"
    )
    print(f"{len(salida)} casos con importe esperado")


if __name__ == "__main__":
    main()
