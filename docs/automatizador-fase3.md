# Automatizador de altas y renovaciones — Fase 3 (código y documentación)

Estado (24/11/2026): **EN PRODUCCIÓN.** El motor funciona desde el 24/11/2026 en el proyecto de Apps Script «ADCS - Automatizador de socios» (cuenta oboeyfagotsevilla@gmail.com), con ejecución cada 10 minutos, `ACTIVADO = true` y `BIENVENIDA_ACTIVA = true` (texto aprobado, firmado por Irene Pérez Cantillón, Secretaria). Primera prueba real hecha el 24/11/2026: salió `NOMBRE_COINCIDENTE` y se resolvió con `CONFIRMAR_EXISTENTE`. Las 12 filas con pago marcado antes del arranque no generan borrador. La lista cerrada de «Nivel musical actual» ya estaba hecha en el formulario real desde mucho antes de la puesta en producción (confirmado por Ale). Script nocturno instalado (confirmado por Ale el 24/11/2026): el actual `tools/gestion-socios.gs`, con `ID_LISTA_SOCIOS` vacío (avisos A/B inactivos; solo actualiza fechas y borra a los 5 años); `gestion-socios-adaptado.gs` no está instalado. Google Contactos: implementación futura; mientras tanto la Secretaría añade a las personas nuevas a mano. Espera de sincronización con Excel 3: normalmente pocos minutos, límite de 60. Las guías vivas están en Google Docs: «Guía para Secretaría y Tesorería» (v1.3) y «Guía técnica para Ale» (v1.2). **Las frases de este documento que dicen «no instalado / no activado / pendiente de aprobación» son históricas (estado del 23/11/2026) y ya no aplican.**

**Revisión del código en producción (24/11/2026, pegado por Ale desde el proyecto «ADCS - Automatizador de socios»).** Archivos: `codigo_socios_altas.gs` y `resolver-temporal.gs` (la última resolución real fue `CONFIRMAR_EXISTENTE` del socio 139). Revisado y CORRECTO, no volver a marcarlo como pendiente: IDs de producción; `BIENVENIDA_ACTIVA = true` con texto aprobado; `SYNC_MAX_MIN = 60`; `INICIO_CURSO` 11/09/2026; lista cerrada de niveles; morado del profesorado; casillas de pago previas registradas al inicializar; un borrador por pago, nunca se envía nada. Son solo cosméticos (no afectan al funcionamiento): la cabecera del archivo aún dice «NO ACTIVADO / sin disparadores» y el comentario de `SYNC_MAX_MIN` dice «provisional»; `resolver-temporal.gs` puede quedarse (si se ejecuta de nuevo da «No hay incidencia abierta», sin efectos). **Único punto a comprobar:** el código pegado lleva `const ACTIVADO = false`; con ese valor `ciclo()` y `resolverIncidencia()` lanzan error. Como el sistema procesa y se resolvió una incidencia, el valor real en producción debe ser `true`: confirmar ejecutando `estado()` (el registro muestra `ACTIVADO=`). **Corrección de comportamiento:** `SIN_HUECO_X2` (y cualquier incidencia) deja la respuesta en estado abierto y NO se reintenta sola al añadir filas; hay que resolverla a mano.

## 1. Qué se entrega

| Archivo | Qué es | Estado |
|---|---|---|
| `tools/Codigo_Socios_Altas.gs` | Motor completo: altas, renovaciones, HMAC, incidencias, recuperación por fases, control de pagos, borradores de bienvenida, detección de respuestas editadas, marcas pendientes de sincronización | Motor v3 (Fase 4 preparada). Bloqueado con `const ACTIVADO = false`. Vive solo en este repositorio y en proyectos de prueba/producción **separados**; **nunca en el proyecto vinculado a Excel 3, que conserva exclusivamente el script nocturno** (los dos definen `instalarDisparador`) |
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

**Pruebas pendientes de la Fase 3 — ahora PREPARADAS (no ejecutadas) en `tools/pruebas-fase4.gs`** (solo copias; se pega en el mismo proyecto de pruebas junto a `pruebas-fase3.gs`; cada función en una ejecución aparte, secuencia en la cabecera del archivo). Cubren, en este orden de la lista:
1. Respuestas **completadas** que se editan después.
2. Respuestas **PRE** (pre-inscripciones).
3. **Vencimiento de `SYNC_MAX_MIN`** (respuesta que no llega nunca a Excel 3).
4. **Control de pagos** (casilla F del tesorero).
5. **Borradores de bienvenida** y sus **interrupciones** (creación, reintentos, duplicados).
6. **Bloqueo `ACTIVADO`** (confirmar que, con `false`, los puntos de entrada no escriben).

**Formato de filas nuevas (corregido):** al usar una fila sin orden (69–72), `escribirX2_` copiaba el formato de la fila anterior y no neutralizaba su letra; una alta no profesional podía heredar el morado (o el rojo de «JD»). Ahora la fila nueva (solo ella) vuelve a letra por defecto antes de aplicar el morado si es profesor/a. Las filas existentes no se tocan. Pruebas: `p4_N5` (no profesional tras fila morada/roja) y `p4_N6` (profesional tras fila roja), ejecutarlas **antes** de N1–N3. Como el motor escribe siempre en `x2.libres[0]` y `libres` incluye filas prenumeradas (A ocupada) con B:E vacías, la prueba, **solo en la copia**, marca temporalmente esas filas previas con un texto de relleno en C para que la primera libre sea una fila sin orden; pinta la fila anterior; procesa; y **restaura y confirma leyendo de nuevo** los colores originales y el vaciado del relleno. Si la restauración no se confirma: FALLO y no se marca como hecha (descartar y recrear las copias; igual si Apps Script corta por tiempo máximo). Si no es aplicable: PEND. y el estado vuelve a «enviada» (reintentable sin recrear copias). No cambia la lógica de asignación del motor.

Funciones: `p4_U_instrumento` (pura), `p4_A_bloqueo`, `p4_N1…N4` (lista cerrada: «Oboe/Fagot Profesor/a» en G, letra morada en B:E y G y no en A/F, validación de G, filas ajenas intactas, «Titulado» sin morado, nivel no reconocido → incidencia), `p4_P1_edicion_de_completada`, `p4_P2_previas_y_T0`, `p4_P4_sync_primera_respuesta`, `p4_P3_pagos`. Las ediciones se simulan con objetos de respuesta y cambios en la copia de Excel 3 (limitación: no es una edición real con enlace de Forms).

**Defecto encontrado y corregido en el motor (v3):** una fila prenumerada libre puede traer restos de morado. Una alta no profesional que cayera en ella lo conservaba (N3 falló por esto). `formatoX2_` quita ahora, solo en altas no profesionales, el morado exacto (`#9900ff`) de B, C, D, E y G, celda a celda; el rojo de «JD» y cualquier otro color no se tocan. Lleva el identificador `P4_FORMATO_NO_PROFESIONAL_V2`, que `p4_diag_colores()` (solo lectura) comprueba para saber si el proyecto de pruebas tiene el motor actualizado.

**Ejecución encadenada:** `p4_TODAS()` ejecuta U, A, N5, N6, N1, N2, N3, N4, P1, P2, P4 y P3 en ese orden, se detiene en el primer FALLO, excepción o PEND distinto de «Excel 3 aún no refleja…» (que reintenta, sin enviar una segunda respuesta) y reanuda donde se quedó. Un paso solo se da por aprobado con al menos una comprobación correcta y sin FALLO ni PEND; N4, P1, P2, P4 y P3 solo se marcan «hecha» en ese caso (antes lo hacían siempre: P3 se dio por pasada con un PEND). P3 desmarca temporalmente, solo en la copia, una fila de socio anterior si todas están marcadas, y la restaura.

### Resultados de la batería de la Fase 4 (copias; 23/11/2026, 20:54–21:09)
Todas con 0 FALLOS y 0 pendientes sobre copias recreadas con el motor corregido: U 27 · A 8 · N5 9 (restauración confirmada, 54 filas de relleno) · N6 9 (idem) · N1 10 · N2 10 · N3 10 · N4 6 · P1 15 · P2 5 · P4 4 · P3 15. Cierre: «✔ Batería completa: sin FALLOS ni PEND». Las esperas por la sincronización Forms–Excel 3 fueron de unos 3 minutos tras cada envío. No se tocó el formulario real, ni el script nocturno, ni se activó el motor.

## 6. Las decisiones de la Fase 4 (tres decididas, una aplazada)

1. **Excel 1 como lista maestra**: **CONFIRMADO por Ale el 23/11/2026.** Excel 1 es el archivo «Actualizando lista de socios», pestaña «Lista de socios», con los encabezados en B4, C4 y D4 y los datos hacia abajo (la estructura completa, incluida la posición de los socios de honor, ya quedó inspeccionada en la Fase 1 y es la que usan el motor y las pruebas). Si Excel 1 y Excel 2 no coinciden, manda Excel 1. Queda anotado como confirmado por Ale; no consta aprobación adicional de la Junta.
2. **Zona horaria del proyecto de Apps Script** (afecta a las 4:00 del nocturno y a las marcas): **DECIDIDA el 23/11/2026 por Ale: Europe/Madrid (GMT+01:00 Madrid)**, la misma que ya exige el comentario de `gestion-socios.gs`. **Verificada por Ale el 23/11/2026 en el proyecto de Apps Script de Excel 3** (el que aloja el nocturno): Madrid. Pendiente: ponerla igual al crear el proyecto de producción de la Fase 4. El código no fija la zona: usa la del proyecto.

   **Incidencia del 23/11/2026 (resuelta):** el código del nocturno se borró del proyecto de Excel 3 al pegar el motor y las pruebas. Ale lo restauró desde `tools/gestion-socios.gs` (idéntico a la copia de seguridad del día), `simularTodo` salió sin filas a borrar y volvió a ejecutar `instalarDisparador` (disparador diario `tareaDiaria` a las 4:00). Queda por comprobar que en ese proyecto no conviven el motor y las pruebas con el nocturno: `instalarDisparador` existe en ambos y sería ambiguo.
3. **Profesores/as en Excel 2 y color morado: DECIDIDA por Ale (23/11/2026).** Motor modificado (sin ejecutar); el formulario real lo cambiará Ale.

   **Inspección de Excel 2 (solo lectura, pestaña `202627`):**
   - El morado es **color de letra `#9900FF`** (RGB 0,6 · 0 · 1), **formato manual**, no formato condicional (la API no devolvió reglas en ninguna pestaña). El fondo de las celdas es blanco.
   - Se aplica en las columnas **B, C, D, E y G**; A y F no llevan ese color.
   - Las únicas filas moradas son las de valor exacto `Oboe Profesor/a` o `Fagot Profesor/a` (hoy solo hay dos de oboe). No existen opciones de profesor para otros instrumentos. Leyenda en B73:B75 («Morado: Profesores/Profesionales.»).
   - El rojo (`#FF0000`, valores `Fagot JD`/`Oboe JD`) es un caso **independiente**: no se modifica ni se amplía su tratamiento en este cambio.
   - Regla acordada: la fila nueva recibe ese formato **sin depender de que exista otra fila modelo**. (El motor actual copia el fondo de una fila de referencia; no reproduciría el morado. Corregido en el motor: ahora aplica el formato sin fila modelo.)

   **Dos datos distintos que se combinan para el valor de G:** (1) la identificación del socio en «Nivel musical actual» y (2) el instrumento. Oboe + identificación profesional = `Oboe Profesor/a`; fagot + identificación profesional = `Fagot Profesor/a`. Solo esos dos valores reciben el morado. No se crean categorías para otros instrumentos («Otro» y «Ninguno» del instrumento se tratan como hoy).

   **Formulario (hoy):** «Instrumento» es lista (Fagot, Oboe, Otro, Ninguno); «Nivel musical actual» es **texto libre** (sin opciones), por lo que no existe una lista de identificaciones que enumerar.

   **Decisión de Ale: pasar «Nivel musical actual» a opciones cerradas** (acción de Ale en el formulario; **aún no hecha**). El título se mantiene exactamente como `Nivel musical actual` para no alterar el encabezado que usa el automatizador. **Redacción DEFINITIVA fijada por Ale (23/11/2026)**, tal como se publicará (el motor comparará estas cadenas completas, así que no deben cambiarse sin avisar):

   | Opción | Tratamiento |
   |---|---|
   | Aficionado/a | No profesional |
   | Estudiante enseñanzas básicas de música | No profesional |
   | Estudiante enseñanzas profesionales de música | No profesional (no confundir con «Profesional») |
   | Estudiante enseñanzas superiores de música | No profesional |
   | Titulado/a en música | No profesional (decidido por Ale; tener una titulación no implica ejercer) |
   | Profesor/a (escuela o conservatorio) | **Profesional / profesor** |
   | Profesional (orquesta o solista) | **Profesional / profesor** |
      | Otros | No profesional |

   Son **ocho opciones**: la lista definitiva **no incluye «No tengo formación musical»** (se había hablado de añadirla; queda fuera por decisión de Ale; quien no encaje elige «Otros»). No hay opción vacía. La pregunta admite una sola opción.

   **Descripción definitiva de la pregunta:** «Elige la opción que mejor describa tu situación musical actual. Si estás estudiando, indica el nivel que cursas. Si ya has terminado tus estudios, selecciona la opción correspondiente. Si ejerces como profesor/a o trabajas profesionalmente como músico, elige esa opción. Si ninguna de las anteriores se ajusta a tu situación, selecciona "Otros".»

   Estado: redacción fijada; **el cambio en el formulario real aún no está hecho** (lo hace Ale).

   **Criterio para el motor (a aplicar tras aprobación):** son profesionales exactamente «Profesor/a (escuela o conservatorio)» y «Profesional (orquesta o solista)». El tratamiento se aplica solo si el instrumento es oboe o fagot.

   **Decididos (23/11/2026):**
   - **«Titulado/a en música» NO cuenta como profesor/profesional.**
   - **Valores que no coinciden con ninguna de las ocho opciones:** el motor NO los toma por no profesionales: abre la incidencia `NIVEL_NO_RECONOCIDO` (borrador de aviso al administrador, sin número, sin escribir nada). Las comparaciones son de cadena completa (sin tildes, mayúsculas ni espacios de más), nunca por palabras sueltas.
   - **Respuestas históricas de texto libre — análisis de T0 en el código:** no se reprocesan. `inicializar()` fija T0 en la respuesta más reciente y registra todas las existentes como `PRE:`; `procesarNuevas_` solo visita las posteriores a T0. Una respuesta anterior que se edite solo genera el aviso `RESPUESTA_ANTERIOR_EDITADA`: su texto libre nunca llega a `instrumento_`. Solo una respuesta nueva con un nivel fuera de la lista (p. ej. formulario antiguo en caché) acaba en `NIVEL_NO_RECONOCIDO`.

   **Cambios aplicados al motor (sin ejecutar):** lista cerrada `NIVELES_NO_PROFESIONALES`/`NIVELES_PROFESIONALES`; `instrumento_` devuelve `{valor, profesor, nivelDesconocido}`; `formatoX2_` pone letra `#9900ff` en B:E y G solo si `profesor`, sin fila modelo; `bienvenidaActiva_()` envuelve `BIENVENIDA_ACTIVA` (para poder probar el borrador en memoria; en producción sigue en `false`).

   **Alcance de la autorización de la Fase 4 (Ale, 23/11/2026):** solo preparar cambios, revisarlos y probar sobre copias. NO autorizado: modificar el formulario real, ejecutar pruebas sobre documentos reales, activar el motor, instalar disparadores ni modificar el script nocturno. Cada actuación sobre producción requiere su autorización expresa previa. El cambio de «Nivel musical actual» en el formulario real lo hace Ale.

   **Pruebas de formato:** solo sobre copias, nunca sobre los archivos reales.
4. **Limpieza de respuestas antiguas del formulario y archivos de Drive**: **APLAZADA por Ale (23/11/2026)**; no forma parte de la puesta en marcha.

## 7. Otros puntos abiertos (propuestas, no decisiones)

- Texto de bienvenida (`PLANTILLA_BIENVENIDA` es provisional) y paso de `BIENVENIDA_ACTIVA` a `true`.
- Valor de `SYNC_MAX_MIN` (60 min por defecto): pendiente de confirmar.
- Mantenimiento de las propiedades `OP`, `PRE`, `AV` y `PAGO`: acumulan con el tiempo; falta política de limpieza y vigilar el tamaño del almacén.
- No guardar una versión nueva en el proyecto del nocturno mientras tenga el disparador activo: ejecutaría el código adaptado en la siguiente pasada.
- Cuenta que ejecutará el script frente a `ADMIN` (destinatario de avisos).
- Conservación del HMAC tras el borrado de 5 años de Excel 3.
- `getRespondentEmail()` con el formulario en modo `RESPONDER_INPUT`: comprobar.
- **Si falla la creación del borrador de una incidencia, NO hay reintento automático** (decisión deliberada para no duplicar borradores): la propiedad `INC:` ya está guardada y las pasadas siguientes devuelven `saltada`. Queda con `borrador=false`; `estado()` las cuenta («SIN borrador») y requiere **revisión manual** (avisar al administrador y resolverla).
- Candados separados entre el script nocturno y el motor (no comparten `LockService`).
- Política de `T0` (qué se considera «anterior al automatizador»).
- Actualizar cada curso `HOJA_X2` e `INICIO_CURSO`.

## 8. Fase 4 (no iniciada)

Requiere aprobación expresa y separada: poner `ACTIVADO = true`, ejecutar `inicializar()`, `instalarDisparador()` y sustituir el script nocturno. Nada de eso se hará sin ella.
