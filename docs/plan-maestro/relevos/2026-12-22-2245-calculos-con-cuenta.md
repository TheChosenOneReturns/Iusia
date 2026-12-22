# Relevo · 2026-12-22 22:45 UTC · Los cálculos, solo con cuenta

```text
PM-IUSIA · 2026-12-22 22:45 UTC · T-225 a T-227 (B-04), para el piloto E4-08 · en revisión · claude
Issue y PR · #563 · #564 (lleva #565 y #566)
Objetivo y criterio de aceptación que falta · Que en un servidor publicado nadie calcule sin cuenta y que una sesión vencida no haga perder un cálculo. Cumplido.
Hecho y dónde verlo · backend/api/rutas.py (enrutador calculos), backend/api/sesion.py (exigir_cuenta), frontend/src/api/client.ts (fetchConCuenta).
Decisión y motivo · El titular eligió «solo con cuenta» el 22/12. La verificación de constancias y los datos oficiales siguen abiertos: los usa quien no tiene cuenta.
Pruebas ejecutadas con resultado · En el PR #564.
Bloqueo y quién lo destraba · Ninguno para esta tarea. Para publicar siguen faltando el servidor, el dominio y el correo (titular).
Primera acción exacta del siguiente turno y resultado esperado · Si el uso real lo pide, sumar un límite por cuenta en exigir_cuenta con Limitador. Pasado el límite, 429 con Retry-After.
```
