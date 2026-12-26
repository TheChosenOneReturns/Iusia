import { Signpost, Trophy } from 'lucide-react'
import type { ReactNode } from 'react'
import { BarraPartida, Cifra, RequisitosEnFicha } from '../../components/ui/Miniaturas'
import { StatusPill } from '../../components/ui/StatusPill'
import type { Modulo } from '../../components/ui/Tablero'
import { pastillas } from './pastillas'
import { estadoDeVia, nombresDeVia, type Via } from './encuadreDraft'

import { ViaDelEncuadre } from './ViaDelEncuadre'

/** Para la tira, donde no entra el nombre entero. */
const cortos: Record<Via['codigo'], string> = {
  general: 'Ordinaria', docente: 'Docente', docente_universitario: 'Universitario', investigador: 'Investigadores', magistrado: 'Magistrados',
  servicio_exterior: 'Servicio Exterior', jubilacion_ley_27675: 'Ley 27.675', edad_avanzada: 'Edad avanzada', puam: 'PUAM',
}

/** Cada vía en su ficha: las que se cumplen, con su importe; las demás, con lo que falta. */
export function moduloDeVia({ via, mayor, tope, accion }: { via: Via; mayor: boolean; tope: number; accion?: ReactNode }): Modulo {
  const estado = estadoDeVia(via)
  const { tone, icon, texto } = pastillas[estado]
  return {
    id: `encuadre-via-${via.codigo}`, nombre: nombresDeVia[via.codigo], corto: cortos[via.codigo], icono: mayor ? Trophy : Signpost,
    tono: estado === 'cumple' ? 'positivo' : estado === 'no_cumple' ? undefined : 'aviso',
    sello: <StatusPill tone={mayor ? 'official' : tone} icon={mayor ? undefined : icon}>{mayor ? 'La que más paga' : texto}</StatusPill>,
    vista: via.haber && estado !== 'no_cumple' ? (
      <Cifra rotulo={estado === 'cumple' ? 'Por mes, sin el bono' : 'De referencia'} valor={via.haber}>
        <BarraPartida partes={[{ valor: via.haber }, { valor: tope - Number(via.haber), tramada: true }]} />
      </Cifra>
    ) : <RequisitosEnFicha requisitos={[...via.requisitos].sort((a, b) => Number(a.cumple) - Number(b.cumple))} />,
    contenido: <ViaDelEncuadre via={via} mayor={mayor} tope={tope} accion={accion} />,
  }
}
