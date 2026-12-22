# E1-09 · Piloto con API y cuenta de prueba

19 de diciembre de 2026 · [Plan de consolidación](01-consolidacion.md) · [Relevo anterior](relevos/2026-12-19-0815-E1-08.md) · [Registro de los 20 recorridos](piloto/resultados.csv)

**Criterio de aceptación.** Se repite un caso en dos sesiones, se compara la versión, se registra la prueba de recuperación y se distingue demo, entorno de prueba y producción. Registro de resultados, tiempos y bloqueos por alcance.

## Resultado

Los **20 recorridos pasan**. En 16 hay una cuenta hecha aparte, y los 73 valores que se controlaron coinciden al centavo. Los 16 casos que se abrieron en otra sesión mostraron los mismos importes, y sus 20 constancias se reprodujeron idénticas. Todo se hizo desde la pantalla, en Chrome, contra FastAPI local y con una cuenta creada para la prueba.

El piloto encontró cuatro problemas, y los cuatro están corregidos: tres en el mismo PR y el del motor en [#404](https://github.com/TheChosenOneReturns/Iusia/issues/404). El registro es de la corrida posterior a esa corrección, con el motor 1.4.2. La validación de un previsionalista sigue pendiente ([#15](https://github.com/TheChosenOneReturns/Iusia/issues/15)): que dos cuentas coincidan no dice que el criterio sea el correcto.

## Cómo se hizo

- **Casos.** [`casos.json`](piloto/casos.json) tiene los 20 recorridos con la distribución del plan: seis de cálculo general, cinco de movilidad y liquidación, tres especiales, tres incompletos y tres de recuperación o conflicto. Personas e importes son ficticios.
- **Importe esperado.** [`control.py`](piloto/control.py) rehace cada cuenta sin importar nada del motor. Usa las mismas tablas oficiales, así que no detecta una tabla mal cargada. M1 sí tiene un valor externo: el haber mínimo de marzo 2009, movido a diciembre 2026, da los $ 453.796,70 de la Res. ANSES 327/2026.
- **Recorrido.** Cargar, calcular, comparar, guardar, abrir el caso en otro navegador, comprobar que muestra los mismos importes y la misma versión, y reproducir cada constancia.
- **Reescritura.** La prueba no toca un campo que ya llega completo y anota cada dato que el caso ya tenía y hubo que escribir otra vez.

## Qué se encontró

| Nº | Hallazgo | Recorrido | Estado |
| --- | --- | --- | --- |
| 1 | Comparar escenarios estimaba lo cobrado aunque los haberes estuvieran en Liquidación. Decía «Ningún escenario da retroactivo» en un caso con $ 6.930.901,63 a cobrar. | M5 | Corregido |
| 2 | Comparar escenarios volvía a pedir la fecha del reclamo y la de liquidación. | M5 | Corregido |
| 3 | Comparar escenarios no tenía la barra del caso: no se podía guardar ahí ni ver si el borrador se había guardado. | M5 | Corregido |
| 4 | La API respondía que la persona «califica para» la PUAM sin haber confirmado las condiciones, y citaba mal los incisos. La pantalla ya decía «a confirmar». | I1 | Corregido en #404 |

**Qué hace ahora Comparar escenarios.** Mientras la persona no eligió nada, toma de Liquidación las fechas y los haberes, y dice «La misma que en Liquidación». Lo que se vacía o se cambia no se vuelve a completar. Si se compara con lo cobrado estimado y hay haberes cargados, avisa antes del resultado. Con los mismos datos, el cálculo legal da el mismo total que Liquidación.

## Recuperación

| Prueba | Qué pasó |
| --- | --- |
| R1 · Recargar la página | Nada del caso queda en el navegador. «Retomar» lo trae del servidor. |
| R1 · Sesión vencida con un cambio sin guardar | Al reingresar, el cambio se guardó solo. |
| R2 · Dos sesiones cambian el mismo caso | La segunda no escribe: muestra los cambios de cada lado. Lo propio se guardó aparte y la versión de la otra sesión quedó como estaba. |
| R3 · Pérdida de la base | Se hizo un respaldo con el servicio andando, se apagó el servidor, se borró la base y se restauró la copia. Volvieron el caso, la sesión y las constancias. |

R3 usa una base chica y las claves guardadas aparte. **Sin la clave de datos, el respaldo no se puede leer**: en producción hay que respaldar las dos cosas, en lugares distintos.

## Qué entorno es cada uno

| Entorno | Cómo se reconoce | Qué se probó |
| --- | --- | --- |
| Demostración | «Modo Mock» en la barra y «Demostración» en los resultados y en la planilla. No sella constancias. | Las e2e con ejemplos fijos. No miden exactitud. |
| Prueba | Punto verde; la dirección del servidor se ve al tocarlo. | Los 20 recorridos. |
| Producción | Todavía no existe. | Nada. |

La aplicación **no dice si el servidor es de prueba o de producción**: la API no lo informa. Hoy no confunde a nadie porque no hay producción. Antes de publicarla hay que sumar ese dato al contrato y mostrarlo, también en las constancias.

## Qué queda habilitado

| Recorrido | Para usar | Límite a la vista |
| --- | --- | --- |
| Haber inicial, edad avanzada y comparación de criterios | Sí | Criterios pendientes en cada resultado |
| Movilidad y liquidación, con pagos a cuenta e INSSJP | Sí | Ídem. La tasa y los tramos los fija la sentencia |
| Docente, minas subterráneas y pensión | Sí, en esos supuestos | Los demás regímenes no pasaron por el piloto |
| Derecho y PUAM | Sí | La PUAM queda siempre a confirmar ante ANSES |
| Guardar, reabrir y recuperar | Sí | Probado con una cuenta y una base chica |
| Entrega a un cliente | Con revisión profesional | Los 60 criterios siguen sin dictamen |

## Qué no se probó

- **Con una persona.** Los segundos del registro son de una prueba automática. Sirven para comparar corridas, no para saber cuánto tarda un abogado.
- Importar una Historia Laboral, las calculadoras, la moratoria, el retiro por invalidez y los demás regímenes.
- Otro navegador, un teléfono físico y más de una persona en el mismo estudio.
- Un expediente resuelto por ANSES o una liquidación aprobada. Hacen falta casos del titular, sin datos personales.

**Para medirlo con una persona** alcanzan tres recorridos: G1, M3 y M5. Anotar el tiempo hasta el primer importe, cuántas veces pidió ayuda y qué dato volvió a escribir.

## Cómo repetirlo

Desde `frontend/`, con las dependencias instaladas y el entorno de Python en `backend/.venv` (o la ruta en `IUSIA_PYTHON`):

```powershell
npm run test:piloto
```

Levanta su propio servidor, con una base temporal que borra al terminar. Si corren los 20, reescribe [`resultados.csv`](piloto/resultados.csv). Con Chrome instalado en lugar del Chromium de Playwright, antes va `$env:PLAYWRIGHT_CHANNEL='chrome'`.

Si cambia un caso, primero se recalcula lo esperado, desde la raíz:

```powershell
python docs/plan-maestro/piloto/control.py
```

`backend/tests/test_piloto.py` compara el motor con el control en cada PR que toca el backend. Una diferencia se explica antes de regenerar el archivo.
