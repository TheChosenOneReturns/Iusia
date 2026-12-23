import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router'
import {
  ArrowLeft,
  Building2,
  ChevronDown,
  ChevronRight,
  Compass,
  EyeOff,
  KeyRound,
  LogOut,
  Search,
  SunMoon,
  Volume2,
  type LucideIcon,
} from 'lucide-react'
import { apiEnv } from '../../api/client'
import { useDataVersion } from '../../api/useDataVersion'
import { antesDeDejarElCaso } from '../../lib/casos/salida'
import { empezarGuia } from '../../lib/guia'
import { useSession } from '../../lib/casos/session'
import { useMiRetrato } from '../../lib/retrato'
import { formatPeriodo } from '../../lib/format'
import { movimientoPermitido } from '../../lib/movimiento'
import { golpeDeMazo, useSonido } from '../../lib/sonido'
import { setThemePreference, useThemePreference } from '../../lib/theme'
import { showToast } from '../../lib/toast'
import { salirConTransicion } from '../../lib/viewTransition'
import { Avatar } from '../ui/Avatar'
import { centerOf, themeOptions } from '../../lib/themeOptions'
import { ShellLink } from './ShellLink'

const suscripcionLabels = { prueba: 'período de prueba', activa: 'suscripción activa', vencida: 'suscripción vencida', cancelada: 'suscripción cancelada' } as const

type Vista = 'principal' | 'pantalla'

/** Un renglón del menú: el ícono en su círculo, el texto y, a la derecha, una flecha, un atajo o un valor. */
function Renglon({ icono: Icono, titulo, detalle, valor, kbd, flecha, to, onClick, autofoco }: {
  icono: LucideIcon
  titulo: string
  detalle?: string
  valor?: string
  kbd?: string
  flecha?: boolean
  to?: string
  onClick?: () => void
  autofoco?: boolean
}) {
  const contenido = (
    <>
      <span className="cuenta-menu-icono"><Icono aria-hidden="true" size={18} strokeWidth={1.9} /></span>
      <span className="cuenta-menu-renglon-texto">
        <span className="cuenta-menu-renglon-titulo">{titulo}</span>
        {detalle && <span className="cuenta-menu-renglon-detalle">{detalle}</span>}
      </span>
      {valor && <span className="cuenta-menu-valor">{valor}</span>}
      {kbd && <kbd className="cuenta-menu-kbd">{kbd}</kbd>}
      {flecha && <ChevronRight aria-hidden="true" className="cuenta-menu-flecha" size={18} strokeWidth={2} />}
    </>
  )
  return (
    <li>
      {to
        ? <ShellLink to={to} className="cuenta-menu-renglon" data-autofoco={autofoco || undefined}>{contenido}</ShellLink>
        : <button type="button" className="cuenta-menu-renglon" onClick={onClick} data-autofoco={autofoco || undefined}>{contenido}</button>}
    </li>
  )
}

/** Un interruptor con su explicación, para las preferencias de sí o no. */
function Interruptor({ icono: Icono, titulo, detalle, activo, onChange }: {
  icono: LucideIcon
  titulo: string
  detalle: ReactNode
  activo: boolean
  onChange: (activo: boolean) => void
}) {
  return (
    <label className="cuenta-menu-renglon is-opcion">
      <span className="cuenta-menu-icono"><Icono aria-hidden="true" size={18} strokeWidth={1.9} /></span>
      <span className="cuenta-menu-renglon-texto">
        <span className="cuenta-menu-renglon-titulo">{titulo}</span>
        <span className="cuenta-menu-renglon-detalle">{detalle}</span>
      </span>
      <input type="checkbox" role="switch" className="interruptor" checked={activo} onChange={(event) => onChange(event.target.checked)} />
    </label>
  )
}

/**
 * El menú de la cuenta (DESIGN.md §7.4), desde la persona en la topbar: quién soy y en qué estudio, ir a la cuenta,
 * el tema y el sonido, buscar y salir. «Pantalla y sonido» abre su propia vista dentro del menú, con «Volver».
 *
 * Es un diálogo no modal: Escape vuelve atrás o lo cierra, un clic afuera o navegar lo cierran, y el foco vuelve al
 * botón de la persona.
 */
export function AccountMenu({ onSearch }: { onSearch: () => void }) {
  const session = useSession()
  const retrato = useMiRetrato(session.sesion?.usuario.id ?? '')
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const vigente = useDataVersion()
  const preference = useThemePreference()
  const [sonido, setSonido] = useSonido()
  const [abierto, setAbierto] = useState(false)
  const [saliendo, setSaliendo] = useState(false)
  const [vista, setVista] = useState<{ nombre: Vista; vuelve: boolean }>({ nombre: 'principal', vuelve: false })
  const [ruta, setRuta] = useState(pathname)
  const raiz = useRef<HTMLDivElement>(null)
  const boton = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const panelId = useId()
  const temaId = useId()

  // Navegar cierra el menú: se ajusta durante el render, sin un efecto que vuelva a pintar.
  if (ruta !== pathname) {
    setRuta(pathname)
    if (abierto) {
      setAbierto(false)
      setSaliendo(false)
      setVista({ nombre: 'principal', vuelve: false })
    }
  }

  const cerrar = useCallback((devolverFoco: boolean) => {
    const fin = () => {
      setAbierto(false)
      setSaliendo(false)
      setVista({ nombre: 'principal', vuelve: false })
    }
    if (movimientoPermitido()) {
      setSaliendo(true)
      window.setTimeout(fin, 140)
    } else {
      fin()
    }
    if (devolverFoco) boton.current?.focus()
  }, [])

  useEffect(() => {
    if (!abierto) return
    const fuera = (event: PointerEvent) => {
      if (!raiz.current?.contains(event.target as Node)) cerrar(false)
    }
    const tecla = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      if (vista.nombre === 'pantalla') setVista({ nombre: 'principal', vuelve: true })
      else cerrar(true)
    }
    document.addEventListener('pointerdown', fuera)
    document.addEventListener('keydown', tecla)
    return () => {
      document.removeEventListener('pointerdown', fuera)
      document.removeEventListener('keydown', tecla)
    }
  }, [abierto, vista.nombre, cerrar])

  // Al abrir y al cambiar de vista, el foco va al primer control de la vista.
  useEffect(() => {
    if (abierto) panel.current?.querySelector<HTMLElement>('[data-autofoco]')?.focus()
  }, [abierto, vista.nombre])

  const sesion = session.sesion
  if (!sesion) return null
  const { nombre, correo } = sesion.usuario
  const rol = sesion.rol === 'titular' ? 'Titular' : 'Integrante'
  const tema = themeOptions.find(({ value }) => value === preference) ?? themeOptions[2]

  const salir = async () => {
    setAbierto(false)
    if (!(await antesDeDejarElCaso())) return
    salirConTransicion(
      () => session.salir().then(() => { showToast('Saliste de tu cuenta.', 'info') }),
      () => void navigate('/ingresar', { replace: true }),
    )
  }

  return (
    <div ref={raiz} className="cuenta-menu-raiz">
      <button
        ref={boton}
        type="button"
        className="app-account"
        aria-haspopup="dialog"
        aria-expanded={abierto}
        aria-controls={abierto ? panelId : undefined}
        aria-label={`Cuenta de ${nombre}`}
        onClick={() => (abierto ? cerrar(false) : setAbierto(true))}
      >
        <Avatar nombre={nombre} retrato={retrato} />
        <span className="app-account-name">{nombre}</span>
        <ChevronDown aria-hidden="true" className="app-account-chevron" size={15} strokeWidth={2} />
      </button>

      {abierto && (
        <div ref={panel} id={panelId} role="dialog" aria-label="Tu cuenta" className="cuenta-menu" data-saliendo={saliendo || undefined}>
          {vista.nombre === 'principal' ? (
            <div key="principal" className="cuenta-menu-vista" data-vuelve={vista.vuelve || undefined}>
              <div className="cuenta-menu-tarjeta">
                <span aria-hidden="true" className="cuenta-menu-grabado" />
                <div className="cuenta-menu-persona">
                  <Avatar nombre={nombre} tamano="medio" retrato={retrato} />
                  <div className="cuenta-menu-persona-texto">
                    <p className="cuenta-menu-nombre">{nombre}</p>
                    <p className="cuenta-menu-correo">{correo}</p>
                  </div>
                </div>
                <p className="cuenta-menu-estudio">
                  <Building2 aria-hidden="true" size={14} strokeWidth={1.9} />
                  <span>{sesion.estudio.nombre} · {rol}</span>
                </p>
                <ShellLink to="/cuenta" className="cuenta-menu-ver" data-autofoco>Ver mi cuenta</ShellLink>
              </div>

              <ul role="list" className="cuenta-menu-lista">
                <Renglon icono={KeyRound} titulo="Perfil y contraseña" to="/cuenta#perfil" flecha />
                <Renglon icono={Building2} titulo="Estudio y suscripción" detalle={`${sesion.estudio.nombre}, ${suscripcionLabels[sesion.suscripcion.estado]}`} to="/cuenta#estudio" flecha />
                <Renglon icono={SunMoon} titulo="Pantalla y sonido" valor={tema.short} flecha
                  onClick={() => setVista({ nombre: 'pantalla', vuelve: false })} />
                <Renglon icono={Search} titulo="Buscar en Iusia" kbd="Ctrl K" onClick={() => { cerrar(false); onSearch() }} />
                <Renglon icono={Compass} titulo="Cómo funciona tu cuenta" onClick={() => { cerrar(true); empezarGuia('/cuenta') }} />
              </ul>
              <ul role="list" className="cuenta-menu-lista is-final">
                <Renglon icono={LogOut} titulo="Salir" onClick={() => void salir()} />
              </ul>
              <p className="cuenta-menu-pie">
                {vigente ? <>Datos oficiales a {formatPeriodo(vigente)}</> : 'Datos oficiales'}
                {' · '}
                {apiEnv.mode === 'mock' ? 'servidor de demostración' : 'servidor de cálculo conectado'}
              </p>
            </div>
          ) : (
            <div key="pantalla" className="cuenta-menu-vista is-sub">
              <div className="cuenta-menu-encabezado">
                <button type="button" className="cuenta-menu-volver" data-autofoco aria-label="Volver al menú de la cuenta"
                  onClick={() => setVista({ nombre: 'principal', vuelve: true })}>
                  <ArrowLeft aria-hidden="true" size={20} strokeWidth={2} />
                </button>
                <h2 className="cuenta-menu-titulo">Pantalla y sonido</h2>
              </div>

              <fieldset className="cuenta-menu-grupo">
                <legend className="cuenta-menu-grupo-titulo">
                  <span className="cuenta-menu-icono"><SunMoon aria-hidden="true" size={18} strokeWidth={1.9} /></span>
                  <span className="cuenta-menu-renglon-texto">
                    <span className="cuenta-menu-renglon-titulo">Tema</span>
                    <span className="cuenta-menu-renglon-detalle">Cómo se ve Iusia en este equipo.</span>
                  </span>
                </legend>
                {themeOptions.map(({ value, short, description, icon: Icono }) => (
                  <label key={value} className="cuenta-menu-tema">
                    <Icono aria-hidden="true" className="cuenta-menu-tema-icono" size={17} strokeWidth={1.9} />
                    <span className="cuenta-menu-renglon-texto">
                      <span className="cuenta-menu-renglon-titulo">{short}</span>
                      <span className="cuenta-menu-renglon-detalle">{description}</span>
                    </span>
                    <input type="radio" name={temaId} value={value} className="cuenta-menu-radio" checked={preference === value}
                      onChange={(event) => setThemePreference(value, centerOf(event.currentTarget))} />
                  </label>
                ))}
              </fieldset>

              <div className="cuenta-menu-grupo">
                <Interruptor icono={Volume2} titulo="Sonido del mazo" detalle="Un golpe de madera cuando llega un resultado. Nunca suena solo."
                  activo={sonido} onChange={(activo) => {
                    setSonido(activo)
                    // Encenderlo lo hace sonar una vez, con este mismo gesto: así se sabe cómo suena.
                    if (activo) golpeDeMazo()
                  }} />
                <Interruptor icono={EyeOff} titulo="Modo privado" detalle="Desenfoca los nombres de los otros casos para compartir pantalla."
                  activo={session.privado} onChange={session.setPrivado} />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
