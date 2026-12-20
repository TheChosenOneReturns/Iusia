import type { components } from '../../api/schema'
import type { PorCorregir } from '../corregir'
import type { CaseStore } from './caseStore'

type Solicitud = components['schemas']['HaberInicialSolicitud']
type Datos = Pick<Solicitud, 'periodo_alta' | 'fecha_cese' | 'prestacion' | 'afiliado'>

/** Controles mínimos para poder abrir un caso antiguo. El motor valida el cálculo. */
function primerFaltante(datos?: Datos, servicios?: Solicitud['servicios']): PorCorregir | undefined {
  if (!datos?.periodo_alta) return { campo: 'periodo_alta', problema: 'Falta el período de alta.' }
  if (!datos.fecha_cese) return { campo: 'fecha_cese', problema: 'Falta la fecha de cese.' }
  if (!datos.prestacion) return { campo: 'prestacion', problema: 'Falta elegir la prestación.' }
  if (!datos.afiliado?.fecha_nacimiento) return { campo: 'afiliado.fecha_nacimiento', problema: 'Falta la fecha de nacimiento.' }
  if (!datos.afiliado.sexo) return { campo: 'afiliado.sexo', problema: 'Falta el sexo a efectos del cálculo.' }
  if (!Array.isArray(servicios) || !servicios.length) return { campo: 'servicios', problema: 'Falta cargar al menos un servicio.' }
  for (const [i, servicio] of servicios.entries()) {
    if (!servicio?.desde) return { campo: `servicios.${i}.desde`, problema: `Falta la fecha de inicio del servicio ${i + 1}.` }
    if (!servicio.hasta) return { campo: `servicios.${i}.hasta`, problema: `Falta la fecha de fin del servicio ${i + 1}.` }
    if (!servicio.tipo) return { campo: `servicios.${i}.tipo`, problema: `Falta el tipo del servicio ${i + 1}.` }
  }
}

export function solicitudRevisable(solicitud?: Solicitud): Solicitud | undefined {
  return solicitud && !primerFaltante(solicitud, solicitud.servicios) ? solicitud : undefined
}

/** La carga editable tiene prioridad sobre los fragmentos históricos. Nunca reconstruir el haber a partir del resultado. */
export function datoPorRecuperar(store: CaseStore | null, parcial?: Solicitud): PorCorregir | undefined {
  const datos = store?.get<Datos>('carga.datos') ?? parcial
  const servicios = store?.get<Solicitud['servicios']>('carga.servicios') ?? parcial?.servicios
  const falta = primerFaltante(datos, servicios)
  if (falta) return falta
  if (store?.get('carga.modo') === 'simulacion' && !store.get<string>('carga.promedio')?.trim()) {
    return { campo: 'promedio_actualizado', problema: 'Falta el promedio actualizado de la simulación.' }
  }
}
