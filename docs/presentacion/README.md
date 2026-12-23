# Presentación comercial

Un PDF de diez páginas para mostrar Iusia a quien todavía no la usa: cada herramienta con la pregunta que resuelve y su pantalla real. Se arma con estos programas. El PDF no se guarda en el repositorio.

Con la API en el puerto 8000 y la aplicación en el 5173, desde la raíz:

```bash
node docs/presentacion/capturar.mjs docs/presentacion/capturas
backend/.venv/Scripts/python.exe docs/presentacion/papeles.py docs/presentacion/capturas
CONTACTO="…" node docs/presentacion/armar.mjs docs/presentacion/capturas docs/presentacion/Iusia.pdf
```

- `capturar.mjs` corre los ejemplos ficticios de la guía y fotografía cada resultado. Con nombres de herramienta al final repite solo esas.
- `papeles.py` pasa a imagen el resumen, el informe y la constancia.
- `armar.mjs` hace el PDF. Avisa si algo se sale de su hoja, si falta una imagen o si el trazo cruza un texto. Sin `CONTACTO`, el cierre va sin él.
- Los textos están en `paginas.mjs` y el diseño, en `presentacion.css`.

## Qué se puede decir

- Los importes escritos en `paginas.mjs` salen de las capturas. Si cambian los datos oficiales, hay que revisarlos.
- La lectura automática se menciona solo para la Historia Laboral: los demás documentos de ANSES no se probaron con uno real.
- Ningún criterio fue validado por un previsionalista (#15): no decir lo contrario.
- Sin testimonios, cantidad de clientes, precios ni días de prueba.
