# Automatizador de altas y renovaciones — Fase 3 (código y documentación)

Estado: **código escrito y revisado solo sintácticamente. Nada se ha ejecutado, instalado ni activado.** Esperando la revisión de Ale. La Fase 4 (puesta en marcha) necesita su aprobación expresa y por separado.

## 1. Qué se entrega

| Archivo | Qué es | Estado |
|---|---|---|
| `tools/Codigo_Socios_Altas.gs` | Motor completo: altas, renovaciones, HMAC, incidencias, recuperación por fases, control de pagos, borradores de bienvenida, detección de respuestas editadas, marcas pendientes de sincronización | Nuevo. Bloqueado con `const ACTIVADO = false` |
| `tools/gestion-socios-adaptado.gs` | Propuesta de script nocturno adaptado (sin avisos A/B) | Nuevo. **No sustituye** al actual |
| `tools/copias-seguridad/gestion-socios.2026-11-23.gs` | Copia de seguridad del script nocturno que funciona hoy | Idéntica byte a byte (SHA-256 verificado) |
| `tools/gestion-socios.gs` | Script nocturno en funcionamiento | **Intacto** |
| `tools/pruebas-fase3.gs` | Pruebas específicas de la lógica nueva, solo sobre copias | Nuevo. Ejecutado solo sobre copias (ver 5b); limpieza terminada |
| `docs/automatizacion-socios.md`, `docs/fase2-pruebas.md` | Documentación anterior | Sin cambios |

Garantías de seguridad del código (comprobables leyendo el archivo):
- `ACTIVADO = false`: `inicializar`, `ciclo`, `resolverIncidencia` e `instalarDisparador` lanzan error mientras no se cambie a `true`. Solo `estado()` funciona (lectura).
- No hay `MailApp` ni `sendEmail`. El único correo posible es `GmailApp.createDraft` (borradores), nunca envío.
- `BIENVENIDA_ACTIVA = false`: aunque se active el motor, no crea borradores de bienvenida hasta aprobar el texto.
- Los registros (`Logger.log`) nunca incluyen nombres, documentos, correos ni marcas temporales.
- Solo se guarda el HMAC del documento (secreto en `ScriptProperties`); nunca el documento. Excel 1 columna E no se toca con documentos.

## 2. Reglas del motor (definitivas)

1. HMAC conocido → se recupera el número de socio y se comprueba que nombre+apellidos normalizados coinciden. Si no: incidencia `DISCREPANCIA_DOC_NOMBRE`.
2. HMAC desconocido pero nombre+apellidos ya existen → incidencia `NOMBRE_COINCIDENTE` (no se crea nada).
3. Sin HMAC y sin coincidencia de nombre → alta automática.
4. El correo compartido nunca es criterio de duplicado. Sin coincidencias aproximadas.
5. Numeración: 337–365 reservados; nuevas altas desde 366; honoríficos ≥ 1000 no cuentan.
6. Fila libre en Excel 2: B:E sin valores ni fórmulas y A sin fórmula.

## 3. Flujo de una respuesta

`leída → asignado → excel1 → excel2 → completada`. Cada fase se guarda antes de pasar a la siguiente, de modo que una interrupción se reanuda sin duplicar números ni filas. Claves de estado (ScriptProperties): `SECRET`, `T0`, `MAXNUM`, `NINC`, `OP:<id>`, `INC:<id>`, `H:<hmac>`, `HP:<hmac>`, `PRE:<id>`, `AV:<clave>`, `PAGO:<id>`.

- **Incidencias**: se crea un borrador de aviso para el administrador y la respuesta queda en espera hasta `resolverIncidencia(id, 'CONFIRMAR_EXISTENTE', n)` o `resolverIncidencia(id, 'AUTORIZAR_NUEVO')`.
- **Control de pagos**: cuando el tesorero marca la casilla F de un socio con operación completada del curso actual, se crea **un** borrador de bienvenida por respuesta (idempotente). Si se interrumpe a mitad (`creando`), no se repite y se avisa al administrador.
- **Respuesta editada** (cuestión pendiente 1): editar una respuesta mantiene su ID pero cambia su marca temporal. Si la respuesta ya estaba completada se compara marca y huella (HMAC de documento + nombre + instrumento) y se genera **un aviso administrativo** por edición (`RESPUESTA_EDITADA_CON_CAMBIOS_CLAVE`, `…_SIN_CAMBIOS_CLAVE` o `…_SIN_COMPARAR`). Nunca crea otra alta ni modifica listas. Las respuestas anteriores al automatizador (`PRE:`) que se editen avisan como `RESPUESTA_ANTERIOR_EDITADA`.
- **Marca pendiente de sincronización** (cuestión pendiente 2): si Excel 3 aún no refleja la respuesta, no es incidencia ni se numera: se espera hasta `SYNC_MAX_MIN` (60 min). Pasado el plazo, incidencia `FILA_X3_NO_UNICA` (o aviso «sin comparar» en ediciones).

## 4. Adaptación del script nocturno (propuesta)

Diferencias respecto al actual, y solo estas:
- Se eliminan los **avisos A y B** por correo (dependían del DNI del Excel 2, que ya no existe) y con ellos `ID_LISTA_SOCIOS`, `HOJA_SOCIOS`, `FILA_CABECERA_SOCIOS`, `COL_DNI_SOCIOS`, `CORREO_AVISOS`, `INICIO_CURSO_AVISOS`, `MailApp` y las utilidades que solo ellos usaban.
- Se **conserva** la columna de control «Aviso enviado»: la huella de datos la excluye, y quitarla cambiaría la huella de todas las filas, reiniciando su «Última actualización».
- Idéntico: `ANOS = 5`, `borrarAntiguos_` (borra de abajo arriba, por bloques; no toca filas sin fecha legible), `huella_`, `leerFecha_`, `agrupar_`, `columnas_`, `instalarDisparador`.
- Se pegaría en el proyecto del Excel 3 solo con aprobación expresa; la copia de seguridad permite volver atrás.

## 4b. Cambios de la revisión del asesor (v2 del motor)

1. **Asociación Forms ↔ Excel 3** (`buscaX3_`): se elimina la coincidencia por segundos; solo vale la marca exacta en milisegundos + correo. Dos respuestas del mismo correo en el mismo segundo ya no pueden confundirse: la que aún no se ha sincronizado queda como pendiente de sincronización.
2. **Edición durante una operación incompleta** (`procesarUna_`): al asignar el número se guarda en la operación una huella de identidad (HMAC del documento + nombre y apellidos + instrumento). Antes de continuar una operación en fase `asignado`, `excel1` o `excel2` se compara con los datos actuales; si ha cambiado, **no se escribe nada más** y se crea la incidencia `OPERACION_EDITADA_A_MEDIAS` (con borrador al administrador), conservando el estado. Esta incidencia **no se resuelve con `resolverIncidencia`** (la función la rechaza con un mensaje): hay que revisar Excel 1 y Excel 2 a mano. Las operaciones nacidas de `resolverIncidencia` (con `h` pero sin huella) fijan su huella en el primer proceso posterior a la resolución, **pero antes comprueban que el HMAC actual coincide con el `h` guardado**; si el documento ya cambió, generan también `OPERACION_EDITADA_A_MEDIAS` en lugar de aceptar la identidad nueva.
3. **Registros de errores** (`procesarNuevas_`): ya no se registra `e.message`; solo el tipo de error (solo letras, 30 caracteres máx.) y el ID técnico de la respuesta.
4. **Correo en RESPONDER_INPUT**: sin cambios de código; queda como comprobación en copia (apartado 5).

No se ha tocado el script nocturno, el motor ni las pruebas de la Fase 2, ni ningún documento real. Sigue sin ejecutarse nada.

## 5. Lógica nueva SIN probar (importante)

En la Fase 2 se probó el motor base. **No se ha probado nada de lo siguiente**, que es código nuevo de la Fase 3:
aviso de respuestas editadas y `PRE:`; pendiente de sincronización; control de pagos y borradores de bienvenida; configuración de producción (IDs reales, `ctx_` sin copias); bloqueo `ACTIVADO`; guardado de `op.ts`/`op.fp`.

Plan de pruebas propuesto (solo con la autorización de Ale, sobre **copias** de los tres Excel y el formulario, con borradores de prueba que se eliminan al final):
1. Alta y renovación sintéticas completas hasta `completada`.
2. Editar una respuesta completada: con y sin cambios clave → un solo aviso cada vez; sin segunda alta.
3. Editar una respuesta `PRE:` → aviso `RESPUESTA_ANTERIOR_EDITADA`.
4. Respuesta sin fila aún en Excel 3 → `pendiente_sync`; pasado el plazo → incidencia.
5. Marcar F con `BIENVENIDA_ACTIVA = true` en la copia → un borrador; repetir ciclo → ninguno más; desmarcar → nada.
6. Interrumpir a mitad de borrador → queda `creando`, no se repite, se avisa.
7. Con `ACTIVADO = false` confirmar que todo lo que escribe falla.
8. **Mismo correo, mismo segundo, fila ausente**: dos respuestas del mismo correo en el mismo segundo, con la fila de una aún no sincronizada → el motor no debe asociarla con la fila de la otra (queda `pendiente_sync`).
9. **Edición tras asignar número** y **edición tras escribir Excel 1** (con `FALLO_SIM` para dejar la operación a medias): al reanudar debe crearse `OPERACION_EDITADA_A_MEDIAS`, sin escribir más, sin duplicar números y con el estado conservado. Comprobar también que sin edición la recuperación sigue funcionando.
10. **Correo con RESPONDER_INPUT** en una copia del formulario con la configuración original (sin tocar el original): ¿`getRespondentEmail()` devuelve valor? ¿coincide con la columna de correo de Excel 3? El registro solo dirá sí/no. La Fase 2 ya incluyó `p2_diagnosticoCorreo`; falta confirmar el resultado para esta modalidad.
11. Provocar un error controlado y comprobar que el registro no contiene el texto del mensaje ni datos personales.

### 5b. Pruebas específicas (`tools/pruebas-fase3.gs`, v2) — ejecutadas solo sobre copias

**Resultado de la ejecución (23/11/2026, solo sobre copias con marca `[PRUEBA FASE 3]`; el motor, el script nocturno y los documentos reales no se tocaron):**
- Aprobadas por el asesor: **T8, T9b, T9c, T9d, T11 y la prueba de correo con RESPONDER_INPUT** (`getRespondentEmail()` devuelve valor y coincide con Excel 3).
- **T9a y la prueba E (edición real, interrumpida tras asignar número)** dieron un FALLO cada una, y en ambos casos **eran expectativas incorrectas de las pruebas, no errores del motor**:
  1. T9a comprobaba `MAXNUM === num`, pero `MAXNUM` se inicializa con `leerX1_().maxOrd`, que incluye los números reservados 337–346. Ahora se guarda `MAXNUM` justo después de asignar el número y se comprueba que no cambia al detectar la edición ni al repetir el ciclo.
  2. La prueba E comprobaba que el número no existía en Excel 1, pero los números 337–346 ya están en la columna B como reservas. Ahora comprueba que B conserva el número reservado y que C:D siguen vacías, sin datos del socio.
- Las demás comprobaciones de T9a y de E salieron correctas (incluida la edición real: Forms conserva el ID, cambia la marca, Excel 3 la refleja y el motor genera `OPERACION_EDITADA_A_MEDIAS` sin escrituras adicionales ni duplicados). Las dos expectativas corregidas **no se han vuelto a ejecutar**: no se recrean copias sin autorización.
- La prueba E se hizo solo en la variante «tras asignar número»; la variante «tras escribir Excel 1» queda cubierta por T9b (edición simulada). La edición real en RESPONDER_INPUT (parte opcional de la prueba de correo) no se probó.
- **La limpieza (`p3_borrarCopias`) terminó correctamente.**

**Cómo se usa (cuando se autorice):** proyecto de Apps Script **nuevo** (no el nocturno, ni el de la Fase 2, ni el de producción); pegar `Codigo_Socios_Altas.gs` **sin modificar** (sigue con `ACTIVADO = false`) y `pruebas-fase3.gs`. Las pruebas no llaman a los puntos de entrada bloqueados, sino a las funciones internas del motor, y redirigen en memoria los cuatro IDs a las copias. Se niegan a seguir si algún ID es un original o si el archivo no lleva la marca `[PRUEBA FASE 3]`.

**Esquema de sincronización (igual que el grupo A de la Fase 2).** Cada prueba tiene una función `_1_enviar` y una `_2_ejecutar`:
- `_1_enviar` envía la respuesta sintética y **registra su ID al instante** (propiedad `P3_ENV`); antes anota «enviando», de modo que si se corta entre el envío y el registro no se envía otra y queda avisado. No espera nada.
- `_2_ejecutar` es independiente y **repetible**: solo procesa si Excel 3 tiene la **marca exacta en milisegundos** y **una única coincidencia** con el criterio completo del motor (`buscaX3_`). Si aún no está sincronizada, termina con «PEND.» **sin modificar nada**; se reintenta más tarde (en la Fase 2 se midieron retrasos de más de 7 minutos). Una vez ejecutada no se repite.
- Una sola prueba abierta a la vez.

**Pruebas preparadas (secuencia exacta, cada función en una ejecución aparte):**

| Orden | Prueba | Funciones | Qué comprueba |
|---|---|---|---|
| 1 | Copias | `p3_crearCopias` → `p3_preparar` | Copias con marca; secreto, T0 y MAXNUM solo en el proyecto de pruebas |
| 2 | 8 | `p3_T8_1_enviar` → `p3_T8_2_ejecutar` | Mismo correo, mismo segundo, fila ausente: no se asocia con la otra fila; `pendiente_sync`; sin OP/INC; Excel 1 y 2 intactos |
| 3 | 9a | `p3_T9a_1_enviar` → `p3_T9a_2_ejecutar` | Huella de identidad (cambio simulado en la copia de Excel 3) tras asignar número: `OPERACION_EDITADA_A_MEDIAS`, estado conservado, sin escrituras, `resolverIncidencia_` la rechaza |
| 4 | 9b | `p3_T9b_1_enviar` → `p3_T9b_2_ejecutar` | Igual tras escribir Excel 1; Excel 1 no se reescribe ni se escribe Excel 2 |
| 5 | 9c | `p3_T9c_1_enviar` → `p3_T9c_2_ejecutar` | Control: misma interrupción sin edición → se completa como alta sin duplicados |
| 6 | 9d | `p3_T9d_1_enviar` → `p3_T9d_2_procesar_y_enviar_segunda` → `p3_T9d_3_ejecutar` | `CONFIRMAR_EXISTENTE` (`h` sin huella) y documento cambiado → incidencia, sin fijar huella nueva |
| 7 | 11 | `p3_T11_1_enviar` → `p3_T11_2_ejecutar` | Error forzado con mensaje cargado de datos de prueba: el registro solo contiene tipo + ID técnico |
| 8 | **E (integrada, manual)** | `p3_E_1_enviar` → `p3_E_2b_interrumpir_tras_excel1` (o `p3_E_2a_interrumpir_tras_numero`) → *Ale edita la respuesta* → `p3_E_3_edicion_y_reanudar` | Edición **real** con el enlace de edición de Forms: el ID se conserva, la marca cambia, Excel 3 refleja la marca nueva; al reanudar, `OPERACION_EDITADA_A_MEDIAS`, sin escrituras adicionales ni duplicados |
| 9 | 10 (correo) | `p3_correo_crear_copia` → *Ale responde una vez* → `p3_correo_comprobar` (→ opcional: Ale edita → de nuevo) | `getRespondentEmail()` en copia con la modalidad ORIGINAL (RESPONDER_INPUT): ¿devuelve valor?, ¿coincide con Excel 3?, ¿se mantiene al editar? Registro solo sí/no |
| 10 | Limpieza | `p3_borrarCopias` (repetir hasta «todo limpio») | Ver más abajo |

**Prueba E, paso a paso.** Tras `p3_E_2…` la operación queda interrumpida. El **enlace privado de edición no se escribe en el registro**: queda en la celda A1 de la hoja «P3 enlace» de la copia de Excel 3 (se borra al limpiar). Ale lo abre, cambia el «Número de DNI o Pasaporte» y envía. Después ejecuta `p3_E_3_edicion_y_reanudar`, repetible: si la marca no ha cambiado o Excel 3 no la refleja aún, termina «PEND.» sin tocar nada.

**Limpieza reintentable (`p3_borrarCopias`).** Elimina los borradores de prueba **por ID**. Si Gmail no permite eliminar alguno, **conserva** su propiedad `INC:`/`AV:`/`PAGO:` (y la de los borradores «creando» de resultado incierto) para reintentar; si no puede ni listar los borradores, no borra nada. Las copias con marca van a la papelera; si alguna falla, se conserva su referencia. Termina diciendo «todo limpio» o «REPETIR p3_borrarCopias()».

Particularidades que debe conocer el revisor:
- La copia de las pruebas 8–11 y E cambia la modalidad de correo a verificada **solo en la copia**, porque en RESPONDER_INPUT un script no puede enviar respuestas con correo (diagnóstico de la Fase 2). Por eso la prueba de correo usa otra copia con la configuración original.
- Las pruebas 9a–9d **mantienen la simulación** (modificar la celda de la copia de Excel 3) como comprobación de la huella de identidad; la edición real de Forms se cubre solo en la prueba E.
- T8 usa una respuesta simulada (ID falso, mismo correo, mismo segundo) frente a una real ya sincronizada. T11 sustituye `escribirX1_` solo en memoria y la restaura siempre.

**Pruebas que NO están preparadas ni ejecutadas y quedan pendientes para la Fase 4** (requieren autorización expresa y no se han escrito):
1. Respuestas **completadas** que se editan después.
2. Respuestas **PRE** (pre-inscripciones).
3. **Vencimiento de `SYNC_MAX_MIN`** (respuesta que no llega nunca a Excel 3).
4. **Control de pagos** (casilla F del tesorero).
5. **Borradores de bienvenida** y sus **interrupciones** (creación, reintentos, duplicados).
6. **Bloqueo `ACTIVADO`** (confirmar que, con `false`, los puntos de entrada no escriben).

## 6. Las decisiones de la Fase 4 (dos pendientes, dos decididas)

1. **Excel 1 como lista maestra**: **CONFIRMADO por Ale el 23/11/2026.** Excel 1 es el archivo «Actualizando lista de socios», pestaña «Lista de socios», con los encabezados en B4, C4 y D4 y los datos hacia abajo (la estructura completa, incluida la posición de los socios de honor, ya quedó inspeccionada en la Fase 1 y es la que usan el motor y las pruebas). Si Excel 1 y Excel 2 no coinciden, manda Excel 1. Queda anotado como confirmado por Ale; no consta aprobación adicional de la Junta.
2. **Zona horaria del proyecto de Apps Script** (afecta a las 4:00 del nocturno y a las marcas): **DECIDIDA el 23/11/2026 por Ale: Europe/Madrid (GMT+01:00 Madrid)**, la misma que ya exige el comentario de `gestion-socios.gs`. **Verificada por Ale el 23/11/2026 en el proyecto de Apps Script de Excel 3** (el que aloja el nocturno): Madrid. Pendiente: ponerla igual al crear el proyecto de producción de la Fase 4. El código no fija la zona: usa la del proyecto.

   **Incidencia del 23/11/2026 (resuelta):** el código del nocturno se borró del proyecto de Excel 3 al pegar el motor y las pruebas. Ale lo restauró desde `tools/gestion-socios.gs` (idéntico a la copia de seguridad del día), `simularTodo` salió sin filas a borrar y volvió a ejecutar `instalarDisparador` (disparador diario `tareaDiaria` a las 4:00). Queda por comprobar que en ese proyecto no conviven el motor y las pruebas con el nocturno: `instalarDisparador` existe en ambos y sería ambiguo.
3. **Expresiones «profesor» y origen del color morado**: qué textos de instrumento se consideran profesor y de dónde sale el color: pendiente.
4. **Limpieza de respuestas antiguas del formulario y archivos de Drive**: política y momento: pendiente.

## 7. Otros puntos abiertos (propuestas, no decisiones)

- Texto de bienvenida (`PLANTILLA_BIENVENIDA` es provisional) y paso de `BIENVENIDA_ACTIVA` a `true`.
- Valor de `SYNC_MAX_MIN` (60 min por defecto): pendiente de confirmar.
- Mantenimiento de las propiedades `OP`, `PRE`, `AV` y `PAGO`: acumulan con el tiempo; falta política de limpieza y vigilar el tamaño del almacén.
- No guardar una versión nueva en el proyecto del nocturno mientras tenga el disparador activo: ejecutaría el código adaptado en la siguiente pasada.
- Cuenta que ejecutará el script frente a `ADMIN` (destinatario de avisos).
- Conservación del HMAC tras el borrado de 5 años de Excel 3.
- `getRespondentEmail()` con el formulario en modo `RESPONDER_INPUT`: comprobar.
- Si falla la creación de un borrador de incidencia, el reintento depende del siguiente ciclo.
- Candados separados entre el script nocturno y el motor (no comparten `LockService`).
- Política de `T0` (qué se considera «anterior al automatizador»).
- Actualizar cada curso `HOJA_X2` e `INICIO_CURSO`.

## 8. Fase 4 (no iniciada)

Requiere aprobación expresa y separada: poner `ACTIVADO = true`, ejecutar `inicializar()`, `instalarDisparador()` y sustituir el script nocturno. Nada de eso se hará sin ella.
