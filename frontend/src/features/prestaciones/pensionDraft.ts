import { z } from 'zod'
import { contractDate, contractMoney, contractMonth } from '../../lib/contractFields'
import { incomeBaseSchema } from './incomeBase'

export const situationLabels = { jubilado: 'Jubilado', en_actividad: 'En actividad' } as const
export const beneficiaryLabels = { conyuge: 'Cónyuge', conviviente: 'Conviviente', hijo: 'Hijo/a' } as const

const beneficiaryLabel = z.object({
  etiqueta: z.string().trim().max(60, 'Usá hasta 60 caracteres.').transform((value) => value || undefined),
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
    z.object({ situacion: z.literal('jubilado'), haber: contractMoney }),
    z.object({ situacion: z.literal('en_actividad'), income: incomeBaseSchema }),
  ]).transform((value) => value.situacion === 'jubilado' ? value : { situacion: value.situacion, ...value.income }),
  beneficiarios: z.array(beneficiary).min(1, 'Agregá al menos un beneficiario.')
    .max(20, 'Podés cargar hasta 20 beneficiarios.')
    .refine((rows) => rows.filter(({ tipo }) => tipo !== 'hijo').length <= 1, 'Cargá un solo cónyuge o conviviente.'),
})

export type BeneficiaryDraft = {
  id: number
  tipo: keyof typeof beneficiaryLabels
  etiqueta: string
  fecha_nacimiento: string
  incapacitado: boolean
  anios_convivencia: string
  hijos_en_comun: boolean
}

export const emptyBeneficiary: Omit<BeneficiaryDraft, 'id'> = {
  tipo: 'hijo', etiqueta: '', fecha_nacimiento: '', incapacitado: false, anios_convivencia: '', hijos_en_comun: false,
}
