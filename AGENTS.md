# AGENTS.md: reglas de trabajo para agentes

Este repositorio lo trabajan dos agentes en PCs distintas: **claude** (Claude Code) y **antigravity** (Google Antigravity). Este archivo es la fuente de verdad. Ambos lo leen al iniciar cada sesión, junto con [`MEMORY.md`](MEMORY.md).

## Proyecto

Iusia es una herramienta de cálculo previsional argentino: haber inicial, actualización de remuneraciones, movilidad, casos especiales y liquidación de sentencias. La especificación funcional está en [`docs/informe-tecnico-haber-jubilatorio.md`](docs/informe-tecnico-haber-jubilatorio.md).

## Roles y dominios

Cada agente escribe solo en su dominio. La única dependencia entre dominios es `contracts/`.

| Agente | Rama | Dominio propio (puede escribir) | No toca |
| --- | --- | --- | --- |
| claude | `claude/<tema>` | `backend/` (motor de cálculo, API y sus tests en `backend/tests/`), `CLAUDE.md`, `.claude/` | `frontend/`, `.agent/` |
| antigravity | `antigravity/<tema>` | `frontend/` (interfaz, componentes y sus tests), `.agent/` | `backend/`, `CLAUDE.md`, `.claude/` |
| humano | `humano/<tema>` | Todo el repositorio | Nada |

### Zona compartida

| Ruta | Regla |
| --- | --- |
| `contracts/` | Esquemas entre frontend y backend. Se cambian solo en un PR propio, con entrada en `MEMORY.md`; la otra parte revisa antes del merge. |
| `docs/` | Cada agente crea archivos nuevos; no edita los del otro sin pedirlo. |
| `MEMORY.md` | Cada agente escribe solo en su sección. |
| `AGENTS.md`, `.github/`, `.githooks/`, `scripts/`, `.gitattributes` | Reglas y guardas: solo con aprobación explícita del humano. |
| `README.md`, `.gitignore` | Cambios mínimos y avisados en la descripción del PR. |

## Ramas, commits y pull requests

- **Nadie commitea ni pushea a `main`.** Todo entra por pull request y el merge lo hace un humano.
- Una rama por tarea, creada desde `origin/main` actualizado: `claude/<tema>` o `antigravity/<tema>`, en minúsculas y con guiones.
- Antes de abrir o actualizar un PR: `git fetch origin` y `git rebase origin/main`.
- Commits pequeños, en español, con formato `tipo(ámbito): descripción`. Tipos: `feat`, `fix`, `test`, `docs`, `refactor`, `chore`. Ejemplo: `feat(backend): cálculo de PBU y PC`.
- No pushear a ramas del otro agente ni reescribir su historia.

## Ciclo de cada tarea

1. **Inicio:** `git fetch origin`; leer `AGENTS.md` y `MEMORY.md` (contratos vigentes, pedidos abiertos, últimas entradas); revisar los PR abiertos (`gh pr list`) para no duplicar trabajo.
2. **Reserva:** crear la rama y abrir enseguida un PR en borrador cuyo título diga módulo y tarea. Así la otra PC ve qué está en curso.
3. **Trabajo:** solo dentro del dominio propio. Si hace falta un cambio en el dominio ajeno, anotarlo en "Pedidos entre agentes" de `MEMORY.md` y seguir con un mock del contrato.
4. **Cierre:** agregar una entrada en tu sección de `MEMORY.md` (decisiones de arquitectura, cambios de contratos o APIs, lo que la otra parte debe saber); actualizar `contracts/` si cambió la interfaz; rebase; marcar el PR como listo para revisión.

## Contratos entre frontend y backend

- La interfaz vive en `contracts/` (JSON Schema u OpenAPI). El frontend no importa código de `backend/` ni al revés.
- Un cambio incompatible crea una versión nueva (por ejemplo `contracts/v2/`) y la anterior convive hasta que ambos lados migren. Se anota en `MEMORY.md`.

## Convenciones del proyecto

- Idioma: español en documentación, commits y términos del dominio (haber, movilidad, PBU). El código puede estar en inglés, pero de forma consistente dentro de cada módulo.
- Montos en pesos con dos decimales; fechas en ISO (`AAAA-MM-DD`); períodos mensuales como `AAAA-MM`.
- Toda fórmula o índice cita su norma y su fuente oficial, como en el informe técnico.
- Stack técnico: a definir. Quien lo decida lo anota en `MEMORY.md`.

## Configuración inicial (una vez por PC)

```bash
git config core.hooksPath .githooks
```

Activa el hook `pre-commit`, que bloquea commits en `main` y archivos fuera del dominio de la rama. El mismo control corre en GitHub Actions en cada PR hacia `main` (workflow `agent-guard`), con la lógica de `scripts/check-agent-scope.sh`.

Recomendación para el dueño del repositorio: proteger `main` en GitHub (requerir PR y el check `agent-guard`). Requiere permisos de administrador.
