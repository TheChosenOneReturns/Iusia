# Guía: publicar Iusia en un servidor con https

> Para el humano. Deja Iusia en un dominio propio, con la presentación en la entrada, cuentas y casos guardados, https y copias automáticas. Es la tarea T-224 (#561) y cubre B-01 a B-03 de la [guía del backend](guia-backend-lanzamiento.md).

Publicar y actualizar es el mismo comando: `sh despliegue/publicar.sh`. Lo que hace se prueba en cada PR (`despliegue-ci`).

## 1. Qué hay que decidir y conseguir

| Qué | Cómo elegirlo |
| --- | --- |
| **Un servidor** | Una máquina virtual con Linux (Ubuntu o Debian), una sola, con 4 GB de memoria (construir una versión pide más de 1 GB, con Iusia andando) y 20 GB de disco. Conviene en São Paulo o Buenos Aires, si el proveedor tiene |
| **Un dominio** | Por ejemplo, `iusia.com.ar`. Sirve para la presentación y para la plataforma. En el DNS, un registro `A` con la IP del servidor |
| **Un servicio de correo** | Manda los enlaces para verificar la cuenta, recuperar la contraseña e invitar. Tiene que dar SMTP con STARTTLS (puerto 587) y permitir verificar el dominio, para que los correos no caigan en spam |
| **Dónde guardar las claves** | Un gestor de contraseñas, fuera del servidor. Sin `IUSIA_CLAVE_DATOS`, nadie puede volver a leer los casos |
| **Quién se ocupa de las copias** | La tabla de responsables de [restaurar una copia](plan-maestro/restauracion-e4-07.md#responsables) |

En el servidor tienen que estar abiertos los puertos 80 y 443, y el 22 solo para quien lo administra.

## 2. Publicar por primera vez

En el servidor, con [Docker](https://docs.docker.com/engine/install/) instalado (versión 25 o posterior) y un usuario que pueda usarlo:

```bash
git clone https://github.com/TheChosenOneReturns/Iusia.git iusia
cd iusia
sh despliegue/publicar.sh
```

La primera vez no publica: deja `despliegue/.env` con las dos claves ya generadas. Entonces:

1. Abrí `despliegue/.env` y completá el dominio y el correo. El archivo explica cada dato.
2. Copiá las dos claves a tu gestor de contraseñas. No las mandes por correo ni por chat.
3. Volvé a correr el comando:

   ```bash
   sh despliegue/publicar.sh
   ```

Tarda unos minutos: construye todo, lo levanta y comprueba que `https://tu-dominio` responda. El certificado lo pide y lo renueva solo.

Para «Continuar con Google», completá las dos variables opcionales siguiendo la [guía de Google](guia-ingreso-google.md). La dirección de retorno es `https://tu-dominio/v1/cuentas/google/retorno`.

**Después de publicar,** probá el correo. Si falla, dice qué dato revisar:

```bash
docker compose -f despliegue/compose.yaml exec api python -m scripts.probar_correo tu@correo
```

Si llegó, creá tu cuenta desde la página.

## 3. Actualizar

```bash
git pull
sh despliegue/publicar.sh
```

Hace una copia de la base antes de cambiar nada. Iusia deja de responder unos segundos. Quien tenga una pestaña abierta puede seguir trabajando.

**Hay que actualizar también cuando se mergea un PR de datos** (la tasa pasiva, el IPC, los montos de ANSES): las tablas viajan con la versión.

**Volver atrás.** Con el commit que andaba:

```bash
git switch --detach <commit>
sh despliegue/publicar.sh
```

Si la versión nueva había cambiado la estructura de la base y la anterior no arranca, hay que [volver a la copia](plan-maestro/restauracion-e4-07.md#recuperación) que se hizo al actualizar. Se pierde lo guardado después. Para volver a la última versión, `git switch main` y el mismo comando.

## 4. Las copias

Se hace una por hora en el servidor. Quedan todas las de los últimos dos días y una por día de los últimos 30. Se cambia en `despliegue/.env`.

**Eso no alcanza.** Si se pierde el servidor, se pierden también las copias. Hay que llevarlas a otro lugar, todos los días:

```bash
docker compose -f despliegue/compose.yaml cp copias:/datos/respaldos ./despliegue/respaldos
```

Las copias van cifradas en lo que es de los casos y los clientes. Los nombres de los casos y los correos de las cuentas no: tratarlas como información confidencial, y nunca guardarlas junto a las claves.

Una vez por mes, [ensayar la restauración](plan-maestro/restauracion-e4-07.md#ensayo):

```bash
docker compose -f despliegue/compose.yaml exec copias sh -c 'python -m scripts.restaurar "$(ls /datos/respaldos/*.sqlite3 | tail -n 1)"'
```

### Si se pierde la base

Leé antes [qué se pierde y qué revisar después](plan-maestro/restauracion-e4-07.md#recuperación). Con `X`, la última copia buena:

```bash
docker compose -f despliegue/compose.yaml stop web copias api
docker compose -f despliegue/compose.yaml run --rm --no-deps api sh -c 'd=/datos/danada-$(date +%s) && mkdir $d && mv /datos/iusia.sqlite3* $d/'
docker compose -f despliegue/compose.yaml run --rm --no-deps api python -m scripts.restaurar /datos/respaldos/iusia-X.sqlite3 --definitiva
docker compose -f despliegue/compose.yaml up --detach --wait
```

Si la copia estaba fuera del servidor, primero traela: `docker compose -f despliegue/compose.yaml cp iusia-X.sqlite3 copias:/datos/respaldos/`, y lo mismo con su ficha `.json`.

## 5. Saber si anda

| Qué mirar | Cómo |
| --- | --- |
| Que responda | `https://tu-dominio/v1/salud`. Conviene un servicio gratuito que lo consulte y avise por correo |
| Que los datos estén al día | En esa misma respuesta, `estado: degradado` quiere decir que una tabla venció |
| Que se hagan las copias | `docker compose -f despliegue/compose.yaml ps`: si `copias` dice `unhealthy`, la última tiene más de tres horas |
| Qué pasó | `docker compose -f despliegue/compose.yaml logs --since 1h` |

El registro de la API no guarda nombres, correos, direcciones IP ni nada de los casos. Cuando algo falla, el detalle del error puede incluir la dirección IP o el correo de quien lo pidió: no publicarlo tal cual.

## 6. Cómo queda armado

```text
navegador ──https──▶ web (Caddy) ──▶ la presentación (/, /funciones/, /trazabilidad/…)
                          ├──▶ la plataforma (/ingresar, /inicio, /casos…)
                          │
                          └── /v1 ──▶ api (un solo proceso) ──▶ base cifrada (volumen «datos»)
                                                                     ▲
                                                    copias, cada hora┘
```

- **La presentación y la plataforma, juntas.** En la entrada está la presentación (`sitio/`), que lleva a la plataforma. Los buscadores ven solo la presentación. Para publicarla en otro dominio: [sitio/README.md](../sitio/README.md#publicarlo).
- **Un solo dominio.** La sesión no se comparte con ningún otro sitio, y la API no se ve desde afuera más que por el proxy.
- **Los cálculos son para quien tiene cuenta.** Sin ingresar, la API contesta 401. Lo que comprueba un tercero sigue abierto: las constancias, y los montos, índices y criterios publicados.
- **Los límites son por persona.** La API toma la dirección que informa el proxy, y quien entra no la puede inventar.
- **El navegador solo ejecuta lo de Iusia.** La política de seguridad no deja cargar código de otro sitio ni mandar datos afuera, tampoco a los procesos que leen los PDF y las fotos.
- **Un solo servidor.** La base es un archivo y los límites viven en memoria. Para más de uno hace falta otra base (B-29).

## 7. Lo que falta antes de abrirlo a cualquiera

Para un piloto con personas conocidas alcanza con lo de arriba. Para abrirlo al público falta, y no está resuelto acá:

- **Términos, política de privacidad y registro de la base** (B-09), con un abogado. También cuánto tiempo se guarda cada cosa.
- **Cobro de la suscripción** (B-08): hoy se cambia a mano.
- **Dictamen de los criterios** (#15).
