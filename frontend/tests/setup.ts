import '@testing-library/jest-dom/vitest'
import { configure } from '@testing-library/react'

// Los recorridos largos (cargar un chunk diferido, calcular y navegar) pueden pasar de 1 s con la suite en paralelo.
configure({ asyncUtilTimeout: 3000 })

// jsdom no implementa el desplazamiento de la ventana.
window.scrollTo = () => {}

// jsdom no tiene canvas: los gráficos se prueban por su lectura accesible.
HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext
