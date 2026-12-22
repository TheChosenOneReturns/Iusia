import { z } from 'zod'
import { contractDate, contractMoney, contractMonth, optionalNonNegativeMoney } from '../../lib/contractFields'
import { optionalZonaAustral } from '../garantias/zonaAustral'
import { contingencyExample, type ContingencyFields } from './contingencyRegime'
import { incomeBaseSchema } from './incomeBase'

export const situationLabels = { jubilado: 'Jubilado', en_actividad: 'En actividad' } as const
export const beneficiaryLabels = { conyuge: 'Cónyuge', conviviente: 'Conviviente', hijo: 'Hijo/a' } as const

const beneficiaryLabel = z.object({
  etiqueta: z.string().trim().max(60, 'Usá hasta 60 caracteres.').transform((value) => value || undefined),
  /** Residencia de cada beneficiario (contrato T-76): su parte suma la bonificación. Vacío no viaja. */
  zona_austral: optionalZonaAustral,
})
const beneficiary = z.discriminatedUnion('tipo', [
  beneficiaryLabel.extend({ tipo: z.literal('conyuge') }),
  beneficiaryLabel.extend({
    tipo: z.literal('hijo'), fecha_nacimiento: contractDate,
    incapacitado: z.boolean().transform((value) => value || undefined),
  }),
  beneficiaryLabel.extend({
    tipo: z.literal('conviviente'),
    anios_convivencia: z.string().trim().regex(/^\d+$/, 'Ingresá años completos de convivencia.')
      .transform(Number).pipe(z.number().int().safe()),
    hijos_en_comun: z.boolean().transform((value) => value || undefined),
  }),
])

export const pensionDraftSchema = z.object({
  periodo_alta: contractMonth,
  fecha_fallecimiento: contractDate,
  causante: z.discriminatedUnion('situacion', [
    z.object({
      situacion: z.literal('jubilado'), haber: contractMoney,
      /** Solo viaja si es `true` (contrato T-44); en actividad la API lo rechaza, así que ahí no existe. */
      accedio_sin_moratoria: z.boolean().optional().transform((value) => value || undefined),
      /** Si cobraba en proporción con una caja profesional (contrato T-175). Vacío no viaja. */
      porcentaje_anses: z.string().trim().optional()
        .refine((value) => !value || (/^\d+(?:[.,]\d{1,2})?$/.test(value) && Number(value.replace(',', '.')) > 0 && Number(value.replace(',', '.')) < 100),
          'Ingresá un porcentaje mayor que 0 y menor que 100.')
        .transform((value) => value ? value.replace(',', '.') : undefined),
    }),
    z.object({ situacion: z.literal('en_actividad'), income: incomeBaseSchema }),
  ]).transform((value) => value.situacion === 'jubilado'
    ? {
      situacion: value.situacion, haber: value.haber,
      ...(value.accedio_sin_moratoria ? { accedio_sin_moratoria: true } : {}),
      ...(value.porcentaje_anses ? { porcentaje_anses: value.porcentaje_anses } : {}),
    }
    : { situacion: value.situacion, ...value.income }),
  beneficiarios: z.array(beneficiary).min(1, 'Agregá al menos un beneficiario.')
    .max(20, 'Podés cargar hasta 20 beneficiarios.')
    .refine((rows) => rows.filter(({ tipo }) => tipo !== 'hijo').length <= 1, 'Cargá un solo cónyuge o conviviente.'),
  /** Del único beneficiario con derecho (contrato T-44). Con dos o más con derecho, la API responde 422. */
  otras_prestaciones: optionalNonNegativeMoney,
}).transform(({ otras_prestaciones, ...request }) => otras_prestaciones === undefined ? request : { ...request, otras_prestaciones })

export type BeneficiaryDraft = {
  id: number
  tipo: keyof typeof beneficiaryLabels
  etiqueta: string
  fecha_nacimiento: string
  incapacitado: boolean
  anios_convivencia: string
  hijos_en_comun: boolean
  /** Un borrador guardado antes de T-78 no lo tiene. */
  zona_austral?: string
}

export const emptyBeneficiary: Omit<BeneficiaryDraft, 'id'> = {
  tipo: 'hijo', etiqueta: '', fecha_nacimiento: '', incapacitado: false, anios_convivencia: '', hijos_en_comun: false,
  zona_austral: '',
}

/** Ejemplo del contrato que Prism devuelve para la solicitud (sin él, el primero). */
export function pensionExample(body: {
  causante: ContingencyFields & { accedio_sin_moratoria?: boolean; remuneraciones?: { periodo: string }[]; porcentaje_anses?: string }
  beneficiarios: { zona_austral?: string }[]
}) {
  const regimen = contingencyExample(body.causante)
  if (regimen) return regimen
  if (body.beneficiarios.some(({ zona_austral }) => zona_austral)) return 'zona_austral'
  if (body.causante.porcentaje_anses) return 'jubilado_en_proporcion'
  if (body.causante.accedio_sin_moratoria) return 'con_bono'
  // Más de un trabajo en el mismo mes: el ejemplo de «Lohle» (T-160).
  const periodos = body.causante.remuneraciones?.map(({ periodo }) => periodo) ?? []
  if (new Set(periodos).size < periodos.length) return 'dos_trabajos_simultaneos'
  return undefined
}
