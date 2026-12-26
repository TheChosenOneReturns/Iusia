# frontend/: dominio de Antigravity

Interfaz web de **Iusia** para estudios jurídicos y profesionales previsionales: carga guiada del caso e historia laboral (`F2`), desglose trazable del haber inicial (`F3`), simulador comparativo de movilidad (`F4`), liquidación de sentencias (`F5`) y exportación de informes (`F6`).

- **Arquitectura detallada:** [`docs/arquitectura-frontend.md`](../docs/arquitectura-frontend.md).
- **Regla de oro:** el frontend **no calcula montos**; renderiza los importes y pasos normativos devueltos por la API según `contracts/openapi.yaml`.
- **Turnos nocturnos:** ver [`docs/colaboracion/05-turnos-nocturnos.md`](../docs/colaboracion/05-turnos-nocturnos.md).
- **Stack:** TypeScript 5, React 19, Vite 6, Tailwind CSS v4, TanStack Query v5, React Router v7, `openapi-typescript` + `openapi-fetch`, Vitest y Playwright.

## Desarrollo local

```bash
cd frontend
npm install

# Desarrollo en http://localhost:5173 (usa IUSIA_API_URL, por defecto http://localhost:4010)
npm run dev

# En otra terminal: Prism sirve los ejemplos del contrato en http://localhost:4010
npm run mock:api

# Apuntar al backend FastAPI real en puerto 8000, con las cuentas de demostración. El backend tiene que arrancar
# con IUSIA_CALCULOS_SIN_CUENTA=1: esas cuentas no existen ahí, y los cálculos piden la sesión.
# PowerShell: $env:IUSIA_API_URL="http://localhost:8000"; npm run dev

# Cuentas y casos guardados en el backend real (por defecto, un mock en memoria):
# PowerShell: $env:IUSIA_API_URL="http://localhost:8000"; $env:IUSIA_CASOS="api"; npm run dev
```

Con `IUSIA_CASOS=api`, crear la cuenta manda el enlace de verificación por correo; sin SMTP, el backend lo imprime en su consola (`http://localhost:5173/verificar#token=…`). Los enlaces de recuperación e invitación llegan igual. El detalle de cada llamada está en `docs/guia-frontend-casos.md`.

En **Carga del caso**, la interfaz pide el último período disponible a `/v1/salud` y muestra los montos y su fuente desde `/v1/montos/{periodo}`. Con Prism se ve el ejemplo del contrato, correspondiente a noviembre de 2026.

## Cómo se publica

`IUSIA_API_URL=/` e `IUSIA_CASOS=api` arman la versión que va al servidor, en el mismo dominio que la API. La construye y la sirve `despliegue/` ([guía](../docs/guia-despliegue.md)) con una política de seguridad que solo deja usar lo del propio dominio. `npm run test:publicado` la recorre ya publicada.

## Importar una Historia Laboral de ANSES

En **Carga del caso**, arrastrá el PDF de Mi ANSES a la zona «Importar la Historia Laboral» o elegilo; también sirven fotos JPG, PNG o WebP de sus páginas (numeradas, si son varias). Todo se lee en el navegador: el archivo no sale del equipo. Un PDF con texto se lee con PDF.js, respetando las páginas rotadas; una página escaneada, o con una capa de texto ilegible, se lee con OCR en español.

La revisión muestra el documento (emisión, páginas, si hubo OCR), los empleos con sus meses con aportes y cada fila con su estado:

- **Lista**: tiene evidencia de aportes en el documento y entra elegida.
- **Revisar**: no entra sola; la nota dice por qué (aguinaldo sin separar en junio o diciembre, código distinto de «C», servicio del resumen sin aportes detallados, autónomo sin categoría, fila que ya está en el caso).
- **No se incorpora**: renglones informativos o meses sin remuneración imponible, con el motivo.

Los servicios salen de los meses con aportes (detalle desde 07/1994, tabla anterior, pagos de casas particulares y de autónomos), con las fechas exactas de la relación laboral cuando están. Las remuneraciones son REM. IMP. SS tal cual; si el mes trae la columna S.A.C., va aparte y la API la descuenta del promedio (contrato T-37). El sexo del afiliado se sugiere por el prefijo del CUIL. Otros formatos (certificaciones, planillas) se leen como genéricos y todo queda para revisar.

## Preparar un caso

Completá el período de alta, el cese y los datos del afiliado. Cargá los servicios y las remuneraciones a mano o mediante dos CSV en UTF-8. Cada importación agrega filas editables al paso actual. La revisión permite descargar la solicitud JSON del contrato v1.

CSV de servicios con separador de punto y coma.

```csv
desde;hasta;tipo;con_aportes
2001-11-01;2026-10-31;dependencia;sí
```

CSV de remuneraciones con decimales escritos con coma.

```csv
periodo;monto;tipo
2026-10;2000000,25;dependencia
```

Los valores de tipo son `dependencia` y `autonomo`. En remuneraciones, tipo se puede omitir y toma el valor `dependencia`. Escribí los importes sin separadores de miles. Para usar coma como separador de columnas, encerrá los importes con coma decimal entre comillas. También podés elegir la simulación con un promedio ya actualizado.

Con FastAPI y remuneraciones mensuales de dependencia, marcá **Comparar criterio oficial y judicial ISBIC con esta historia laboral** en el paso de revisión. El resultado presenta ambos importes, sus componentes y la trazabilidad de cada cálculo. La tabla también se incluye al exportar el informe.

## Declarar servicios diferenciales

En jubilación ordinaria con régimen general, elegí el régimen de cada período en **Servicios**. El CSV admite la columna opcional `regimen_diferencial` con los valores `rural`, `construccion`, `tareas_penosas`, `discapacidad` y `ceguera`. Una celda vacía identifica un servicio común. Para tareas penosas, discapacidad y ceguera, completá también los requisitos de la actividad. El resultado muestra el método, los meses, la edad exigida y los años equivalentes cuando el motor los informa.

## Calcular un régimen especial

En **Carga del caso**, elegí **Jubilación ordinaria** y el régimen que corresponda. Completá la remuneración del cargo o el promedio de las últimas 120 remuneraciones ya actualizado, según el régimen. La revisión distingue ese importe de la base del haber general. El resultado y la exportación incluyen el suplemento y las advertencias del motor.

## Calcular retiro o pensión

Desde **Carga del caso**, elegí **Retiro por invalidez** o **Pensión por fallecimiento**. Para el retiro y la pensión de un causante en actividad, podés cargar remuneraciones mensuales con el mismo CSV o simular con un ingreso base informado. Para un causante jubilado, cargá el haber al fallecimiento. La pensión permite registrar hasta 20 beneficiarios y muestra el derecho, el fundamento y el importe informado para cada uno.

## Liquidar una sentencia

En **Liquidación de sentencias**, cargá el haber inicial judicial, el alta, las fechas y los haberes percibidos sin bonos. Podés agregar importes manualmente o importar un CSV en UTF-8 con un mes por fila. Si el fallo fija otra fórmula de movilidad, cargá sus tramos en el formulario.

```csv
periodo;monto
2026-09;1000000,00
```

## Exportar un resultado

En los resultados de haber inicial, movilidad y liquidación, **Descargar Excel** genera un archivo `.xlsx` con el resumen, el detalle disponible y sus fuentes. **Imprimir / Guardar PDF** abre el diálogo de impresión del navegador con el informe preparado para papel. En Prism, las exportaciones identifican los cálculos como ejemplos de demostración.

## Verificación

```bash
npm run typecheck
npm run lint
npm test
npm run build

# Playwright inicia la interfaz y Prism
npx playwright install chromium
npm run test:e2e
```

Para probar el haber inicial, la liquidación, el retiro y la pensión contra FastAPI, ejecutá `npm run test:e2e:integration` desde `frontend/`, con el entorno del [backend](../backend/README.md) instalado: la corrida levanta FastAPI en el puerto 8000 con los cálculos abiertos. Si ya hay un backend en ese puerto, lo usa, y tiene que haber arrancado con `IUSIA_CALCULOS_SIN_CUENTA=1`. Si ya hay una instancia de Vite en el puerto 5173, las pruebas la reutilizan y verifican que esté en modo integración.

El piloto del Plan maestro (`npm run test:piloto`) hace 20 recorridos con cuenta, guardado y reapertura contra FastAPI. Levanta sus propios servidores, con una base temporal. Cómo se lee: [informe del piloto](../docs/plan-maestro/piloto-e1-09.md).

`npm run test:visual` compara cada pantalla con su captura anterior, que queda en cada PC. Antes de tocar un estilo: `npm run test:visual -- --update-snapshots`. Todas las piezas comunes se miran en `/dev/piezas` (solo en desarrollo; DESIGN.md §21.1bt).

Podés usar un navegador instalado si la descarga de Chromium no está disponible. En PowerShell, configurá `$env:PLAYWRIGHT_CHANNEL = 'msedge'` antes de ejecutar Playwright.
