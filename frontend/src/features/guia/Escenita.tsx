import { Check, ContactRound, EyeOff, FileText, FolderOpen, LockKeyhole, ShieldCheck, Trash2, UserRound } from 'lucide-react'
import type { ReactNode } from 'react'
import type { NombreDeEscenita } from './escenas'

/**
 * Las escenas chicas de la tarjeta (DESIGN.md §11.20): muestran lo que pasa con un caso, una tarea o un sello sin tocar
 * los de la persona. La pluma lleva y toca cada pieza (`data-pieza`), y la fase (`data-fase`) dice en qué quedó. Sin
 * movimiento se ven ya resueltas. Son un dibujo: lo que explican está en el texto del paso.
 */
const piezas: Record<NombreDeEscenita, ReactNode> = {
  papelera: (
    <>
      <span data-pieza="caso" className="escenita-ficha"><FolderOpen size={15} /> Un caso</span>
      <span data-pieza="papelera" className="escenita-lugar"><Trash2 size={20} /><small>10 días</small></span>
      <span data-pieza="restaurar" className="escenita-boton">Restaurar</span>
    </>
  ),
  cliente: (
    <>
      <span data-pieza="uno" className="escenita-ficha"><FolderOpen size={15} /> Jubilación</span>
      <span data-pieza="dos" className="escenita-ficha"><FolderOpen size={15} /> Reajuste</span>
      <span data-pieza="persona" className="escenita-lugar"><ContactRound size={20} /><small>Su ficha</small></span>
      <span className="escenita-carpeta"><strong>López Ficticia</strong><span>Jubilación y reajuste</span></span>
    </>
  ),
  agenda: (
    <span className="escenita-tarea">
      <span data-pieza="marca" className="escenita-marca"><Check size={14} strokeWidth={3} /></span>
      <span className="escenita-texto">Contestar la cédula</span>
      <span className="escenita-aviso"><span>Vence hoy</span><span>Hecha</span></span>
    </span>
  ),
  acceso: (
    <>
      <span data-pieza="candado" className="escenita-ficha"><LockKeyhole size={15} /> Reservar</span>
      <span className="escenita-gente">{[0, 1, 2, 3].map((i) => <span key={i} className="escenita-persona"><UserRound size={17} /></span>)}</span>
    </>
  ),
  constancia: (
    <>
      <span data-pieza="hoja" className="escenita-lugar is-hoja"><FileText size={22} /><small>El papel</small></span>
      <span className="escenita-sello"><ShieldCheck size={17} /> Es auténtico</span>
    </>
  ),
  privado: (
    <>
      <span data-pieza="ojo" className="escenita-ficha"><EyeOff size={15} /> Modo privado</span>
      <span className="escenita-nombres"><span>López Ficticia</span><span>Pérez Ficticio</span></span>
    </>
  ),
}

export function Escenita({ nombre }: { nombre: NombreDeEscenita }) {
  return <div className="escenita" data-escena={nombre} aria-hidden="true">{piezas[nombre]}</div>
}
