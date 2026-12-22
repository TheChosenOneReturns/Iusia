import { useEffect, useState } from 'react'
import { useCaseStore } from '../../lib/caso/caseStore'
import { tieneContenido } from '../../lib/casos/autoguardado'
import { useSession } from '../../lib/casos/session'
import type { CasoResumen } from '../../lib/casos/types'
import { showToast } from '../../lib/toast'
import { useOpenCase } from './caseActions'

/** Lo que dura una sesión: más atrás, el caso se busca en «Casos». */
const RECIENTE_MS = 12 * 3600_000

/**
 * Después de recargar o de volver a ingresar, la pantalla arranca vacía: nada del caso queda en el navegador. Ofrece
 * el último caso propio que se guardó en el estudio, sin abrirlo solo (E1-06). No aparece con un caso en pantalla.
 */
export function RetomarCaso({ pathname }: { pathname: string }) {
  const store = useCaseStore()
  const { estado, sesion, casoAbierto, conSesion } = useSession()
  const abrir = useOpenCase()
  const [reciente, setReciente] = useState<CasoResumen>()
  const usuario = sesion?.usuario.id
  const vacio = !casoAbierto && Boolean(store) && !tieneContenido(store!.snapshot().fields)

  useEffect(() => {
    if (estado !== 'activa' || !vacio) return
    let vigente = true
    conSesion((repo) => repo.casos.listar(), { reingresar: false }).then((casos) => {
      if (!vigente) return
      setReciente(casos
        .filter((caso) => !caso.archivado && caso.responsable.id === usuario && Date.now() - Date.parse(caso.modificado) < RECIENTE_MS)
        .sort((a, b) => b.modificado.localeCompare(a.modificado))[0])
    }, () => undefined)
    return () => {
      vigente = false
    }
    // Se busca una vez al llegar: empezar a cargar otro caso lo esconde, sin volver a pedir la lista.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estado, usuario, conSesion])

  if (!vacio || !reciente) return null

  async function retomar(id: string) {
    try {
      await abrir(await conSesion((repo) => repo.casos.obtener(id)), pathname)
    } catch (problem) {
      showToast(problem instanceof Error ? problem.message : 'No pudimos abrir el caso.', 'error')
    }
  }

  return (
    <button type="button" className="case-save case-retomar" onClick={() => void retomar(reciente.id)} title={`Retomar «${reciente.nombre}»`}>
      <span className="case-retomar-texto">Retomar «{reciente.nombre}»</span>
    </button>
  )
}
