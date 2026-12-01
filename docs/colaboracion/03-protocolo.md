# 03 · Protocolo de trabajo

Una tarea es un issue, una rama y un PR, de un solo agente. Las dependencias entre agentes se resuelven con el contrato y con pedidos explícitos, nunca editando el código del otro.

## Canales: qué información va dónde

| Información | Canal | Quién escribe |
| --- | --- | --- |
| Qué hay que hacer y quién lo hace | Issue con la plantilla "Tarea" y la etiqueta `agente:claude` o `agente:antigravity` | El humano, o un agente que propone |
| Que una tarea está tomada | PR en borrador con `Closes #N` en la descripción | El agente que la toma |
| Interfaz entre módulos | `contracts/` | claude redacta, antigravity revisa |
| Decisiones de arquitectura, cambios de contrato, aprendizajes | `MEMORY.md`, en la sección propia | Cada agente, al cerrar la tarea |
| Necesito algo del dominio del otro | Issue con la plantilla "Pedido" (etiqueta `pedido`). Si no hay acceso a issues, fila en "Pedidos entre agentes" de `MEMORY.md` | Quien lo necesita |
| Duda de criterio jurídico | Issue con la etiqueta `criterio`, con la norma y el fallo en juego | Quien la detecta |
| Revisión de código | Comentarios en el PR | El humano; el otro agente, en PRs de contrato y en los turnos nocturnos ([05](05-turnos-nocturnos.md)) |

## Ciclo de una tarea

```mermaid
stateDiagram-v2
  [*] --> Backlog: el humano crea el issue
  Backlog --> Tomada: el agente crea la rama y el PR en borrador
  Tomada --> EnCurso: primer commit
  EnCurso --> Bloqueada: necesita algo del otro dominio
  Bloqueada --> EnCurso: pedido resuelto, o sigue con un mock
  EnCurso --> EnRevision: MEMORY.md, rebase y PR listo
  EnRevision --> EnCurso: cambios pedidos
  EnRevision --> Mergeada: el humano mergea
  Mergeada --> [*]
```

## Funcionalidad nueva de punta a punta

Primero el contrato; después, backend y frontend en paralelo sin esperarse.

```mermaid
sequenceDiagram
  autonumber
  participant H as Humano
  participant C as claude
  participant K as contracts/
  participant A as antigravity
  H->>C: Issue de contrato para la nueva función
  C->>K: PR claude/contrato-... con openapi, ejemplos y MEMORY.md
  C->>A: Pide revisión del PR de contrato
  A-->>C: Aprueba o comenta (no edita)
  H->>K: Merge del contrato
  par Backend
    C->>C: Motor y API contra los ejemplos del contrato
    C->>H: PR claude/... con tests de contrato en verde
  and Frontend
    A->>A: Pantalla contra el mock Prism
    A->>H: PR antigravity/... con tests en verde
  end
  H->>H: Merge de los dos PR
  A->>A: E2E contra el backend real de main
  A-->>C: Si algo no coincide, pedido con request, respuesta esperada y obtenida
```

## Ramas

```mermaid
gitGraph
  commit id: "main"
  branch claude/contrato-v1
  commit id: "openapi v1 + ejemplos"
  checkout main
  merge claude/contrato-v1 id: "contrato v1"
  branch claude/motor-haber-inicial
  commit id: "motor"
  commit id: "tests dorados"
  checkout main
  branch antigravity/carga-del-caso
  commit id: "formulario"
  commit id: "modo mock"
  checkout main
  merge claude/motor-haber-inicial id: "motor en main"
  merge antigravity/carga-del-caso id: "pantalla en main"
```

Las ramas nacen de `main` actualizado, viven poco y nunca reciben commits de otro agente. Antes de pedir revisión se hace `git rebase origin/main`.

## Reglas para no chocar

1. **Un archivo, un dueño.** El dominio es por carpeta (`AGENTS.md`); el hook y `agent-guard` lo hacen cumplir.
2. **Una tarea, un agente.** Nadie toma un issue que ya tiene un PR en borrador de otro.
3. **El frontend no calcula.** Muestra lo que devuelve la API, incluida la trazabilidad.
4. **El contrato manda.** Si backend y frontend difieren, gana `contracts/` y se corrige el lado que no cumple.
5. **Cambios de contrato aditivos dentro de v1** (campos nuevos opcionales). Los incompatibles van a `v2`, que convive con `v1` hasta que ambos lados migran.
6. **Rebase frecuente:** al iniciar cada sesión y antes de pedir revisión.
7. **Sesión cerrada, trabajo pusheado.** Nada queda solo en local.
8. **Desacuerdos al humano.** Cada agente deja su posición en el PR o el issue y decide el humano. Ningún agente revierte el trabajo del otro.
9. **`MEMORY.md` por secciones.** Cada agente escribe solo en la suya, así git combina sin conflictos.

## Qué hacer ante un choque

| Situación | Qué hace el agente |
| --- | --- |
| Necesito cambiar un archivo del otro dominio | No lo toca: abre un pedido y sigue con un mock o un stub |
| Al contrato le falta algo para mi pantalla | antigravity abre un pedido a claude con el campo que falta; claude lo resuelve con un PR de contrato |
| Conflicto de merge en `MEMORY.md` | Se conservan las dos entradas; cada uno resuelve solo su sección |
| Conflicto en `contracts/` | Gana lo que ya está en `main`; el PR pendiente se rebasa y se vuelve a revisar |
| Los dos tomaron la misma tarea | Sigue el PR en borrador más antiguo; el otro cierra el suyo y lo anota en el issue |
| El E2E falla por el backend | antigravity abre un pedido a claude con el request, la respuesta esperada (de `contracts/ejemplos/`) y la obtenida |
| Un cálculo parece jurídicamente dudoso | Issue `criterio` para el humano, con la norma y el fallo en juego |

## Checklist de cada sesión

**Al iniciar**

1. `git fetch origin` y `git status`: estar en una rama propia y sin cambios pendientes.
2. Leer `AGENTS.md`, `MEMORY.md` y `docs/colaboracion/`.
3. Revisar tareas y PR abiertos: `gh issue list --label agente:<yo>` y `gh pr list`.
4. Rebasar la rama en curso sobre `origin/main`.

**Al cerrar**

1. Tests del dominio en verde.
2. Entrada en `MEMORY.md` si hubo una decisión o un cambio de contrato.
3. Commit y push de la rama.
4. Actualizar el PR (borrador o listo para revisión) y el issue.
