# El diseño del sitio: «De un solo trazo»

La pluma que guía dentro de Iusia recorre también el sitio: subraya el titular, carga un caso, marca la diferencia con ANSES, señala las pantallas y firma al final. Es el único personaje. Lo demás acompaña.

## Principios

1. **Mostrar, no contar.** Cada herramienta aparece con un resultado de verdad, y casi todo se puede tocar.
2. **Una pregunta por sección.** Los títulos son lo que pregunta un cliente: «¿Cuánto va a cobrar?», «¿ANSES lo calculó bien?».
3. **Los importes no se animan.** Aparecen enteros. Nunca se ve una cifra intermedia, porque no existe.
4. **Todo se lee sin moverse.** Sin JavaScript o con movimiento reducido, la página se ve terminada.

## Color y letra

- Noche violeta (`--noche`) y papeles claros, alternados. Cada papel toma el tono de la herramienta que muestra (`data-tono`), el mismo que tiene su pantalla en la aplicación.
- `--tono` va sobre claro y `--tono-luz`, sobre la noche. Todos los textos pasan 4,5:1.
- Newsreader para títulos e importes grandes, IBM Plex Sans para el resto. Nada por debajo de 16 px, salvo las iniciales de los avatares de ejemplo.
- Un solo aspecto: no hay modo oscuro. La alternancia ya es parte del diseño.

## La portada

| Sección | Qué se puede hacer |
| --- | --- |
| Comienzo (`Heroe`) | Al bajar, la ventana pasa por cargar, calcular, controlar y entregar |
| Las doce preguntas (`Herramientas`) | Elegir una y ver su resultado. En el celular se abre debajo |
| De dónde sale (`Respaldo`) | Tocar un importe y ver su fórmula, su norma y su fuente |
| Otro mes de cese (`Cese`) | Mover la fecha: los doce resultados son reales |
| ANSES (`Anses`) | La escalera de causas, del haber otorgado al calculado |
| La familia (`Familia`) | Sumar o sacar personas: están las dieciséis combinaciones |
| Reclamar (`Reclamo`) | Abrir cada criterio |
| La guía (`Guia`) | Elegir una pantalla y que la pluma la explique |
| El estudio (`Estudio`) | Un martes, del amanecer a la noche |
| Los papeles (`Entrega`) | Cambiar un carácter de la constancia y comprobar la firma |
| Los datos (`Privacidad`) | Qué cruza y qué no |
| Preguntas y final (`Cierre`) | La pluma firma «Ariel Balmaceda», con su aclaración debajo como en un escrito. El trazo sale de `scripts/firma.mjs`, que dibuja cada letra; otra firma es `node scripts/firma.mjs "Iusia" > src/datos/firma.json` |

## Movimiento

- **Al bajar:** CSS (`animation-timeline`), dentro de `@supports`. No hay nada que frene o secuestre el desplazamiento.
- **La pluma:** `guiones/pluma.ts`, con la animación del navegador (WAAPI). Cada guion corre una vez, cuando se ve, y se corta si la persona toca algo.
- **Entre páginas:** View Transitions. El grabado que se toca viaja a la página que abre.
- **Nada en bucle.** Lo que termina, queda quieto.
- El `<html>` lleva `data-js` y `data-mueve` solo si corresponde. Lo que espera su entrada se esconde únicamente con `data-mueve`.

## Al agregar algo

- Una sección nueva va en `src/secciones/`, con sus estilos adentro. Los colores salen de `src/estilos/base.css`.
- Los enlaces a la aplicación usan `urlApp()`.
- Antes de darla por terminada: `npm run build && npm run revisar && npm test`, y mirarla a 360, 820 y 1440 px.
