# 04 · Plan de arranque

Las primeras tareas están ordenadas para que ningún agente espere al otro: el primer día claude arranca el contrato v1, el esqueleto del backend y las tablas, mientras antigravity elige su stack y arma el esqueleto del frontend. Desde el merge del contrato, ambos avanzan en paralelo.

```mermaid
flowchart LR
  subgraph CL["claude · backend/"]
    T01["T-01<br/>Contrato v1 + ejemplos"]
    T02["T-02<br/>Esqueleto backend + backend-ci"]
    T03["T-03<br/>Tablas de datos"]
    T04["T-04<br/>Motor: haber inicial"]
    T05["T-05<br/>Motor: movilidad"]
    T06["T-06<br/>API v1"]
  end
  subgraph AN["antigravity · frontend/"]
    T10["T-10<br/>Stack + esqueleto + frontend-ci"]
    T11["T-11<br/>Cliente generado + modo mock"]
    T12["T-12<br/>Carga del caso"]
    T13["T-13<br/>Resultado del haber"]
    T14["T-14<br/>E2E contra backend real"]
  end
  T02 --> T04
  T03 --> T04
  T04 --> T05
  T04 --> T06
  T01 --> T06
  T01 --> T11
  T10 --> T11
  T11 --> T12
  T12 --> T13
  T06 --> T14
  T13 --> T14
```

Las únicas flechas que cruzan de un agente al otro salen de T-01 (el contrato) y llegan a T-14 (la integración). Todo lo demás avanza dentro de cada dominio.

| Id | Agente | Tarea | Depende de | Terminado cuando |
| --- | --- | --- | --- | --- |
| T-01 | claude | Contrato v1: `openapi.yaml` con los seis endpoints, ejemplos con el caso numérico de la sección 3 del informe y `contracts-ci.yml` | Nada | Prism levanta el mock y antigravity aprobó el PR |
| T-02 | claude | Esqueleto del backend (FastAPI, pytest, ruff) y `backend-ci.yml` | Nada | CI en verde con un test de salud |
| T-03 | claude | Tablas de datos con los montos de 2026 y las series necesarias, con norma y fuente | Nada | Los valores de noviembre 2026 coinciden con la Res. ANSES 304/2026 |
| T-04 | claude | Motor de haber inicial | T-02, T-03 | El caso dorado del informe da $1.253.182,22 |
| T-05 | claude | Motor de movilidad por tramos | T-04 | Reproduce la movilidad oficial de 2026 mes a mes |
| T-06 | claude | API v1 conforme al contrato | T-01, T-04 | Tests de contrato en verde |
| T-10 | antigravity | Elegir el stack, esqueleto del frontend y `frontend-ci.yml`; anotar la decisión en `MEMORY.md` | Nada | CI en verde y entrada en `MEMORY.md` |
| T-11 | antigravity | Cliente generado desde el contrato y modo mock | T-01, T-10 | La app muestra los montos del mes desde el mock |
| T-12 | antigravity | Carga del caso | T-11 | El formulario valida contra el esquema del contrato |
| T-13 | antigravity | Resultado del haber inicial con su trazabilidad | T-12 | Muestra el ejemplo del contrato sin calcular nada |
| T-14 | antigravity | E2E contra el backend real | T-06, T-13 | El caso dorado muestra el mismo total en pantalla |
| H-01 | humano | Pedir al dueño del repo que proteja `main` con `agent-guard` obligatorio | Nada | Un push directo a `main` es rechazado |
| H-02 | humano | Validar el criterio jurídico de los casos dorados | T-01 | Aprobación en el PR del contrato |

Cuando estas tareas pasen a issues de GitHub, la fuente de verdad del avance son los issues; este archivo queda como plan inicial y no se actualiza con el estado.
