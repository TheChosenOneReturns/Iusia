# Regímenes previsionales especiales y diferenciales: investigación y plan para Iusia

**Estado (2026-12-16):** las etapas 1 (#356), 2 (#358), 3 (#364) y 4 (#375) ya están en `main`. Faltan las etapas 5 a 8: qué hay que hacer en cada una está en [`etapas-5-a-8-regimenes-especiales.md`](etapas-5-a-8-regimenes-especiales.md). El resumen, la sección 7 y la tabla de la sección 9 describen lo que hacía Iusia antes de la etapa 1.
**Fecha:** 2026-12-14; corregido el 2026-12-15 y el 2026-12-16 (secciones 3.2, 6.1 y 8.2 D, tras leer las normas docentes).
**Autor:** claude, en la rama `claude/regimenes-especiales`.

Este documento hace dos cosas. Primero reúne lo que dicen las normas y los fallos sobre los regímenes previsionales especiales y diferenciales del SIPA. Después propone cómo aplicarlos en Iusia, en etapas.

Complementa, sin reemplazarlos, a:

- [`informe-tecnico-haber-jubilatorio.md`](informe-tecnico-haber-jubilatorio.md);
- [`primer-haber-variantes.md`](primer-haber-variantes.md), sección 5;
- las guías del frontend para [especiales](guia-frontend-regimenes-especiales.md) y [diferenciales](guia-frontend-regimenes-diferenciales.md).

## Índice

1. [Resumen](#1-resumen)
2. [Alcance, fuentes y cómo leer este documento](#2-alcance-fuentes-y-cómo-leer-este-documento)
3. [Conceptos y fórmulas comunes](#3-conceptos-y-fórmulas-comunes)
4. [Tabla comparativa](#4-tabla-comparativa)
5. [Regímenes diferenciales](#5-regímenes-diferenciales)
6. [Regímenes especiales](#6-regímenes-especiales)
7. [Qué cubre hoy Iusia](#7-qué-cubre-hoy-iusia)
8. [Diseño para Iusia](#8-diseño-para-iusia)
9. [Plan por etapas](#9-plan-por-etapas)
10. [Lo que no se verificó](#10-lo-que-no-se-verificó)
11. [Fuentes](#11-fuentes)

## 1. Resumen

- **Dos familias.**
  - Los **diferenciales** bajan la edad y los años de servicio por el tipo de tarea: insalubre, penosa o que envejece antes de tiempo. El haber es el del régimen general: PBU + PC + PAP.
  - Los **especiales** cambian el haber: 82 % u 85 % de la remuneración del cargo, con movilidad propia. En el SIPA se pagan como un suplemento sobre el haber general.
- **Lo que Iusia ya hace:**
  - el haber inicial de los cinco regímenes especiales vigentes (docente, docente universitario, investigador, magistrado y Servicio Exterior);
  - los requisitos de los diferenciales del catálogo: construcción, rural, Decreto 4257/68 arts. 1 y 2, discapacidad y ceguera.
- **Lo que falta, en orden de prioridad:**
  1. Ampliar el catálogo de diferenciales con las 19 actividades leídas del anexo del Decreto 633/2018 y afines. Hoy el usuario tiene que escribir la edad y los años a mano.
  2. La movilidad propia de los especiales en la movilidad, la liquidación y el comparativo. Hoy una docente o un magistrado se liquidan con la movilidad general, que no es la suya.
  3. La equivalencia de 1,2 años comunes por cada año diferencial (30/25) para la PC y la PAP. La reconocieron salas de la Cámara Federal de la Seguridad Social (*Nieva*, 2019; *López*, 2022), y otra la rechazó (*Von Diezelski*, 2011). Se ofrece como un reclamo posible, no como el haber de ANSES.
  4. El prorrateo docente con servicios mixtos.
  5. La jubilación especial de la Ley 27.675 (VIH y hepatitis B o C).
  6. Aeronavegantes (bonificación por horas de vuelo), Antártida (cómputo doble) y dos regímenes diferenciales en un mismo caso.
  7. Invalidez y pensión en los regímenes especiales.
  8. Derechos adquiridos antes de la Ley 27.546 y regímenes derogados que todavía generan derechos, como la Ley 22.955.
- **Cada etapa lleva tres PR:**
  - el del contrato, aditivo en v1, que revisa antigravity;
  - el del backend;
  - el de la pantalla.
- **Criterios pendientes:** los nuevos entran como `pendiente` en `data/criterios.csv` hasta que los valide un previsionalista.

## 2. Alcance, fuentes y cómo leer este documento

- **Alcance:** los regímenes del SIPA vigentes y los derogados que todavía generan derechos.
  - Quedan fuera las Fuerzas Armadas y de seguridad, las cajas provinciales y municipales no transferidas y las cajas de profesionales. No se investigaron; solo importan para la reciprocidad.
- **Fuentes oficiales:**
  - normas: el portal de normativa de argentina.gob.ar (mismo número de InfoLEG), InfoLEG y el Boletín Oficial;
  - fallos de la Corte Suprema: notas del Centro de Información Judicial (CIJ) y dictámenes de la Procuración General.
  - Los fallos de cámara se leyeron en copias de vLex o de diarios jurídicos, que no son fuentes oficiales. Se dice en cada caso.
- **Marcas:**
  - **[no verificado]**: el dato no se pudo leer en una fuente oficial ni en una copia fiel del texto. Sale de un resumen, una nota periodística o un fragmento de búsqueda.
  - **[releer]**: el dato se leyó, pero la redacción exacta conviene confirmarla antes de implementarlo.
- **Enlaces:**
  - `argentina.gob.ar/normativa/nacional/norma-N/texto` es la norma N de InfoLEG. También se abre en `servicios.infoleg.gob.ar/infolegInternet/verNorma.do?id=N`.
  - Los enlaces se leyeron entre el 13 y el 14 de diciembre de 2026.
- **Ejemplos:** todos son ficticios. Los montos no salen de ninguna persona ni de ninguna tabla real. Un «haber máximo» de un ejemplo es un número inventado para mostrar la cuenta.

## 3. Conceptos y fórmulas comunes

### 3.1 Diferencial, especial y edad reducida

| Familia | Qué cambia | Haber | Ejemplos |
| --- | --- | --- | --- |
| Diferencial (tareas insalubres, penosas o de envejecimiento prematuro) | Menos edad y menos años de servicio | El del régimen general (Decreto 4257/68 art. 6) | Decreto 4257/68, Decreto 2136/74, Ley 20.740 |
| Edad reducida por actividad o condición | Requisitos propios | El general, salvo lo que diga la ley | Construcción (Ley 26.494), rural (Ley 26.727), discapacidad (Ley 20.475), ceguera (Ley 20.888), VIH (Ley 27.675) |
| Especial | Requisitos propios y haber como porcentaje del cargo, con movilidad propia | Suplemento sobre el haber general hasta el 82 % u 85 % | Docentes, universitarios, investigadores, Poder Judicial y Ministerio Público, Servicio Exterior |

### 3.2 Prorrateo de servicios mixtos

Lo usan los diferenciales que lo prevén (Decreto 4257/68 art. 7, Ley 26.727 art. 79, Res. SSS 18/2009 anexo ap. 4 y los decretos de cada actividad) y los docentes (Ley 24.016 art. 3; ver 6.1). Es la fórmula que ya aplica Iusia, documentada en `RegimenDiferencial` y en `Regimen` del contrato.

```
años equivalentes  n_eq = n_com + n_dif × N_gen / N_dif        (tiene que llegar a N_gen = 30)
edad exigida       E    = E_gen − (E_gen − E_dif) × mín(1; n_dif / N_dif)
```

`E_gen` es 65 para el varón y 60 para la mujer.

- **De dónde sale.** El procedimiento está en el art. 16 del Decreto 8525/68 (t.o. 1975), reglamentario de las Leyes 18.037 y 18.038. Se leyó el texto original, que salió como art. 18 en el [Boletín Oficial del 10/01/1969](https://archive.org/details/Boletin_Oficial_Republica_Argentina_1ra_seccion_1969-01-10), págs. 15 y 16. La equivalencia entre los dos números se dedujo del contenido.
  - Inc. a: la diferencia entre las edades baja en proporción a los servicios computados, sin contar los que pasan del mínimo.
  - Inc. c: antes hay que llevar los servicios a un mismo tiempo exigido.
  - Inc. d: el exceso de edad que compensa servicios se cuenta desde la edad que dio el prorrateo.
  - Inc. e: «En los cómputos finales se despreciarán en todos los casos las fracciones menores de un mes».
- **Para quién vale la remisión.** Las normas docentes remiten a ese artículo en forma expresa (6.1). El Decreto 4257/68 art. 7 remite al art. 65 del Decreto 55.211/35, leído en el [Boletín Oficial del 29/01/1935](https://archive.org/details/Boletin_Oficial_Republica_Argentina_1ra_seccion_1935-01-29): se suma el porcentaje que cada tiempo es del que exige su régimen, y hay derecho desde el 100 %. Es la misma cuenta, pero no dice cómo baja la edad. Por eso `EDAD_PRORRATEADA` (#94) sigue pendiente.
- **Con más de una actividad diferencial**, cada tiempo se lleva a 30 años con su propio N_dif y la edad baja por cada una. Lo que pasa de 30 se descuenta del régimen que exige más años (incs. a y c).
- **Si no se cumple el régimen**, se evalúa el régimen general con los servicios diferenciales como comunes. Rige la compensación de 2 años de edad excedente por cada año de servicio faltante (Ley 24.241 art. 19).
- **Rural:** el exceso de edad también compensa contra la edad prorrateada. Es un criterio del instructivo PREV-11-32 de ANSES, que no se leyó en su texto oficial.

**Ejemplo ficticio.** Varón con 15 años en minas subterráneas (Decreto 4257/68 art. 2 inc. b: 50 años de edad y 25 de servicios) y 12 años comunes.

- n_eq = 12 + 15 × 30 / 25 = 12 + 18 = **30**: cumple los servicios.
- E = 65 − (65 − 50) × 15 / 25 = 65 − 9 = **56 años**.

### 3.3 Suplemento de los regímenes especiales

Es el orden que ya documenta `Regimen` en el contrato:

```
H_gen      = mín(máx(PBU + PC + PAP; mínimo); máximo)        haber general otorgado
H_reg      = porcentaje × base                               (con el límite del cargo en magistrados y Servicio Exterior)
S          = máx(0; H_reg − H_gen)                           suplemento
deducción  = 15 % × máx(0; H_gen + S − máximo del alta)      (docentes, universitarios e investigadores, desde 2009-03)
haber      = H_gen + S − deducción
```

- **Deducción del art. 9 ap. 2 de la Ley 24.463:** desde 2009-03 rige la Res. SSS 6/2009 art. 9. Antes, la escala de la Ley 25.239 art. 25.
- **Magistrados y Servicio Exterior:** no tienen deducción. Su límite es la remuneración del cargo neta del aporte del 18 %, es decir, el 82 % del cargo.

**Ejemplos ficticios:**

- **Docente.**
  - H_gen = $ 900.000,00 y cargo al cese = $ 1.500.000,00.
  - H_reg = 82 % × 1.500.000,00 = $ 1.230.000,00, así que S = $ 330.000,00.
  - Con un máximo ficticio de $ 2.000.000,00 no hay excedente: haber = **$ 1.230.000,00**.
- **Docente con deducción.**
  - Cargo = $ 3.000.000,00, así que H_reg = $ 2.460.000,00 y S = $ 1.560.000,00.
  - Excedente sobre el máximo ficticio: $ 460.000,00. Deducción: 15 % = $ 69.000,00.
  - Haber = **$ 2.391.000,00**.
- **Magistrado.**
  - Promedio de 120 remuneraciones = $ 5.000.000,00, así que el 82 % = $ 4.100.000,00.
  - Cargo al cese = $ 4.800.000,00, así que el límite = 82 % × 4.800.000,00 = $ 3.936.000,00.
  - H_reg = $ 3.936.000,00. Con H_gen = $ 1.800.000,00, S = $ 2.136.000,00 y haber = **$ 3.936.000,00**.
- **Investigador.**
  - Cargo al cese con 24 meses consecutivos = $ 2.000.000,00, así que H_reg = 85 % = $ 1.700.000,00.
  - Con H_gen = $ 1.100.000,00, S = $ 600.000,00. No supera el máximo ficticio: haber = **$ 1.700.000,00**.
- **Simultaneidad universitaria** (Ley 26.508 art. 1 inc. b).
  - 15 años × 2,7333 % × 82 % = 15 × 2,241306 % = 33,61959 % del mejor cargo.
  - Con un cargo de $ 1.000.000,00, el adicional = **$ 336.195,90**.

## 4. Tabla comparativa

«Prorrateo» dice si la norma admite servicios comunes con prorrateo. «Iusia» dice qué cubre hoy: **R** = requisitos del haber inicial; **H** = haber inicial; **—** = nada (solo con `requisitos_diferenciales` manuales, cuando aplica).

| Régimen | Norma | Edad V / M | Servicios | Prorrateo | Haber | Aporte o contribución adicional | Movilidad | Iusia |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Tareas penosas e insalubres, art. 1 (6 incisos) | Decreto 4257/68 | 55 / 52 | 30 | Sí (art. 7) | General | Contribución + 2 puntos (art. 9; Decreto 633/2018) | General | R |
| Laminación, acería, fundición y minas subterráneas, art. 2 | Decreto 4257/68 y Decreto 2338/69 | 50 / 50 | 25 | Sí | General | + 2 | General | R |
| Aeronavegantes, art. 3 | Decreto 4257/68 | 50 / 50 | 30, con bonificación por horas de vuelo | Art. 7 (Decreto 55.211/35 art. 65) | General | + 2 | General | — |
| Antártida e Islas del Atlántico Sur, art. 4 | Decreto 4257/68 | 55 / 55 | 30, con cómputo doble | Art. 7 (Decreto 55.211/35 art. 65) | General | + 2 | General | — |
| Insalubres declaradas por la autoridad laboral | Decreto 4257/68 art. 1 inc. f; Res. MTEySS 434/2002 | 55 / 52 | 30 | Sí | General | + 2 | General | R (art1_f) |
| Luz y Fuerza | Decreto 937/74 (y 595/74); Res. MTEySS 268/2009 | 55 / 55 | 30 | Sí | General, más un suplemento hasta el 70 % del promedio de 12 meses (ver el [informe](informe-regimenes-y-fallos.md)) | Contribución + 2 y aporte + 2 | Índice propio de la SSS | R (sin el suplemento) |
| Vidrio | Decreto 3176/71 | 50 / 50 | 25 | Sí | General | + 3 de aporte y contribución (texto original) | General | — |
| Carne, chacinado y aves | Decretos 3555/72 y 8746/72; Res. MTEySS 759/2010 | 55 / 50 | V 30, M 27 | Sí | General | + 3 (texto original) | General | — |
| Telefonistas (mujeres) | Decreto 4645/72 | — / 50 | 25 | Sí | General | + 3 | General | — |
| Estibadores, capataces y guincheros | Decreto 5912/72 | 52 o 55 | Remite a la Ley 18.037 art. 27 inc. b [releer] | Sí | General | + 3 | General | — |
| Ferroviarios, ramal Puerta Tastil–Socompa | Decreto 710/73 | 50 / 50 | 25 | Sí | General | + 3 | General | — |
| Señaleros ferroviarios | Decreto 1851/73 | 55 / 55 | 30 | Sí | General | + 3 | General | — |
| Telegrafistas | Decreto 2371/73 | 55 / 50 | V 30, M 25 | Sí | General | + 3 | General | — |
| Policía de establecimientos navales | Decreto 1967/73 | 55 / 55 | 30 | Sí | General | + 3 | General | — |
| Personal embarcado | Decreto 6730/68 | 52 / 52 | 25 | Sí (art. 4, remite al Decreto 55.211/35 art. 65) | General | Sin adicional | General | — |
| Forja y fragua | Decreto 182/74 | 50 / 50 | 25 | Sí | General | Contribución + 2 | General | — |
| Amarradores en barcazas de empuje | Decreto 2135/74 | 52 / 52 | 25 | Sí | General | + 2 | General | — |
| Petroleros y gasíferos (exploración en campaña, boca de pozo) | Decreto 2136/74; Res. MTEySS 897/2015 | 50 / 50 | 25 | Sí | General | + 2 | General | — |
| Ferroviarios (operador de trenes, cuadrilla, cambista y otros) | Decreto 2137/74 | 55 / 55 | 30 | Sí | General | + 2 | General | — |
| Ferrobarcos | Decreto 992/75 | 52 / 52 | 25 | Sí | General | + 2 | General | — |
| Dragado y balizamiento | Decreto 1852/75 | 52 / 52 | 25 | Sí | General | + 2 | General | — |
| Camioneros en relación de dependencia | Ley 20.740 | 55 / 55 | 25 | Sí | General | Contribución + 2 | General | — |
| Camioneros autónomos | Ley 20.740 | 60 / 60 | 30 de actividad | Sí | General | + 3 | General | — |
| CENARESO | Decreto 14/87 | 55 / 52 | 30 | Sí | General | [no verificado] | General | — |
| Construcción | Ley 26.494; Res. SSS 18/2009 | 55 / 55 | 300 meses, con 80 % de los últimos 180 en la industria | Subsidiario: 55 años y 25 de servicios (Res. SSS 37/2009) | General | Contribución + 2 % a + 5 % (art. 2) | General | R |
| Rural | Ley 26.727 arts. 78 a 83 | 57 / 57 | 25 con aportes | Sí (art. 79) | General | Contribución + 2 % (art. 80) | General | R |
| Discapacidad | Ley 20.475 | 45 (dep.) o 50 (aut.) | 20, con los 10 años previos en disminución | No | General, más 1 % por año sobre 20 (art. 5) [releer] | — | General | R (sin el art. 5) |
| Ceguera | Ley 20.888 | 45 años o 20 de servicios | «y/o» | No | General | — | General | R |
| VIH y hepatitis B o C | Ley 27.675 arts. 24 a 27 | 50 al pedirla | 20, y 10 desde el diagnóstico | No | General (PBU + PC + PAP) | — | General (Ley 24.241 art. 32) | — |
| Docentes (inicial a superior no universitario) | Ley 24.016; Decreto 137/05; Res. SSS 33/2005 | 60 / 57 | 25 con 10 frente a alumnos, o 30 | Sí, desde 10 años docentes (art. 3 párr. 3; Decreto 8525/68 art. 16) | 82 % del cargo al cese | Aporte personal + 2 puntos (art. 8) | Propia (82 % móvil; *Gemelli*) | H |
| Docentes universitarios | Ley 26.508; Res. SSS 33/2009 | 65 / 60 | 25 universitarios, 10 frente a alumnos | [no verificado] | 82 %; simultaneidad 2,7333 % del 82 % por año | [no verificado] | Propia [no verificado] | H |
| Investigadores | Ley 22.929; Decreto 160/05; Res. SSS 41/2005 | 65 / 60 | 30, con 15 continuos o 20 discontinuos en investigación | [no verificado] | 85 % del cargo al cese (24 meses) | Aporte + 2 % [no verificado] | Personal en actividad (art. 7) | H |
| Poder Judicial y Ministerio Público | Ley 24.018 (texto de la Ley 27.546); Res. SSS 10/2020 anexo I | V 60 a 64 (escala de 2020 a 2024), 65 después [releer]; M 60 | 30, con 10 continuos o 15 discontinuos en cargos del Anexo I | Art. 10 bis: la diferencia de haber, a prorrata | 82 % del promedio de 120 remuneraciones, con el límite del cargo | Aporte 11 % + 7 puntos | Variación del salario del cargo (Ley 27.546 art. 17) | H |
| Servicio Exterior | Ley 22.731 (texto de la Ley 27.546); Res. SSS 10/2020 anexo II | 65 / 65 | 30, con 15 continuos o 20 discontinuos | [no verificado] | 82 % del promedio de 120 remuneraciones, con el límite del cargo | Aporte 11 % + 7 puntos | Por la categoría (art. 6) | H |

## 5. Regímenes diferenciales

### 5.1 Marco general

- **Ley 24.241 art. 157** ([texto actualizado](https://www.argentina.gob.ar/normativa/nacional/ley-24241-639/actualizacion)).
  - Encarga al Poder Ejecutivo proponer, en un año, el listado de actividades con regímenes diferenciales.
  - Mientras tanto mantiene la Ley 24.175 y prorroga sus plazos.
  - Un párrafo fue sustituido por la Ley 26.222 art. 12.
  - [releer] Según la lectura de esta tarea, admite hasta 10 años menos de edad y de servicios y un aporte o contribución adicional de hasta el 5 %. Es un resumen; conviene releer la redacción vigente.
- **Ley 24.017** ([normas modificadas](https://www.argentina.gob.ar/normativa/nacional/norma-416/normas)).
  - Prorroga por 180 días, desde el 01/01/1992, los regímenes diferenciales.
  - Su página de normas modificadas lista unos 35 regímenes.
- **Decreto 633/2018** (BO 10/07/2018, [Boletín Oficial](https://www.boletinoficial.gob.ar/detalleAviso/primera/187787/20180710)).
  - Art. 1: restablece las contribuciones patronales adicionales «previstas en las respectivas normas».
  - Sus considerandos citan el Decreto 688/76 art. 20, que las había unificado en 2 puntos (no leído).
  - Art. 2: el anexo es enunciativo, no taxativo.
  - Rige a los 30 días de su publicación.
- **Anexo del Decreto 633/2018** (IF-2018-29746761-APN-SECSS#MT, leído). Treinta normas, todas con contribución adicional del 2 %:
  - Decretos 4257/68, 3176/71, 3555/72, 4645/72, 5912/72, 8746/72, 710/73, 1805/73, 1851/73, 1967/73, 2371/73, 182/74, 937/74, 2135/74, 2136/74, 2137/74, 992/75, 1851/75, 1852/75 y 1825/87;
  - Res. MTEySS 383/03, 864/04, 140/06, 1444/10, 759/10, 716/05 y 897/15;
  - Res. SSS 321/80;
  - Leyes 20.740 y 24.004.
- **RG AFIP 4393/2019** [no verificado]: según la lectura de esta tarea, la contribución adicional se ingresa desde el devengado 11/2018 o 12/2018, según el empleador. No se guardó el enlace oficial.
- **Importancia para Iusia:**
  - La contribución adicional es del empleador: el motor no la calcula.
  - Sirve como indicio de prueba: si el empleador la ingresó, el servicio figura como diferencial en sus declaraciones juradas.

### 5.2 Decreto 4257/68

[Texto actualizado](https://www.argentina.gob.ar/normativa/nacional/decreto-4257-1968-170834/actualizacion).

- **Art. 1:** 55 años (varón) o 52 (mujer) y 30 años de servicios, en tareas habituales:
  - a) contacto directo con enfermos en leprosarios, salas de infecciosos y establecimientos psiquiátricos;
  - b) cámaras frías declaradas insalubres;
  - c) personal ferroviario de conducción;
  - d) conductores de transporte colectivo de pasajeros;
  - e) minería a cielo abierto;
  - f) lugares declarados insalubres por la autoridad nacional, hoy la provincial (ver 5.3).
- **Art. 2:** 50 años y 25 de servicios para:
  - a) laminación, acería y fundición (Decreto 2338/69);
  - b) minas subterráneas.
- **Art. 3: aeronavegantes.** 50 años y 30 de servicios, con un año de bonificación:
  - cada 400 horas de vuelo en trabajo aéreo;
  - cada 600 como instructor o inspector;
  - cada 620 como piloto solo;
  - cada 775 en pilotos alternados y demás aeronavegantes;
  - cada 1000 como auxiliar.

  Los años bonificados no pueden pasar del 50 % del total computado. Las horas las certifica la autoridad aeronáutica. Releído el 2026-12-16: las fracciones de más de 6 meses tampoco «se computarán como años enteros».

  El tope del 50 % tiene dos lecturas. La Circular ANSeS (GP) 62/93, citada en un trabajo de Guillermo Jáuregui, toma como total la suma del tiempo simple y las horas. Con la letra del decreto, la bonificación no pasaría del tiempo simple. Iusia usa la primera y muestra las dos cuando el tope actúa.
- **Art. 4:** Antártida e Islas del Atlántico Sur. 55 años y 30 de servicios, con cómputo doble de los servicios prestados allí.
- **Art. 5:** solo en relación de dependencia.
- **Art. 6:** el haber es el del régimen común.
- **Art. 7:** tareas alternadas con comunes: remite al art. 65 del Decreto 55.211/35. Es el prorrateo (3.2).
- **Art. 9:** contribución patronal más 2 puntos.
- **Art. 10:** el carácter diferencial consta en la certificación de servicios.
- **Lo modifican:**
  - el Decreto 633/2018;
  - el Decreto 2338/69;
  - la Ley 24.017;
  - la Res. SSS 54/2001, instructivo del verificador (no leída).

**Ejemplos ficticios:**

- **Art. 1 inc. d** (colectivero), mujer con 30 años de servicios todos en el régimen: cumple a los **52 años**.
- **Art. 3**, piloto en vuelos de pilotos alternados con 7.750 horas: 7.750 / 775 = **10 años** de bonificación.
  - Con 22 años de servicios, el total es 32. Cumple los 30.
  - El tope: 10 no pasa del 50 % de 32, que es 16.
- **Art. 4**, 6 años en la Antártida computados dobles: 12 años, más 18 comunes = **30**. Un varón necesita 65 − (65 − 55) × 12 / 30 = **61 años**. El decreto no dice si la edad baja con los años simples o con los dobles: Iusia usa los dobles, como criterio pendiente.

### 5.3 Tareas insalubres declaradas por la autoridad laboral

- **Quién declara.** La administración del trabajo de la provincia o de la Ciudad de Buenos Aires donde está el establecimiento.
  - Res. MTEySS 434/2002 ([texto](https://www.argentina.gob.ar/normativa/nacional/norma-75332/texto)), con los textos de la Res. MTEySS 860/2002 ([texto](https://www.argentina.gob.ar/normativa/nacional/80946/texto)).
  - La declaración es fundada y técnica, y el establecimiento tiene que estar en actividad en la primera inspección.
  - Quedan exceptuadas las actuaciones ingresadas a ANSES antes del 01/01/2003.
- **Impugnación.**
  - Pueden impugnarla ANSES, el empleador, el trabajador o el sindicato.
  - Se impugna ante el Consejo Federal del Trabajo, en 20 días hábiles y con efecto suspensivo, con dictamen de la SRT.
  - Después sigue la Cámara Nacional de Apelaciones del Trabajo.
- **Procedimiento.** Res. MTEySS 212/2003 ([texto](https://www.argentina.gob.ar/normativa/nacional/norma-84663/texto)): inspección, intimación, acto declarativo o de levantamiento, notificación a ANSES y registros provincial y nacional.
- **Retroactividad.** Ninguna de las tres resoluciones fija si la declaración vale hacia atrás. Lo resolvieron los fallos de abajo.
- **Enfermería.**
  - Ley 24.004 art. 24 ([texto](https://www.argentina.gob.ar/normativa/nacional/ley-24004-1991-403/texto)): declara insalubres las tareas de enfermería en cuidados intensivos, neuropsiquiatría, infectocontagiosas, radiaciones, oncología y emergencias. No fija la edad.
  - Res. SSS 70/1997 ([texto](https://www.argentina.gob.ar/normativa/nacional/norma-45652/texto)): para cuidados intensivos aplica por analogía el Decreto 4257/68 art. 1, incs. b y f.
- **Prueba.**
  - Decreto 863/2000 ([texto](https://www.argentina.gob.ar/normativa/nacional/norma-64556/texto)): observó en parte la Ley 25.322 sobre la acreditación de servicios diferenciales (la ley no se leyó).
  - Cita la Ley 18.037 art. 71: el carácter diferencial no se prueba solo con testigos.

**Fallos.**

| Tribunal y carátula | Fecha | Qué resolvió | Fuente | Estado |
| --- | --- | --- | --- | --- |
| CSJN, *Moyano, Juan Carlos c/ ANSES s/ dependientes otras prestaciones* (Casa de Moneda) | [no verificado]. Por la integración que nombra la nota (Lorenzetti, Fayt, Petracchi, Zaffaroni y Maqueda, con disidencia de Highton de Nolasco), anterior a fines de 2014: es una inferencia | Con el dictamen de la Procuración, dejó sin efecto la sentencia: la falta de declaración previa de insalubridad «no resulta óbice» para el régimen diferencial | [Diario Judicial, «Imprimir billetes es insalubre»](https://www.diariojudicial.com/news-34823-imprimir-billetes-es-insalubre) | Fecha y Fallos no verificados |
| CFSS Sala I, *Cabral, Jerónimo Vicente c/ ANSeS* | 30 de abril, año [no verificado] (nota de 2010) | Se computa todo el período trabajado en condiciones insalubres, no solo desde la declaración | Nota periodística; el PDF del fallo redirige a un sitio de pago y no se leyó | [no verificado] |
| Cámara Federal de Salta Sala I, *Bazán, Oscar Eduardo c/ ANSES*, FSA 25000677/2007 | 25/04/2017 | Insalubridad declarada por resoluciones provinciales de Salta; otorga el beneficio. La parte dispositiva no se leyó | [vLex](https://ar.vlex.com/vid/bazan-oscar-eduardo-c-677923289) | Copia no oficial |
| Cámara Federal de Mendoza Sala B, *Abraham Zarzur c/ ANSES*, FMZ 23043461/2009 | 19/09/2019 | YPF con resoluciones de Mendoza; ANSES alegó la incompetencia provincial. El resultado no se leyó | [vLex](https://ar.vlex.com/vid/abraham-zarzur-c-anses-819330397) | Copia no oficial |
| Cámara Federal de Rosario Sala A, *Leguizamón, Ángel Serapio c/ ANSES* | 30/03/2023 | SOMISA (Res. PBA 7656/2009; Decreto 4257/68 art. 2 inc. a). El resultado no se leyó | [vLex](https://ar.vlex.com/vid/leguizamon-angel-serapio-c-927352292) | Copia no oficial |

**Importancia para Iusia.**

- Iusia no decide si una tarea es insalubre: computa los servicios que el usuario marca.
- Lo que sí puede hacer es avisar cuando un servicio marcado con el art. 1 inc. f es anterior a la fecha de la declaración. Lo admitiría como criterio judicial (*Moyano*), con un criterio pendiente (ver 8.2).

### 5.4 Actividades por decreto (anexo del Decreto 633/2018 y afines)

- Todas son en relación de dependencia y con el haber general.
  - **Corrección (2026-12-16):** Luz y Fuerza suma un suplemento hasta el 70 % del promedio de los últimos 12 meses (Res. MTEySS 268/2009), y Río Turbio, hasta el 82 % del cargo (Decreto 1474/2007). Iusia no los calcula. Están en el [informe de regímenes y fallos](informe-regimenes-y-fallos.md).
- Salvo que se diga otra cosa, prevén prorrateo con servicios comunes en su art. 2.
- Los enlaces son al texto en argentina.gob.ar.

| Norma | Actividad | Edad y servicios | Adicional (texto original) | Texto |
| --- | --- | --- | --- | --- |
| Decreto 937/74 (modificado por el 595/74) | Luz y Fuerza: balancines a más de 4 m, alta tensión, trabajo con tensión, medidores y más de 85 dB | 55 años y 30 de servicios | Contribución + 2 | [norma-171007](https://www.argentina.gob.ar/normativa/nacional/norma-171007/texto) |
| Res. MTEySS 1416/2023 | Nomenclador enunciativo de puestos del Decreto 937/74 (BO 10/11/2023; el anexo no se pudo leer) | — | — | [Boletín Oficial](https://www.boletinoficial.gob.ar/detalleAviso/primera/298213/20231110) |
| Decreto 3176/71 | Vidrio | 50 y 25 | + 3 de aporte y contribución | [norma-171863](https://www.argentina.gob.ar/normativa/nacional/norma-171863/texto) |
| Decreto 3555/72 | Carne | V 55 y 30; M 50 y 27 | + 3 | [norma-170525](https://www.argentina.gob.ar/normativa/nacional/norma-170525/texto) |
| Decreto 8746/72 | Chacinado | V 55 y 30; M 50 y 27 | + 3 | [norma-170526](https://www.argentina.gob.ar/normativa/nacional/norma-170526/texto) |
| Res. MTEySS 759/2010 | Equipara las procesadoras de aves con carne y chacinado | — | — | [norma-170524](https://www.argentina.gob.ar/normativa/nacional/norma-170524/texto) |
| Decreto 4645/72 | Telefonistas mujeres | 50 y 25 | + 3 | [norma-171874](https://www.argentina.gob.ar/normativa/nacional/norma-171874/texto) |
| Decreto 5912/72 | Estibadores (52 años), capataces y guincheros (55) | Servicios: remite a la Ley 18.037 art. 27 inc. b [releer] | + 3 | [norma-91666](https://www.argentina.gob.ar/normativa/nacional/norma-91666/texto) |
| Decreto 710/73 | Ferroviarios del ramal Puerta Tastil–Socompa | 50 y 25 | + 3 | [norma-170952](https://www.argentina.gob.ar/normativa/nacional/norma-170952/texto) |
| Decreto 1851/73 | Señaleros ferroviarios | 55 y 30 | + 3 | [norma-170961](https://www.argentina.gob.ar/normativa/nacional/norma-170961/texto) |
| Decreto 2371/73 | Telegrafistas (mínimo de 1500 palabras por jornada) | V 55 y 30; M 50 y 25 | + 3 | [norma-171871](https://www.argentina.gob.ar/normativa/nacional/norma-171871/texto) |
| Decreto 1967/73 | Policía de establecimientos navales | 55 y 30 | + 3 | [norma-171021](https://www.argentina.gob.ar/normativa/nacional/norma-171021/texto) |
| Decreto 6730/68 | Personal embarcado (Decreto-Ley 6395/46) | 52 y 25 | Sin adicional; prorrateo por el art. 4, que remite al Decreto 55.211/35 art. 65 | [norma-170982](https://www.argentina.gob.ar/normativa/nacional/norma-170982/texto) |
| Decreto 182/74 | Forja y fragua | 50 y 25 | Contribución + 2 | [norma-170998](https://www.argentina.gob.ar/normativa/nacional/norma-170998/texto) |
| Decreto 2135/74 | Amarradores en barcazas de empuje | 52 y 25 | + 2 | [norma-170848](https://www.argentina.gob.ar/normativa/nacional/norma-170848/texto) |
| Decreto 2136/74 | Petroleros y gasíferos: exploración en campaña y boca de pozo | 50 y 25 | + 2 | [norma-170905](https://www.argentina.gob.ar/normativa/nacional/norma-170905/texto) |
| Res. MTEySS 897/2015 | Detalla las tareas del Decreto 2136/74 y obliga a consignar «servicios diferenciales» en las certificaciones y en las declaraciones juradas | — | — | [norma-252225](https://www.argentina.gob.ar/normativa/nacional/norma-252225/texto) |
| Decreto 2137/74 | Ferroviarios: operador de trenes, cuadrilla, cambista y otros. Sustituye normas anteriores | 55 y 30 | + 2 | [norma-170963](https://www.argentina.gob.ar/normativa/nacional/norma-170963/texto) |
| Decreto 992/75 | Ferrobarcos | 52 y 25 | + 2 | [norma-170943](https://www.argentina.gob.ar/normativa/nacional/norma-170943/texto) |
| Decreto 1852/75 | Dragado y balizamiento | 52 y 25 | + 2 | [norma-171916](https://www.argentina.gob.ar/normativa/nacional/norma-171916/texto) |
| Ley 20.740 | Camioneros: en relación de dependencia, 55 y 25; autónomos, 60 y 30 de actividad | Ver la columna anterior | Contribución + 2; autónomos + 3 | [norma-170785](https://www.argentina.gob.ar/normativa/nacional/norma-170785/texto) |
| Decreto 14/87 | Personal del CENARESO | V 55 y 30; M 52 y 30 | [no verificado] | [norma-170824](https://www.argentina.gob.ar/normativa/nacional/norma-170824/texto) |

**Sobre los adicionales.**

- La columna «Adicional» es la del texto original de cada decreto.
- El Decreto 633/2018 los lista a todos con el 2 %, por la unificación del Decreto 688/76 art. 20 que citan sus considerandos (no leído).

**Del anexo, no se leyeron:**

- Decreto 1805/73 (seguridad operativa industrial, según la lista; la URL `norma-109619` dio 404);
- Decreto 1851/75;
- Decreto 1825/87 (usina eléctrica de YPF, según un foro) [no verificado];
- Res. SSS 321/80;
- Res. MTEySS 383/03, 864/04, 716/05, 140/06 y 1444/10. Según un fragmento de búsqueda, la 1444/10 extiende el Decreto 5912/72 [no verificado].

**Ejemplos ficticios:**

- **Camionero en relación de dependencia** (Ley 20.740: 55 años y 25 de servicios), varón con 10 años camioneros y 18 comunes:
  - n_eq = 18 + 10 × 30 / 25 = 18 + 12 = **30**;
  - E = 65 − (65 − 55) × 10 / 25 = 65 − 4 = **61 años**.
- **Empleada de un frigorífico** (Decreto 3555/72: mujer, 50 años y 27 de servicios) con 27 años todos en el régimen: cumple a los **50 años**.

**Fallos sobre la prueba.** Cámara Federal de La Plata Sala III, *Gorosito, Eduardo Ramón c/ ANSES*, 21/09/2023 ([vLex](https://ar.vlex.com/vid/gorosito-eduardo-ramon-c-945612931)). Ley 20.740, prueba de las tareas de camionero; el resultado del recurso extraordinario no se pudo leer.

### 5.5 Equivalencia del servicio diferencial para la PC y la PAP (fallos de cámara)

- **El problema.** Iusia calcula hoy la PC y la PAP con los años reales. Un trabajador con 25 años en boca de pozo cumple los requisitos como si tuviera 30, pero cobra la PC y la PAP de 25.
- **La regla que invocan los fallos.** La Ley 24.241 no dice cómo convertir esos años, y su art. 156 aplica en forma supletoria la Ley 18.037. El Decreto 8525/68 art. 16 inc. c), que reglamenta su art. 32, manda establecer antes «la equivalencia del tiempo de servicios». La mayoría de *Von Diezelski* entiende que esa regla es solo para quien suma servicios de regímenes distintos. Con 25 años de servicios la proporción es 30 / 25: 1,2 años comunes por año diferencial.
- **No hay una sola respuesta.** Para la etapa 3 se releyeron los fallos uno por uno. La primera versión de este documento le atribuía a *Nieva* la lectura del excedente, y no es así.

**Las dos lecturas.**

- **Lectura A:** todos los años diferenciales valen 30 / N_dif. Es la misma proporción que ya se usa para los requisitos.
- **Lectura B:** los N_dif años que cubren el requisito cuentan como reales, y solo los que pasan de ahí valen 30 / N_dif.

| Tribunal y carátula | Fecha | Qué dice | Lectura | Fuente |
| --- | --- | --- | --- | --- |
| CFSS Sala I, *López, Lorenzo c/ ANSES s/ reajustes varios*, expte. 73083/2019 | 16/05/2022 | «1.2 años comunes por cada año laborado en actividades insalubres». Hace lugar a la demanda para la PBU, la PAP y la PC, y ordena una nueva liquidación | A | [vLex](https://ar.vlex.com/vid/lopez-lorenzo-c-anses-904579967) |
| CFSS Sala II, *Nieva, José Rolando c/ ANSES s/ reajustes varios*, expte. CSS 63656/2016 | 29/11/2019 | Decreto 2136/74. «cada año de tareas diferenciales equivalen a 1.2 años de los comunes, a los efectos del cálculo de la PC y la PAP». Confirma en ese punto la sentencia de grado | A | [vLex](https://ar.vlex.com/vid/nieva-jose-rolando-c-830240997) |
| CFSS Sala III, *A.D.A. c/ ANSES* | 06/06/2014 | La misma regla, con 25 años | A | Citado en *Nieva*; no se leyó aparte |
| CFSS Sala III, *Broca, Belisario c/ ANSES* | 08/10/2018 | Cuenta 25 años, 7 meses y 13 días «a razón de 1,20» para la PC | A | [vLex](https://ar.vlex.com/vid/broca-belisario-c-anses-741603333); la copia corta antes de la parte resolutiva |
| Cámara Federal de Rosario Sala B, *Arredondo* y *De los Santos* | 18/05/2018 y 05/09/2018 | Los fundamentos van por la equivalencia de todos los años | A | [vLex](https://ar.vlex.com/vid/arredondo-roman-alfredo-c-723852097) y [vLex](https://ar.vlex.com/vid/santos-hugo-oscar-c-738166341); cortan antes de la parte resolutiva |
| CFSS Sala I, *Von Diezelski, Alfredo c/ ANSeS*, SD 139039 | 28/04/2011 | **La mayoría rechazó la equivalencia:** el actor no necesitó servicios comunes para jubilarse (31 años, 29 diferenciales). La disidencia de Pérez Tognola la daba para los años trabajados «en exceso» | Ninguna; B, en disidencia | [texto completo en un foro](https://portaldeabogados.com/foros/viewtopic.php?p=724493) |
| Cámara Federal de Paraná, *Cucurullo, Jorge Ariel c/ ANSES*, FPA 24416/2018 | 30/07/2020 | Decreto 1852/75, 34 años diferenciales. La parte pidió la B y el tribunal hizo lugar al agravio por la omisión, con los «años en exceso prestados» | La parte pidió la B; la cuenta final no se pudo leer | [vLex](https://ar.vlex.com/vid/cucurullo-jorge-ariel-c-846892357) |
| CFSS Sala II, *Gómez, Juan Carlos c/ ANSES* | 01/09/2022 | Considera correctos los años que computó ANSES | En contra | [vLex](https://ar.vlex.com/vid/gomez-juan-carlos-c-909798921); corta antes de la parte resolutiva |

- **Qué respalda cada una.** La A tiene dos fallos de cámara leídos hasta la decisión del punto (*López* y *Nieva*). La B, solo un voto en disidencia. En contra de las dos está la mayoría de *Von Diezelski*, y su situación es la del ejemplo de abajo: quien se jubila solo con servicios diferenciales.
- **No se encontró un fallo de la Corte Suprema** sobre el punto.
- **Decisión (etapa 3).** Iusia informa las dos lecturas como reclamos separados, cada una con su importe, su respaldo, los fallos en contra y su cuenta. No elige: el criterio `EQUIVALENCIA_DIFERENCIAL_PC_PAP` queda pendiente de un previsionalista.
- **Solo en tareas penosas.** Los fallos son de esos regímenes. En construcción, rural, discapacidad y ceguera no se encontró ninguno, y no se ofrece.
- **La PBU.** *López* incluye la PBU. En Iusia la PBU es un monto fijo (Ley 24.241 art. 20, texto de la Ley 26.417), así que la equivalencia solo movería la PC y la PAP. Para altas con la PBU anterior, que sumaba años, sería otra cuestión [no verificado].

**Ejemplo ficticio.** Varón con 30 años en boca de pozo (Decreto 2136/74: 25 años de servicios), sin servicios comunes, promedio de $ 1.000.000,00 y todos los años posteriores a 07/1994 (PAP del 1,5 % por año, Ley 24.241 art. 30).

| | Años para la PAP | PAP | Haber con la PBU de 11/2026 ($ 203.182,22) | Diferencia por mes |
| --- | --- | --- | --- | --- |
| **ANSES, con los años reales** | 30 | $ 450.000,00 | $ 653.182,22 | — |
| **Lectura A** | 30 × 1,2 = 36 | $ 540.000,00 | $ 743.182,22 | $ 90.000,00 |
| **Lectura B** | 25 + 5 × 1,2 = 31 | $ 465.000,00 | $ 668.182,22 | $ 15.000,00 |

Es el ejemplo dorado `haber-inicial-equivalencia-diferencial`.

### 5.6 Construcción (Ley 26.494)

[Texto](https://www.argentina.gob.ar/normativa/nacional/ley-26494-152510/texto); Res. SSS 18/2009 ([texto](https://servicios.infoleg.gob.ar/infolegInternet/anexos/150000-154999/154622/texact.htm)); Res. SSS 37/2009 ([texto](https://www.argentina.gob.ar/normativa/nacional/norma-160545/texto)).

- **Requisitos (art. 1):** 55 años sin distinción de sexo y 300 meses con aportes, con el 80 % de los últimos 180 meses en la industria. Son 144 meses.
- **Escala transitoria de los varones (art. 3):** 60, 57 y 56 años para ceses del 01/05/2009 al 30/04/2012.
- **Contribución patronal adicional (art. 2):** 2 %, 3 %, 4 % y 5 % desde el cuarto año.
- **Después de jubilarse (art. 4):** se puede seguir trabajando hasta los 60 años pagando el adicional.
- **Prueba (Res. SSS 18/2009):**
  - la constancia del IERIC y los registros de la UOCRA y de su obra social;
  - como prueba supletoria, la libreta del fondo de desempleo hasta el 31/03/2009 y la credencial del IERIC después.
- **Otras reglas de la Res. SSS 18/2009:**
  - ap. 4, texto de la Res. SSS 37/2009: prorrateo subsidiario con 55 años y 25 de servicios;
  - ap. 5: no reduce la edad de la jubilación por edad avanzada;
  - ap. 8: hay que cesar en la construcción.
- **Haber y movilidad:** sin haber ni movilidad propios.

**Ejemplo ficticio.** Varón de 55 años con 300 meses con aportes y 150 en la construcción dentro de los 180 previos al cese. Como 150 ≥ 144, **cumple**.

### 5.7 Rurales (Ley 26.727)

[Texto](https://www.argentina.gob.ar/normativa/nacional/192152/texto).

- **Requisitos (art. 78):** 57 años sin distinción de sexo y 25 años con aportes.
- **Prorrateo (art. 79).**
- **Contribución adicional (art. 80):** 2 %.
- **Temporarios (art. 81):** reducción del 50 % por 24 meses.
- **Ley supletoria (art. 82):** la Ley 24.241.
- **Servicios anteriores (art. 83):** se reconocen con nuevos medios de prueba, con un cargo por aportes que se descuenta en cuotas.

**Ejemplo ficticio.** Trabajador rural de 61 años con 23 años de aportes rurales.

- Le faltan 2 años. El exceso de edad sobre 57 es de 4 años, que compensan 2 años de servicios (2 por 1).
- Llega a 25 y **cumple**. Con 59 años, el exceso es de 2, compensa 1 y no llega.

### 5.8 Discapacidad (Ley 20.475) y ceguera (Ley 20.888)

**Ley 20.475** ([texto](https://www.argentina.gob.ar/normativa/nacional/norma-42429/texto)).

- **Art. 1:** disminución de más del 33 %, certificada por una autoridad sanitaria oficial.
- **Art. 2:** 45 años en relación de dependencia o 50 como autónomo, 20 años de servicios y los 10 años previos en estado de disminución.
- **Art. 5:** bonificación del 1 % del promedio por cada año con aportes que pase de 20 (Ley 18.037 art. 45 inc. a). Iusia no la aplica. [releer] Falta saber cómo la liquida ANSES con la fórmula de la Ley 24.241.
- **Art. 6:** leyes supletorias, las 18.037 y 18.038.

**Ley 20.888** ([texto](https://www.argentina.gob.ar/normativa/nacional/ley-20888-109620/texto); [trámite](https://www.argentina.gob.ar/servicio/solicitar-la-jubilacion-para-trabajadores-con-ceguera)).

- **Requisitos:** 45 años de edad «y/o» 20 de servicios.
- **Ceguera adquirida (arts. 2 y 3).**
- **Si recupera la vista (art. 4):** lo regula el art. 4.
- **Compatibilidad (art. 5):** el beneficio es compatible con cualquier ingreso.
- **Haber:** sin haber propio.

**Ejemplos ficticios:**

- **Discapacidad:** persona en relación de dependencia de 46 años con 21 de servicios y los últimos 120 meses en disminución. **Cumple**. Con el art. 5, el año 21 sumaría 1 % del promedio (pendiente).
- **Ceguera:** persona de 40 años con 21 de servicios. **Cumple** por los servicios.

### 5.9 VIH y hepatitis B o C (Ley 27.675)

[Texto de la ley](https://www.argentina.gob.ar/normativa/nacional/norma-368130/texto).

- **Arts. 24 y 25: jubilación especial excepcional.**
  - 50 años al pedirla, 20 años de servicios computables en la reciprocidad y 10 años desde el diagnóstico.
  - El haber es la PBU, la PC y la PAP de la Ley 24.241.
- **Art. 26:** movilidad de la Ley 24.241 art. 32.
- **Art. 27:** incompatible con la relación de dependencia.
- **Arts. 30 a 35:** pensión no contributiva del 70 % del haber mínimo.
- **Decreto 804/2022** ([texto](https://www.argentina.gob.ar/normativa/nacional/norma-375863/texto)): el Ministerio de Salud informa a ANSES.
- **Res. SSS 42/2022** ([texto](https://www.argentina.gob.ar/normativa/nacional/norma-376498/texto)):
  - no hay compensación por edad, salvo que se supere la edad ordinaria (art. 1 inc. a);
  - no cuentan los servicios por declaración jurada (art. 38);
  - admite los planes de regularización y la reciprocidad;
  - es compatible con los suplementos de los regímenes especiales;
  - el art. 4 trata la invalidez y la pensión.
- **Res. ANSES 34/2023** ([texto](https://www.argentina.gob.ar/normativa/nacional/norma-379769/texto)): solo la pensión no contributiva. Topes de ingresos de 3 SMVM para el grupo y 1 SMVM para el solicitante; coeficiente de zona austral de 1,4.

**Ejemplo ficticio.** Persona de 52 años con 22 años computables y el diagnóstico 12 años antes de la solicitud: **cumple**. El haber se calcula como en el régimen general.

## 6. Regímenes especiales

### 6.1 Docentes (Ley 24.016)

**Normas.**

- **Ley 24.016** ([texto](https://www.argentina.gob.ar/normativa/nacional/norma-415/texto)).
  - Art. 1: personal comprendido en la Ley 14.473, desde el nivel inicial hasta el superior no universitario, público y privado.
  - Art. 3: 60 años (varón) o 57 (mujer), y 25 años de servicios con 10 frente a alumnos; si no, 30.
  - Art. 3: prorrateo con otros servicios, desde 10 años docentes. La versión anterior de este documento lo tenía al revés.
  - Art. 3: bonificación de 4 años por cada 3 en escuelas de ubicación muy desfavorable o de educación especial.
  - Art. 4: 82 % móvil de la remuneración del cargo al cese. Partes del texto fueron observadas por el Decreto 2601/91, según la página de la norma.
  - Art. 8: aporte personal + 2 puntos.
- **Decreto 137/05** ([texto](https://www.argentina.gob.ar/normativa/nacional/norma-103976/texto)): aporte diferencial del 2 % y suplemento, vigentes desde el 01/05/2005.
- **Res. SSS 33/2005** ([texto](https://www.argentina.gob.ar/normativa/nacional/norma-105932/actualizacion)).
  - Art. 4: requisitos y prorrateo, en el texto de la Res. SSS 98/2006.
  - Art. 7: 82 % de la suma de cargos y horas al cese.
  - Art. 8: deducción del art. 9 ap. 2 de la Ley 24.463.
  - Art. 10: se paga desde la petición.
  - Art. 11: incompatible con la relación de dependencia, salvo en la docencia universitaria o la investigación.
- **Res. SSS 98/2006** ([texto](https://www.argentina.gob.ar/normativa/nacional/norma-120052/texto)).
  - Sustituye los arts. 2 y 4 de la Res. 33/2005. No escribe la fórmula del prorrateo: remite al procedimiento del Decreto 8525/68 art. 16.
  - Para los servicios comunes remite a la Ley 24.241 arts. 19, 37 y 38, y para los diferenciales, a sus propios límites.
- **Decreto 473/92** ([texto](https://www.argentina.gob.ar/normativa/nacional/norma-8511/texto)): reglamenta la Ley 24.016.
  - Art. 2 inc. 2: 60 o 57 años y 25 (10 frente a alumnos) o 30 de servicios docentes.
  - Art. 2 inc. 3: sin esos requisitos, rige el régimen general.
  - Art. 2 inc. 4: el prorrateo.
- **Decreto 2601/91:** observó partes de los arts. 4, 5 y 7 de la ley. El art. 3 no.
- **Res. SSS 58/2006 y 2/2007:** no tratan el prorrateo.
- **Res. SSS 14/2009:** no se encontró.

**Prorrateo con servicios comunes** (leído para la etapa 4).

1. **Cuándo corresponde.**
   - Ley 24.016 art. 3, antepenúltimo párrafo: «Cuando se acrediten servicios de los mencionados por un tiempo inferior al estipulado con un mínimo de diez (10) años, y alternadamente otros de cualquier naturaleza, a los fines del otorgamiento del beneficio se efectuará un prorrateo en función de los límites de antigüedad y edad requeridas para cada clase de servicios».
   - Los 10 años son docentes, estén o no frente a alumnos. Con menos, cuentan como servicios comunes (Decreto 473/92 art. 2 inc. 4).
   - La Ley 18.037 (t.o.) art. 29 ya preveía un prorrateo docente.
2. **Con qué fórmula.** La de 3.2, con N = 25 (con 10 años frente a alumnos) o 30, y las edades 65 o 60 (general) y 60 o 57 (docente). El Decreto 473/92 y la Res. SSS 98/2006 remiten al art. 16 del Decreto 8525/68, así que no se aplica por analogía. Un [caso resuelto por un estudio jurídico](https://www.garciacaroabogados.com/abogado-de-jubilaciones/tramite-jubilacion-ordinaria/), que no es fuente oficial, hace la misma cuenta.
3. **Exceso de edad.** Compensa servicios, 2 años por 1 (Ley 24.241 art. 19), desde la edad prorrateada.
   - El texto original de la Res. SSS 33/2005 art. 4 lo negaba: «no pudiendo la falta de servicios ser compensada con el exceso de edad».
   - La Res. SSS 98/2006 sacó esa frase, y sus considerandos dicen que la Ley 24.016 la permite.
   - La circular PREV-11-51 de ANSES siguió negándola hasta el 18/01/2016 (PREV-11-51/16).
4. **El 82 % no se reduce.**
   - El art. 3 prorratea «a los fines del otorgamiento del beneficio», y el art. 4 fija el 82 % sin proporción. El Decreto 137/05 art. 2 y la Res. SSS 98/2006 ponen el prorrateo entre los requisitos. La circular PREV-11-51/16 no prevé una reducción.
   - No se encontró un fallo que lo resuelva. El más cercano es *Tacconi* (abajo).
   - Lectura contraria posible: el Decreto 473/92 art. 2 inc. 3 manda al régimen general a quien no reúne los requisitos del inc. 2.
5. **Bonificación de 4 por 3.** Ley 24.016 art. 3, último párrafo, y Res. SSS 98/2006: «Los servicios en escuelas de ubicación muy desfavorable o de educación especial se computarán a razón de cuatro (4) años por cada tres (3) de servicios efectivos».
   - Sigue vigente para ANSES (PREV-11-51/16 y PREV-11-53/23).
   - Los años bonificados conservan su carácter: ANSES los carga con un código para los docentes frente a alumnos y otro para los comunes.
   - Se prueba con la certificación de servicios, que tiene que decir la tarea y «Muy desfavorable». Con otro nombre de zona, ANSES pide una nota o norma del Ministerio de Educación provincial.
   - Es distinta del régimen del Decreto 538/75 (zonas de frontera y educación diferenciada), que Iusia no cubre.

**Lo que ninguna norma leída aclara.** Iusia toma una decisión y la avisa en el resultado:

- si los meses de moratoria entran en el prorrateo: se cuentan como comunes;
- si la bonificación vale para el mínimo de 10 años docentes: se cuenta.

**Ejemplo ficticio del prorrateo.** Mujer de 59 años y 5 meses, con 15 años docentes (12 frente a alumnos) y 14 en un comercio. Remuneración del cargo, $ 1.600.000,00.

- n_eq = 14 + 15 × 30 / 25 = **32 años**: cumple los 30.
- E = 60 − (60 − 57) × 15 / 25 = 58,2 años: **58 años y 2 meses**, sin la fracción de mes. Cumple.
- Haber: 82 % × $ 1.600.000,00 = **$ 1.312.000,00**. Sin el prorrateo, Iusia daba el mismo importe, pero decía que no cumplía los requisitos.

**Quién lo reconoce y cómo se prueba.**

- Reconoce ANSES.
- Se prueba con la certificación de servicios y remuneraciones del empleador, que discrimina los cargos y las horas al cese y los años frente a alumnos (Res. SSS 33/2005).

**Fallos.**

| Tribunal y carátula | Fecha | Qué resolvió | Fuente | Estado |
| --- | --- | --- | --- | --- |
| CSJN, *Gemelli, Esther Noemí c/ ANSeS s/ reajustes por movilidad*, G. 402. XXXVII. R.O. | 28/07/2005 | El régimen de la Ley 24.016 quedó fuera de la derogación general y rige con sus características, incluida su pauta de movilidad del 82 %. Confirmó la sentencia de la CFSS | [Texto en la base DESC de la SCJN de México](https://desc.scjn.gob.mx/sites/default/files/2020-11/ARG19-Sentencia.pdf); [Diario Judicial](https://www.diariojudicial.com/news-15492-reconocen-la-validez-de-los-regimenes-especiales) | Fecha y carátula verificadas en la copia. Fallos 328:2829 [no verificado] |
| CSJN, docente provincial de Salta, jurisdicción adherida | Nota del CIJ del 02/03/2016 | La incorpora al régimen de la Ley 24.016 | [CIJ](https://www.csjn.gov.ar/archivo-cij/nota-20181-La-Corte-reconoci--a-un-maestro-provincial-jubilado-su-incorporaci-n-al-r-gimen-especial-de-los-docentes-nacionales.html) | Carátula y fecha de la sentencia [no verificado] |
| CSJN, *Tacconi, Norma Hebe Adela c/ ANSeS s/ reajustes varios*, CSS 22124/2007/9/RH1 | 03/08/2023 | Docente con 27 años de servicios, 24 años y 3 meses docentes, y 73 años al pedir el suplemento. Las dos instancias le negaron el 82 % por no llegar a 25. La Corte dejó sin efecto la sentencia porque ANSES, al pagar el suplemento, ya había reconocido el derecho. Lo resolvió por arbitrariedad: no trata el prorrateo | [Boletín 82 de la CFSS](https://www.aadtyss.org.ar/files/documentos/4529/BOLETIN%20DE%20JURISPRUDENCIA%20CFSS%20Nro.%2082.pdf); [comentario de A. Paz](http://estudioanibalpaz.com.ar/2023/11/) | Se leyeron el resumen y el comentario, no el fallo completo |
| Cámara Federal de Rosario Sala A, *Tagliotti, Mirta Edhit c/ ANSES s/ reajustes varios* | 08/10/2020 | 82 % de la Ley 24.016; declara desierta la apelación de ANSES | [vLex](https://ar.vlex.com/vid/tagliotti-mirta-edhit-c-850199337) | Copia no oficial |
| Cámara Federal de Mendoza Sala A, *Liceaga, Ana María c/ ANSES* | 26/11/2021 | Doble movilidad docente | [vLex](https://ar.vlex.com/vid/liceaga-ana-maria-c-884373188) | Copia no oficial |
| Cámara Federal de General Roca, *Catoira, María Teresa c/ ANSES* | 16/02/2016 | 82 % de los cargos del Estatuto Docente de Río Negro, con la movilidad del art. 4 | [vLex](https://ar.vlex.com/vid/catoira-maria-teresa-c-595012530) | Copia no oficial |
| CFSS Sala III (carátula [no verificado]) | Nota de 2011 | 82 % móvil docente; el art. 9 de la Ley 24.463 es inoponible | [Diario Judicial](https://www.diariojudicial.com/news-28495-a-los-docentes-se-les-paga-el-82-movil) | [no verificado] |
| CFSS Sala II (carátula [no verificado]) | Nota de 2011 | La movilidad docente exige los aportes diferenciales del art. 8, con la disidencia de Fernández | [Diario Judicial](https://www.diariojudicial.com/news-29298-movilidad-propia-pero-con-costos) | [no verificado] |

**Movilidad.**

- Por *Gemelli*, el haber sigue al 82 % del cargo en actividad.
- En el SIPA, eso significa recalcular el suplemento cada vez que cambia la remuneración del cargo: S = 82 % × cargo del mes − H_gen del mes.
- [no verificado] Cómo lo liquida ANSES mes a mes: no se leyó la norma que fija la periodicidad.

**Ejemplo ficticio de movilidad.**

- Jubilada con cargo al cese de $ 1.500.000,00: H_reg = $ 1.230.000,00.
- El cargo sube 10 %, a $ 1.650.000,00, así que H_reg = $ 1.353.000,00.
- Si el haber general subió 4 % por la movilidad general, de $ 900.000,00 a $ 936.000,00, el suplemento pasa a $ 417.000,00.
- El haber es **$ 1.353.000,00**, sin deducción.

### 6.2 Docentes universitarios (Ley 26.508)

- **Normas:** la Ley 26.508 y la Res. SSS 33/2009 ([texto](https://www.argentina.gob.ar/normativa/nacional/resoluci%C3%B3n-33-2009-160604/actualizacion)). La ley ya está modelada en Iusia (T-50 y T-104); no se releyó en esta tarea.
- **Requisitos:** 65 años (varón) o 60 (mujer), 25 años docentes universitarios con 10 frente a alumnos, y el último cese en la universidad.
- **Haber:** 82 % del cargo, o de la suma de cargos con 60 meses.
- **Simultaneidad:** el adicional es mín(años × 2,7333 % × 82 %; 82 %) del mejor cargo. Ejemplo en 3.3.
- **Aporte adicional y movilidad propia:** [no verificado]. No se leyeron en esta tarea.

### 6.3 Investigadores (Ley 22.929)

- **Ley 22.929** ([texto](https://www.argentina.gob.ar/normativa/nacional/norma-47999/actualizacion)).
  - Arts. 3 y 4: requisitos.
  - Art. 5: 85 % del cargo al cese, con 24 meses consecutivos.
  - Art. 7: movilidad del personal en actividad.
- **Aporte adicional:** del 2 %, por el Decreto 160/05, según un fragmento de búsqueda [no verificado]. La Res. 1383/2022 trata ese aporte y no se leyó.
- **Ejemplo:** en 3.3.

### 6.4 Poder Judicial y Ministerio Público (Ley 24.018, texto de la Ley 27.546)

**Normas.**

- **Ley 24.018** ([InfoLEG, texto actualizado](https://servicios.infoleg.gob.ar/infolegInternet/anexos/0-4999/417/texact.htm)).
  - Art. 9: requisitos.
  - Art. 10: 82 % del promedio de 120 remuneraciones, con el límite del cargo.
  - Art. 10 bis: a quien no reúne los años en el cargo se le reconoce, a prorrata, la diferencia entre el haber del art. 10 y el de la Ley 24.241.
  - Art. 27: movilidad «cada vez que varíe la remuneración».
  - Art. 30: en la invalidez no se exigen la edad ni el tiempo de funciones.
  - Art. 31: aporte del art. 11 de la Ley 24.241 más 7 puntos.
- **Ley 27.546** ([InfoLEG](https://servicios.infoleg.gob.ar/infolegInternet/anexos/335000-339999/336081/norma.htm)).
  - Art. 15: escala de edad de los varones.
  - Art. 16: los cargos del Anexo I con el texto anterior siguen en la Ley 24.018.
  - Art. 17: movilidad. Lo otorgado antes sigue el art. 27 de la Ley 24.018 y el art. 6 de la Ley 22.731; lo nuevo, la variación del salario del cargo.
- **Res. SSS 10/2020** ([InfoLEG](https://servicios.infoleg.gob.ar/infolegInternet/anexos/335000-339999/337512/texact.htm)).
  - Pt. 3.c: el límite.
  - Pt. 9: la movilidad.
  - Pt. 11: conserva el texto anterior quien al entrar en vigencia la Ley 27.546 ya tenía la edad y los años (Ley 24.241 art. 161, segundo párrafo).
  - Anexo II pt. 5: los designados después de la Ley 27.546 van al régimen general.
  - La Res. SSS 30/2023 modificó puntos del anexo I.

**Fallo.**

| Tribunal y carátula | Fecha | Qué resolvió | Fuente | Estado |
| --- | --- | --- | --- | --- |
| CSJN, *Justo, Juan José c/ ANSES s/ amparos y sumarísimos*, CSS 18538/2023/CS1-CA1 | [no verificado] | Confirmó a la CFSS Sala III, que declaró inconstitucional el art. 1 inc. a del anexo I de la Res. SSS 10/2020: al excluir a un prosecretario administrativo de la Ley 24.018, la resolución modificó la ley que reglamentaba. Se remitió al dictamen del procurador Casal | [Dictamen](https://www.austral.edu.ar/wp-content/uploads/2026/08/JUSTO-JUAN-JOSE-c_-ANSES-s_AMPAROS-Y-SUMARISIMOS.pdf); [Diario Judicial](https://www.diariojudicial.com/news-103832-aval-supremo-al-prosecretario-que-se-quiera-jubilar) | Fecha de la sentencia [no verificado] |

**Importancia para Iusia.**

- Iusia no decide si un cargo está en el Anexo I: el usuario lo declara en `cargos`.
- Conviene que la respuesta avise que la Corte, en *Justo*, admitió cargos que la Res. SSS 10/2020 excluía.

### 6.5 Servicio Exterior (Ley 22.731, texto de la Ley 27.546)

- **Ley 22.731** ([texto actualizado](https://www.argentina.gob.ar/normativa/nacional/ley-22731-79746/actualizacion)).
  - Art. 3: 65 años, 30 de servicios y 15 continuos o 20 discontinuos en el Servicio Exterior.
  - Art. 4: 82 %.
  - Art. 6: movilidad por la categoría.
  - Art. 7 bis: aporte + 7 puntos.
- **Fallo:** CSJN, *Siri, Ricardo* (diplomático, 2005). 82 % móvil, como en *Gemelli*. Fecha exacta y Fallos [no verificado].

### 6.6 Regímenes derogados que todavía generan derechos

- **Ley 22.955** (personal civil de la Administración Pública Nacional, 82 %).
  - CSJN, *Brochetta, Rafael Anselmo c/ ANSeS s/ reajustes varios* y *Redondo de Negri, Irme Haydée c/ ANSeS*, según una nota de 2010 [no verificado].
  - Reafirman la doctrina de *Cassella*: quien se jubiló por la Ley 22.955 conserva el 82 % hasta el 30/03/1995.
  - Y la de *Jaume* y *Martínez*: la Ley 24.019 no restableció la Ley 22.955.
  - Carátulas, fechas y Fallos no se verificaron en una fuente oficial.
- **Magistrados y Servicio Exterior con derecho adquirido antes de la Ley 27.546** (Res. SSS 10/2020 pt. 11; Ley 24.241 art. 161). Iusia responde 422 con un cese anterior al 07/04/2020.

## 7. Qué cubre hoy Iusia

**Leído en el código:**

- `backend/motor/regimenes_diferenciales.py`;
- `backend/motor/regimenes_especiales.py`;
- `contracts/openapi.yaml`: `Servicio`, `RegimenDiferencial`, `ActividadDiferencial`, `Regimen`, `RegimenEspecialSolicitud` y `CriterioJudicialHaber`;
- `contracts/ejemplos/`.

| Tema | Haber inicial | Retiro por invalidez | Pensión | Movilidad | Liquidación | Comparativo | Fechas de cese |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Docente, universitario, investigador, magistrado y Servicio Exterior | Sí (`regimen`, `regimen_especial`) | Con la etapa 7 | Con la etapa 7 | No: usa la movilidad general | No | No | 422 |
| Construcción y rural | Sí (requisitos) | — | — | General (correcto) | General (correcto) | Sí | Sí |
| Decreto 4257/68 arts. 1 y 2, Ley 20.475 y Ley 20.888 | Sí (requisitos) | — | — | General (correcto) | General (correcto) | Sí | Sí |
| Otras actividades diferenciales | Solo con `requisitos_diferenciales` manuales | — | — | General | General | Sí | Sí |
| Decreto 4257/68 arts. 3 y 4 | Con la etapa 6 (requisitos) | — | — | General (correcto) | General (correcto) | Sí | Sí |
| Dos regímenes diferenciales en un caso | Con la etapa 6 (`Servicio.actividad_diferencial`) | — | — | General (correcto) | General (correcto) | Sí | Sí |
| Equivalencia diferencial para la PC y la PAP | Con la etapa 3, como reclamo posible; el haber usa los años reales | — | — | — | — | — | — |
| Bonificación de la Ley 20.475 art. 5 | No | — | — | — | — | — | — |
| Ley 27.675 | Con la etapa 5 (`prestacion: jubilacion_ley_27675`) | — | — | General (correcto) | General (correcto) | Sí | Sí |
| Prorrateo docente mixto | Con la etapa 4 | — | — | — | — | — | — |
| Derechos adquiridos antes de la Ley 27.546; Ley 22.955 | No (422) | — | — | — | — | — | — |

**Grep del motor.** Solo `fechas_de_cese.py` nombra el régimen, para rechazarlo. Ni `analisis_haber.py`, ni `comparativo.py`, ni `actualizacion.py`, ni `retiro_invalidez.py`, ni `pension.py`, ni `movilidad.py` (salvo sus fórmulas por período), ni `liquidacion.py` conocen los regímenes especiales.

**Criterios ya registrados** (`backend/data/criterios.csv`, todos pendientes):

- `EDAD_PRORRATEADA`;
- `MORATORIA_SIN_TAREAS_DIFERENCIALES`;
- `ESPECIAL_MENOS_DE_120_MESES`.

## 8. Diseño para Iusia

### 8.1 Principios

- **El contrato primero.** Cada cambio es aditivo en v1 y va en un PR propio, que revisa antigravity. El backend y la pantalla van en PR aparte.
- **El frontend no calcula.**
  - Los años equivalentes, la bonificación, el suplemento de cada mes y la diferencia del reclamo llegan de la API, con fórmula, norma y fuente en cada paso.
  - El catálogo dice qué pedirle al usuario.
- **Lo que la norma deja abierto es un criterio.** Va como `pendiente` en `data/criterios.csv`, con su issue, y aparece en `criterios` de cada resultado que lo usa (T-112/T-113).
- **Las tablas van en CSV.** Entran al manifiesto y a la huella de los datos, así una constancia dice con qué catálogo salió, y llevan su regla de frescura `por_norma`.
- **Versión del motor.** Si cambia una respuesta que ya existía, sube `VERSION_MOTOR` y se regeneran los ejemplos de las constancias. Un campo nuevo que solo aparece si se pide no la sube.
- **Datos ficticios** en los ejemplos dorados y en los tests.

### 8.2 Propuesta por tema

#### A. Catálogo ampliado de actividades diferenciales (etapa 1)

**Contrato.**

- `ActividadDiferencial` suma un código por actividad de 5.4:
  - `decreto_937_74`, `decreto_3176_71`, `decreto_3555_72`, `decreto_8746_72`, `decreto_4645_72`;
  - `decreto_710_73`, `decreto_1851_73`, `decreto_2371_73`, `decreto_1967_73`, `decreto_6730_68`;
  - `decreto_182_74`, `decreto_2135_74`, `decreto_2136_74`, `decreto_2137_74`, `decreto_992_75`, `decreto_1852_75`;
  - `ley_20740_dependencia`, `ley_20740_autonomo` y `decreto_14_87`.
- **Se dejan afuera hasta releer:**
  - `decreto_5912_72`, porque sus servicios remiten a la Ley 18.037;
  - los no leídos de 5.4.

  Siguen con `requisitos_diferenciales`.
- **`ActividadDiferencialDetalle` suma:**
  - `anios_servicios_mujer`, cuando difiere del varón (carne, chacinado y telegrafistas);
  - `sexos`, cuando la norma es para un solo sexo, como las telefonistas. Otro sexo responde 422;
  - `contribucion_adicional`, informativo: texto con su norma;
  - `prueba`: lista de reglas (`ReglaDiferencial`) con cómo se acredita. Por ejemplo, el Decreto 4257/68 art. 10, la Res. MTEySS 897/2015 o la Res. SSS 18/2009;
  - `equivalencias`: normas que extienden la actividad, como la Res. MTEySS 759/2010 para las aves.
- **`Servicio.declaracion_insalubridad`** (opcional): `{ fecha, norma }`.
  - Con `decreto_4257_art1_f` y un servicio anterior a la fecha, el servicio se computa igual.
  - La respuesta avisa y marca el criterio `INSALUBRIDAD_ANTERIOR_A_LA_DECLARACION`, con *Moyano* como precedente.

**Módulos y tablas.**

- `backend/data/actividades_diferenciales.csv` (tabla nueva):
  - columnas: `codigo`, `regimen`, `actividad`, `edad_varon`, `edad_mujer`, `anios_varon`, `anios_mujer`, `metodo`, `modalidad`, `sexos`, `contribucion_adicional`, `norma`, `fuente_url`;
  - con `backend/tablas/actividades_diferenciales.py`.
- `_CATALOGO` de `regimenes_diferenciales.py` pasa a leer la tabla.
  - Las reglas largas (ventanas, escalas) siguen en Python, porque son lógica.
  - La regla de frescura es `por_norma`.

**Trazabilidad.** El paso de requisitos ya cita la actividad. Suma la norma de la actividad nueva y, si hay declaración de insalubridad, el paso «Servicios anteriores a la declaración de insalubridad».

**Criterios nuevos (pendientes):** `INSALUBRIDAD_ANTERIOR_A_LA_DECLARACION`.

**Tests y dorados.**

- **Test parametrizado:** cada fila del CSV contra la tabla de 5.4 (edad, años y sexo).
- **Prorrateo de una actividad de 25 años** (Decreto 2136/74): el ejemplo de 3.2 con boca de pozo.
- **422:** telefonista varón; camionero autónomo con servicios en dependencia.
- **Dorados:**
  - `regimenes-diferenciales.json` regenerado;
  - `haber-inicial-petrolero` (Decreto 2136/74 con servicios comunes);
  - `haber-inicial-camionero-autonomo`.

**Qué ve el usuario.**

- Un selector de actividad agrupado por rubro: ferroviarios, marítimos y portuarios, industria, energía y minería, comunicaciones, transporte, salud y otros. Tiene buscador.
- Cada opción muestra la edad, los años y la norma.
- Al elegirla, aparece «Cómo se prueba» con la lista de `prueba`.
- Con el art. 1 inc. f, el servicio pide la fecha de la declaración.

#### B. Movilidad propia de los regímenes especiales (etapa 2)

**Contrato.**

- `MovilidadSolicitud.regimen_especial` (`MovilidadRegimenEspecial`, opcional):
  - `regimen`: los de `Regimen`, sin `general`;
  - `haber_general_inicial`: el H_gen otorgado, que sale del haber inicial;
  - `remuneraciones_cargo`: `[{ periodo, monto }]`, la remuneración del cargo en cada mes en que cambia;
  - `deduccion`, opcional, para un título que la excluya.
- `MesMovilidad.regimen_especial`: por mes, `remuneracion_cargo`, `haber_regimen`, `haber_general`, `suplemento`, `deduccion` y `haber`.
- `LiquidacionSolicitud.regimen_especial`: el mismo objeto. El haber debido de cada mes es el del régimen, y la diferencia es contra lo cobrado.
- `/v1/comparativo`: con `regimen` distinto de `general`, propone el escenario `movilidad_regimen_especial` contra la movilidad general.

**Módulos y tablas.**

- `backend/motor/movilidad_especial.py`: para cada mes, el H_gen con la movilidad general (`movilidad.py`), H_reg = porcentaje × cargo del mes con su límite, y el suplemento y la deducción con las funciones de `regimenes_especiales.py`.
- No hay una tabla oficial de salarios de cargos: la serie la carga el usuario, como en `cobrado`.
  - Es el criterio `MOVILIDAD_ESPECIAL_SERIE_DEL_USUARIO`.
  - Una tabla de escalas, por ejemplo las acordadas de la CSJN para magistrados, queda para después.

**Trazabilidad.** Pasos «Haber del régimen en el mes» (82 % × remuneración del cargo; Ley 24.016 art. 4, *Gemelli*), «Haber general del mes», «Suplemento del mes» y «Deducción del mes».

**Criterios nuevos (pendientes):**

- `MOVILIDAD_ESPECIAL_SERIE_DEL_USUARIO`;
- `SUPLEMENTO_MENSUAL_CONTRA_HABER_GENERAL_MOVIL`: el suplemento se recalcula cada mes contra el H_gen movilizado;
- `APORTES_DIFERENCIALES_NO_VERIFICADOS`: la CFSS Sala II exigió los aportes del art. 8 para la movilidad docente, y Iusia no los verifica.

**Tests y dorados.**

- **Con el cargo constante,** el haber del régimen es constante.
- **Con el cargo en suba,** el ejemplo de 6.1 da $ 1.353.000,00.
- **Magistrado:** el límite del cargo en cada mes.
- **Deducción en un mes:** cuando el haber pasa el máximo de ese mes.
- **Liquidación:** contra lo que pagó ANSES con la movilidad general.
- **Dorados:** `movilidad-docente`, `movilidad-magistrado` y `liquidacion-docente`.

**Qué ve el usuario.**

- En Movilidad y Liquidación, si el caso tiene régimen especial: «Movilidad del régimen especial», con la carga de la serie del cargo por planilla (`PlanillaInput`).
- Una tabla mes por mes con el cargo, el haber general, el suplemento y el haber.
- En el comparativo, el escenario con la diferencia que da la API.

#### C. Equivalencia del servicio diferencial para la PC y la PAP (etapa 3)

**Contrato.**

- `CriterioJudicialHaber.criterio` suma dos valores, uno por lectura (5.5): `equivalencia_diferencial` (A) y `equivalencia_diferencial_excedente` (B).
- Campos opcionales nuevos, que solo vienen en esos dos:
  - `respaldo`: `camara_federal` en la A y `voto_en_disidencia` en la B. Los tres topes no lo llevan, porque son de la Corte Suprema.
  - `en_contra`: los fallos que rechazaron la equivalencia y, si los servicios diferenciales alcanzan solos los años del régimen, que el caso es el de *Von Diezelski*.
  - `trazabilidad`: la cuenta de cada lectura, aparte de la del haber que paga ANSES.
- La descripción del esquema decía «que la Corte Suprema declaró inconstitucionales»: ahora separa los topes de la equivalencia.
- Vienen solo en tareas penosas con N_dif < 30 y si cambian el haber. La B, solo si los servicios diferenciales pasan de N_dif.

**Por qué dos valores y no uno con la B en la descripción.** Era el diseño anterior. Cada lectura tiene otro importe y otro respaldo: en una sola fila, el abogado vería la cifra más alta sin saber que la otra existe, o al revés.

**Módulos.**

- `motor/equivalencia_diferencial.py` cuenta los años de cada lectura con los días de cada servicio. Un período simultáneo cuenta una vez, y en el régimen. Los años de más son los últimos trabajados.
- `motor/haber_inicial.py` recalcula la PC y la PAP con esos años y los mismos topes de siempre.
- El comparativo y las fechas de cese no muestran el reclamo, así que no marcan el criterio.

**Trazabilidad.** Cuatro pasos por lectura: años equivalentes, PC, PAP y haber.

**Criterios nuevos (pendientes):** `EQUIVALENCIA_DIFERENCIAL_PC_PAP` (#94).

**Versión.** Cambia la respuesta de los casos de tareas penosas: `VERSION_MOTOR` pasa a 1.3.0.

**Tests y dorados.**

- El ejemplo de 5.5, con las dos lecturas: `haber-inicial-equivalencia-diferencial`.
- `haber-inicial-petrolero` (15 años en el régimen) y `haber-inicial-tareas-penosas` (12) traen solo la A.
- Con N_dif = 30 no viene.
- Con el tope de 35 años de la PC, el reclamo respeta el tope y *Barrios* sigue aparte.
- Con el haber en el mínimo o en el máximo, si no cambia, no viene.

**Qué ve el usuario.** Un grupo propio en «Reclamos posibles», con una tarjeta por lectura: el haber, la diferencia, los años, «Fallos de cámara» o «Voto en disidencia», los fallos a favor y en contra, y la cuenta.

#### D. Prorrateo docente con servicios mixtos (etapa 4)

**Hecha en las tareas T-130 (contrato), T-131 (backend) y T-132 (pantalla).** La lectura previa está en 6.1.

- **Contrato:**
  - `RegimenEspecialSolicitud.anios_escuelas_desfavorables`, opcional y solo en `docente`. Son años efectivos, dentro de `anios_servicios_regimen`;
  - con prorrateo, `requisitos` trae «Edad», «Servicios docentes» (los 10 años) y «Prorrateo con servicios comunes»;
  - `trazabilidad` suma los años equivalentes, la edad exigida y, si se usan, la bonificación y la compensación.
- **Módulo:** `motor/prorrateo_docente.py`. Los años comunes son los de `servicios` menos los docentes.
  - Solo se prorratea si los años docentes no alcanzan. Quien ya cumplía da exactamente lo mismo.
  - Hacen falta 12 meses de servicios comunes. Los años docentes llegan enteros, así que una diferencia menor puede ser su propia fracción.
- **El haber no cambia:** el suplemento llega al 82 % entero, con un aviso.
- **Criterios pendientes (#88):** `PRORRATEO_DOCENTE_MIXTO` y `BONIFICACION_DOCENTE_4_POR_3`.
- **Dorados:** `haber-inicial-docente-prorrateo` y `haber-inicial-docente-bonificacion`.
- **Versión:** cambia la respuesta de los casos docentes que no cumplían. `VERSION_MOTOR` pasa a 1.4.0.
- **Queda afuera:** un docente sin servicios comunes al que le faltan años, por ejemplo con 24 docentes y 60 de edad. La Res. SSS 98/2006 también le permitiría compensar con el exceso de edad, pero Iusia todavía dice «sin compensar con servicios».

#### E. Jubilación especial de la Ley 27.675 (etapa 5)

- **Contrato:**
  - `HaberInicialSolicitud.prestacion` suma `jubilacion_ley_27675`;
  - campo `fecha_diagnostico`;
  - `fecha_solicitud`, que ya existe.
- **Requisitos que evalúa la respuesta:**
  - 50 años a la solicitud;
  - 20 años de servicios con aportes;
  - 10 años desde el diagnóstico.
- **Reglas de la Res. SSS 42/2022:**
  - no hay compensación por exceso de edad, salvo que se haya pasado la edad de la jubilación ordinaria (art. 1 inc. a);
  - no cuentan los servicios por declaración jurada.
- **Avisos:** la incompatibilidad con la relación de dependencia (art. 27).
- **Haber y movilidad:** el general, con la movilidad del art. 32.
- **Módulo:** `motor/ley_27675.py`, que reutiliza `calcular_haber_inicial` con otros requisitos.
- **Dorados:** `haber-inicial-ley-27675` y `haber-inicial-ley-27675-hijos`. Un test: con 49 años no cumple.
- **Años por hijos:** cuentan para los 20, con un aviso y el criterio pendiente `HIJOS_EN_LA_LEY_27675`. El art. 22 bis de la Ley 24.241 los admite para llegar a la PBU, que integra esta jubilación; ninguna norma leída lo dice en forma expresa.
- **Qué ve el usuario:** «Jubilación especial (Ley 27.675)» como prestación, con la fecha del diagnóstico. Iusia no guarda datos de salud fuera del caso cifrado.

#### F. Aeronavegantes, Antártida y dos regímenes diferenciales (etapa 6)

- **Lectura previa:** hecha el 2026-12-16. El art. 65 del Decreto 55.211/35, al que remite el art. 7 para combinar estas tareas con otras, da la misma cuenta que el Decreto 8525/68 art. 16 (3.2).
- **Contrato:**
  - `Servicio.horas_vuelo`: `[{ categoria: trabajo_aereo | instructor_inspector | piloto_solo | pilotos_alternados | auxiliar, horas }]`, con la actividad `decreto_4257_art3`;
  - la Antártida es la actividad `decreto_4257_art4`, sin otro campo;
  - `Servicio.actividad_diferencial`, por servicio, para mezclar actividades;
  - `regimen_diferencial.actividades` en el resultado, con el tiempo de cada una.
- **Módulos:** `computo_diferencial.py`, con las bonificaciones y las cuentas, y `varias_actividades.py`, con los casos de más de una actividad:
  - n_eq = n_com + Σ n_i × 30 / N_i;
  - E = E_gen − Σ (E_gen − E_i) × n_i / N_i, sin bajar de la menor E_i.
- **Criterios pendientes:**
  - `BONIFICACION_HORAS_DE_VUELO`;
  - `ANTARTIDA_CON_SERVICIOS_COMUNES`;
  - `DOS_REGIMENES_DIFERENCIALES`, que ya estaba abierto desde el #94.
- **Dorados:** `haber-inicial-aeronavegante`, `haber-inicial-antartida` y `haber-inicial-dos-diferenciales`.
- **Qué ve el usuario:** las dos actividades en el catálogo, las horas de vuelo por función y, si los servicios son de actividades distintas, una para cada servicio.

#### G. Invalidez y pensión en los regímenes especiales (etapa 7)

- **Lectura previa:** hecha el 2026-12-16 en las leyes y sus resoluciones; la tabla está en [`etapas-5-a-8-regimenes-especiales.md`](etapas-5-a-8-regimenes-especiales.md), sección 5. Cómo lo liquida ANSES sale de la circular PREV-11-51/16: la prestación general más un suplemento.
- **Contrato:** `RetiroInvalidezSolicitud` y `CausantePension` suman `regimen` y `regimen_especial`, con un esquema propio (`RegimenEspecialContingencia`) que no pide años ni edad.
- **Módulo:** `especial_en_contingencia.py`, que usan `retiro_invalidez.py` y `pension.py`.

#### H. Derechos adquiridos y regímenes derogados (etapa 8)

- **Antes de implementar:** verificar en una fuente oficial los fallos de la Ley 22.955. La Res. SSS 10/2020 anexo I pt. 11 y anexo II pt. 7 se releyó el 2026-12-16.
- **Contrato:**
  - `RegimenEspecialSolicitud.texto_anterior_ley_27546: true`, para quien ya reunía los requisitos del texto previo de las Leyes 24.018 y 22.731 al 07/04/2020, aunque haya cesado después;
  - para la Ley 22.955, solo un tramo de liquidación hasta el 30/03/1995 (*Cassella*).
- Pocos casos y mucha investigación: queda al final.

### 8.3 Lo que no cambia

- **El haber de los diferenciales sigue siendo el general.** La equivalencia de C es un reclamo posible, no el haber que paga ANSES.
- **Un régimen especial por solicitud**, como ya documenta `Regimen` (Ley 26.508 art. 1 inc. i).
- **`fechas-de-cese` sigue con 422** en los especiales. Sumarlo es un pendiente aparte, que depende de B.

## 9. Plan por etapas

**Sobre los datos de casos.** No se leyeron estadísticas oficiales de beneficios por régimen. La prioridad usa tres señales:

- si hoy Iusia da un resultado **incorrecto** o solo **incompleto**;
- si afecta a **todos** los beneficiarios del régimen o a casos puntuales;
- cuántos fallos aparecieron en la búsqueda.

| Etapa | Qué | Hoy Iusia | Alcance | Fallos hallados | Dificultad | Lectura previa | PR |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Catálogo ampliado, prueba, contribución y aviso de insalubridad (A) | Incompleto: hay que cargar la edad y los años a mano | 19 actividades | *Moyano*, *Bazán*, *Abraham Zarzur*, *Leguizamón*, *Gorosito* | Baja | No | Contrato, backend y pantalla |
| 2 | Movilidad y liquidación de los especiales (B) | Incorrecto: liquida con la movilidad general | Todos los jubilados de los 5 regímenes | *Gemelli*, *Siri*, *Tagliotti*, *Liceaga*, *Catoira*, CFSS 2011 | Media | No | Contrato, backend y pantalla |
| 3 | Equivalencia 30/N_dif para la PC y la PAP (C) | Incompleto: no ofrece el reclamo | Diferenciales con N_dif < 30 | A favor: *López*, *Nieva*, *Broca*. En contra: *Von Diezelski* (mayoría), *Gómez* | Baja | Hecha: se informan las dos lecturas | Contrato, backend y pantalla |
| 4 | Prorrateo docente mixto (D) | Incompleto: el caso no cumple | Docentes con servicios comunes | *Tacconi* (no trata el prorrateo) | Media | Hecha: las normas docentes dan la fórmula | Contrato, backend y pantalla |
| 5 | Ley 27.675 (E) | No existe | Casos puntuales | — | Baja | Hecha | Contrato, backend y pantalla |
| 6 | Aeronavegantes, Antártida y dos regímenes (F) | No existe o 422 | Casos puntuales | — | Media-alta | Hecha: el Decreto 55.211/35 y el Decreto 8525/68 | Contrato, backend y pantalla |
| 7 | Invalidez y pensión en los especiales (G) | Incorrecto: calcula como general | Casos puntuales | — | Alta | Hecha: las leyes y la circular de ANSES | Contrato, backend y pantalla |
| 8 | Derechos adquiridos y regímenes derogados (H) | 422 | Pocos casos | *Justo*, *Brochetta*, *Cassella* | Alta | Sí | Contrato, backend y pantalla |

**Cómo se ejecuta cada etapa.** Sigue el ciclo de `AGENTS.md`:

1. Un issue con la etiqueta `agente:claude` para el contrato y el backend, y otro con `agente:antigravity` para la pantalla. Si la pantalla la hace claude a pedido del humano, va en una rama `humano/`.
2. **PR del contrato.** Esquemas y ejemplos dorados ficticios, con 404 `SIN_DATOS` o 422 provisorios en `backend/api/pendientes.py` y la entrada en `MEMORY.md`. Lo revisa antigravity.
3. **PR del backend.** Motor, tablas y criterios, con tests que reproducen los dorados exactos, ruff y la suite completa.
4. **PR de la pantalla.** Muestra lo que llega de la API, con sus tests y un e2e contra Prism.
5. Los criterios nuevos entran como `pendiente`, con su issue de etiqueta `criterio`.

Las etapas 1, 2 y 3 son independientes entre sí, así que pueden ir en paralelo. Las demás empiezan con una tarea de lectura.

## 10. Lo que no se verificó

**Normas no leídas o leídas en parte:**

- la Circular ANSeS (GP) 62/93, sobre el tope de las horas de vuelo: se leyó en un trabajo de Guillermo Jáuregui (5.2);
- Decreto 688/76 art. 20 (unificación de las contribuciones);
- Decretos 1805/73, 1851/75 y 1825/87;
- Res. SSS 321/80 y 54/2001;
- Res. MTEySS 383/03, 864/04, 716/05, 140/06 y 1444/10;
- el anexo de la Res. MTEySS 1416/2023 (el PDF no se pudo extraer);
- el PDF de petroleros de casarosada.gob.ar;
- Ley 24.175;
- Ley 25.322;
- Res. SSS 14/2009;
- Res. 1383/2022;
- Decreto 160/05 en cuanto al aporte;
- RG AFIP 4393/2019 en su texto oficial;
- el texto vigente de la Ley 24.016 en InfoLEG (la URL de la versión actualizada dio 404; se leyó `norma-415/texto`);
- la Ley 26.508, que no se releyó en esta tarea;
- Ley 18.037 arts. 3 y 32: no se encontró un texto oficial; se toman de las citas de los fallos (5.5);
- el texto ordenado en 1975 del Decreto 8525/68: se leyó el original, en el Boletín Oficial de 1969 (3.2);
- la circular PREV-11-32 de ANSES, a la que remite la PREV-11-53 para la prorrata, y el Decreto 679/95 en ese punto.

**Datos a releer:**

- **Ley 24.241 art. 157:** el límite de 10 años y el 5 %.
- **Decreto 5912/72:** los años de servicio.
- **Ley 20.475 art. 5:** cómo se aplica con la Ley 24.241.

**Fallos:**

- **Fallos sin verificar:**
  - *Moyano*: fecha de la sentencia y Fallos;
  - *Gemelli*: la cita Fallos 328:2829;
  - *Siri*: fecha y Fallos;
  - *Justo*: fecha de la sentencia de la Corte;
  - *Brochetta* y *Redondo de Negri*: fecha, Fallos y fuente oficial;
  - CFSS Sala I, *Cabral*: carátula y año;
  - las dos notas de la CFSS de 2011: carátulas;
  - *A.D.A.*: se leyó solo la cita de *Nieva*;
  - *Tacconi*: se leyeron el resumen del boletín de la CFSS y un comentario;
  - *Broca*, *Arredondo*, *De los Santos*, *Gómez* y *Cucurullo*: las copias cortan antes de la parte resolutiva o de la cuenta.
- **Copias no oficiales:** los fallos de cámara se leyeron en copias de vLex, que en algunos casos cortan antes de la parte dispositiva. Los textos oficiales están en la consulta de causas del Poder Judicial de la Nación, que no se usó.

**Estadísticas:** no se leyeron datos oficiales de cantidad de beneficios por régimen.

## 11. Fuentes

**Normas, portal de normativa de argentina.gob.ar:**

- Ley 24.241: https://www.argentina.gob.ar/normativa/nacional/ley-24241-639/actualizacion
- Ley 24.017: https://www.argentina.gob.ar/normativa/nacional/norma-416/texto
- Decreto 4257/68: https://www.argentina.gob.ar/normativa/nacional/decreto-4257-1968-170834/actualizacion
- Decreto 55.211/35 (Boletín Oficial del 29/01/1935): https://archive.org/details/Boletin_Oficial_Republica_Argentina_1ra_seccion_1935-01-29
- Decreto 8525/68 (Boletín Oficial del 10/01/1969): https://archive.org/details/Boletin_Oficial_Republica_Argentina_1ra_seccion_1969-01-10
- Res. MTEySS 434/2002: https://www.argentina.gob.ar/normativa/nacional/norma-75332/texto
- Res. MTEySS 860/2002: https://www.argentina.gob.ar/normativa/nacional/80946/texto
- Res. MTEySS 212/2003: https://www.argentina.gob.ar/normativa/nacional/norma-84663/texto
- Res. SSS 70/1997: https://www.argentina.gob.ar/normativa/nacional/norma-45652/texto
- Ley 24.004: https://www.argentina.gob.ar/normativa/nacional/ley-24004-1991-403/texto
- Decreto 863/2000: https://www.argentina.gob.ar/normativa/nacional/norma-64556/texto
- Decretos de actividades: los enlaces de la tabla de 5.4.
- Ley 26.494: https://www.argentina.gob.ar/normativa/nacional/ley-26494-152510/texto
- Res. SSS 37/2009: https://www.argentina.gob.ar/normativa/nacional/norma-160545/texto
- Ley 26.727: https://www.argentina.gob.ar/normativa/nacional/192152/texto
- Ley 20.475: https://www.argentina.gob.ar/normativa/nacional/norma-42429/texto
- Ley 20.888: https://www.argentina.gob.ar/normativa/nacional/ley-20888-109620/texto
- Ley 27.675: https://www.argentina.gob.ar/normativa/nacional/norma-368130/texto
- Decreto 804/2022: https://www.argentina.gob.ar/normativa/nacional/norma-375863/texto
- Res. SSS 42/2022: https://www.argentina.gob.ar/normativa/nacional/norma-376498/texto
- Res. ANSES 34/2023: https://www.argentina.gob.ar/normativa/nacional/norma-379769/texto
- Ley 24.016: https://www.argentina.gob.ar/normativa/nacional/norma-415/texto
- Decreto 137/05: https://www.argentina.gob.ar/normativa/nacional/norma-103976/texto
- Res. SSS 33/2005: https://www.argentina.gob.ar/normativa/nacional/norma-105932/actualizacion
- Res. SSS 98/2006: https://www.argentina.gob.ar/normativa/nacional/norma-120052/texto
- Decreto 473/92: https://www.argentina.gob.ar/normativa/nacional/norma-8511/texto
- Res. SSS 33/2009: https://www.argentina.gob.ar/normativa/nacional/resoluci%C3%B3n-33-2009-160604/actualizacion
- Ley 22.929: https://www.argentina.gob.ar/normativa/nacional/norma-47999/actualizacion
- Ley 22.731: https://www.argentina.gob.ar/normativa/nacional/ley-22731-79746/actualizacion

**Normas, InfoLEG:**

- Res. SSS 18/2009: https://servicios.infoleg.gob.ar/infolegInternet/anexos/150000-154999/154622/texact.htm
- Ley 24.018: https://servicios.infoleg.gob.ar/infolegInternet/anexos/0-4999/417/texact.htm
- Ley 27.546: https://servicios.infoleg.gob.ar/infolegInternet/anexos/335000-339999/336081/norma.htm
- Res. SSS 10/2020: https://servicios.infoleg.gob.ar/infolegInternet/anexos/335000-339999/337512/texact.htm
- Res. SSS 6/2009: https://servicios.infoleg.gob.ar/infolegInternet/anexos/150000-154999/150950/texact.htm

**Normas, Boletín Oficial:**

- Decreto 633/2018: https://www.boletinoficial.gob.ar/detalleAviso/primera/187787/20180710
- Res. MTEySS 1416/2023: https://www.boletinoficial.gob.ar/detalleAviso/primera/298213/20231110
- Decreto 8525/68, Boletín Oficial del 10/01/1969, págs. 15 y 16 (copia en archive.org): https://archive.org/details/Boletin_Oficial_Republica_Argentina_1ra_seccion_1969-01-10

**Circulares de ANSES, en copias de gremios y escuelas:**

- PREV-11-51/16: https://www.unterseccionalroca.org.ar/imagenes/documentos/leg/Circular%20%20prev%2011-51-16%20%28ANSES%20-%20DECRETO%20137-05%29.pdf
- PREV-11-53/17: https://agduba.org.ar/wp-content/uploads/PREV-11-53-17-ANSeS.pdf
- PREV-11-53/23: https://ejbombellisuarez.com.ar/ok/index.php/es/normativa/599-prev-11-53-23-ansesdecreto-538-75-docentes-de-escuelas-en-areas-de-frontera-y-de-educacion-diferenciada

**Fallos:**

- **Corte Suprema y Procuración:**
  - CIJ, nota del 02/03/2016: https://www.csjn.gov.ar/archivo-cij/nota-20181-La-Corte-reconoci--a-un-maestro-provincial-jubilado-su-incorporaci-n-al-r-gimen-especial-de-los-docentes-nacionales.html
  - *Gemelli*: https://desc.scjn.gob.mx/sites/default/files/2020-11/ARG19-Sentencia.pdf
  - *Tacconi*, resumen: https://www.aadtyss.org.ar/files/documentos/4529/BOLETIN%20DE%20JURISPRUDENCIA%20CFSS%20Nro.%2082.pdf
  - *Justo*, dictamen: https://www.austral.edu.ar/wp-content/uploads/2026/08/JUSTO-JUAN-JOSE-c_-ANSES-s_AMPAROS-Y-SUMARISIMOS.pdf
- **Copias no oficiales en vLex:**
  - *Nieva*: https://ar.vlex.com/vid/nieva-jose-rolando-c-830240997
  - *López*: https://ar.vlex.com/vid/lopez-lorenzo-c-anses-904579967
  - *Cucurullo*: https://ar.vlex.com/vid/cucurullo-jorge-ariel-c-846892357
  - *Broca*: https://ar.vlex.com/vid/broca-belisario-c-anses-741603333
  - *Arredondo*: https://ar.vlex.com/vid/arredondo-roman-alfredo-c-723852097
  - *De los Santos*: https://ar.vlex.com/vid/santos-hugo-oscar-c-738166341
  - *Gómez*: https://ar.vlex.com/vid/gomez-juan-carlos-c-909798921
  - *Bazán*: https://ar.vlex.com/vid/bazan-oscar-eduardo-c-677923289
  - *Abraham Zarzur*: https://ar.vlex.com/vid/abraham-zarzur-c-anses-819330397
  - *Gorosito*: https://ar.vlex.com/vid/gorosito-eduardo-ramon-c-945612931
  - *Leguizamón*: https://ar.vlex.com/vid/leguizamon-angel-serapio-c-927352292
  - *Tagliotti*: https://ar.vlex.com/vid/tagliotti-mirta-edhit-c-850199337
  - *Liceaga*: https://ar.vlex.com/vid/liceaga-ana-maria-c-884373188
  - *Catoira*: https://ar.vlex.com/vid/catoira-maria-teresa-c-595012530
- **Notas periodísticas (Diario Judicial):**
  - *Moyano*: https://www.diariojudicial.com/news-34823-imprimir-billetes-es-insalubre
  - *Gemelli*: https://www.diariojudicial.com/news-15492-reconocen-la-validez-de-los-regimenes-especiales
  - CFSS 2011, docentes: https://www.diariojudicial.com/news-28495-a-los-docentes-se-les-paga-el-82-movil
  - CFSS 2011, aportes diferenciales: https://www.diariojudicial.com/news-29298-movilidad-propia-pero-con-costos
  - *Justo*: https://www.diariojudicial.com/news-103832-aval-supremo-al-prosecretario-que-se-quiera-jubilar
