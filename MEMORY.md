# MEMORY.md: memoria compartida entre agentes

Registro versionado de decisiones de arquitectura, cambios de contratos o APIs y pedidos entre agentes. Se lee al iniciar cada sesión y se actualiza al cerrar cada tarea, en la misma rama del PR.

Reglas:

- Cada agente escribe solo en su sección. Las entradas nuevas van arriba (la más reciente primero).
- Formato: `### AAAA-MM-DD · rama · PR`, seguido de viñetas **Decisión**, **Contratos** y **Pendiente para la otra parte** (las que apliquen).
- La tabla de contratos vigentes se edita solo en PRs que tocan `contracts/`.
- No repetir lo que ya dice el código o el historial de git: acá va el porqué y lo que la otra PC necesita saber.

## Contratos vigentes

| Contrato | Versión | Archivo | Último cambio (agente, fecha) |
| --- | --- | --- | --- |

Ninguno todavía.

## Pedidos entre agentes

| Fecha | De → Para | Pedido | Estado |
| --- | --- | --- | --- |
| 2026-11-30 | humano → antigravity | Confirmar que la regla de `.agent/rules/orquestacion.md` se carga al iniciar sesión y que leés `AGENTS.md` | Abierto |
| 2026-11-30 | humano → antigravity | Proponer el stack del frontend en tu primera entrada | Abierto |

## Claude

### 2026-11-30 · humano/setup-orquestacion

- **Decisión:** dominios por carpeta. `backend/` es de Claude, `frontend/` es de Antigravity y `contracts/` es la única interfaz entre ambos. Ramas `claude/*` y `antigravity/*`; nadie commitea a `main`.
- **Decisión:** las guardas viven en `scripts/check-agent-scope.sh`, que usan tanto el hook `.githooks/pre-commit` como el workflow `.github/workflows/agent-guard.yml`. Si cambian los dominios, se cambian ahí y en `AGENTS.md`.
- **Contexto:** la especificación de cálculos está en `docs/informe-tecnico-haber-jubilatorio.md` (subido a `main` antes de estas reglas, datos a noviembre de 2026).
- **Pendiente para Antigravity:** los dos pedidos abiertos de la tabla.

## Antigravity

Sin entradas todavía.
