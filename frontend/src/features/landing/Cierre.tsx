import { lazy, Suspense, useRef } from 'react'
import { ShellLink } from '../../components/layout/ShellLink'
import { BotonMagnetico, RevelaBloque } from './MotionLanding'
import { useAcceso } from './ayudas'
import { LlamadoPrincipal, Seccion } from './partes'
import { useEntraEnVista, usePausado } from './vista'

// La gloria usa la obra del palacio: llega cuando el cierre se acerca a la vista.
const GloriaDelCierre = lazy(() => import('./GloriaDelCierre'))

/**
 * El cierre, en la noche (DESIGN.md §11.17): la gloria de rayos del frontón, doble roseta contrarrotante en capa GPU
 * y llamados magnéticos. La prueba de 30 días es la del backend al crear la cuenta (`dias_prueba`).
 */
export function Cierre() {
  const acceso = useAcceso()
  const ref = useRef<HTMLDivElement>(null)
  const cerca = useEntraEnVista(ref, { umbral: 0, margen: '600px 0px' })
  const pausado = usePausado(ref)
  // Sin un motor que dibuje (matchMedia ausente, como en las pruebas), no se monta.
  const dibujar = cerca && typeof window.matchMedia === 'function'
  const esperando = acceso === 'cargando'

  return (
    <Seccion tono="noche" titulo="cierre-titulo" className="landing-cierre">
      <div ref={ref} className="landing-contenedor landing-cierre-contenido" data-paused={pausado || undefined}>
        <div className="landing-gloria">
          <span className="landing-cierre-halo" aria-hidden="true" />
          <span className="landing-cierre-roseta" aria-hidden="true" />
          <span className="landing-cierre-roseta is-exterior" aria-hidden="true" />
          {dibujar && (
            <Suspense fallback={null}>
              <GloriaDelCierre />
            </Suspense>
          )}
        </div>
        <RevelaBloque className="landing-cierre-texto" delay={0.08} y={14}>
          <h2 id="cierre-titulo" className="landing-h2 landing-cierre-titulo">Empezá por el caso que tenés sobre el escritorio</h2>
          <p className="landing-cierre-bajada">
            Cargá la Historia Laboral, calculá el haber y llevá la liquidación al juzgado con su constancia.
          </p>
          <div className="landing-heroe-acciones">
            <BotonMagnetico><LlamadoPrincipal grande /></BotonMagnetico>
            {acceso !== 'abierta' && (
              <BotonMagnetico>
                <ShellLink to="/ingresar" className="landing-secundario is-noche is-grande"
                  data-espera={esperando || undefined} inert={esperando}>
                  Ingresar
                </ShellLink>
              </BotonMagnetico>
            )}
          </div>
          {acceso !== 'abierta' && (
            <p className="landing-cierre-nota" data-espera={esperando || undefined}>
              Al crear la cuenta se abre tu estudio, con 30 días de prueba.
            </p>
          )}
        </RevelaBloque>
      </div>
    </Seccion>
  )
}
