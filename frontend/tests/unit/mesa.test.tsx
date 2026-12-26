import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Mesa } from '../../src/components/ui/Mesa'
import { useMesa } from '../../src/lib/useMesa'

/** Una cuenta de mentira: el resultado es el dato con un signo de pesos. La respuesta llega cuando la prueba la suelta. */
function Cuenta({ sola = true, inicial = '100', previo }: { sola?: boolean; inicial?: string; previo?: string }) {
  const [dato, setDato] = useState(inicial)
  const [resultado, setResultado] = useState(previo)
  const [pendiente, setPendiente] = useState<string>()
  const [error, setError] = useState(false)
  const calcular = () => { pedidos.push(dato); setPendiente(dato) }
  const mesa = useMesa({
    resultado, claves: [dato], calculando: pendiente !== undefined, conErrores: error,
    recalcular: sola ? () => { if (dato) calcular(); return Boolean(dato) } : undefined,
  })
  responder = () => act(() => { setResultado(`$ ${pendiente}`); setPendiente(undefined) })
  return (
    <Mesa mesa={mesa} id="cuenta" datos={[{ rotulo: 'Dato', valor: dato }]} lectura={resultado ? { rotulo: 'Total', valor: resultado } : undefined}
      formulario={(
        <form onSubmit={(event) => { event.preventDefault(); setError(!dato); if (dato) calcular() }}>
          <input aria-label="Dato" value={dato} onChange={({ target }) => setDato(target.value)} />
          <button type="submit">Calcular</button>
        </form>
      )}>
      {resultado && <section aria-label="Resultado"><h2 tabIndex={-1}>{resultado}</h2></section>}
    </Mesa>
  )
}
let pedidos: string[] = []
let responder = () => {}

describe('El ida y vuelta entre los datos y el resultado', () => {
  beforeEach(() => { pedidos = []; vi.useFakeTimers({ shouldAdvanceTime: true }) })
  afterEach(() => vi.useRealTimers())
  const persona = () => userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  const pasa = (ms: number) => act(() => { vi.advanceTimersByTime(ms) })
  const datos = () => document.querySelector('#cuenta-datos')!

  it('al calcular pliega los datos y lleva el foco al resultado', async () => {
    const user = persona()
    render(<Cuenta />)
    expect(screen.queryByRole('button', { name: 'Cambiar datos' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Calcular' }))
    responder()
    expect(screen.getByRole('button', { name: 'Cambiar datos' })).toBeVisible()
    expect(datos()).toHaveAttribute('inert')
    expect(screen.getByRole('heading', { name: '$ 100' })).toHaveFocus()
  })

  it('cambiar un dato atenúa el resultado y la cuenta se rehace sola, sin mover el foco', async () => {
    const user = persona()
    render(<Cuenta previo="$ 100" />)
    await user.click(screen.getByRole('button', { name: 'Cambiar datos' }))
    const campo = screen.getByLabelText('Dato')
    await user.type(campo, '5')
    expect(screen.getByRole('status')).toHaveTextContent('Cambiaste un dato')
    expect(screen.getByRole('region', { name: 'Resultado', hidden: true }).closest('[inert]')).not.toBeNull()
    expect(screen.getByRole('button', { name: 'Ver el resultado' })).toBeDisabled()
    expect(pedidos).toEqual([])
    pasa(900)
    expect(pedidos).toEqual(['1005'])
    responder()
    expect(screen.getByRole('status')).toHaveTextContent('Total$ 1005')
    expect(campo).toHaveFocus()
    // Los datos siguen abiertos hasta que se pide ver el resultado.
    expect(datos()).not.toHaveAttribute('inert')
    await user.click(screen.getByRole('button', { name: 'Ver el resultado' }))
    expect(datos()).toHaveAttribute('inert')
  })

  it('si falta un dato lo dice en el pie, sin marcar errores ni pedir la cuenta', async () => {
    const user = persona()
    render(<Cuenta previo="$ 100" />)
    await user.click(screen.getByRole('button', { name: 'Cambiar datos' }))
    await user.clear(screen.getByLabelText('Dato'))
    pasa(900)
    expect(screen.getByRole('status')).toHaveTextContent('Falta un dato para rehacerla')
    pasa(3000)
    expect(pedidos).toEqual([])
  })

  it('si al calcular a mano hay un error, el pie lo dice y lo de antes sigue atenuado', async () => {
    const user = persona()
    render(<Cuenta previo="$ 100" />)
    await user.click(screen.getByRole('button', { name: 'Cambiar datos' }))
    await user.clear(screen.getByLabelText('Dato'))
    await user.click(screen.getByRole('button', { name: 'Calcular' }))
    expect(screen.getByRole('status')).toHaveTextContent('Hay un dato para corregir')
    expect(screen.getByRole('button', { name: 'Ver el resultado' })).toBeDisabled()
  })

  it('un cambio mientras se calcula no da por buena la respuesta anterior', async () => {
    const user = persona()
    render(<Cuenta previo="$ 100" />)
    await user.click(screen.getByRole('button', { name: 'Cambiar datos' }))
    await user.type(screen.getByLabelText('Dato'), '5')
    pasa(900)
    await user.type(screen.getByLabelText('Dato'), '6')
    responder()
    expect(screen.getByRole('status')).toHaveTextContent('Cambiaste un dato')
    pasa(900)
    expect(pedidos).toEqual(['1005', '10056'])
  })

  it('donde no se rehace sola, el pie ofrece volver a calcular', async () => {
    const user = persona()
    render(<Cuenta sola={false} previo="$ 100" />)
    await user.click(screen.getByRole('button', { name: 'Cambiar datos' }))
    await user.type(screen.getByLabelText('Dato'), '7')
    pasa(3000)
    expect(pedidos).toEqual([])
    expect(screen.getByRole('status')).toHaveTextContent('Es de antes del cambio')
    // Lo de antes se puede seguir leyendo: el aviso lo da la pantalla.
    expect(screen.getByRole('region', { name: 'Resultado' }).closest('[inert]')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Volver a calcular' }))
    expect(pedidos).toEqual(['1007'])
  })

  it('volver al dato de antes no deja el resultado como viejo para siempre', async () => {
    const user = persona()
    render(<Cuenta previo="$ 100" />)
    await user.click(screen.getByRole('button', { name: 'Cambiar datos' }))
    await user.type(screen.getByLabelText('Dato'), '5')
    await user.type(screen.getByLabelText('Dato'), '{Backspace}')
    expect(screen.getByRole('status')).toHaveTextContent('Total$ 100')
    pasa(3000)
    expect(pedidos).toEqual([])
  })
})
