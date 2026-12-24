# El sitio público de Iusia

La presentación de Iusia: la portada, las doce herramientas, el estudio, la trazabilidad, la privacidad y las preguntas. Es un proyecto aparte de la aplicación. No importa nada de afuera de esta carpeta, así que se puede publicar solo, en otro dominio y en cualquier servidor de archivos.

## Usarlo

```bash
npm install
npm run dev        # http://localhost:4321
```

| Comando | Qué hace |
| --- | --- |
| `npm run build` | Construye el sitio en `dist/` (HTML, CSS y unos pocos KB de código) |
| `npm run revisar` | Controla `dist/`: títulos, direcciones, enlaces internos, imágenes y sitemap |
| `npm test` | Prueba el sitio construido en Chrome: celular, computadora, teclado, sin JavaScript y sin movimiento |
| `npm run typecheck` | Revisa los tipos de los `.ts` |
| `npm run datos` | Vuelve a pedirle los ejemplos a Iusia (ver abajo) |

Las pruebas usan el puerto 4321. Si está ocupado: `SITIO_PUERTO=4331 npm test`. Con el Chrome instalado: `PLAYWRIGHT_CHANNEL=chrome`.

## Publicarlo

Con `sh despliegue/publicar.sh` sale junto con la plataforma, en la entrada del mismo dominio ([guía](../docs/guia-despliegue.md)). Para publicarlo aparte, las direcciones se fijan al construir:

```bash
PUBLIC_URL_SITIO=https://el-dominio PUBLIC_URL_APP=https://la-aplicacion npm run build
```

- `PUBLIC_URL_SITIO`: el dominio del sitio. Va en la dirección canónica, el sitemap y la imagen para compartir.
- `PUBLIC_URL_APP`: la aplicación. Ahí llevan «Crear cuenta», «Ingresar» y «Verificar una constancia».

Después se sube `dist/`. El servidor tiene que responder `404.html` cuando una dirección no existe.

## Los importes

Ningún importe está escrito a mano ni se calcula en el sitio. `src/datos/*.json` son respuestas de Iusia a casos ficticios. Las solicitudes están en `scripts/solicitudes.json`. Para renovarlos, con la aplicación andando en la computadora:

```bash
npm run datos                  # los reemplaza
npm run datos -- --comprobar   # solo dice si cambiaron
```

`src/imagenes/` son capturas de la aplicación con casos ficticios. `src/grabados/` son los dibujos de la casa: los originales salen de `frontend/scripts/`.

## Qué se puede decir

- Cada frase describe lo que la aplicación hace hoy. Si algo cambia allá, se cambia acá.
- Sin testimonios, cantidad de clientes ni precios.
- No se dice que un profesional validó los criterios: todavía están pendientes (#15).
- Solo se promete leer documentos sola con la Historia Laboral.

El diseño está en [DESIGN.md](DESIGN.md).
