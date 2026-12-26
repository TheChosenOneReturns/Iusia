import '@testing-library/jest-dom/vitest'
import { beforeEach } from 'vitest'
import { configure } from '@testing-library/react'
import { CLAVE_SESION_DEMO, ID_CUENTA_DEMO } from '../src/lib/casos/mock'

// Los recorridos largos (cargar un chunk diferido, calcular y navegar) pueden pasar de 1 s con la suite en paralelo.
configure({ asyncUtilTimeout: 3000 })

// jsdom no implementa el desplazamiento de la ventana.
window.scrollTo = () => {}

// jsdom no tiene canvas: los gráficos se prueban por su lectura accesible.
HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext

// La plataforma exige cuenta: cada test arranca con la sesión del mock recordada en la pestaña. Los que prueban
// el acceso sin cuenta la borran al empezar.
beforeEach(() => {
  window.sessionStorage.clear()
  window.sessionStorage.setItem(CLAVE_SESION_DEMO, ID_CUENTA_DEMO)
  // Las pruebas miran qué dice cada módulo de un resultado, así que los leen todos juntos. Cómo se eligen está en tablero.test.tsx.
  window.localStorage.setItem('iusia-tablero', 'todo')
})
