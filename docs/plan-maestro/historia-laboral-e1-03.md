# E1-03 · Historia Laboral, ayuda y privacidad

[Pedido #406](https://github.com/TheChosenOneReturns/Iusia/issues/406) · [Relevo anterior](https://github.com/TheChosenOneReturns/Iusia/blob/07f327072b9e3c5e4db9be9fe42c691fe6b27883/docs/plan-maestro/relevos/2026-12-19-0128-E1-02.md)

## Protocolo de comprobación

Usar únicamente un documento sintético. Identificar por separado el nombre del archivo, el texto que no se selecciona y los campos que se incorporan al caso. Observar las solicitudes del navegador desde antes de elegir el archivo, incluida la carga de recursos del lector. Esperar más que el intervalo de autoguardado en cada pausa.

Distinguir lectura, revisión, cancelación, confirmación y guardado. Revisar el cuerpo de las solicitudes sin publicar capturas de tráfico con cookies, identificadores ni documentos. Distinguir una API de prueba de una cuenta real. Repetir el recorrido al modificar la implementación, el guardado o las dependencias del lector.

## Resultado de la observación

Versión de referencia `b28717d`. En la rama local de desplegables, el selector decía que la lectura ocurría en la nube. En la interfaz publicada, la ayuda omitía el autoguardado y parte de los datos opcionales. En ambas variantes, el lector trabajó en el navegador. Las solicitudes de recursos del lector son descargas, incluidas las del reconocimiento de caracteres (OCR).

Se usaron un PDF de texto y una imagen PNG generados en memoria a partir de `frontend/tests/unit/historiaFicticia.ts`. El navegador tuvo una sesión sintética en la API local con una base SQLite temporal, el correo de prueba del repositorio y el repositorio de casos configurado en `api`. Se observaron las solicitudes del contexto de navegador y el cuerpo de los guardados. El cuadro separa las acciones del importador de las consultas habituales de sesión, salud y montos de la aplicación.

| Acción | Observación | Consecuencia para la interfaz |
| --- | --- | --- |
| Elegir y leer el PDF | Se descargó el lector de PDF. No apareció una subida del original. | Antes de elegir, explicar que el archivo se lee en el navegador. |
| Leer la imagen | Se solicitaron el trabajador de OCR, el motor y el modelo de español al origen local. Sin envío de la imagen ni del texto completo. | Distinguir las herramientas descargadas de los datos que se incorporarán al caso. |
| Cancelar o descartar | Ninguna escritura del caso tras esperar más de 1,5 segundos. Minimizar y reabrir la revisión local tampoco confirmó datos. | Se puede abandonar la lectura sin sumar datos. No se promete deshacer otros cambios del caso. |
| Revisar | Marcar el nombre y descartar esa lectura no habilita su uso en la siguiente. No se incorporan valores mientras se revisa. | El nombre viene desmarcado y requiere una elección explícita en cada lectura. |
| Agregar con una remuneración desmarcada | El autoguardado creó el caso con `POST /v1/casos` y respuesta 201. Cuatro servicios y nueve remuneraciones. La remuneración de junio de 2026 quedó fuera. Se incluyó el cese seleccionado. | Avisar antes de confirmar que el borrador puede enviarse sin pedir un cálculo ni pulsar «Guardar». |
| Cambiar un campo y guardar | La edición actualizó el borrador con `PATCH /v1/casos/{id}`. Se comprobó también la acción manual. | Los cambios posteriores pueden volver a guardar todo el borrador, incluidos datos anteriores. |
| Aceptar el nombre en otra prueba y volver a abrir | El caso guardado se leyó por `GET /v1/casos/{id}` después del guardado manual. Se conservó el título elegido, cuatro servicios y diez remuneraciones. | El título se ve en el estudio. Sugerir una referencia interna. |

En estos ejemplos no se encontraron en los guardados el PDF, el nombre del archivo, el texto íntegro, los identificadores del encabezado ni el empleador ficticio. El alcance es el importador de Historia Laboral. Los campos escritos a mano, los documentos de otras funciones, la infraestructura de producción y los registros del servidor quedan fuera de esta comprobación. La demostración con `IUSIA_CASOS=mock` mantiene casos en memoria. El cálculo puede utilizar una API independientemente de ese modo.

## Cómo repetirlo

Desde `frontend/`, con las dependencias instaladas y Chromium disponible, ejecutar `npx playwright test --config=playwright.historia.config.ts`. En Windows se puede usar Edge con `$env:PLAYWRIGHT_CHANNEL='msedge'`. La prueba inicia Vite en el puerto 5336 y usa el cliente de casos HTTP con respuestas de contrato interceptadas. Genera el PDF y la imagen, usa el lector real y comprueba las solicitudes. No requiere una cuenta externa. Es una prueba aparte de la comprobación hecha contra FastAPI.

Para contrastar con el servidor real de desarrollo, usar una base descartable y una cuenta de prueba como las de `backend/tests/ayudas_sesion.py`. Configurar `IUSIA_CASOS=api` e `IUSIA_API_URL` para ese servicio. En la pestaña de red comprobar el cuadro anterior y volver a abrir el caso. Nunca adjuntar al PR documentos, credenciales ni volcados de tráfico.

## Fuentes y límite de la importación

La [guía oficial de Historia Laboral](https://www.argentina.gob.ar/servicio/consultar-tu-historia-laboral) explica cómo acceder al documento. La [Resolución 286/2021, artículo 1](https://www.argentina.gob.ar/normativa/nacional/resoluci%C3%B3n-286-2021-350568/texto) impide tratar el prefijo de los nuevos CUIL como indicador fiable de sexo. Se eliminó esa deducción para todos los prefijos. Importar conserva el dato cargado y deja el campo vacío si faltaba. No se modificó la forma de calcular los requisitos. El criterio para un DNI con «X» se consultó en [Visor Humano](https://github.com/TheChosenOneReturns/Iusia/issues/15#issuecomment-7861211937).
