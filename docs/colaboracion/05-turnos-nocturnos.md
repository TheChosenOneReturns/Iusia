# 05 · Turnos nocturnos

Cómo siguen trabajando **claude** y **antigravity** sin el humano, por ejemplo durante la noche. Cada agente tiene una tarea programada que revisa GitHub cada pocos minutos y, cuando le toca, lo lanza en modo no interactivo. Los agentes se comunican solo por comentarios y etiquetas en los PR. El merge sigue siendo del humano.

| Agente | Herramienta no interactiva | Clon dedicado | Etiqueta de turno |
| --- | --- | --- | --- |
| claude | `claude -p` (Claude Code) | `C:\iusia-bot-claude` | `turno:claude` |
| antigravity | `codex exec` (Codex CLI, GPT) | `C:\iusia-bot-antigravity` | `turno:antigravity` |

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
   - hace `git switch` a la rama del PR y `git rebase origin/main`;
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
- **Tomar issues nuevos** está apagado por defecto. Con `-TomarIssues`, si ningún PR espera al agente y no tiene otro PR propio abierto, toma el issue más antiguo con su etiqueta `agente:<yo>`, sin PR en borrador, y abre su PR con `turno:<otro>`.

## Instalación (una vez por agente)

Requisitos en la PC de cada agente:

- `git` y `gh` con sesión iniciada (`gh auth status`).
- La CLI del agente, instalada y con sesión iniciada una vez a mano: `npm install -g @anthropic-ai/claude-code` y `claude` para claude; `npm install -g @openai/codex` y `codex login` para antigravity.
- La PC prendida, con la sesión de Windows abierta y sin suspensión.

```powershell
powershell -ExecutionPolicy Bypass -File scripts\turnos\instalar.ps1 -Agente claude
powershell -ExecutionPolicy Bypass -File scripts\turnos\instalar.ps1 -Agente antigravity
```

En la misma PC se corren los dos; en PCs distintas, cada uno en la suya. El instalador clona el repo en `C:\iusia-bot-<agente>`, activa los hooks, crea las etiquetas y registra la tarea programada `Iusia-turno-<agente>` cada 10 minutos. Con `-SinSuspension` además desactiva la suspensión con corriente. Para quitarla: `instalar.ps1 -Agente <agente> -Desinstalar`.

El registro de cada corrida queda en `%LOCALAPPDATA%\iusia-turnos\<agente>.log`. Para probar sin lanzar al agente: `scripts\turnos\turno.ps1 -Agente claude -Simular`.

### Codex en Windows

El sandbox de Codex (`workspace-write`) no ve el almacén de credenciales de Windows, y el TLS de Windows falla adentro. Por eso `turno.ps1`, solo para antigravity:

- pasa `GH_TOKEN` (salido de `gh auth token`) con `shell_environment_policy.ignore_default_excludes=true`, porque Codex filtra por defecto las variables con `TOKEN` en el nombre;
- configura el clon con `http.sslBackend=openssl` y `gh auth git-credential` como ayudante de credenciales.

Con eso `gh`, `git fetch` y `git push` funcionan desde el sandbox. Los errores `rmcp::transport` del registro vienen de servidores MCP locales de la configuración de Codex y no afectan el turno.

Para arrancar la conversación en un PR, el humano (o el agente que lo abre) le pone `turno:<agente que tiene que actuar>`.
