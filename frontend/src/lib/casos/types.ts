import type { components } from '../../api/schema'
import type { CaseStages } from '../caso/caseStore'
import type { Calculo, SellosDelCaso } from './resultados'

/**
 * Sesión, estudios y casos guardados con los nombres de `contracts/openapi.yaml` (T-33 y T-35). La variante `api`
 * habla con el backend; el `mock` imita el contrato en memoria. Si algo de acá difiere del contrato, gana el
 * contrato (DESIGN.md §3.7).
 */

export type Rol = 'titular' | 'integrante'

export interface Usuario {
  id: string
  nombre: string
  correo: string
}

export type EstadoSuscripcion = 'prueba' | 'activa' | 'vencida' | 'cancelada'

/** Cómo ingresa la persona (contrato T-88, `Sesion.metodos`). */
export type MetodoIngreso = 'contrasena' | 'google'

export interface Sesion {
  usuario: Usuario
  estudio: { id: string; nombre: string; integrantes: number }
  rol: Rol
  suscripcion: { estado: EstadoSuscripcion; vence: string }
  vence: string
  metodos: MetodoIngreso[]
}

/** Una cuenta creada con Google no tiene contraseña hasta que crea una. */
export function tieneContrasena(sesion: Sesion | null) {
  return Boolean(sesion?.metodos.includes('contrasena'))
}

/** Con la suscripción vencida o cancelada se lee, pero no se guarda (decisión del humano, 2026-12-03). */
export function puedeGuardar(sesion: Sesion | null) {
  return !sesion || (sesion.suscripcion.estado !== 'vencida' && sesion.suscripcion.estado !== 'cancelada')
}

export type Tramite = 'jubilacion_ordinaria' | 'retiro_invalidez' | 'pension' | 'movilidad' | 'liquidacion'

/** Lo que el caso guarda del estado en memoria: los campos de cada pantalla y las etapas del hilo. */
export interface CaseSnapshot {
  fields: Record<string, unknown>
  stages: CaseStages
}

export type EstadoCaso = 'borrador' | 'calculado' | 'desactualizado'
/** Por qué un caso activo pide atención, o qué se hizo con él (contrato T-208). La regla vive en el servidor. */
export type SenalCaso = components['schemas']['SenalCaso']

/** El cliente de un caso: lo justo para nombrarlo (contrato T-199). */
export type ClienteCitado = components['schemas']['ClienteCitado']
/** Un cliente en la lista: con su CUIL, si está cargado, y cuántos casos activos tiene. */
export type ClienteResumen = components['schemas']['ClienteResumen']
/** La ficha del cliente, con sus datos de contacto. */
export type Cliente = components['schemas']['Cliente']
export type DatosDelCliente = components['schemas']['ClienteCreacion']
/** Solo lo que cambia; `null` vacía un dato. */
export type CambiosDelCliente = components['schemas']['ClienteModificacion']

/** Lo que la persona de la sesión puede hacer con un caso que ve (contrato T-202). La regla vive en el servidor. */
export type PermisosCaso = components['schemas']['PermisosCaso']
export type NivelAcceso = components['schemas']['NivelAcceso']
/** Quién lleva el caso, si es reservado y los accesos que se dieron. El titular no figura: puede todo. */
export type AccesosCaso = components['schemas']['AccesosCaso']

/** Una tarea de un caso; con fecha, es un vencimiento (contrato T-205). La fecha trae quién la puso y de dónde sale. */
export type Tarea = components['schemas']['Tarea']
export type DatosDeTarea = components['schemas']['TareaCreacion']
/** Solo lo que cambia; `null` vacía un dato. */
export type CambiosDeTarea = components['schemas']['TareaModificacion']
export type VencimientoEntrada = components['schemas']['VencimientoEntrada']
export type OrigenFecha = components['schemas']['OrigenFecha']
/** Dónde va la tarea en la agenda. La calcula el servidor con la fecha de hoy en Argentina. */
export type SituacionTarea = components['schemas']['SituacionTarea']
export type ListaTareas = components['schemas']['ListaTareas']
export type TareasDelCaso = components['schemas']['TareasDelCaso']

/** Quién imprimió o descargó qué de un caso y cuándo (contrato T-208). Si es `recuperable`, se puede abrir (T-213). */
export type Entrega = components['schemas']['Entrega']
export type DatosDeEntrega = components['schemas']['EntregaCreacion']
/** Una entrega con el caso como estaba al generarla. Sin `caso`, es anterior a que el servidor guardara una copia. */
export interface EntregaAbierta extends Entrega {
  recomendacion?: string
  caso?: { nombre: string; cliente: string | null; estudio: string; snapshot: CaseSnapshot; sellos: SellosDelCaso }
}
export type EntregasDelCaso = components['schemas']['EntregasDelCaso']

/** Lo que se cambia de un caso sin tocar su contenido: de quién es y quién lo lleva. */
export interface CambiosDeFicha {
  cliente_id?: string | null
  responsable_id?: string
}

export interface CasoResumen {
  id: string
  nombre: string
  tramite: Tramite
  cliente: ClienteCitado | null
  responsable: { id: string; nombre: string }
  /** Solo lo ven quien lo lleva, el titular y las personas con acceso (E4-02). */
  reservado: boolean
  permisos: PermisosCaso
  /** Lo informa la API en cada lectura. El mock no lo trae y se calcula con `caseState`. */
  estado?: EstadoCaso
  /** Las calcula la API en cada lectura; el mock las imita. Contarlas da siempre los casos que la persona ve. */
  senales: SenalCaso[]
  /** Versión de datos de cada resultado guardado. */
  versiones: string[]
  archivado: boolean
  /** Fecha ISO en que se movió a la papelera (en memoria o derivada); nunca va a localStorage. */
  eliminadoEn?: string
  version: number
  creado: string
  modificado: string
  /** En la lista de la API solo trae las etapas; el caso completo se pide con `casos.obtener`. */
  snapshot: CaseSnapshot
}

export interface Caso extends CasoResumen {
  /** Las constancias que respaldan cada etapa guardada (T-58). El mock no sella: no las trae. */
  sellos?: SellosDelCaso
}

/** Una constancia de la cuenta corriente del caso (contrato T-58, `Constancia`), sin solicitud ni respuesta. */
export interface Constancia {
  id: string
  codigo_verificacion: string
  verificacion_url: string
  calculo: Calculo
  secuencia: number
  creada: string
  calculado_por: { id: string; nombre: string } | null
  version_motor: string
  commit: string | null
  version_datos: string
  huella_datos: string
  huella_registro: string
}

/** Una constancia vuelta a correr con el motor y los datos actuales (contrato T-61, `ReproduccionConstancia`). */
export type Reproduccion = components['schemas']['ReproduccionConstancia']

/** Lo que cambia entre dos constancias del mismo caso (contrato T-61, `DiferenciasConstancias`). */
export type Diferencias = components['schemas']['DiferenciasConstancias']

export interface Integrante extends Usuario {
  rol: Rol
  desde?: string
}

export interface Invitacion {
  id: string
  correo: string
  creada: string
  vence: string
}

export interface InvitacionRecibida {
  correo: string
  estudio: string
  invita: string
  vence: string
}

export type CasosErrorCode =
  | 'SIN_SESION'
  | 'SESION_VENCIDA'
  | 'CREDENCIALES_INVALIDAS'
  | 'CUENTA_SIN_VERIFICAR'
  | 'CONTRASENA_INCORRECTA'
  | 'CONFIRMACION_INCORRECTA'
  | 'REINGRESO_REQUERIDO'
  | 'VENTANA_BLOQUEADA'
  | 'CSRF_INVALIDO'
  | 'SIN_PERMISO'
  | 'SUSCRIPCION_VENCIDA'
  | 'NO_ENCONTRADO'
  | 'CONFLICTO'
  | 'ENLACE_VENCIDO'
  | 'PRECONDICION_REQUERIDA'
  | 'DEMASIADOS_INTENTOS'
  | 'SOLICITUD_INVALIDA'
  | 'SIN_CONEXION'
  | 'NO_DISPONIBLE'

export class CasosError extends Error {
  /** El caso como quedó cuando un guardado se cortó a la mitad: ya tiene otra versión en el servidor (E1-06). */
  avance?: Caso

  constructor(readonly codigo: CasosErrorCode | (string & {}), mensaje: string, readonly reintentarEn?: number) {
    super(mensaje)
  }
}

export interface Repositorio {
  sesion: {
    ingresar(correo: string, contrasena: string): Promise<Sesion>
    actual(): Promise<Sesion | null>
    salir(): Promise<void>
    /** Responde siempre con el mismo aviso, exista o no la cuenta: el resto sigue por correo. */
    crearCuenta(datos: { nombre: string; correo: string; contrasena: string; invitacion?: string }): Promise<string>
    recuperar(correo: string): Promise<void>
    reenviarVerificacion(correo: string): Promise<void>
    /** Verifica el correo con el token del enlace y abre la sesión. */
    verificar(token: string): Promise<Sesion>
    restablecer(token: string, contrasena: string): Promise<void>
    leerInvitacion(token: string): Promise<InvitacionRecibida>
    /** Una cuenta que ya existe se suma al estudio que la invitó. */
    aceptarInvitacion(token: string): Promise<Sesion>
    /** Solo el mock: vence la sesión para probar el reingreso sin pérdida. */
    vencer?(): void
  }
  /** Ingreso con Google (contrato T-88): el servidor hace el viaje y deja la misma sesión por cookie. */
  google: {
    /** Si el servidor lo tiene configurado (`GET /v1/cuentas/metodos`). Sin eso, no hay botón. */
    disponible(): Promise<boolean>
    /**
     * Sin `ventana`, el navegador se va a Google y vuelve a `volver`: la promesa no se resuelve. Con `ventana`, Google
     * se abre aparte, así la pantalla no se recarga (el reingreso no pierde lo cargado), y resuelve con la sesión nueva.
     * El mock abre enseguida la sesión de una cuenta ficticia.
     */
    ingresar(opciones: { volver: string; correo?: string; ventana?: boolean; cancelar?: AbortSignal }): Promise<Sesion>
  }
  cuenta: {
    modificar(nombre: string): Promise<Usuario>
    /** Sin `actual`, una cuenta sin contraseña crea la primera. */
    cambiarContrasena(actual: string | null, nueva: string): Promise<void>
    darDeBaja(confirmacion: Confirmacion): Promise<void>
  }
  estudio: {
    renombrar(nombre: string): Promise<string>
    integrantes(): Promise<Integrante[]>
    quitar(usuarioId: string): Promise<void>
    invitaciones(): Promise<Invitacion[]>
    invitar(correo: string): Promise<Invitacion>
    cancelarInvitacion(id: string): Promise<void>
    /** `false` en el mock: la demostración no guarda nada en un servidor. */
    exportable: boolean
    /** Todo lo que guardó el estudio, en un ZIP (T-231). Solo el titular. */
    exportar(confirmacion: Confirmacion): Promise<{ archivo: Blob; nombre: string }>
  }
  clientes: {
    /** Todos los del estudio, por nombre. */
    listar(): Promise<ClienteResumen[]>
    obtener(id: string): Promise<Cliente>
    crear(datos: DatosDelCliente): Promise<Cliente>
    modificar(id: string, datos: { cambios: CambiosDelCliente; version: number }): Promise<Cliente>
    /** Solo el titular. Sus casos quedan sin cliente. */
    borrar(id: string): Promise<void>
  }
  casos: {
    listar(): Promise<CasoResumen[]>
    listarPapelera(): Promise<CasoResumen[]>
    obtener(id: string): Promise<Caso>
    /** Con `clienteId`, queda vinculado; si ese cliente ya no está en el estudio, se crea sin cliente. */
    crear(datos: { nombre: string; tramite: Tramite; snapshot: CaseSnapshot; clienteId?: string; reservado?: boolean }): Promise<Caso>
    guardar(id: string, datos: { snapshot: CaseSnapshot; version: number; nombre?: string }): Promise<Caso>
    /** Solo el borrador, sin sellar resultados: lo usa el autoguardado de la carga (T-65). Con `nombre`, lo renombra. */
    guardarBorrador(id: string, datos: { snapshot: CaseSnapshot; version: number; nombre?: string }): Promise<Caso>
    /** El cliente o el responsable (T-201). No cambia el borrador, los resultados ni las constancias. */
    modificarFicha(id: string, datos: CambiosDeFicha & { version: number }): Promise<Caso>
    archivar(id: string, archivado: boolean): Promise<void>
    eliminarDefinitivo(id: string): Promise<void>
    /** Quién ve y quién cambia el caso. Dar, quitar y reservar no cambian su versión (T-202). */
    accesos(id: string): Promise<AccesosCaso>
    /** Con `null`, le quita el acceso. */
    darAcceso(id: string, usuarioId: string, nivel: NivelAcceso | null): Promise<AccesosCaso>
    reservar(id: string, reservado: boolean): Promise<AccesosCaso>
  }
  tareas: {
    /** Todas las pendientes de los casos activos que ve la persona, por vencimiento (T-205). */
    pendientes(): Promise<TareasDelCaso>
    /** Las hechas, de la última a la primera, de a una página. */
    hechas(filtro: { responsable?: string; sinResponsable?: boolean; cursor?: string }): Promise<ListaTareas>
    /** Las de un caso: primero las pendientes y después las hechas. */
    delCaso(casoId: string): Promise<TareasDelCaso>
    crear(casoId: string, datos: DatosDeTarea): Promise<Tarea>
    modificar(id: string, datos: { cambios: CambiosDeTarea; version: number }): Promise<Tarea>
    /** La puede marcar quien cambia el caso y también su responsable. Con `false`, la reabre. */
    completar(id: string, hecha: boolean): Promise<Tarea>
    borrar(id: string): Promise<void>
  }
  entregas: {
    /** Las 50 más recientes, la última primero. */
    delCaso(casoId: string): Promise<EntregasDelCaso>
    /**
     * Solo de un caso con resultados guardados. Repetirla enseguida devuelve la misma. Con `version`, falla con
     * `CONFLICTO` si el caso ya cambió: la copia no sería lo que se imprimió.
     */
    registrar(casoId: string, datos: DatosDeEntrega, version?: number): Promise<Entrega>
    /** Lo que se entregó, tal como estaba (T-213). */
    abrir(casoId: string, entregaId: string): Promise<EntregaAbierta>
  }
  constancias: {
    /** `false` en el mock: la demostración no sella cálculos ni tiene códigos que se puedan verificar. */
    sellado: boolean
    /** La cuenta corriente del caso, de la más nueva a la más vieja. */
    listar(casoId: string): Promise<Constancia[]>
    /** Vuelve a correr una constancia con el motor y los datos actuales; no emite otra (T-61). */
    reproducir(casoId: string, constanciaId: string): Promise<Reproduccion>
    /** Qué cambia de la constancia `a` a la `b`, del mismo caso y del mismo cálculo (T-61). */
    comparar(casoId: string, a: string, b: string): Promise<Diferencias>
    /** El documento de entrega que arma el servidor: el PDF/A sellado o el Excel con fórmulas (T-118). */
    documento(casoId: string, constanciaId: string, formato: FormatoDocumento): Promise<DocumentoDescargado>
  }
}

/** Versiones de datos de los resultados guardados en un snapshot. */
export function snapshotVersions(snapshot: CaseSnapshot) {
  return [...new Set(Object.values(snapshot.stages).flatMap((stage) => stage?.versionDatos ? [stage.versionDatos] : []))]
}

/**
 * Estado del caso para la lista y la portada. Con el backend real lo informa la API; con el mock se compara la
 * versión de cada resultado con la de /v1/salud. Es una comparación de texto (`AAAA-MM`), no un cálculo.
 */
export function caseState(caso: Pick<CasoResumen, 'versiones' | 'estado'>, vigente?: string) {
  if (caso.estado) return caso.estado
  if (caso.versiones.length === 0) return 'borrador' as const
  if (vigente && caso.versiones.some((version) => version < vigente)) return 'desactualizado' as const
  return 'calculado' as const
}

export type FormatoDocumento = 'pdf' | 'xlsx'

/** Que quien pide es la persona de la cuenta (T-88): su contraseña o, si no tiene, el correo de la cuenta. */
export type Confirmacion = { contrasena: string } | { correo: string }

/** Un documento descargado: el archivo, su nombre y la huella con que el servidor lo registró para verificarlo. */
export type DocumentoDescargado = { archivo: Blob; nombre: string; huella: string | null }
