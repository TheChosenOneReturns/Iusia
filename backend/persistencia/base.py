"""Base SQLite: conexión por transacción y esquema versionado con `PRAGMA user_version`."""

import sqlite3
import threading
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

ZONA_ARGENTINA = timezone(timedelta(hours=-3), "ART")
"""Argentina no tiene horario de verano desde 2009: un desplazamiento fijo alcanza."""


def ahora() -> datetime:
    return datetime.now(ZONA_ARGENTINA).replace(microsecond=0)


def hoy(reloj: Callable[[], datetime] = ahora) -> date:
    return reloj().astimezone(ZONA_ARGENTINA).date()


def instante(valor: datetime) -> str:
    """Instante del contrato: ISO 8601 con zona, en hora argentina y al segundo."""
    return valor.astimezone(ZONA_ARGENTINA).replace(microsecond=0).isoformat()


MIGRACIONES: tuple[str | tuple[str, ...], ...] = (
    """
    CREATE TABLE estudios (
        id TEXT PRIMARY KEY,
        nombre TEXT NOT NULL,
        suscripcion_estado TEXT NOT NULL
            CHECK (suscripcion_estado IN ('prueba', 'activa', 'vencida', 'cancelada')),
        suscripcion_vence TEXT NOT NULL,
        creado TEXT NOT NULL
    );
    CREATE TABLE usuarios (
        id TEXT PRIMARY KEY,
        estudio_id TEXT NOT NULL REFERENCES estudios(id),
        nombre TEXT NOT NULL,
        correo TEXT NOT NULL UNIQUE,
        hash_contrasena TEXT NOT NULL,
        rol TEXT NOT NULL CHECK (rol IN ('titular', 'integrante')),
        verificado INTEGER NOT NULL DEFAULT 0,
        creado TEXT NOT NULL,
        desde TEXT NOT NULL
    );
    CREATE INDEX usuarios_estudio ON usuarios(estudio_id);
    CREATE TABLE sesiones (
        hash_token TEXT PRIMARY KEY,
        usuario_id TEXT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
        csrf TEXT NOT NULL,
        creada TEXT NOT NULL,
        vence TEXT NOT NULL
    );
    CREATE INDEX sesiones_usuario ON sesiones(usuario_id);
    CREATE TABLE enlaces (
        hash_token TEXT PRIMARY KEY,
        tipo TEXT NOT NULL CHECK (tipo IN ('verificacion', 'recuperacion')),
        usuario_id TEXT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
        vence TEXT NOT NULL,
        usado INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX enlaces_usuario ON enlaces(usuario_id, tipo);
    CREATE TABLE invitaciones (
        id TEXT PRIMARY KEY,
        estudio_id TEXT NOT NULL REFERENCES estudios(id) ON DELETE CASCADE,
        correo TEXT NOT NULL,
        hash_token TEXT NOT NULL UNIQUE,
        creada TEXT NOT NULL,
        vence TEXT NOT NULL,
        estado TEXT NOT NULL CHECK (estado IN ('pendiente', 'usada', 'cancelada'))
    );
    CREATE INDEX invitaciones_estudio ON invitaciones(estudio_id, estado);
    CREATE TABLE casos (
        id TEXT PRIMARY KEY,
        estudio_id TEXT NOT NULL REFERENCES estudios(id),
        nombre TEXT NOT NULL,
        nombre_busqueda TEXT NOT NULL,
        tramite TEXT NOT NULL,
        responsable_id TEXT NOT NULL REFERENCES usuarios(id),
        archivado INTEGER NOT NULL DEFAULT 0,
        version INTEGER NOT NULL,
        creado TEXT NOT NULL,
        modificado TEXT NOT NULL,
        borrador BLOB
    );
    CREATE INDEX casos_lista ON casos(estudio_id, archivado, modificado DESC, id DESC);
    CREATE TABLE resultados (
        caso_id TEXT NOT NULL REFERENCES casos(id) ON DELETE CASCADE,
        etapa TEXT NOT NULL,
        contenido BLOB NOT NULL,
        version_datos TEXT NOT NULL,
        calculado TEXT NOT NULL,
        guardado_por TEXT NOT NULL REFERENCES usuarios(id),
        PRIMARY KEY (caso_id, etapa)
    );
    """,
    # 2 · Constancias de cálculo (T-59, #197). Una tupla porque los triggers llevan «;» adentro.
    (
        """
        CREATE TABLE constancias (
            id TEXT PRIMARY KEY,
            estudio_id TEXT NOT NULL,
            secuencia INTEGER NOT NULL CHECK (secuencia >= 1),
            caso_id TEXT NOT NULL,
            calculo TEXT NOT NULL,
            creada TEXT NOT NULL,
            calculado_por TEXT,
            version_motor TEXT NOT NULL,
            commit_motor TEXT,
            version_datos TEXT NOT NULL,
            huella_datos TEXT NOT NULL,
            huella_solicitud TEXT NOT NULL,
            huella_respuesta TEXT NOT NULL,
            huella_anterior TEXT NOT NULL,
            huella_registro TEXT NOT NULL,
            firma TEXT NOT NULL,
            UNIQUE (estudio_id, secuencia)
        )
        """,
        "CREATE INDEX constancias_caso ON constancias(caso_id, secuencia DESC)",
        """
        CREATE TABLE constancias_contenido (
            constancia_id TEXT PRIMARY KEY REFERENCES constancias(id),
            caso_id TEXT NOT NULL REFERENCES casos(id) ON DELETE CASCADE,
            contenido BLOB NOT NULL
        )
        """,
        "CREATE INDEX constancias_contenido_caso ON constancias_contenido(caso_id)",
        """
        CREATE TRIGGER constancias_no_se_modifican BEFORE UPDATE ON constancias
        BEGIN
            SELECT RAISE(ABORT, 'Las constancias no se modifican.');
        END
        """,
        """
        CREATE TRIGGER constancias_no_se_borran BEFORE DELETE ON constancias
        BEGIN
            SELECT RAISE(ABORT, 'Las constancias no se borran.');
        END
        """,
        "ALTER TABLE resultados ADD COLUMN constancias TEXT",
    ),
    # 3 · Manifiestos de los datos con que se emitieron constancias (T-62, #205): sin ellos no se
    # sabe qué tablas cambiaron entre dos huellas. No son datos personales.
    """
    CREATE TABLE manifiestos_datos (
        huella TEXT PRIMARY KEY,
        tablas TEXT NOT NULL,
        registrado TEXT NOT NULL
    )
    """,
    # 4 · Ingreso con Google (T-89, #260). El `sub` va como SHA-256: alcanza para encontrarlo. Una
    # cuenta sin contraseña guarda `usuarios.hash_contrasena = ''`, porque la columna es NOT NULL y
    # cambiarla en SQLite obligaría a rehacer la tabla con todas sus claves foráneas.
    """
    CREATE TABLE identidades (
        proveedor TEXT NOT NULL CHECK (proveedor IN ('google')),
        hash_sujeto TEXT NOT NULL,
        usuario_id TEXT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
        vinculada TEXT NOT NULL,
        PRIMARY KEY (proveedor, hash_sujeto),
        UNIQUE (usuario_id, proveedor)
    )
    """,
    # 5 · Documentos de entrega (T-119, #334): la huella de cada PDF o Excel que entregó el
    # servidor, para que cualquiera compruebe un archivo (B-13). No guarda el archivo: la misma
    # constancia lo vuelve a dar idéntico.
    """
    CREATE TABLE documentos_emitidos (
        huella TEXT PRIMARY KEY,
        constancia_id TEXT NOT NULL REFERENCES constancias(id),
        formato TEXT NOT NULL CHECK (formato IN ('pdf', 'xlsx')),
        emitido TEXT NOT NULL
    )
    """,
    # 6 · Clientes con varios casos (T-200, #525). Los casos de antes quedan sin cliente: agruparlos
    # por nombre uniría a dos personas que se llaman igual. `indice_cuil` es un HMAC, no el CUIL.
    """
    CREATE TABLE clientes (
        id TEXT PRIMARY KEY,
        estudio_id TEXT NOT NULL REFERENCES estudios(id),
        nombre TEXT NOT NULL,
        nombre_busqueda TEXT NOT NULL,
        indice_cuil TEXT,
        datos BLOB,
        version INTEGER NOT NULL,
        creado TEXT NOT NULL,
        modificado TEXT NOT NULL,
        UNIQUE (estudio_id, indice_cuil)
    );
    CREATE INDEX clientes_lista ON clientes(estudio_id, nombre_busqueda, id);
    ALTER TABLE casos ADD COLUMN cliente_id TEXT REFERENCES clientes(id) ON DELETE SET NULL;
    CREATE INDEX casos_cliente ON casos(cliente_id)
    """,
    """
    ALTER TABLE casos ADD COLUMN reservado INTEGER NOT NULL DEFAULT 0 CHECK (reservado IN (0, 1));
    CREATE TABLE accesos_caso (
        caso_id TEXT NOT NULL REFERENCES casos(id) ON DELETE CASCADE,
        usuario_id TEXT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
        nivel TEXT NOT NULL CHECK (nivel IN ('lectura', 'edicion')),
        otorgado_por TEXT REFERENCES usuarios(id) ON DELETE SET NULL,
        desde TEXT NOT NULL,
        PRIMARY KEY (caso_id, usuario_id)
    );
    CREATE INDEX accesos_usuario ON accesos_caso(usuario_id)
    """,
    """
    CREATE TABLE tareas (
        id TEXT PRIMARY KEY,
        caso_id TEXT NOT NULL REFERENCES casos(id) ON DELETE CASCADE,
        contenido BLOB NOT NULL,
        responsable_id TEXT REFERENCES usuarios(id) ON DELETE SET NULL,
        vence TEXT,
        origen TEXT CHECK (origen IN ('estudio', 'notificacion', 'turno', 'expediente')),
        puesto_por TEXT REFERENCES usuarios(id) ON DELETE SET NULL,
        puesto_el TEXT,
        hecha_por TEXT REFERENCES usuarios(id) ON DELETE SET NULL,
        hecha_el TEXT,
        version INTEGER NOT NULL,
        creada_por TEXT REFERENCES usuarios(id) ON DELETE SET NULL,
        creada TEXT NOT NULL,
        modificada TEXT NOT NULL,
        CHECK ((vence IS NULL) = (origen IS NULL) AND (vence IS NULL) = (puesto_el IS NULL))
    );
    CREATE INDEX tareas_caso ON tareas(caso_id);
    CREATE INDEX tareas_responsable ON tareas(responsable_id)
    """,
    # 9 · Actividad del estudio (T-209, #537). Lo que se imprimió antes no figura: solo quedaba
    # anotado en el borrador, que va cifrado.
    """
    ALTER TABLE tareas ADD COLUMN tipo TEXT NOT NULL DEFAULT 'tarea'
        CHECK (tipo IN ('tarea', 'revision'));
    CREATE TABLE entregas (
        id TEXT PRIMARY KEY,
        caso_id TEXT NOT NULL REFERENCES casos(id) ON DELETE CASCADE,
        alcance TEXT NOT NULL
            CHECK (alcance IN ('resultado', 'resumen', 'expediente', 'ambos')),
        formato TEXT NOT NULL CHECK (formato IN ('pdf', 'xlsx')),
        version_calculo TEXT,
        por TEXT REFERENCES usuarios(id) ON DELETE SET NULL,
        cuando TEXT NOT NULL
    );
    CREATE INDEX entregas_caso ON entregas(caso_id, cuando)
    """,
    # 10 · Lo que se entregó (T-214, #545): qué resultado y una copia cifrada del caso como estaba.
    # Las entregas de antes quedan sin copia: no se sabe con qué se armaron.
    """
    ALTER TABLE entregas ADD COLUMN seccion TEXT CHECK (seccion IN (
        'haber_inicial', 'retiro_invalidez', 'pension', 'comparativo', 'movilidad', 'liquidacion'));
    ALTER TABLE entregas ADD COLUMN copia BLOB
    """,
)
"""Cada elemento lleva el esquema de una versión a la siguiente. Solo se agregan al final.

Un texto se parte en sentencias por «;»; una tupla ya trae las sentencias separadas.
"""


class Almacen:
    """Abre la base la primera vez que se usa, así importar la app no crea archivos.

    En producción, `crear_app` llama a `preparar`: si la base no se puede abrir o una migración
    falla, el servicio no arranca, en lugar de fallarle a la primera persona que entra.
    """

    def __init__(self, ruta: Path | str):
        self.ruta = Path(ruta)
        self._lista = False
        self._candado = threading.Lock()

    def _conectar(self) -> sqlite3.Connection:
        conexion = sqlite3.connect(self.ruta, timeout=10, isolation_level=None)
        conexion.row_factory = sqlite3.Row
        conexion.execute("PRAGMA foreign_keys = ON")
        return conexion

    def preparar(self) -> None:
        """Crea la base si no existe y la lleva al último esquema."""
        with self._candado:
            if self._lista:
                return
            self.ruta.parent.mkdir(parents=True, exist_ok=True)
            conexion = self._conectar()
            try:
                conexion.execute("PRAGMA journal_mode = WAL")
                version = conexion.execute("PRAGMA user_version").fetchone()[0]
                for numero, migracion in enumerate(MIGRACIONES[version:], start=version + 1):
                    # Sentencia por sentencia: executescript confirmaría a mitad de la migración.
                    conexion.execute("BEGIN IMMEDIATE")
                    sentencias = (
                        migracion if isinstance(migracion, tuple) else _sentencias(migracion)
                    )
                    for sentencia in sentencias:
                        conexion.execute(sentencia)
                    conexion.execute(f"PRAGMA user_version = {numero}")
                    conexion.execute("COMMIT")
            finally:
                conexion.close()
            self._lista = True

    @contextmanager
    def transaccion(self) -> Iterator[sqlite3.Connection]:
        """Transacción de escritura (`BEGIN IMMEDIATE`): confirma al salir o deshace si falla."""
        self.preparar()
        conexion = self._conectar()
        try:
            conexion.execute("BEGIN IMMEDIATE")
            yield conexion
            conexion.execute("COMMIT")
        except BaseException:
            conexion.execute("ROLLBACK")
            raise
        finally:
            conexion.close()

    @contextmanager
    def lectura(self) -> Iterator[sqlite3.Connection]:
        """Solo para leer: no espera a quien esté guardando ni lo hace esperar."""
        self.preparar()
        conexion = self._conectar()
        try:
            conexion.execute("PRAGMA query_only = ON")
            yield conexion
        finally:
            conexion.close()


def _sentencias(script: str) -> list[str]:
    return [s.strip() for s in script.split(";") if s.strip()]
