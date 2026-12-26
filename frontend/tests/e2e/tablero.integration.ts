import { test } from './fixtures'
import { conTablero, recorrerElTablero, resultadoDeEjemplo } from './tablero'

test.use({ todoJunto: false, contextOptions: { reducedMotion: 'reduce' } })

for (const ruta of conTablero) {
  test(`el resultado de ${ruta} se recorre ficha por ficha con el motor`, async ({ page }) => {
    test.slow()
    await resultadoDeEjemplo(page, ruta)
    await recorrerElTablero(page)
  })
}
