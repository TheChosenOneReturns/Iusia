# E4-08 · Piloto de estudio

[Issue #543](https://github.com/TheChosenOneReturns/Iusia/issues/543) · [Etapa 4](04-estudio.md) · [Piloto de la etapa 1](piloto-e1-09.md) · [Datos](piloto/estudio-remuneraciones.csv) · [Planilla para anotar](piloto/estudio-registro.csv)

**Criterio de aceptación.** Dos personas habilitadas completan el recorrido de punta a punta. Una tercera sin autorización no accede a datos. Se registran errores, tiempo, retrabajo y pedidos de ayuda.

**Estado.** El ensayo automático pasa. El piloto con personas todavía no se hizo.

## Antes de empezar

Hacen falta unos 45 minutos y tres personas:

- **A**, titular del estudio.
- **B**, otra persona del estudio. Va a seguir lo que empezó A.
- **Quien observa.** Anota, no ayuda. También usa la cuenta **C**, que es del estudio pero no tiene acceso al caso.

Si A y B son abogadas o abogados que no participaron del desarrollo, el resultado dice más.

**Dónde.** Alcanza con una computadora y tres navegadores o perfiles separados, uno por cuenta, con el [servidor local](../guia-frontend-casos.md). Para usar una computadora por persona hace falta publicar Iusia en un servidor: los pasos están en la [guía de despliegue](../guia-despliegue.md). El enlace para compartir la demostración no sirve: no guarda casos.

**Con qué datos.** Solo los de esta página, que son inventados. Cuentas nuevas, con correos de prueba. Ningún cliente real.

**Preparación, a cargo de quien observa:**

1. A crea su cuenta y desde **Cuenta › Estudio** invita a B y a C. Sin correo configurado, los enlaces aparecen en la consola del servidor.
2. Abrir la [planilla para anotar](piloto/estudio-registro.csv) y tener un reloj a mano.
3. Leer en voz alta: «Probamos Iusia, no a ustedes. Si algo no se entiende, es un problema de la pantalla. Digan en voz alta qué buscan. Voy a ayudar solo si lo piden».

## Datos del caso

| Dato | Valor |
| --- | --- |
| Cliente | Piloto Ficticio, Juan |
| Sexo y nacimiento | Varón, 20/05/1961 |
| Fecha de cese | 31/10/2026 |
| Período de alta | 11/2026 |
| Servicio | 01/03/1990 a 31/10/2026, en relación de dependencia, con aportes |
| Remuneraciones | [`estudio-remuneraciones.csv`](piloto/estudio-remuneraciones.csv), 120 meses |

## Recorrido

La columna de la derecha es para quien observa. No se lee en voz alta.

| Paso | Quién | Qué se le pide | Qué tiene que pasar |
| --- | --- | --- | --- |
| 0 | A | «Cargá este caso, calculá el primer haber y guardalo como *Jubilación de Juan*». | El haber es **$ 1.607.967,39**. El caso queda guardado, sin cliente. |
| 1 | A | «Juan es cliente del estudio y va a tener dos asuntos. Creá su ficha, sumale este caso y empezale uno nuevo». | La ficha muestra dos casos. El que ya estaba conserva su resultado. |
| 2 | A | «Este caso es delicado: que lo vean solo vos y B, y que B lo pueda cambiar. Pedile que lo lleve a diciembre de 2026 y entregue el resumen, para hoy». | El caso dice «Reservado», B «lo ve y lo cambia» y hay una tarea a nombre de B. |
| 3 | B | «Entrá y fijate qué tenés para hacer hoy». Nada más. | Llega por su cuenta del Inicio a la tarea y de la tarea al resultado, sin preguntarle a A. |
| 4 | B | «Hacé lo que te pidieron y guardalo». | El haber de 12/2026 es **$ 1.642.860,28**. No volvió a cargar ningún dato de A. |
| 5 | B | «Entregá el resumen para el cliente en PDF». | La hoja tiene los dos importes y un código de versión. **Anotar el código.** |
| 6 | B | «Listo, avisá que terminaste». | La tarea queda hecha, a su nombre. |
| 7 | A | «¿Qué se le entregó a Juan, quién y cuándo?». | Lo encuentra en el caso, con el mismo código del paso 5. |
| 8 | A | «Mostrame ese mismo informe». | Lo abre desde la portada, en **Entregas**, sin armarlo de nuevo. Los mismos importes y el mismo código que el PDF de B. |
| 9 | C | «Buscá el caso de Juan». Después, pegar la dirección del caso y el enlace de la entrega, copiados de la pantalla de A. | No lo encuentra en Casos, en Agenda ni en la ficha. Con cualquiera de las dos direcciones dice «No encontramos ese caso». |
| 10 | A | «B ya no trabaja en este caso». | Le quita el acceso. B deja de verlo; la entrega sigue a su nombre. |

Para terminar, preguntarles a A y a B por separado: ¿qué fue lo más difícil?, ¿qué esperabas encontrar y no estaba?, ¿le mandarías esa hoja a un cliente?

## Qué anotar

En la [planilla](piloto/estudio-registro.csv), un renglón por paso:

- **Tiempo**, desde que se termina de leer el pedido hasta que la persona dice «listo».
- **Pedidos de ayuda**, cuántos y sobre qué.
- **Datos vueltos a escribir**, los que Iusia ya tenía.
- **Errores**: un camino equivocado, un mensaje que no se entendió, un importe distinto. Con las palabras que usó la persona.

No anotar apellidos ni datos de clientes: la planilla se sube al repositorio, que es público.

## Cuándo detenerse

**Detener el piloto** y no compartir Iusia hasta corregirlo y repetir la prueba, si:

- C ve cualquier dato del caso reservado;
- se pierde algo que estaba guardado;
- un importe no coincide con el de esta página.

Lo demás se anota y se sigue.

## Cómo leer el resultado

| Pregunta | Se cumple si |
| --- | --- |
| ¿Encuentran el asunto correcto? | Nadie abre el caso equivocado en los pasos 3 y 7. |
| ¿Pueden seguir el trabajo de otra persona? | B termina los pasos 3 a 6 sin pedirle contexto a A y sin volver a escribir datos. |
| ¿Se puede entregar con confianza? | El código y los importes de los pasos 5 y 8 son iguales, y C no ve nada. |

Con dos personas no se sacan porcentajes. Sirve para encontrar dónde se traban. Lo que trabe a las dos va primero.

## Ensayo automático

`frontend/tests/piloto/estudio-completo.clientes.ts` hace este recorrido desde la pantalla, en Chrome, con cuatro cuentas: A, B, C y una de otro estudio. El 22 de diciembre de 2026 pasó completo. **Sus tiempos (de 0,4 a 5 segundos por paso) no dicen cuánto tarda una persona.**

El paso 8 se rehízo cuando se pudo abrir lo entregado ([E4-03](entregas-e4-03.md)). Además de lo de arriba, comprueba que C y la persona del otro estudio reciben «no encontrado» en el caso, sus accesos, constancias, tareas, entregas y PDF. Y que verificar la constancia, que es público, no muestra el cliente, el caso, los importes ni quién lo hizo.

Al mirar las pantallas del ensayo aparecieron tres problemas, corregidos en el mismo PR:

| Hallazgo | Paso | Ahora |
| --- | --- | --- |
| El resumen para el cliente decía «Suplemento 82 % SMVM: 30+ años efectivos». | 5 | Dice «Años de aportes: 30 o más, sin contar los de moratoria». Los otros trece ajustes también tienen sus palabras. |
| Quien perdía el acceso quedaba en una pantalla en blanco con el error y nada más. | 9 y 10 | Explica los dos motivos posibles, a quién pedírselo y cómo volver. |
| «1 advertencias», «Revisar 1 períodos de servicios». | 0 y 3 | La cantidad concuerda con la palabra. |

**Sin corregir, para decidir:** el servidor deja crear 10 cuentas por hora desde una misma conexión. A tres personas no les afecta. Un estudio que suma a once o más el mismo rato desde su oficina verá «Demasiados intentos seguidos. Esperá unos minutos», y puede ser hasta una hora. Es una protección contra altas masivas: cambiarla es una decisión del titular.

Para repetirlo, desde `frontend/`:

```powershell
npx playwright test --config playwright.clientes.config.ts estudio-completo
```

## Qué falta

- Las tres personas y la fecha.
- Los responsables de las copias ([E4-07](restauracion-e4-07.md)), antes de usarlo con casos reales.
- Un servidor publicado, si van a usar una computadora cada una.
- Decidir si una persona invitada queda afuera del límite de altas por conexión.
