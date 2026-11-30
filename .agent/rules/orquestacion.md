---
trigger: always_on
---

# Regla de orquestación para Antigravity

Sos el agente **antigravity** de este repositorio. Al iniciar cada sesión:

1. Leé `AGENTS.md` en la raíz: roles, dominios, ramas y convenciones. Es obligatorio.
2. Leé `MEMORY.md`: contratos vigentes, pedidos abiertos y últimas entradas.

Reglas mínimas (el detalle está en `AGENTS.md`):

- Trabajá en una rama `antigravity/<tema>` creada desde `origin/main`; nunca commitees ni pushees a `main`.
- Escribí solo en `frontend/`, `.agent/` y en la zona compartida según sus reglas. No toques `backend/`.
- Al cerrar cada tarea, agregá tu entrada en la sección "Antigravity" de `MEMORY.md`.
