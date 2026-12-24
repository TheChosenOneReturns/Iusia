import type { CaseStore } from '../../lib/caso/caseStore'
import type { CaseRequest } from '../caso/caseDraft'
import { initialRegimeDraft } from '../caso/specialRegime'

/**
 * Caso de ejemplo ficticio para el primer uso (DESIGN.md §3.8): es la solicitud del ejemplo dorado del contrato
 * (`contracts/ejemplos/haber-inicial.solicitud.json`). Un test comprueba que no se separen.
 */
export const exampleRequest: CaseRequest = {
  periodo_alta: '2026-11',
  fecha_cese: '2026-10-31',
  prestacion: 'jubilacion_ordinaria',
  criterio_actualizacion: 'oficial',
  afiliado: { sexo: 'varon', fecha_nacimiento: '1961-05-20' },
  servicios: [
    { desde: '1984-07-15', hasta: '1994-07-14', tipo: 'dependencia', con_aportes: true },
    { desde: '2001-11-01', hasta: '2026-10-31', tipo: 'dependencia', con_aportes: true },
  ],
  promedio_actualizado: '2000000.00',
}

/**
 * Lleva una solicitud en modo simulación a los campos del wizard, para completar la carga sin volver a tipear
 * (DESIGN.md §3.6). Solo copia lo que la solicitud trae; no deduce ni inventa datos.
 */
export function loadIntoWizard(store: CaseStore | null, request: CaseRequest) {
  store?.load(camposDelWizard(request))
}

export function camposDelWizard(request: CaseRequest): Record<string, unknown> {
  return {
    'carga.paso': 0,
    'carga.datos': {
      periodo_alta: request.periodo_alta,
      fecha_cese: request.fecha_cese,
      prestacion: request.prestacion,
      criterio_actualizacion: request.criterio_actualizacion ?? 'oficial',
      afiliado: { sexo: request.afiliado.sexo, fecha_nacimiento: request.afiliado.fecha_nacimiento },
    },
    'carga.regimen': initialRegimeDraft,
    'carga.servicios': request.servicios.map((service, id) => ({ ...service, con_aportes: service.con_aportes ?? true, id })),
    'carga.remuneraciones': [],
    'carga.modo': request.promedio_actualizado ? 'simulacion' : 'mensual',
    'carga.promedio': request.promedio_actualizado ?? '',
    'carga.promedio_autonomo': request.promedio_autonomo ?? '',
    'carga.solicitud': undefined,
  }
}
