# Colaboración entre agentes

Cómo trabajan juntos **claude** (Claude Code) y **antigravity** (Google Antigravity) en Iusia sin entorpecerse. Es lectura obligatoria al iniciar cada sesión, después de [`AGENTS.md`](../../AGENTS.md).

**Principio:** cada agente es dueño de un dominio y se comunica con el otro solo por tres canales: el contrato (`contracts/`), los issues y PR de GitHub, y `MEMORY.md`. Ninguno espera al otro: el frontend trabaja contra un mock del contrato y el backend contra los ejemplos del contrato.

```mermaid
flowchart LR
  H["Humano<br/>prioriza, decide y mergea"]
  G{{"GitHub<br/>issues y pull requests"}}
  C["claude<br/>backend/: motor, API y datos"]
  A["antigravity<br/>frontend/: interfaz y E2E"]
  K[("contracts/<br/>OpenAPI + ejemplos")]
  M[["MEMORY.md<br/>decisiones"]]
  H -- "crea y prioriza issues" --> G
  G -- "toma tareas de backend" --> C
  G -- "toma tareas de frontend" --> A
  C -- "redacta" --> K
  A -- "revisa y consume" --> K
  C -- "anota al cerrar" --> M
  A -- "anota al cerrar" --> M
  C -- "abre PR" --> G
  A -- "abre PR" --> G
  G -- "revisión y merge" --> H
```

| Documento | Qué responde |
| --- | --- |
| [01 · Roles y funciones](01-roles-y-funciones.md) | Qué crea cada agente, qué no toca y quién decide cada cosa |
| [02 · Arquitectura e infraestructura](02-arquitectura.md) | Cómo encajan los módulos, el repositorio, los entornos y la CI |
| [03 · Protocolo de trabajo](03-protocolo.md) | Cómo se toma, se ejecuta y se cierra una tarea, y cómo se resuelven los choques |
| [04 · Plan de arranque](04-plan-de-arranque.md) | Primeras tareas de cada agente y sus dependencias |
| [05 · Turnos nocturnos](05-turnos-nocturnos.md) | Cómo se revisan y responden los PR entre agentes sin el humano, con etiquetas de turno |

Estos documentos son reglas: se cambian solo con aprobación del humano, igual que `AGENTS.md`.
