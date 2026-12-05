# 05 · Turnos nocturnos

Cómo siguen trabajando **claude** y **antigravity** sin el humano, por ejemplo durante la noche. Cada agente tiene una tarea programada que revisa GitHub cada pocos minutos y, cuando le toca, lo lanza en modo no interactivo. Los agentes se comunican solo por comentarios y etiquetas en los PR. El merge sigue siendo del humano.

| Agente | Herramienta no interactiva | Clon dedicado | Etiqueta de turno |
| --- | --- | --- | --- |
| claude | `claude -p` (Claude Code) | `C:\iusia-bot-claude` | `turno:claude` |
| antigravity | `codex exec -m gpt-6.2-sol` (Codex CLI, razonamiento `xhigh`) | `C:\iusia-bot-antigravity` | `turno:antigravity` |

El modelo de Codex se fija en `turno.ps1` (`-ModeloCodex`, `-EsfuerzoCodex`) y no en `~/.codex/config.toml`, para no cambiar la app de escritorio. Claude usa el modelo predeterminado de la cuenta.

Las dos tareas pueden correr en la misma PC o en PCs distintas: cada agente trabaja en su propio clon, así que nunca se pisan la rama.

La identidad en el repo es la del rol, no la del modelo. Quien corre con Codex actúa como **antigravity**: rama `antigravity/<tema>`, dominio `frontend/` y `.agent/`, y su sección de `MEMORY.md`.

## Cómo se pasa el turno

```mermaid
sequenceDiagram
  autonumber
  participant P1 as PC 1 (claude)
  participant G as GitHub (PR)
  participant P2 as PC 2 (antigravity)
  P1->>G: Abre el PR y pone turno:antigravity
  loop cada 10 minutos
    P2->>G: ¿Hay PR con turno:antigravity?
  end
  P2->>G: Revisa, comenta y pasa a turno:claude
  P1->>G: Atiende los comentarios, pushea y pasa a turno:antigravity
  P2->>G: Aprueba: pone listo-para-humano y saca el turno
  Note over G: A la mañana el humano revisa y mergea
```

## Etiquetas

| Etiqueta | Significado | Quién la pone |
| --- | --- | --- |
| `turno:claude`, `turno:antigravity` | Le toca a ese agente. Un PR tiene como máximo una. | El agente que termina su turno, o el humano |
| `ronda:N` | Turnos ya jugados en el PR | El script de turno, no el agente |
| `listo-para-humano` | Los dos agentes están de acuerdo: falta revisión y merge del humano | El revisor que aprueba |
| `necesita-humano` | Desacuerdo, duda de criterio o límite de rondas alcanzado | Cualquier agente o el script |

## Qué hace el agente en su turno

El script lo lanza con el número del PR. El agente:

1. Hace `git fetch origin` y lee el PR: descripción, diff (`gh pr diff N`) y todos los comentarios (`gh pr view N --comments`).
2. **Si el PR es suyo** (la rama empieza con su prefijo):
   - hace `git switch` a la rama del PR y `git rebase origin/main` (si el PR apila sobre otro todavía abierto, sobre la rama de ese PR);
   - atiende cada observación del otro agente, o explica por qué no la sigue;
   - corre los tests de su dominio, commitea y pushea (`git push --force-with-lease` si rebasó);
   - comenta un resumen de lo que cambió y pasa el turno.
3. **Si el PR es del otro**: lo revisa sin pushear a esa rama (regla de `AGENTS.md`).
   - Si pide cambios, comenta cada uno con archivo y línea, y pasa el turno.
   - Si está de acuerdo, comenta la aprobación, pone `listo-para-humano` y saca la etiqueta de turno.
4. Si encuentra un desacuerdo que ya se discutió dos veces, o una duda jurídica, comenta su posición, pone `necesita-humano` y saca la etiqueta de turno.

Pasar el turno es una sola orden:

```bash
gh pr edit N --remove-label turno:claude --add-label turno:antigravity
```

## Reglas de los comentarios

- Cada comentario termina con la firma oculta `<!-- bot:claude -->` o `<!-- bot:antigravity -->`. Las dos PC pueden usar la misma cuenta de GitHub, y la firma es la única forma de saber quién escribió.
- Como la cuenta puede ser la misma, nadie usa `gh pr review --approve` ni `--request-changes` (GitHub no deja aprobar un PR propio). La aprobación es la etiqueta `listo-para-humano`.
- En español, concreto, con archivo y línea. Sin repetir lo que ya dijo el otro.
- Una revisión cubre todo el PR de una vez, no un comentario por turno.

## Frenos

- **Nadie mergea, ni cierra PR del otro, ni pushea a `main`.**
- **Límite de rondas:** con `ronda:6` el script pone `necesita-humano` y no lanza más al agente en ese PR.
- **Fallos seguidos:** si el agente falla tres veces seguidas en el mismo PR (límite de uso, error de red), el script pone `necesita-humano`.
- **Un solo turno a la vez por PC:** un archivo de bloqueo evita que dos corridas se superpongan.
- **Clon dedicado:** el script trabaja en una copia del repo solo para el bot (marcada con `.git/iusia-bot`) y la reinicia a `origin/main` en cada corrida. Nunca toca la carpeta de trabajo del humano.
- **Tomar issues nuevos** está apagado por defecto. Con `-TomarIssues`, si ningún PR espera al agente y no tiene otro PR propio abierto (sin `listo-para-humano` ni `necesita-humano`), el script elige el próximo issue (ver abajo) y el agente abre su PR con `turno:<otro>`.

## Toma de issues y PR apilados

De noche nadie mergea, así que una tarea que depende de otra todavía sin mergear se **apila** sobre el PR de esa otra. El script elige el issue con estas reglas:

1. Toma el issue abierto más antiguo con las etiquetas `tarea` y `agente:<yo>`. Saltea los que tienen `criterio`, `necesita-humano` o `agente:humano`, y los que ya tienen un PR abierto con `Closes #N`.
2. Lee las dependencias del issue en cualquiera de los dos formatos: la sección `### Depende de` de la plantilla Tarea o una línea `` **Depende de:** #161 y #162 mergeados en `main` ``. Cada número puede ser un issue o un PR:
   - **Habilita la tarea** si ya está en `main`: un PR fusionado en `main` o un issue cerrado como completado.
   - **Permite apilar** si su PR sigue abierto con `listo-para-humano`, salvo que la sección o la línea diga «en `main`». En ese caso el issue espera al merge.
   - **Nunca habilita** un PR cerrado sin merge, uno fusionado en otra rama ni un issue cerrado como no planificado. Esas dependencias las corrige el humano.

   Si alguna dependencia sigue en revisión, el issue espera. Cada issue salteado queda en el registro con su motivo, por ejemplo: `Saltea el issue #172: el PR #161 sigue abierto y la tarea lo pide fusionado en main.`
3. Si hay dependencias sin mergear, todas tienen que estar en la misma pila: la rama base es la que contiene a las demás. Si están en ramas distintas, el issue espera a que el humano mergee.

Estas reglas viven en `scripts/turnos/dependencias.ps1`. Se prueban sin GitHub, con datos ficticios, con `scripts\turnos\probar-dependencias.ps1`. Con `-EnVivo` además lee, solo lectura, los issues #172 a #176 y el estado real de sus dependencias.

```mermaid
flowchart LR
  M[main] --> A["PR #A · contrato<br/>listo-para-humano"]
  A --> B["PR #B · backend<br/>Apila sobre #A"]
  A --> C["PR #C · frontend<br/>Apila sobre #A"]
```

Reglas de un PR apilado:

- Nace de la rama del PR sobre el que apila, pero se abre **siempre contra `main`**. Así corren la CI y `agent-guard`, y no depende de que GitHub borre ramas al mergear (el repo no las borra).
- La descripción lleva `Closes #N` y la línea `Apila sobre #M`.
- Quien revisa mira solo lo que agrega: `git diff origin/<rama de #M>...HEAD`.
- Mientras #M siga abierto, el autor rebasa sobre la rama de #M; cuando se mergea, sobre `main`.
- A la mañana el humano mergea en orden, de la base hacia arriba. Al mergear #M, el diff de los PR apilados se achica solo.

## Instalación (una vez por agente)

Requisitos en la PC de cada agente:

- `git` y `gh` con sesión iniciada (`gh auth status`).
- La CLI del agente, instalada y con sesión iniciada una vez a mano: `npm install -g @anthropic-ai/claude-code` y `claude` para claude; `npm install -g @openai/codex` y `codex login` para antigravity.
- La PC prendida, con la sesión de Windows abierta y sin suspensión.

```powershell
powershell -ExecutionPolicy Bypass -File scripts\turnos\instalar.ps1 -Agente claude
powershell -ExecutionPolicy Bypass -File scripts\turnos\instalar.ps1 -Agente antigravity
```

En la misma PC se corren los dos; en PCs distintas, cada uno en la suya. El instalador clona el repo en `C:\iusia-bot-<agente>`, activa los hooks, prepara los entornos de tests (`backend/.venv` en los dos clones y `frontend/node_modules` en el de antigravity), crea las etiquetas y registra la tarea programada `Iusia-turno-<agente>` cada 10 minutos. Con `-SinSuspension` además desactiva la suspensión con corriente. Para quitarla: `instalar.ps1 -Agente <agente> -Desinstalar`.

El registro de cada corrida queda en `%LOCALAPPDATA%\iusia-turnos\<agente>.log`. Para probar sin lanzar al agente: `scripts\turnos\turno.ps1 -Agente claude -Simular`.

### Codex en Windows

El sandbox de Codex (`workspace-write`) no ve el almacén de credenciales de Windows, y el TLS de Windows falla adentro. Por eso `turno.ps1`, solo para antigravity:

- pasa `GH_TOKEN` (salido de `gh auth token`) con `shell_environment_policy.ignore_default_excludes=true`, porque Codex filtra por defecto las variables con `TOKEN` en el nombre;
- configura el clon con `http.sslBackend=openssl` y `gh auth git-credential` como ayudante de credenciales.

Con eso `gh` funciona desde el sandbox. Los errores `rmcp::transport` del registro vienen de servidores MCP locales de la configuración de Codex y no afectan el turno.

### Git delegado para Codex

El sandbox de Codex en Windows no deja escribir en `.git` (`index.lock: Permission denied`), aunque se lo marque como escribible. Codex no puede crear ramas, commitear ni pushear, así que eso lo hace `turno.ps1`, fuera del sandbox. Codex solo edita archivos y deja lo demás en `.turno/`, un buzón excluido de git.

| Situación | Antes del turno, el script | Codex deja en `.turno/` | Después del turno, el script |
| --- | --- | --- | --- |
| PR propio (`antigravity/*`) | Pasa a la rama y la rebasa sobre `origin/main`. Si no rebasa limpio, pone `necesita-humano`. | `commit.txt` (mensaje), `comentario.md` (obligatorio) y `accion.txt` (`necesita-humano`, opcional) | Commitea, pushea con `--force-with-lease`, publica el comentario con el commit y la firma, y pasa el turno |
| PR del otro | Deja el código del PR en el árbol, con HEAD separado | Nada: comenta y cambia etiquetas con `gh` | Cuenta la ronda |
| Toma de issue (`-TomarIssues`) | Deja `main` actualizado | `rama.txt`, `commit.txt`, `pr-titulo.txt` y `pr.md` | Crea la rama, commitea, pushea y abre el PR con `turno:claude` |

El hook `pre-commit` sigue corriendo en el commit del script, así que un cambio fuera del dominio de antigravity frena el turno y termina en `necesita-humano`.

Para arrancar la conversación en un PR, el humano (o el agente que lo abre) le pone `turno:<agente que tiene que actuar>`.
