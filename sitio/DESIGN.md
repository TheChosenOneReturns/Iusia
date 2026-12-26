# El diseño del sitio: «De un solo trazo»

La pluma que guía dentro de Iusia recorre también el sitio, de punta a punta: subraya el titular, carga un caso, deja un hilo de tinta que une las secciones y firma al final. Es el único personaje. Lo demás acompaña.

## Principios

1. **Mostrar, no contar.** Cada herramienta aparece con un resultado de verdad, y casi todo se puede tocar.
2. **Un tema por sección, dicho con seriedad.** Le habla a quien ejerce: títulos que nombran la cosa («Control del haber otorgado por ANSES»), frases completas, sin tuteo, sin bromas y sin promesas. El texto es impersonal: «se informa el importe», no «te decimos cuánto».
3. **Los importes no se animan.** Aparecen enteros. Nunca se ve una cifra intermedia, porque no existe.
4. **Una sección, una pantalla.** Cada una entra justa, sin nada cortado y sin que asome la que sigue.
5. **Todo se lee sin moverse.** Sin JavaScript o con movimiento reducido, la página se ve terminada.

## Color y letra

- Noche violeta (`--noche`) y papeles claros, alternados. Cada papel toma el tono de la herramienta que muestra (`data-tono`), el mismo que tiene su pantalla en la aplicación.
- `--tono` va sobre claro y `--tono-luz`, sobre la noche. Todos los textos pasan 4,5:1.
- Newsreader para títulos e importes grandes, IBM Plex Sans para el resto. La letra base es 106,25 % de la del navegador (17 px). Nada por debajo de 16 px, salvo las iniciales de los avatares de ejemplo.
- Un solo aspecto: no hay modo oscuro. La alternancia ya es parte del diseño.

## La portada

| Sección | Qué se puede hacer |
| --- | --- |
| Comienzo (`Heroe`) | Al bajar, la ventana pasa por cargar, calcular, controlar y entregar |
| Las doce herramientas (`Herramientas`) | Elegir una y ver su resultado. En el celular se abre debajo |
| El fundamento (`Respaldo`) | Tocar un importe y ver su fórmula, su norma y su fuente |
| La fecha de cese (`Cese`) | Mover la fecha: los doce resultados son reales |
| El control del haber otorgado (`Anses`) | La escalera de causas, del haber otorgado al calculado |
| La pensión (`Familia`) | Sumar o sacar personas: están las dieciséis combinaciones |
| Los criterios (`Reclamo`) | Abrir cada criterio |
| La guía (`Guia`) | Elegir una pantalla y que la pluma la explique |
| El estudio (`Estudio`) | Una jornada, de la mañana a la noche. En la computadora, un reloj se pone en hora con cada tarjeta |
| Los documentos (`Entrega`) | Cambiar un carácter de la constancia y comprobar la firma |
| Los datos (`Privacidad`) | Qué cruza y qué no |
| Preguntas y final (`Cierre`) | La pluma firma «Ariel Balmaceda», con su aclaración debajo como en un escrito. El trazo sale de `scripts/firma.mjs`, que dibuja cada letra; otra firma es `node scripts/firma.mjs "Iusia" > src/datos/firma.json` |

## El encuadre

- `.es-pantalla` (base.css) hace que una sección mida lo que se ve (`100svh`). Desde 62rem de ancho y 35rem de alto es exacto; en el resto es el mínimo, y crece si el contenido lo pide.
- **Al soltar la rueda o el teclado, la página se acomoda** en la sección más cercana, hacia donde se iba (`guiones/acomodar.ts`). Solo en una computadora con puntero, y con movimiento permitido. No frena ni secuestra el desplazamiento: espera a que termine. El `scroll-snap` del navegador se probó y no sirve: con la rueda, volvía atrás.
- Al pasar de una sección a otra, la que se va se apaga y la que llega aparece: nunca se leen dos a la vez.
- Adentro, los tamaños salen de `--u`, que sigue al lado que aprieta: `calc(var(--u) * 4.3)` para un título. Los textos llevan un piso, `max(1.05rem, …)`, para no bajar de 16 px.
- Título y texto van a un lado y la pieza al otro, o el título en una línea y la pieza abajo. El margen de los costados queda libre: es del hilo.
- El comienzo y el estudio son más largos: algo queda quieto (la ventana, el reloj) y lo demás pasa, de a una pantalla.
- En el teléfono, lo que son varias láminas va en fila y se pasa con el dedo (`data-de-lado`).

## La pluma y el hilo

- Hay una sola pluma por página, puesta por el marco. `guiones/pluma.ts` la mueve y `guiones/hilo.ts` la lleva por la portada.
- **El hilo** tiene un tramo por sección, detrás de lo que se lee y con el color de su tono. Cruza por la franja libre de arriba y baja por el margen, un lado cada vez. Se dibuja al bajar; al subir, lo escrito queda.
- **Un gesto** es lo que la pluma hace una vez en una pieza: `pluma?.gesto(pieza, async (sigue) => …, { alFinal })`. Deja el hilo, lo hace y vuelve. Se corta si alguien toca la pieza o la pasa de largo, y `alFinal` deja todo terminado.
- Una sección cambia de alto sin correr a las de abajo: si un texto varía, su lugar va reservado.

| Sección | El gesto |
| --- | --- |
| Comienzo | Subraya el titular, completa los datos, aprieta «Calcular», marca la diferencia y firma la hoja |
| Las doce herramientas | Subraya la pregunta y su respuesta |
| El fundamento | Toca un importe y subraya la norma |
| La fecha de cese | Corre la fecha hasta el mes que conviene |
| ANSES | Rodea lo que falta por mes |
| La pensión | Suma a una persona y la vuelve a sacar |
| Los criterios | Rodea la mayor diferencia |
| La guía | Señala, como en la aplicación |
| El estudio | Escribe un nombre, tilda una tarea y deja la respuesta |
| Los documentos | Subraya el título y comprueba la firma de verdad |
| Los datos | Marca el límite que el archivo no cruza y cierra el candado |
| El final | Firma |

## Movimiento

- **Al bajar:** CSS (`animation-timeline`), dentro de `@supports`. Nada frena el desplazamiento. `cssTarget` en `astro.config.mjs` es necesario: sin él, el compresor de estilos rompe estas animaciones.
- **La pluma:** con la animación del navegador (WAAPI). El hilo usa un cuadro por vez solo mientras se baja.
- **Entre páginas:** View Transitions. El grabado que se toca viaja a la página que abre.
- **Nada en bucle.** Lo que termina, queda quieto.
- El `<html>` lleva `data-js` y `data-mueve` solo si corresponde. Lo que espera su entrada se esconde únicamente con `data-mueve`.

## Al agregar algo

- Una sección nueva va en `src/secciones/`, con sus estilos adentro. Los colores salen de `src/estilos/base.css`.
- Los enlaces a la aplicación usan `urlApp()`.
- Antes de darla por terminada: `npm run build && npm run revisar && npm test`, y mirarla a 360, 820, 1366×633, 1440 y 1920 px.
