import type { components } from '../../api/schema'

export type TopeDelHaber = components['schemas']['TopeDelHaber']
export type QuitaDelTope = components['schemas']['QuitaDelTope']

/** Nombre y norma de cada tope del haber inicial, en el orden de la API (T-195). */
export const topeLabels: Record<TopeDelHaber['tope'], { nombre: string; norma: string }> = {
  anios_pc: { nombre: '35 años en la PC', norma: 'Ley 24.241 art. 24' },
  pc: { nombre: 'Tope de la PC', norma: 'Ley 24.241 art. 26' },
  remuneracion_actualizada: { nombre: 'Remuneración actualizada', norma: 'Base imponible máxima del cese' },
  servicios_simultaneos: { nombre: 'Suma de trabajos simultáneos', norma: 'Base imponible máxima del mes' },
  haber_maximo: { nombre: 'Haber máximo', norma: 'Ley 24.463 art. 9 inc. 3' },
}

/** Los que bajan el haber inicial y el que la alternativa invalida: el resumen muestra solo estos. */
export const conEfecto = (topes: readonly TopeDelHaber[]) =>
  topes.filter(({ situacion }) => situacion === 'aplicado' || situacion === 'invalidado')

/** Cero, como lo escribe la API. No calcula: solo decide si hay algo para mostrar. */
export const sinPerdida = ({ perdida }: QuitaDelTope) => !/[1-9]/.test(perdida)

/** «6 meses, 4 llegan al 15 %»: las dos cuentas vienen de la API. */
export function mesesConQuita(meses: number | undefined, sobreUmbral: number | undefined): string | undefined {
  if (meses === undefined) return undefined
  if (meses === 0) return 'Ninguno'
  const llegan = !sobreUmbral ? 'ninguno llega' : sobreUmbral === 1 ? '1 llega' : `${sobreUmbral} llegan`
  if (meses === 1) return sobreUmbral ? '1 mes, llega al 15 %' : '1 mes, no llega al 15 %'
  return `${meses} meses, ${llegan} al 15 %`
}

/** Si algún escenario pierde algo por un tope, en el alta o en un mes: si no, alcanza con decirlo. */
export const hayQuitas = (escenarios: readonly components['schemas']['EscenarioComparado'][]) => escenarios.some((e) => e.disponible
  && e.tope?.meses_con_quita !== undefined && (e.tope.maxima || conEfecto(e.topes_del_haber ?? []).length > 0))
