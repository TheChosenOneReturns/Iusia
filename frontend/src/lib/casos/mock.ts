import haberEjemplo from './haberEjemplo.json'
import { CasosError, snapshotVersions, type Caso, type Repositorio, type Rol, type Sesion, type Usuario } from './types'

/**
 * Repositorio en memoria (DESIGN.md §3.7): cuentas y casos ficticios, con una latencia simulada para ver los
 * estados de carga. Los casos viven solo en memoria. Las credenciales de prueba son las de `MOCK_CUENTA`,
 * también en el e2e del recorrido con cuenta.
 */

export const MOCK_CUENTA = { correo: 'laura@ejemplo.test', contrasena: 'iusia-demo-2026' }
/** Id de la cuenta de prueba: los tests arrancan con la sesión recordada de esta cuenta. */
export const ID_CUENTA_DEMO = 'usr-01'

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

type Cuenta = Usuario & { contrasena: string; rol: Rol }

const solicitudEjemplo = {
  periodo_alta: '2026-11', fecha_cese: '2026-10-31', prestacion: 'jubilacion_ordinaria', criterio_actualizacion: 'oficial',
  afiliado: { sexo: 'varon', fecha_nacimiento: '1961-05-20' },
}

const serviciosEjemplo = [
  { id: 0, desde: '1984-07-15', hasta: '1994-07-14', tipo: 'dependencia', con_aportes: true },
  { id: 1, desde: '2001-11-01', hasta: '2026-10-31', tipo: 'dependencia', con_aportes: true },
]

function wizardFields(promedio: string) {
  return {
    'carga.paso': 3,
    'carga.datos': solicitudEjemplo,
    'carga.servicios': serviciosEjemplo,
    'carga.modo': 'simulacion',
    'carga.promedio': promedio,
  }
}

function seed(responsable: Usuario): Caso[] {
  const base = { responsable: { id: responsable.id, nombre: responsable.nombre }, archivado: false, version: 1 }
  const calculado = { ...haberEjemplo }
  const anterior = { ...haberEjemplo, version_datos: '2026-10' }
  const casos: Omit<Caso, 'versiones'>[] = [
    {
      ...base, id: 'caso-borrador', nombre: 'Gómez Ficticia, Ana', tramite: 'jubilacion_ordinaria',
      creado: '2026-11-30T09:12:00-03:00', modificado: '2026-12-01T16:20:00-03:00',
      snapshot: { fields: { ...wizardFields(''), 'carga.paso': 1 }, stages: {} },
    },
    {
      ...base, id: 'caso-calculado', nombre: 'Pérez Ficticio, Juan', tramite: 'jubilacion_ordinaria',
      creado: '2026-11-28T10:15:00-03:00', modificado: '2026-12-02T11:40:00-03:00',
      snapshot: {
        fields: { ...wizardFields('2000000.00'), 'haber.calculo': { result: calculado } },
        stages: {
          carga: { at: '2026-12-02T11:39:00-03:00', path: '/caso' },
          haber: { at: '2026-12-02T11:40:00-03:00', path: '/haber-inicial', versionDatos: calculado.version_datos },
        },
      },
    },
    {
      ...base, id: 'caso-desactualizado', nombre: 'Rodríguez Ficticio, Marta', tramite: 'jubilacion_ordinaria',
      creado: '2026-10-20T08:30:00-03:00', modificado: '2026-10-21T12:05:00-03:00',
      snapshot: {
        fields: { ...wizardFields('1850000.00'), 'haber.calculo': { result: anterior } },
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
  const titular: Cuenta = { id: ID_CUENTA_DEMO, nombre: 'Laura Ficticia', ...MOCK_CUENTA, rol: 'titular' }
  const cuentas: Cuenta[] = [titular, { id: 'usr-02', nombre: 'Tomás Ficticio', correo: 'tomas@ejemplo.test', contrasena: 'x', rol: 'integrante' }]
  let casos = seed(titular)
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

  function aSesion(cuenta: Cuenta): Sesion {
    return {
      usuario: { id: cuenta.id, nombre: cuenta.nombre, correo: cuenta.correo },
      estudio: { id: 'est-01', nombre: 'Estudio Ficticio', integrantes: cuentas.length },
      rol: cuenta.rol,
      suscripcion: { estado: 'prueba', vence: '2027-01-31' },
      vence: new Date(Date.now() + 8 * 3600_000).toISOString(),
    }
  }

  const copia = <T>(value: T): T => structuredClone(value)

  return {
    sesion: {
      async ingresar(correo, contrasena) {
        await espera()
        const cuenta = cuentas.find((item) => item.correo === correo.trim().toLowerCase() && item.contrasena === contrasena)
        if (!cuenta) throw new CasosError('CREDENCIALES_INVALIDAS', 'El correo o la contraseña no coinciden.')
        actual = cuenta
        vencida = false
        recordada.guardar(cuenta.id)
        return aSesion(cuenta)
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
      async crearCuenta({ nombre, correo, contrasena }) {
        await espera()
        if (cuentas.some((item) => item.correo === correo.trim().toLowerCase())) {
          throw new CasosError('CUENTA_EXISTENTE', 'No pudimos crear la cuenta con ese correo. Probá ingresar o recuperar la contraseña.')
        }
        cuentas.push({ id: `usr-${cuentas.length + 1}`, nombre, correo: correo.trim().toLowerCase(), contrasena, rol: 'integrante' })
      },
      async recuperar() {
        await espera()
      },
      vencer() {
        if (actual) vencida = true
      },
    },
    casos: {
      async listar() {
        await requerirSesion()
        return copia(casos.filter((caso) => !caso.archivado)).sort((a, b) => b.modificado.localeCompare(a.modificado))
      },
      async obtener(id) {
        await requerirSesion()
        const caso = casos.find((item) => item.id === id)
        if (!caso) throw new CasosError('NO_ENCONTRADO', 'No encontramos ese caso.')
        return copia(caso)
      },
      async crear({ nombre, tramite, snapshot }) {
        const usuario = await requerirSesion()
        const ahora = new Date().toISOString()
        const caso: Caso = {
          id: `caso-nuevo-${siguiente++}`, nombre, tramite, responsable: { id: usuario.id, nombre: usuario.nombre },
          versiones: snapshotVersions(snapshot), archivado: false, version: 1, creado: ahora, modificado: ahora, snapshot: copia(snapshot),
        }
        casos = [...casos, caso]
        return copia(caso)
      },
      async guardar(id, { snapshot, version }) {
        await requerirSesion()
        const caso = casos.find((item) => item.id === id)
        if (!caso) throw new CasosError('NO_ENCONTRADO', 'No encontramos ese caso.')
        if (caso.version !== version) throw new CasosError('CONFLICTO', 'Otra persona del estudio cambió este caso. Abrilo de nuevo antes de guardar.')
        const actualizado: Caso = {
          ...caso, snapshot: copia(snapshot), versiones: snapshotVersions(snapshot), version: caso.version + 1, modificado: new Date().toISOString(),
        }
        casos = casos.map((item) => item.id === id ? actualizado : item)
        return copia(actualizado)
      },
      async archivar(id, archivado) {
        await requerirSesion()
        casos = casos.map((item) => item.id === id ? { ...item, archivado } : item)
      },
      async integrantes() {
        await requerirSesion()
        return cuentas.map(({ id, nombre, correo, rol }) => ({ id, nombre, correo, rol }))
      },
    },
  }
}
