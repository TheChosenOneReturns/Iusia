# E4-07 · Restaurar una copia y recuperarse de una pérdida

[Issue #541](https://github.com/TheChosenOneReturns/Iusia/issues/541) · [Etapa 4](04-estudio.md) · [Producción](../../backend/README.md#producción) · [Piloto de la etapa 1](piloto-e1-09.md)

Una copia que nadie probó no es una garantía. Este documento dice cómo probarla, qué hacer si se pierde la base y qué falta decidir.

## No es lo mismo

| | Restaurar un caso archivado | Recuperarse de una pérdida |
| --- | --- | --- |
| Qué pasó | Alguien mandó un caso a la papelera | Se perdió o se dañó la base entera |
| Quién lo hace | Quien puede cambiar el caso, desde Iusia | Quien administra el servidor |
| Con qué | El botón **Restaurar** de la papelera | Una copia, las dos claves y `scripts.restaurar` |
| A quién afecta | A ese caso | A todo el estudio y a todos los estudios de esa base |
| Qué se pierde | Nada | Lo guardado después de la copia |

Un caso eliminado de la papelera no se recupera desde Iusia. Volver a una copia por un solo caso haría perder el trabajo posterior de todos.

## Qué hace falta tener

1. **La copia y su ficha** (`iusia-….sqlite3` y `iusia-….sqlite3.json`), fuera del servidor.
2. **`IUSIA_CLAVE_DATOS`**, la que regía cuando se hizo la copia. Sin ella los casos no se pueden leer, y nadie la puede reponer. Al rotar la clave, guardar la anterior mientras haya copias hechas con ella.
3. **`IUSIA_CLAVE_FIRMA`**. Con otra, los códigos ya impresos dejan de verificarse.
4. **La misma versión de Iusia o una posterior.** Una copia de un esquema anterior se actualiza sola.

La copia y las claves van en lugares distintos: juntas, quien se lleve una se lleva todo.

## Ensayo

Se puede hacer con el servicio andando. Restaura en una carpeta temporal, que borra al terminar, y no cambia nada.

```bash
docker exec <contenedor> python -m scripts.respaldo /datos/respaldos/ensayo.sqlite3
docker exec <contenedor> python -m scripts.restaurar /datos/respaldos/ensayo.sqlite3
```

Mejor todavía es hacerlo en otra máquina, con la copia que se guardó afuera y las claves del gestor de secretos: así también se prueba que se pueden encontrar.

| Control | Qué comprueba |
| --- | --- |
| Archivo | Es el mismo que se copió: la huella coincide con la de su ficha |
| Base y esquema | No está dañada, la versión es conocida y ninguna fila apunta a algo que falta |
| Casos y resultados | Cada borrador y cada resultado se abre con la clave, y las constancias que cita existen |
| Permisos | Nadie de otro estudio lleva un caso, tiene un acceso o una tarea, y cada estudio tiene titular |
| Clientes y tareas | Cada ficha y cada tarea se abre |
| Constancias | La cadena completa: orden, enlace, huella, firma y contenido |

Si algo no cierra, sale con código 1 y dice qué. El informe trae identificadores, nunca nombres ni datos de un caso.

## Recuperación

Con Iusia publicada como dice la [guía de despliegue](../guia-despliegue.md#si-se-pierde-la-base), los comandos de los pasos 1 a 4 están ahí.

1. **Detener el servicio.** Si sigue andando, puede escribir sobre lo que se está recuperando.
2. **Mover la base dañada a otra carpeta, sin borrarla,** con sus archivos `-wal` y `-shm`. Puede servir para rescatar lo posterior a la copia. Un `-wal` viejo junto a la base nueva la dañaría: por eso el comando se detiene si encuentra alguno.
3. **Restaurar la última copia buena:**

   ```bash
   docker run --rm -v iusia-datos:/datos -e IUSIA_CLAVE_DATOS=... -e IUSIA_CLAVE_FIRMA=... \
     iusia-backend python -m scripts.restaurar /datos/respaldos/iusia-X.sqlite3 --definitiva
   ```

   Hace la misma revisión que el ensayo. Si algo no cierra, no pone nada: probar con la copia anterior.
4. **Levantar el servicio** y abrir un caso conocido.
5. **Revisar lo que la copia trae de más,** antes de avisar que está listo (la lista de abajo).
6. **Avisar al estudio** de qué hora es la copia y qué hay que volver a cargar.

### Después de volver a una copia

**Lo que no está:** los casos, cambios, tareas y entregas posteriores. Tampoco las constancias: un código impreso después de la copia deja de verificarse, y al guardar otra vez el caso se emite uno distinto. Hay que reemplazar esos documentos.

**Lo que vuelve y no debería.** Iusia no puede saberlo, porque también se perdió el registro:

- integrantes que se habían quitado del estudio;
- accesos que se habían retirado y casos que se habían reservado después;
- casos, clientes y cuentas borrados. Si alguien pidió que se borraran sus datos, hay que borrarlos de nuevo;
- contraseñas anteriores a un cambio.

Por eso la recuperación **cierra todas las sesiones y anula los enlaces y las invitaciones pendientes**. El resto lo revisa el titular de cada estudio.

## Responsables

Los designa el titular. Hasta que estén, no conviene empezar el piloto compartido.

| Función | Quién | Suplente |
| --- | --- | --- |
| Hacer el ensayo mensual y anotarlo | A designar | A designar |
| Decidir que hay una pérdida y restaurar | A designar | A designar |
| Guardar las claves, fuera del servidor | A designar | A designar |
| Avisar al estudio y revisar los accesos | A designar | A designar |

## Registro de ensayos

| Fecha | Entorno | Qué traía la copia | Copiar | Ensayo | Recuperación | Resultado | Quién |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-12-22 | PC de desarrollo, datos ficticios | 65 MB: 2.000 casos con resultado y constancia, 10.000 tareas | 0,9 s | 3,1 s | 3,3 s | Todo bien | claude |
| 2026-12-22 | Chrome y FastAPI locales, dos cuentas | Un caso reservado, uno archivado y una tarea | — | Bien | Bien | Cada persona vio lo mismo que antes | claude |

Los tiempos son del comando. No cuentan darse cuenta de la pérdida, encontrar la copia y las claves ni bajarlas: es lo que más tarda, y solo se mide con un ensayo en el servidor real.

## Qué falta decidir

1. **Cada cuánto se copia.** Es lo máximo que se puede perder. Si se publica con la [guía de despliegue](../guia-despliegue.md), se hace una por hora y se guardan 30 días, salvo que se decida otra cosa.
2. **Dónde se guardan fuera del servidor,** y quién las lleva. Las que quedan en el mismo servidor no sirven si se pierde.
3. **Los responsables** de la tabla.

`python -m scripts.respaldo --controlar <carpeta> --horas 24` sale con código 1 si la última copia es más vieja. Sirve para un cron o un monitor, con el plazo que se decida.

## Pruebas

- `backend/tests/test_restaurar.py`: el ensayo no cambia nada; 18 copias que no sirven se detectan y no se pueden usar; después de una pérdida, cuatro personas ven exactamente lo mismo que antes; una copia de un esquema anterior; las sesiones, los enlaces y las invitaciones; y que no se pisa lo que haya en el lugar de la base.
- `npm run test:clientes`, en `frontend/`: la pérdida completa, desde la pantalla.
- `npm run test:piloto`, recorrido R3.
- El job `imagen` de `backend-ci` hace el ensayo dentro de la imagen de producción en cada PR.

## No verificado

- En un servidor real, ni con una copia traída desde afuera.
- La recuperación con muchas personas trabajando.
