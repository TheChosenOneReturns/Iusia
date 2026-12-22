import { exampleRequest } from '../../features/inicio/quickCase'
import haberEjemplo from './haberEjemplo.json'
import {
  CasosError, puedeGuardar, snapshotVersions,
  type AccesosCaso, type Caso, type Cliente, type Integrante, type Invitacion, type NivelAcceso, type PermisosCaso, type Repositorio, type Rol,
  type Sesion, type Usuario,
} from './types'
import { estaVencidoEnPapelera, fechaReferenciaPapelera } from './papelera'
import { borradorParaAutoguardar, separar, unir, type Etapa } from './resultados'

/**
 * Repositorio en memoria (DESIGN.md §3.7): cuentas y casos ficticios, con una latencia simulada para ver los
 * estados de carga. Imita el contrato (T-33 y T-35) sin servidor: los casos viven solo en memoria. Las
 * credenciales de prueba son las de `MOCK_CUENTA`, también en el e2e del recorrido con cuenta.
 */

export const MOCK_CUENTA = { correo: 'laura@ejemplo.test', contrasena: 'iusia-demo-2026' }
/** Id de la cuenta de prueba: los tests arrancan con la sesión recordada de esta cuenta. */
export const ID_CUENTA_DEMO = 'usr-01'
/**
 * El único token de enlace que el mock acepta (verificar, recuperar e invitación), para probar esas pantallas
 * sin correo: `/verificar#token=…`, `/recuperar#token=…` e `/invitacion#token=…`.
 */
export const MOCK_TOKEN = 'token-demo-iusia-2026-ficticio'
/** La cuenta ficticia con que el mock simula «Continuar con Google»: sin contraseña, como las que crea Google. */
export const MOCK_CUENTA_GOOGLE = { id: 'usr-google', nombre: 'Sofía Ficticia', correo: 'sofia@ejemplo.test' }

const AVISO_CUENTA = 'Si el correo es correcto, te enviamos un enlace para seguir. Revisá tu bandeja de entrada.'

/**
 * La sesión se recuerda en esta pestaña, como lo hará la cookie del servidor: solo el id de la cuenta ficticia,
 * nunca datos de casos. Se borra al salir o al cerrar la pestaña. Sin esto, cada recarga pediría ingresar de
 * nuevo, ahora que la plataforma exige cuenta.
 */
export const CLAVE_SESION_DEMO = 'iusia-sesion-demo'

const recordada = {
  leer(): string | null {
    try {
      return window.sessionStorage.getItem(CLAVE_SESION_DEMO)
    } catch {
      return null
    }
  },
  guardar(id: string) {
    try {
      window.sessionStorage.setItem(CLAVE_SESION_DEMO, id)
    } catch {
      // Sin almacenamiento: la sesión dura hasta recargar.
    }
  },
  borrar() {
    try {
      window.sessionStorage.removeItem(CLAVE_SESION_DEMO)
    } catch {
      // Nada que borrar.
    }
  },
}

/** `contrasena: null` es una cuenta creada con Google. */
type Cuenta = Usuario & { contrasena: string | null; google?: boolean; rol: Rol; desde: string }

// El alta, los servicios y el promedio salen del mismo ejemplo que prueba el contrato.
// Los identificadores de las filas son exclusivos del formulario.
function wizardFields(calculado: boolean) {
  const { servicios, promedio_actualizado, ...datos } = exampleRequest
  return {
    'carga.paso': calculado ? 3 : 1,
    'carga.datos': datos,
    'carga.servicios': servicios.map((service, id) => ({ ...service, id })),
    'carga.modo': 'simulacion',
    'carga.promedio': calculado ? promedio_actualizado : '',
    ...(calculado ? { 'carga.solicitud': exampleRequest } : {}),
  }
}

const TODO: PermisosCaso = { editar: true, emitir: true, archivar: true, gestionar: true, borrar: true }

function seed(responsable: Usuario): Caso[] {
  const base = { responsable: { id: responsable.id, nombre: responsable.nombre }, reservado: false, permisos: TODO, archivado: false, version: 1 }
  const calculado = { ...haberEjemplo }
  const anterior = { ...haberEjemplo, version_datos: '2026-10' }
  const casos: Omit<Caso, 'versiones'>[] = [
    {
      ...base, id: 'caso-borrador', nombre: 'Gómez Ficticia, Ana', cliente: null, tramite: 'jubilacion_ordinaria',
      creado: '2026-11-30T09:12:00-03:00', modificado: '2026-12-01T16:20:00-03:00',
      snapshot: { fields: wizardFields(false), stages: {} },
    },
    {
      ...base, id: 'caso-calculado', nombre: 'Pérez Ficticio, Juan', cliente: null, tramite: 'jubilacion_ordinaria',
      creado: '2026-11-28T10:15:00-03:00', modificado: '2026-12-02T11:40:00-03:00',
      snapshot: {
        fields: { ...wizardFields(true), 'haber.calculo': { result: calculado, request: exampleRequest } },
        stages: {
          carga: { at: '2026-12-02T11:39:00-03:00', path: '/caso' },
          haber: { at: '2026-12-02T11:40:00-03:00', path: '/haber-inicial', versionDatos: calculado.version_datos },
        },
      },
    },
    {
      ...base, id: 'caso-desactualizado', nombre: 'Rodríguez Ficticio, Marta', cliente: null, tramite: 'jubilacion_ordinaria',
      creado: '2026-10-20T08:30:00-03:00', modificado: '2026-10-21T12:05:00-03:00',
      snapshot: {
        fields: { ...wizardFields(true), 'haber.calculo': { result: anterior, request: exampleRequest } },
        stages: {
          carga: { at: '2026-10-21T12:04:00-03:00', path: '/caso' },
          haber: { at: '2026-10-21T12:05:00-03:00', path: '/haber-inicial', versionDatos: anterior.version_datos },
        },
      },
    },
  ]
  return casos.map((caso) => ({ ...caso, versiones: snapshotVersions(caso.snapshot) }))
}

export function createMockRepositorio({ latencia = [150, 400] as [number, number] } = {}): Repositorio {
  const titular: Cuenta = { id: ID_CUENTA_DEMO, nombre: 'Laura Ficticia', ...MOCK_CUENTA, rol: 'titular', desde: '2026-11-01T09:00:00-03:00' }
  let cuentas: Cuenta[] = [
    titular,
    { id: 'usr-02', nombre: 'Tomás Ficticio', correo: 'tomas@ejemplo.test', contrasena: 'x', rol: 'integrante', desde: '2026-11-15T10:00:00-03:00' },
  ]
  let estudio = { id: 'est-01', nombre: 'Estudio Ficticio' }
  let invitaciones: Invitacion[] = []
  let casos = seed(titular)
  /** Los accesos de cada caso, por persona. */
  const accesos = new Map<string, Map<string, { nivel: NivelAcceso; otorgadoPor: string; desde: string }>>()
  // El CUIL es de DNI 0, que no existe.
  let clientes: Omit<Cliente, 'casos'>[] = [{
    id: 'cliente-01', nombre: 'López Ficticia, Carmen', cuil: '27000000006', telefono: '11 5555-0100', correo: 'carmen@ejemplo.test',
    version: 1, creado: '2026-12-01T09:00:00-03:00', modificado: '2026-12-01T09:00:00-03:00',
  }]
  let actual: Cuenta | null = cuentas.find((cuenta) => cuenta.id === recordada.leer()) ?? null
  let vencida = false
  let siguiente = 1

  const espera = () => new Promise<void>((resolve) => {
    const [min, max] = latencia
    setTimeout(resolve, max > 0 ? min + Math.random() * (max - min) : 0)
  })

  async function requerirSesion() {
    await espera()
    if (!actual) throw new CasosError('SIN_SESION', 'Ingresá para ver y guardar casos.')
    if (vencida) throw new CasosError('SESION_VENCIDA', 'Tu sesión venció. Volvé a ingresar para seguir; lo que cargaste queda como está.')
    return actual
  }

  async function requerirTitular() {
    const cuenta = await requerirSesion()
    if (cuenta.rol !== 'titular') throw new CasosError('SIN_PERMISO', 'Solo el titular del estudio puede hacer esto.')
    return cuenta
  }

  async function requerirGuardar() {
    const cuenta = await requerirSesion()
    if (!puedeGuardar(aSesion(cuenta))) {
      throw new CasosError('SUSCRIPCION_VENCIDA', 'La suscripción del estudio está vencida: podés ver los casos, pero no guardar cambios.')
    }
    return cuenta
  }

  function confirmarContrasena(cuenta: Cuenta, contrasena: string | null) {
    if (cuenta.contrasena === null || cuenta.contrasena !== contrasena) {
      throw new CasosError('CONTRASENA_INCORRECTA', 'La contraseña no coincide con la de tu cuenta.')
    }
  }

  function token(valor: string) {
    if (valor !== MOCK_TOKEN) throw new CasosError('ENLACE_VENCIDO', 'El enlace venció o ya se usó. Pedí uno nuevo.')
  }

  function aSesion(cuenta: Cuenta): Sesion {
    return {
      usuario: { id: cuenta.id, nombre: cuenta.nombre, correo: cuenta.correo },
      estudio: { ...estudio, integrantes: cuentas.length },
      rol: cuenta.rol,
      suscripcion: { estado: 'prueba', vence: '2027-01-31' },
      vence: new Date(Date.now() + 12 * 3600_000).toISOString(),
      metodos: [...(cuenta.contrasena !== null ? ['contrasena' as const] : []), ...(cuenta.google ? ['google' as const] : [])],
    }
  }

  function abrir(cuenta: Cuenta) {
    actual = cuenta
    vencida = false
    recordada.guardar(cuenta.id)
    return aSesion(cuenta)
  }

  const copia = <T>(value: T): T => structuredClone(value)

  function purgarVencidos(ahora = Date.now()) {
    casos = casos.filter((item) => !(item.archivado && estaVencidoEnPapelera(item, ahora)))
  }

  /** La misma matriz que `backend/api/permisos.py` (T-203). */
  function permisosDe(caso: Caso, cuenta: Cuenta): PermisosCaso {
    const borrar = cuenta.rol === 'titular'
    const gestionar = borrar || caso.responsable.id === cuenta.id
    const editar = gestionar || accesos.get(caso.id)?.get(cuenta.id)?.nivel === 'edicion'
    return { editar, emitir: editar, archivar: editar, gestionar, borrar }
  }

  /** Los casos que ve la persona de la sesión, con lo que puede hacer en cada uno. */
  const susCasos = () => casos.flatMap((caso) => {
    const permisos = permisosDe(caso, actual!)
    return !caso.reservado || permisos.gestionar || accesos.get(caso.id)?.has(actual!.id) ? [{ ...caso, permisos }] : []
  })

  function casoDe(id: string, accion?: keyof PermisosCaso) {
    const caso = susCasos().find((item) => item.id === id)
    if (!caso) throw new CasosError('NO_ENCONTRADO', 'No encontramos ese caso.')
    if (!accion || caso.permisos[accion]) return caso
    const { nombre } = caso.responsable
    throw new CasosError('SIN_PERMISO', accion === 'borrar' ? 'Solo el titular del estudio puede hacer esto.'
      : accion === 'gestionar' ? `Solo ${nombre}, que lleva este caso, o el titular del estudio pueden hacerlo.`
        : `Este caso lo lleva ${nombre}: podés verlo, pero no cambiarlo.`)
  }

  function accesosDe(id: string): AccesosCaso {
    const { reservado, responsable } = casoDe(id)
    const citar = (usuarioId: string) => {
      const cuenta = cuentas.find((item) => item.id === usuarioId)
      return cuenta ? { id: cuenta.id, nombre: cuenta.nombre } : null
    }
    return {
      reservado, responsable,
      accesos: [...accesos.get(id) ?? []].flatMap(([usuarioId, { nivel, otorgadoPor, desde }]) => {
        const usuario = citar(usuarioId)
        return usuario ? [{ usuario, nivel, otorgado_por: citar(otorgadoPor), desde }] : []
      }).sort((a, b) => a.usuario.nombre.localeCompare(b.usuario.nombre, 'es')),
    }
  }

  const conCasos = (cliente: Omit<Cliente, 'casos'>): Cliente => ({
    ...cliente, casos: susCasos().filter((caso) => caso.cliente?.id === cliente.id && !caso.archivado).length,
  })

  function clienteDe(id: string) {
    const cliente = clientes.find((item) => item.id === id)
    if (!cliente) throw new CasosError('NO_ENCONTRADO', 'No encontramos ese cliente.')
    return cliente
  }

  function cuilLibre(cuil?: string | null, propio?: string) {
    if (cuil && clientes.some((item) => item.cuil === cuil && item.id !== propio)) {
      throw new CasosError('CONFLICTO', 'Ya hay un cliente con ese CUIL en el estudio.')
    }
  }

  return {
    sesion: {
      async ingresar(correo, contrasena) {
        await espera()
        const cuenta = cuentas.find((item) => item.correo === correo.trim().toLowerCase() && item.contrasena !== null && item.contrasena === contrasena)
        if (!cuenta) throw new CasosError('CREDENCIALES_INVALIDAS', 'El correo o la contraseña no coinciden.')
        return abrir(cuenta)
      },
      // Sin latencia simulada: la plataforma espera esta respuesta antes de mostrarse.
      async actual() {
        return actual && !vencida ? aSesion(actual) : null
      },
      async salir() {
        await espera()
        actual = null
        vencida = false
        recordada.borrar()
      },
      // Como el backend: el mismo aviso exista o no la cuenta. En el mock la cuenta nueva ya puede ingresar.
      async crearCuenta({ nombre, correo, contrasena }) {
        await espera()
        const normalizado = correo.trim().toLowerCase()
        if (!cuentas.some((item) => item.correo === normalizado)) {
          cuentas.push({ id: `usr-${cuentas.length + 1}`, nombre, correo: normalizado, contrasena, rol: 'integrante', desde: new Date().toISOString() })
        }
        return AVISO_CUENTA
      },
      async recuperar() {
        await espera()
      },
      async reenviarVerificacion() {
        await espera()
      },
      async verificar(valor) {
        await espera()
        token(valor)
        return abrir(titular)
      },
      async restablecer(valor) {
        await espera()
        token(valor)
      },
      async leerInvitacion(valor) {
        await espera()
        token(valor)
        return { correo: 'sofia@ejemplo.test', estudio: estudio.nombre, invita: titular.nombre, vence: '2026-12-10T11:30:00-03:00' }
      },
      async aceptarInvitacion(valor) {
        const cuenta = await requerirSesion()
        token(valor)
        return aSesion(cuenta)
      },
      vencer() {
        if (actual) vencida = true
      },
    },
    google: {
      async disponible() {
        return true
      },
      // Sin Google de verdad: la cuenta ficticia ingresa enseguida, con o sin ventana aparte.
      async ingresar() {
        await espera()
        let cuenta = cuentas.find((item) => item.id === MOCK_CUENTA_GOOGLE.id)
        if (!cuenta) {
          cuenta = { ...MOCK_CUENTA_GOOGLE, contrasena: null, google: true, rol: 'integrante', desde: new Date().toISOString() }
          cuentas.push(cuenta)
        }
        return abrir(cuenta)
      },
    },
    cuenta: {
      async modificar(nombre) {
        const cuenta = await requerirSesion()
        cuenta.nombre = nombre.trim()
        return { id: cuenta.id, nombre: cuenta.nombre, correo: cuenta.correo }
      },
      async cambiarContrasena(anterior, nueva) {
        const cuenta = await requerirSesion()
        if (cuenta.contrasena !== null) confirmarContrasena(cuenta, anterior)
        cuenta.contrasena = nueva
      },
      async darDeBaja(confirmacion) {
        const cuenta = await requerirSesion()
        if (cuenta.contrasena !== null) {
          confirmarContrasena(cuenta, 'contrasena' in confirmacion ? confirmacion.contrasena : null)
        } else if (!('correo' in confirmacion) || confirmacion.correo.trim().toLowerCase() !== cuenta.correo) {
          throw new CasosError('CONFIRMACION_INCORRECTA', 'Escribí el correo de tu cuenta para confirmar la baja.')
        }
        if (cuenta.rol === 'titular' && cuentas.length > 1) {
          throw new CasosError('CONFLICTO', 'El estudio tiene otros integrantes. Quitalos antes de dar de baja la cuenta del titular.')
        }
        cuentas = cuentas.filter((item) => item.id !== cuenta.id)
        actual = null
        recordada.borrar()
      },
    },
    estudio: {
      async renombrar(nombre) {
        await requerirTitular()
        estudio = { ...estudio, nombre: nombre.trim() }
        return estudio.nombre
      },
      async integrantes() {
        await requerirSesion()
        return cuentas.map(({ id, nombre, correo, rol, desde }): Integrante => ({ id, nombre, correo, rol, desde }))
      },
      async quitar(usuarioId) {
        const yo = await requerirTitular()
        if (usuarioId === yo.id || !cuentas.some((item) => item.id === usuarioId)) throw new CasosError('NO_ENCONTRADO', 'No encontramos a esa persona en el estudio.')
        cuentas = cuentas.filter((item) => item.id !== usuarioId)
        for (const personas of accesos.values()) personas.delete(usuarioId)
        casos = casos.map((caso) => caso.responsable.id === usuarioId ? { ...caso, responsable: { id: yo.id, nombre: yo.nombre } } : caso)
      },
      async invitaciones() {
        await requerirTitular()
        return copia(invitaciones)
      },
      async invitar(correo) {
        await requerirTitular()
        const normalizado = correo.trim().toLowerCase()
        const creada = new Date()
        const invitacion = { id: `inv-${siguiente++}`, correo: normalizado, creada: creada.toISOString(), vence: new Date(creada.getTime() + 7 * 86400_000).toISOString() }
        invitaciones = [invitacion, ...invitaciones.filter((item) => item.correo !== normalizado)]
        return copia(invitacion)
      },
      async cancelarInvitacion(id) {
        await requerirTitular()
        invitaciones = invitaciones.filter((item) => item.id !== id)
      },
    },
    clientes: {
      async listar() {
        await requerirSesion()
        return clientes.map((cliente) => {
          const { id, nombre, cuil, casos, version, creado, modificado } = conCasos(cliente)
          return { id, nombre, ...(cuil ? { cuil } : {}), casos, version, creado, modificado }
        }).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
      },
      async obtener(id) {
        await requerirSesion()
        return conCasos(clienteDe(id))
      },
      async crear(datos) {
        await requerirGuardar()
        cuilLibre(datos.cuil)
        const ahora = new Date().toISOString()
        const cliente = { ...datos, id: `cliente-nuevo-${siguiente++}`, version: 1, creado: ahora, modificado: ahora }
        clientes = [...clientes, cliente]
        return conCasos(cliente)
      },
      async modificar(id, { cambios, version }) {
        await requerirGuardar()
        const cliente = clienteDe(id)
        if (cliente.version !== version) throw new CasosError('CONFLICTO', 'Otra persona del estudio cambió este cliente. Abrilo de nuevo antes de guardar.')
        cuilLibre(cambios.cuil, id)
        const unido = Object.fromEntries(Object.entries({ ...cliente, ...cambios }).filter(([, valor]) => valor !== null)) as typeof cliente
        const actualizado = { ...unido, version: version + 1, modificado: new Date().toISOString() }
        clientes = clientes.map((item) => item.id === id ? actualizado : item)
        casos = casos.map((caso) => caso.cliente?.id === id ? { ...caso, cliente: { id, nombre: actualizado.nombre } } : caso)
        return conCasos(actualizado)
      },
      async borrar(id) {
        await requerirTitular()
        clienteDe(id)
        clientes = clientes.filter((item) => item.id !== id)
        casos = casos.map((caso) => caso.cliente?.id === id ? { ...caso, cliente: null } : caso)
      },
    },
    casos: {
      async listar() {
        await requerirSesion()
        purgarVencidos()
        return copia(susCasos().filter((caso) => !caso.archivado)).sort((a, b) => b.modificado.localeCompare(a.modificado))
      },
      async listarPapelera() {
        await requerirSesion()
        purgarVencidos()
        return copia(susCasos().filter((caso) => caso.archivado))
          .sort((a, b) => fechaReferenciaPapelera(b).localeCompare(fechaReferenciaPapelera(a)))
      },
      async obtener(id) {
        await requerirSesion()
        purgarVencidos()
        return copia(casoDe(id))
      },
      async crear({ nombre, tramite, snapshot, clienteId, reservado = false }) {
        const usuario = await requerirGuardar()
        const ahora = new Date().toISOString()
        const cliente = clientes.find((item) => item.id === clienteId)
        const caso: Caso = {
          id: `caso-nuevo-${siguiente++}`, nombre, tramite, cliente: cliente ? { id: cliente.id, nombre: cliente.nombre } : null, responsable: { id: usuario.id, nombre: usuario.nombre },
          reservado, permisos: { ...TODO, borrar: usuario.rol === 'titular' },
          versiones: snapshotVersions(snapshot), archivado: false, version: 1, creado: ahora, modificado: ahora, snapshot: copia(snapshot),
        }
        casos = [...casos, caso]
        return copia(caso)
      },
      async guardar(id, { snapshot, version, nombre }) {
        await requerirGuardar()
        const caso = casoDe(id, 'editar')
        if (caso.version !== version) throw new CasosError('CONFLICTO', 'Otra persona del estudio cambió este caso. Abrilo de nuevo antes de guardar.')
        const actualizado: Caso = {
          ...caso,
          nombre: nombre?.trim() || caso.nombre,
          snapshot: copia(snapshot),
          versiones: snapshotVersions(snapshot),
          version: caso.version + 1,
          modificado: new Date().toISOString(),
        }
        casos = casos.map((item) => item.id === id ? actualizado : item)
        return copia(actualizado)
      },
      async guardarBorrador(id, { snapshot, version, nombre }) {
        await requerirGuardar()
        const caso = casoDe(id, 'editar')
        if (caso.version !== version) throw new CasosError('CONFLICTO', 'Otra persona del estudio cambió este caso. Abrilo de nuevo antes de guardar.')
        // Como el servidor: cambia el borrador y los resultados quedan los guardados.
        const { resultados } = separar(caso.snapshot)
        const borrador = borradorParaAutoguardar(snapshot, new Set(Object.keys(resultados) as Etapa[]))
        const actualizado: Caso = {
          ...caso, nombre: nombre?.trim() || caso.nombre, snapshot: unir(borrador, resultados), version: caso.version + 1, modificado: new Date().toISOString(),
        }
        casos = casos.map((item) => item.id === id ? actualizado : item)
        return copia(actualizado)
      },
      async modificarFicha(id, { version, cliente_id, responsable_id }) {
        await requerirGuardar()
        const caso = casoDe(id, 'editar')
        if (caso.version !== version) throw new CasosError('CONFLICTO', 'Otra persona del estudio cambió este caso. Abrilo de nuevo antes de guardar.')
        if (responsable_id) casoDe(id, 'gestionar')
        const cliente = cliente_id === undefined ? caso.cliente : cliente_id === null ? null : clienteDe(cliente_id)
        const responsable = cuentas.find((cuenta) => cuenta.id === (responsable_id ?? caso.responsable.id)) ?? caso.responsable
        const actualizado: Caso = {
          ...caso, cliente: cliente && { id: cliente.id, nombre: cliente.nombre }, responsable: { id: responsable.id, nombre: responsable.nombre },
          version: version + 1, modificado: new Date().toISOString(),
        }
        casos = casos.map((item) => item.id === id ? actualizado : item)
        accesos.get(id)?.delete(responsable.id)
        // Quien pasa un caso reservado puede dejar de verlo: la respuesta lo trae igual, como el servidor.
        return copia({ ...actualizado, permisos: permisosDe(actualizado, actual!) })
      },
      async archivar(id, archivado) {
        await requerirSesion()
        casoDe(id, 'archivar')
        const ahora = new Date().toISOString()
        casos = casos.map((item) =>
          item.id === id
            ? { ...item, archivado, modificado: ahora, eliminadoEn: archivado ? ahora : undefined }
            : item,
        )
      },
      async eliminarDefinitivo(id) {
        await requerirSesion()
        casoDe(id, 'borrar')
        casos = casos.filter((item) => item.id !== id)
        accesos.delete(id)
      },
      async accesos(id) {
        await requerirSesion()
        return copia(accesosDe(id))
      },
      async darAcceso(id, usuarioId, nivel) {
        const yo = await requerirSesion()
        const caso = casoDe(id, 'gestionar')
        const personas = accesos.get(id) ?? new Map()
        const persona = cuentas.find((item) => item.id === usuarioId)
        if (nivel && (!persona || persona.rol === 'titular' || persona.id === caso.responsable.id)) {
          throw new CasosError('SOLICITUD_INVALIDA', persona ? `${persona.nombre} ya puede cambiarlo.` : 'El acceso se le da a alguien del estudio.')
        }
        if (!nivel) personas.delete(usuarioId)
        else if (personas.get(usuarioId)?.nivel !== nivel) personas.set(usuarioId, { nivel, otorgadoPor: yo.id, desde: new Date().toISOString() })
        accesos.set(id, personas)
        return copia(accesosDe(id))
      },
      async reservar(id, reservado) {
        await requerirSesion()
        casoDe(id, 'gestionar')
        casos = casos.map((item) => item.id === id ? { ...item, reservado } : item)
        return copia(accesosDe(id))
      },
    },
    // La demostración no sella: un código inventado no se podría verificar, y mostrarlo engañaría.
    constancias: {
      sellado: false,
      async listar() {
        await requerirSesion()
        return []
      },
      // Sin constancias no hay nada que reproducir ni comparar; la portada no ofrece estas acciones.
      async reproducir() {
        await requerirSesion()
        throw new CasosError('NO_ENCONTRADO', 'La demostración no sella cálculos.')
      },
      async comparar() {
        await requerirSesion()
        throw new CasosError('NO_ENCONTRADO', 'La demostración no sella cálculos.')
      },
      async documento() {
        await requerirSesion()
        throw new CasosError('NO_ENCONTRADO', 'La demostración no sella cálculos.')
      },
    },
  }
}
