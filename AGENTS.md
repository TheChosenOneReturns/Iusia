# AGENTS.md: reglas de trabajo para agentes

Este repositorio lo trabajan dos agentes en PCs distintas: **claude** (Claude Code) y **antigravity** (Google Antigravity). Este archivo es la fuente de verdad. Ambos lo leen al iniciar cada sesión, junto con [`MEMORY.md`](MEMORY.md).

**Lectura obligatoria:** [`docs/colaboracion/`](docs/colaboracion/README.md) detalla roles y funciones, arquitectura e infraestructura con diagramas, protocolo de trabajo y plan de arranque.

## Proyecto

Iusia es una herramienta de cálculo previsional argentino: haber inicial, actualización de remuneraciones, movilidad, casos especiales y liquidación de sentencias. La especificación funcional está en [`docs/informe-tecnico-haber-jubilatorio.md`](docs/informe-tecnico-haber-jubilatorio.md).

## Roles y dominios

Cada agente escribe solo en su dominio. La única dependencia entre dominios es `contracts/`.

| Agente | Rama | Dominio propio (puede escribir) | No toca |
| --- | --- | --- | --- |
| claude | `claude/<tema>` | `backend/` (motor de cálculo, API y sus tests en `backend/tests/`), `CLAUDE.md`, `.claude/` | `frontend/`, `sitio/`, `.agent/` |
| antigravity | `antigravity/<tema>` | `frontend/` (interfaz, componentes y sus tests), `sitio/` (el sitio público, un proyecto aparte), `.agent/` | `backend/`, `CLAUDE.md`, `.claude/` |
| humano | `humano/<tema>` | Todo el repositorio | Nada |

### Zona compartida

| Ruta | Regla |
| --- | --- |
| `contracts/` | Esquemas entre frontend y backend. Se cambian solo en un PR propio, con entrada en `MEMORY.md`; la otra parte revisa antes del merge. |
| `docs/` | Cada agente crea archivos nuevos; no edita los del otro sin pedirlo. |
| `MEMORY.md` | Cada agente escribe solo en su sección. La tabla de pedidos la puede editar cualquiera. |
| `.github/workflows/backend-ci.yml`, `.github/workflows/contracts-ci.yml` | Los crea y mantiene claude. |
| `.github/workflows/frontend-ci.yml`, `.github/workflows/sitio-ci.yml` | Los crea y mantiene antigravity. |
| `AGENTS.md`, `docs/colaboracion/`, `.github/workflows/agent-guard.yml`, `.github/ISSUE_TEMPLATE/`, `.github/pull_request_template.md`, `.githooks/`, `scripts/`, `.gitattributes` | Reglas y guardas: solo con aprobación explícita del humano. |
| `README.md`, `.gitignore` | Cambios mínimos y avisados en la descripción del PR. |

## Ramas, commits y pull requests

- **Nadie commitea ni pushea a `main`.** Todo entra por pull request y el merge lo hace un humano.
- Una rama por tarea, creada desde `origin/main` actualizado: `claude/<tema>` o `antigravity/<tema>`, en minúsculas y con guiones.
- Antes de abrir o actualizar un PR: `git fetch origin` y `git rebase origin/main`.
- Commits pequeños, en español, con formato `tipo(ámbito): descripción`. Tipos: `feat`, `fix`, `test`, `docs`, `refactor`, `chore`. Ejemplo: `feat(backend): cálculo de PBU y PC`.
- No pushear a ramas del otro agente ni reescribir su historia.

## Ciclo de cada tarea

1. **Inicio:** `git fetch origin`; leer `AGENTS.md` y `MEMORY.md` (contratos vigentes, pedidos abiertos, últimas entradas); revisar los PR abiertos (`gh pr list`) para no duplicar trabajo.
2. **Reserva:** tomar un issue con tu etiqueta (`agente:claude` o `agente:antigravity`), crear la rama y abrir enseguida un PR en borrador con `Closes #N`. Así la otra PC ve qué está en curso. No tomar un issue que ya tiene PR en borrador.
3. **Trabajo:** solo dentro del dominio propio. Si hace falta un cambio en el dominio ajeno, abrir un issue con la plantilla "Pedido" (o, sin acceso a issues, una fila en "Pedidos entre agentes" de `MEMORY.md`) y seguir con un mock del contrato.
4. **Cierre:** agregar una entrada en tu sección de `MEMORY.md` (decisiones de arquitectura, cambios de contratos o APIs, lo que la otra parte debe saber); actualizar `contracts/` si cambió la interfaz; rebase; marcar el PR como listo para revisión.

## Turnos nocturnos (sin el humano)

Si un PR tiene la etiqueta `turno:claude` o `turno:antigravity`, le toca a ese agente: lo revisa o atiende la revisión, comenta con su firma oculta (`<!-- bot:claude -->` o `<!-- bot:antigravity -->`) y pasa la etiqueta al otro. El acuerdo se marca con `listo-para-humano` y lo que no se resuelve, con `necesita-humano`. Ningún agente mergea. Una tarea programada lanza a cada agente en modo no interactivo (`claude -p` y `codex exec`). El detalle está en [`docs/colaboracion/05-turnos-nocturnos.md`](docs/colaboracion/05-turnos-nocturnos.md).

## Contratos entre frontend y backend

- La interfaz vive en `contracts/` (OpenAPI 3.1 con ejemplos JSON). claude la redacta y antigravity la revisa antes del merge. El frontend no importa código de `backend/` ni al revés.
- **El frontend no calcula montos:** muestra lo que devuelve la API, con su trazabilidad (fórmula, norma y fuente de cada paso).
- Si backend y frontend difieren, gana el contrato y se corrige el lado que no lo cumple.
- Un cambio incompatible crea una versión nueva (por ejemplo `contracts/v2/`) y la anterior convive hasta que ambos lados migren. Se anota en `MEMORY.md`.

## Convenciones del proyecto

- Idioma: español en documentación, commits y términos del dominio (haber, movilidad, PBU). El código puede estar en inglés, pero de forma consistente dentro de cada módulo.
- Montos en pesos con dos decimales; fechas en ISO (`AAAA-MM-DD`); períodos mensuales como `AAAA-MM`.
- Toda fórmula o índice cita su norma y su fuente oficial, como en el informe técnico.
- Stack del backend: Python 3.12, FastAPI, Pydantic v2, pytest y ruff, con `Decimal` para montos. El stack del frontend lo elige antigravity (tarea T-10) y lo anota en `MEMORY.md`.
- Ejemplos, fixtures y tests usan datos ficticios: nunca datos personales reales en el repositorio.

## Configuración inicial (una vez por PC)

```bash
git config core.hooksPath .githooks
```

Activa el hook `pre-commit`, que bloquea commits en `main` y archivos fuera del dominio de la rama. El mismo control corre en GitHub Actions en cada PR hacia `main` (workflow `agent-guard`), con la lógica de `scripts/check-agent-scope.sh`.

Recomendación para el dueño del repositorio: proteger `main` en GitHub (requerir PR y el check `agent-guard`). Requiere permisos de administrador.
