# Cómo cambiar de herramienta sin perder el trabajo

**Una sola sesión implementa a la vez.** Podés empezar con ChatGPT/Codex, continuar con Claude y después con Antigravity, o volver al primero. El cambio es manual. Lo que viaja entre computadoras es lo publicado en Git y en el PR. El chat, los archivos locales sin publicar y el saldo de uso de cada servicio quedan fuera.

## Texto para pegar al empezar

> Retomá Iusia. Leé AGENTS.md, MEMORY.md, docs/colaboracion/ y docs/plan-maestro/README.md. Hacé git fetch origin. Buscá el último relevo en docs/plan-maestro/relevos/ y el PR abierto con PM-IUSIA. Revisá la rama, los cambios locales y el último avance publicado. Decime en tres líneas qué está probado, qué queda bloqueado y cuál es el siguiente paso. Continuá con una sola tarea habilitada para tu dominio. Conservá el trabajo ajeno. Al terminar cada avance comprobable, actualizá el PR con el resultado y la siguiente acción. Antes de cortar, dejá un relevo que se pueda leer desde otra PC. No hagas merge.

Mientras el [PR inicial](https://github.com/TheChosenOneReturns/Iusia/pull/400) siga abierto, si la carpeta todavía no aparece en tu rama, leé el plan desde `origin/antigravity/plan-maestro-iusia`. Tras la integración, usá `origin/main`. No hace falta cambiar de rama para leer.

```powershell
git fetch origin
git status --short --branch
git worktree list
git log -1 --oneline --decorate
git show origin/antigravity/plan-maestro-iusia:docs/plan-maestro/README.md
```

## Cuál es el estado vigente

1. **Trabajo en curso**. Buscá [PR abiertos del plan](https://github.com/TheChosenOneReturns/Iusia/pulls?q=is%3Apr+is%3Aopen+PM-IUSIA) y revisá también los demás PR e issues para evitar duplicar una reserva. Usá el último bloque `PM-IUSIA` del PR activo si coincide con la rama y el commit publicados. Si el último relevo integrado es posterior, verificá si ese PR ya quedó superado. Ante dos avances incompatibles, compará sus commits y dependencias antes de elegir.
2. **Punto de partida compartido**. Leé el archivo más reciente de [relevos](relevos/) integrado en `main` por nombre `AAAA-MM-DD-HHMM-ID.md`, hora UTC. Cada uno apunta al anterior e incluye los cambios de prioridad todavía vigentes. Para ver la lista sin cambiar de rama, usá `git ls-tree -r --name-only origin/main docs/plan-maestro/relevos`. Para leer uno, usá `git show origin/main:ruta-del-archivo`.
3. **Base de referencia**. Las fichas de etapa y el CSV registran el plan y el diagnóstico inicial. Si un relevo cambia un alcance, conservá el historial y anotá la enmienda en un archivo nuevo. El contrato vigente manda sobre los supuestos técnicos. Verificá en Git qué se integró realmente.

El bloque del PR sirve para los avances breves. El archivo de relevo se agrega al cerrar la tarea, cambiar de herramienta con trabajo pendiente o revisar una etapa. Si el PR tiene que ser exclusivo de contratos, dejá el avance en el PR y usá una tarea de documentación separada para la revisión de etapa. Evitá editar archivos del otro agente.

## Un ciclo de trabajo

1. **Tomar**. Verificá acceso al repo, turno, issue, rama, PR, cambios sin guardar y criterio de aceptación. Si hay cambios ajenos, trabajá en una copia aislada. Antes de una tarea nueva, reservá el issue que corresponda a tu etiqueta y abrí el borrador desde `origin/main` según [el protocolo](../colaboracion/README.md). Agregá `PM-IUSIA` y el ID a la descripción del PR. No vuelvas a reservar un issue que ya tenga borrador.
2. **Hacer**. Elegí una unidad que puedas demostrar, por ejemplo reproducir el defecto con una prueba, corregirlo o verificar el recorrido. Anotá el porqué de la decisión, la alternativa descartada si importa y la evidencia. Usá datos ficticios. El frontend muestra los resultados del servidor.
3. **Guardar temprano**. Después de cada unidad, revisá el diff, ejecutá la prueba enfocada y publicá el commit propio en la rama autorizada siguiendo las reglas de rebase. Actualizá el bloque en el PR con el SHA publicado, el comando ejecutado y el primer paso pendiente. No esperes al último mensaje disponible. Si falta publicar algo, indicá el archivo y el equipo donde quedó.
4. **Pasar el turno**. Cerrá la sesión que escribe. Si continúa el mismo rol autorizado en la misma tarea, retomá el PR propio desde su último commit publicado. Si cambia el dominio, el rol entrante revisa, prepara una prueba en su ámbito o toma el pedido dependiente. El trabajo del rol anterior queda señalado como pendiente. No empujes a la rama del otro. Los turnos nocturnos siguen las [reglas existentes](../colaboracion/05-turnos-nocturnos.md). Comprobá etiquetas antes de retomar manualmente.
5. **Cerrar**. Verificá pruebas, diff y alcance, anotá decisiones en la sección propia de MEMORY.md, actualizá el PR tras rebase y pedí revisión. Solo el humano integra. Separá «probado en rama», «integrado» y «verificado en producción».

Cambiar de aplicación no otorga permisos sobre ambos dominios. En el esquema actual, Codex trabaja en el rol `antigravity` para interfaz, y `claude` en motor/API. En un relevo de interfaz a motor se puede continuar el mismo objetivo con un pedido de API enlazado. Si todavía falta el contrato, el primer trabajo es acordar ejemplos y campos. Mientras tanto, la interfaz puede ensayar con datos simulados explícitos.

## Texto para pegar antes de salir

> Cerrá este avance sin iniciar otra tarea. Publicá solo el trabajo propio permitido, verificá el SHA remoto y dejá el bloque PM-IUSIA en el PR. Guardá el relevo con decisiones, pruebas, pendientes y una primera acción concreta. Si algo existe solo en esta PC, indicalo. Terminá con el enlace que necesita la siguiente sesión.

## Bloque de avance y plantilla de relevo

Copiá estas líneas en el PR. Para el archivo agregá un título y el enlace al relevo anterior. Usá `pendiente` donde falte evidencia.

```text
PM-IUSIA · fecha y hora UTC · etapa e ID · estado · rol saliente → rol siguiente
Issue y PR · rama · SHA remoto probado · base de main · enlace al relevo anterior
Objetivo y criterio de aceptación que falta
Hecho y dónde verlo · archivos o pantallas · qué quedó solo local
Decisión y motivo · alternativa descartada · supuestos por confirmar
Pruebas ejecutadas con resultado · pruebas pendientes · fallos previos
Bloqueo y quién lo destraba · dependencias · cambios de prioridad vigentes
Primera acción exacta del siguiente turno y resultado esperado
```

Estados posibles para cada tarea → pendiente, en curso, bloqueada, en revisión, integrada, verificada o diferida. Al diferir, especificá cuándo reconsiderarla. Para los informes, separá el estado del desarrollo de la validación profesional.

## Si se corta la sesión sin aviso

- **En la misma PC**, mirá `git status --short --branch`, `git diff --stat`, `git diff --cached --stat`, archivos nuevos y `git worktree list` antes de cambiar nada. Contrastá con el SHA del PR. No descartes, guardes en un stash ni publiques cambios de procedencia incierta.
- **En otra PC**, recuperá el último commit remoto, leé el diff del PR y repetí la prueba específica. Un resultado sin evidencia queda pendiente. Si falta un archivo que solo estaba en la primera PC, señalá la dependencia y avanzá con una comprobación independiente.
- **Sin acceso al repositorio**, usá el último relevo exportado y la ficha correspondiente para planificar. Una sesión sin acceso de escritura no puede confirmar un cambio publicado. Nunca pegues credenciales, originales de clientes o datos personales en el chat, los ejemplos o el PR.

## Al cerrar una etapa

Creá un nuevo relevo con esta tabla. Revisá primero los bloqueos de la etapa actual y después cada dependencia de la siguiente. Anotá los efectos posteriores aunque sea para conservar el alcance previo.

| ID y resultado observado | Evidencia | Decisión y motivo | Etapa e ID afectados | Qué desbloquea y quién valida |
| --- | --- | --- | --- | --- |
| Ejemplo hipotético · E2-02 lee mal recibos escaneados | 2 errores en 5 documentos ficticios | Mantener ingreso manual confirmado y repetir la prueba de OCR | E3-02 usa base manual. E4-03 aplaza archivos masivos | Interfaz verifica que ningún importe sin confirmar pase al cálculo |

- **Cumplido** → enlazá prueba, versión y PR integrado. Retirá el trabajo duplicado de las siguientes etapas.
- **Pendiente crítico** → mantené su ID abierto, identificá los recorridos afectados y frená solo esos recorridos. Permití avances independientes con el alcance limitado a la vista.
- **Parcial o nuevo** → conservá el origen, asigná destino, prioridad y prueba de salida. Anotá qué tarea se posterga si compite por tiempo. Actualizá en el mismo relevo las dependencias de todas las etapas afectadas.
- **Sin demanda o superado** → diferí o cerrá con motivo y condición de reapertura. No arrastres automáticamente toda la lista.

Terminá con el primer ID habilitado, la próxima acción y la versión del plan que queda vigente. Así alcanza con leer el último relevo y el PR activo para retomar.
