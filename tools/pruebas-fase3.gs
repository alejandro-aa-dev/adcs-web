/**
 * FASE 3 — PRUEBAS DE LA LÓGICA NUEVA (SOLO SOBRE COPIAS) — v2
 * ESTADO: la v2 SE EJECUTÓ el 23/11/2026 sobre copias (aprobadas T8, T9b, T9c, T9d, T11 y la de correo; T9a y E fallaron por expectativas erróneas, ya corregidas y NO re-ejecutadas).
 * Cambio posterior (Fase 4, sin ejecutar): el nivel por defecto de p3Datos_ es ahora una opción válida de la lista cerrada. Solo se ejecuta con la autorización expresa de Ale.
 *
 * CAMBIOS DE LA v2 (revisión del asesor): (1) envío y proceso separados, sin esperas: cada respuesta se registra por ID nada más enviarla y la
 * sincronización con Excel 3 se comprueba en una función repetible; (2) limpieza de borradores reintentable que conserva las referencias;
 * (3) prueba integrada con edición REAL de una operación incompleta (enlace privado fuera del registro).
 *
 * CÓMO SE USA
 *  1. Proyecto Apps Script NUEVO (distinto del nocturno, del de la Fase 2 y del futuro de producción).
 *  2. Pegar en él, SIN MODIFICAR, tools/Codigo_Socios_Altas.gs y este archivo. El motor sigue con ACTIVADO = false: estas pruebas NO llaman a
 *     inicializar/ciclo/instalarDisparador/resolverIncidencia (puntos de entrada), sino a las funciones internas del motor.
 *  3. p3Enlazar_() sustituye en memoria los cuatro IDs de IDS por los de las COPIAS y se niega a seguir si alguno es un original
 *     o si el archivo no lleva la marca «[PRUEBA FASE 3]».
 *
 * ESQUEMA DE CADA PRUEBA (igual que el grupo A de la Fase 2)
 *  «_1_enviar»: fija T0, envía la respuesta sintética y registra su ID al instante (antes se anota «enviando»: si se corta justo en medio, no se
 *     permite enviar otra y hay que revisar la copia del formulario). No espera nada.
 *  «_2_ejecutar»: función independiente y REPETIBLE. Solo procesa cuando la respuesta tiene en Excel 3 la marca EXACTA (milisegundos) y UNA
 *     coincidencia única según el criterio del motor (buscaX3_). Si aún no está sincronizada termina SIN modificar nada (PEND.) y se vuelve a ejecutar
 *     más tarde (en la Fase 2 se midieron retrasos de más de 7 minutos). Una vez ejecutada, no se repite.
 *  Las pruebas se hacen de una en una: no se envía otra hasta que la anterior esté «hecha».
 *
 * GARANTÍAS
 *  - Los originales solo se LEEN (DriveApp.makeCopy). No hay disparadores ni envío de correo (solo GmailApp.createDraft del propio motor).
 *  - Personas SINTÉTICAS («Prueba …»). El registro solo contiene sí/no, recuentos y nombres de prueba/estado; nunca nombres, documentos, correos,
 *    marcas ni enlaces.
 *
 * SECUENCIA EXACTA (cada función en una ejecución aparte):
 *   p3_crearCopias → p3_preparar
 *   p3_T8_1_enviar  → p3_T8_2_ejecutar   (repetir hasta que no salga PEND.)
 *   p3_T9a_1_enviar → p3_T9a_2_ejecutar
 *   p3_T9b_1_enviar → p3_T9b_2_ejecutar
 *   p3_T9c_1_enviar → p3_T9c_2_ejecutar
 *   p3_T9d_1_enviar → p3_T9d_2_procesar_y_enviar_segunda → p3_T9d_3_ejecutar
 *   p3_T11_1_enviar → p3_T11_2_ejecutar
 *   p3_E_1_enviar → p3_E_2b_interrumpir_tras_excel1 (o p3_E_2a_interrumpir_tras_numero) → [Ale edita la respuesta de prueba] → p3_E_3_edicion_y_reanudar
 *   (aparte) p3_correo_crear_copia → [Ale responde UNA vez] → p3_correo_comprobar → (opcional: Ale edita esa respuesta) → p3_correo_comprobar
 *   Al terminar: p3_borrarCopias (reintentable hasta que diga «todo limpio»).
 */

const P3_ORIG = {
  form: '1cjwM64KtvrCUkHPEl2F42wWPYNKhm5ZvW93flFMNmN4',
  x1: '1ra9-kknB6MiN02XxJpADxWXWtthWXP2Xr4_UzMeCoKg',
  x2: '13MDuxiFJ5-hVUERCPj5_qs_z3qlsunb3zlfHgRfC1OM',
  x3: '18wDNoqQPCmNH1-AurrtH38AdMVldSvGHHvdU7klUwoQ'
};
const P3_MARCA = '[PRUEBA FASE 3] ';
const P3_CLAVES = ['form', 'x1', 'x2', 'x3'];
const P3_HOJA_ENLACE = 'P3 enlace';

// =====================================================================================
//  ENLACE A LAS COPIAS (con todas las salvaguardas)
// =====================================================================================
function p3Enlazar_(sinSecreto) {
  const ids = leeJ_('P3_IDS');
  if (!ids || P3_CLAVES.some(k => !ids[k])) throw new Error('Copias ausentes o incompletas: ejecuta p3_crearCopias()');
  const orig = P3_CLAVES.map(k => P3_ORIG[k]);
  P3_CLAVES.forEach(k => {
    if (orig.indexOf(ids[k]) >= 0) throw new Error('PROHIBIDO: un ID de trabajo es un original');
    if (DriveApp.getFileById(ids[k]).getName().indexOf(P3_MARCA) !== 0) throw new Error('PROHIBIDO: el archivo ' + k + ' no lleva la marca de prueba');
  });
  P3_CLAVES.forEach(k => { IDS[k] = ids[k]; });                                   // IDS es const, pero sus propiedades se pueden reasignar: solo en memoria
  P3_CLAVES.forEach(k => { if (orig.indexOf(IDS[k]) >= 0) throw new Error('PROHIBIDO: IDS apunta a un original'); });
  if (!sinSecreto && !P_().getProperty('SECRET')) throw new Error('Falta preparar: ejecuta p3_preparar()');
  return ctx_();
}

function p3_crearCopias() {
  if (leeJ_('P3_IDS')) { Logger.log('Ya hay copias registradas. Ejecuta p3_borrarCopias() antes de rehacerlas.'); return; }
  const ids = {};
  const registra = (k, id) => { ids[k] = id; guardaJ_('P3_IDS', ids); };            // cada copia se registra al crearla
  const copia = (k, n) => registra(k, DriveApp.getFileById(P3_ORIG[k]).makeCopy(P3_MARCA + n).getId());
  copia('form', 'Formulario'); copia('x1', 'Excel 1'); copia('x2', 'Excel 2');
  const ss3 = SpreadsheetApp.create(P3_MARCA + 'Excel 3 (respuestas de prueba)');
  registra('x3', ss3.getId());
  const f = FormApp.openById(ids.form);
  f.getItems().filter(it => String(it.getType()) === 'FILE_UPLOAD').forEach(it => f.deleteItem(it));   // solo en la COPIA
  // Solo en la COPIA y SOLO para poder enviar respuestas por código (RESPONDER_INPUT no lo permite; ver diagnóstico del 23/11): modalidad VERIFIED.
  if (typeof f.setEmailCollectionType === 'function' && typeof FormApp.EmailCollectionType !== 'undefined') f.setEmailCollectionType(FormApp.EmailCollectionType.VERIFIED);
  else if (!f.collectsEmail()) f.setCollectEmail(true);
  f.setLimitOneResponsePerUser(false);
  if (typeof f.isPublished === 'function' && !f.isPublished()) f.setPublished(true);
  f.setAcceptingResponses(true);
  f.setAllowResponseEdits(true);
  f.setDestination(FormApp.DestinationType.SPREADSHEET, ss3.getId());
  SpreadsheetApp.flush();
  Logger.log('Copias creadas. Hoja de respuestas de Excel 3 localizable ya: ' + (hojaX3_(ss3) ? 'sí' : 'NO (normal: puede tardar; las pruebas esperan a que exista)'));
  Logger.log('SIGUIENTE: p3_preparar()');
}

/** Crea el secreto, T0 y MAXNUM en las propiedades del proyecto de PRUEBAS (lo que haría inicializar(), sin llamar a inicializar). */
function p3_preparar() {
  const c = p3Enlazar_(true), p = P_();
  if (!p.getProperty('SECRET')) p.setProperty('SECRET', Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid());
  p3T0_(c);
  p.setProperty('MAXNUM', String(leerX1_(c).maxOrd));
  Logger.log('Preparado (solo copias). SIGUIENTE: p3_T8_1_enviar()');
}

/** T0 = marca de la respuesta más reciente: las pruebas anteriores no se reprocesan. */
function p3T0_(c) { P_().setProperty('T0', String(c.form.getResponses().reduce((m, r) => Math.max(m, r.getTimestamp().getTime()), 0))); }

// =====================================================================================
//  AUXILIARES
// =====================================================================================
var P3_ULTIMO = null;   // resultado de la ÚLTIMA prueba (lo lee p4_TODAS para parar al primer FALLO/PEND.)
function p3Informe_(nombre) {
  const T = { ok: 0, fallo: 0, pend: 0, msgs: [] };
  T.ok_ = (n, d) => { T.ok++; Logger.log('OK     ' + n + (d ? ' — ' + d : '')); };
  T.ko_ = (n, d) => { T.fallo++; Logger.log('FALLO  ' + n + (d ? ' — ' + d : '')); };
  T.pend_ = (n, d) => { T.pend++; T.msgs.push(String(n)); Logger.log('PEND.  ' + n + (d ? ' — ' + d : '')); };
  T.es = (n, cond, d) => (cond ? T.ok_(n, d) : T.ko_(n, d));
  T.fin = () => { P3_ULTIMO = { ok: T.ok, fallo: T.fallo, pend: T.pend, msgs: T.msgs }; Logger.log('=== ' + nombre + ': ' + T.ok + ' correctas | ' + T.fallo + ' FALLOS | ' + T.pend + ' pendientes ==='); };
  return T;
}
function p3ConTry_(T, fn) {
  try { fn(); } catch (e) { T.ko_('error no controlado', e.name + ': ' + String(e.message).slice(0, 120)); }   // pruebas con datos sintéticos
  T.fin();
}
function p3Resumen_(c) {
  const x1 = leerX1_(c), x2 = leerX2_(c);
  return { n1: Object.keys(x1.porNum).filter(k => x1.porNum[k].key !== '|').length, n2: Object.keys(x2.porNum).length, libres2: x2.libres.length };
}
function p3Datos_(o) { return Object.assign({ nombre: 'Prueba', apellidos: 'Fase Tres', doc: 'TST3000A', dir: 'Calle Prueba 1, 41001 Sevilla', instrumento: 'Oboe', nivel: 'Estudiante enseñanzas profesionales de música' }, o); }

function p3ItemRespuesta_(it, d) {
  const tipo = String(it.getType()), t = it.getTitle(), tutor = /padre|madre|tutor/i.test(t);
  if (tipo === 'TEXT' || tipo === 'PARAGRAPH_TEXT') {
    const item = tipo === 'TEXT' ? it.asTextItem() : it.asParagraphTextItem();
    let v = 'Prueba';
    if (!tutor && /dni|pasaporte/i.test(t)) v = d.doc;
    else if (!tutor && /^nombre$/i.test(t.trim())) v = d.nombre;
    else if (!tutor && /apellidos/i.test(t)) v = d.apellidos;
    else if (/direcci/i.test(t)) v = d.dir;
    else if (/nivel/i.test(t)) v = d.nivel;
    else if (/tel[eé]fono/i.test(t)) v = '600000000';
    return item.createResponse(v);
  }
  if (tipo === 'DATE') return it.asDateItem().createResponse(new Date(2000, 0, 15));
  if (tipo === 'LIST' || tipo === 'MULTIPLE_CHOICE') {
    const item = tipo === 'LIST' ? it.asListItem() : it.asMultipleChoiceItem();
    const ch = item.getChoices().map(x => x.getValue());
    let v = ch[0];
    if (/instrumento/i.test(t)) v = ch.filter(x => new RegExp(d.instrumento, 'i').test(x))[0] || ch[0];
    else if (/nivel/i.test(t) && d.nivel) v = ch.filter(x => normNombre_(x).indexOf(normNombre_(d.nivel)) >= 0)[0] || ch[0];
    else if (/mayor/i.test(t)) v = ch.filter(x => /^s[ií]/i.test(x))[0] || ch[0];
    return item.createResponse(v);
  }
  if (tipo === 'CHECKBOX') { const item = it.asCheckboxItem(); return item.createResponse([item.getChoices()[0].getValue()]); }
  return null;
}

// ---- Registro de respuestas enviadas (propiedad P3_ENV: etiqueta → {estado, id, ts, ...}) ----
function p3Env_() { return leeJ_('P3_ENV') || {}; }
function p3Anota_(etiqueta, campos) { const e = p3Env_(); e[etiqueta] = Object.assign(e[etiqueta] || {}, campos); guardaJ_('P3_ENV', e); return e[etiqueta]; }

/**
 * Envía UNA respuesta sintética a la COPIA y registra su ID AL INSTANTE. No espera a Excel 3 ni procesa nada.
 * Antes de enviar anota «enviando»: si la ejecución se corta justo entre el envío y el registro, una nueva ejecución NO enviará otra (hay que
 * revisar a mano las respuestas de la copia del formulario y borrar las copias con p3_borrarCopias).
 */
function p3Enviar_(c, etiqueta, d) {
  const env = p3Env_();
  if (env[etiqueta]) throw new Error('La prueba ' + etiqueta + ' ya tiene una respuesta registrada (estado «' + env[etiqueta].estado + '»). No se envía otra.');
  const abiertas = Object.keys(env).filter(k => env[k].estado !== 'hecha');
  if (abiertas.length) throw new Error('Hay una prueba sin terminar (' + abiertas.join(', ') + '). Termínala antes de enviar otra.');
  p3T0_(c);
  p3Anota_(etiqueta, { estado: 'enviando' });
  const r = c.form.createResponse();
  c.form.getItems().forEach(it => { const ir = p3ItemRespuesta_(it, d); if (ir) r.withItemResponse(ir); });
  const enviada = r.submit();
  p3Anota_(etiqueta, { estado: 'enviada', id: enviada.getId(), ts: enviada.getTimestamp().getTime() });      // registro inmediato
  Logger.log('Respuesta de prueba «' + etiqueta + '» enviada y registrada. Espera a que Excel 3 la refleje y ejecuta la función «_2_…» (repetible).');
  return enviada;
}

/**
 * Comprobación REPETIBLE de sincronización. Devuelve la respuesta solo si (a) la prueba está en estado «enviada» y (b) Excel 3 tiene su marca
 * EXACTA (ms) y una única coincidencia según buscaX3_ (criterio completo del motor). Si no, avisa y devuelve null SIN modificar nada.
 * Si devuelve la respuesta, deja la prueba en «ejecutando» (para que no se ejecute dos veces).
 */
function p3Listo_(c, etiqueta, T) {
  const e = p3Env_()[etiqueta];
  if (!e) { T.ko_('no hay respuesta enviada para «' + etiqueta + '»: ejecuta primero su función «_1_…»'); return null; }
  if (e.estado === 'enviando') { T.ko_('el envío de «' + etiqueta + '» se cortó antes de registrar el ID: revisa la copia del formulario y limpia con p3_borrarCopias'); return null; }
  if (e.estado !== 'enviada') { T.pend_('«' + etiqueta + '» ya está en estado «' + e.estado + '»: no se repite' + (e.estado === 'ejecutando' ? ' (se interrumpió durante la ejecución: revisar a mano antes de seguir)' : '')); return null; }
  let resp;
  try { resp = c.form.getResponse(e.id); } catch (x) { T.ko_('la respuesta registrada de «' + etiqueta + '» no existe en el formulario copia'); return null; }
  c.h3 = hojaX3_(c.ss3);
  if (!c.h3 || buscaX3_(c, resp).n !== 1) { T.pend_('Excel 3 aún no refleja la marca exacta de «' + etiqueta + '». No se ha modificado nada: reintentar más tarde'); return null; }
  p3Anota_(etiqueta, { estado: 'ejecutando' });
  return resp;
}
function p3Hecha_(etiqueta) { p3Anota_(etiqueta, { estado: 'hecha' }); }

/** Cambia un campo de la fila de Excel 3 (COPIA) de una respuesta: reproduce lo que el motor vería tras editar la respuesta (ya sincronizada). */
function p3Cambiar_(c, resp, campo, valor) {
  const b = buscaX3_(c, resp);
  if (b.n !== 1) throw new Error('No se localiza la fila única para modificarla');
  const cab = c.h3.getRange(1, 1, 1, c.h3.getLastColumn()).getValues()[0].map(z => String(z).trim());
  const col = cab.indexOf(CAB[campo]);
  if (col < 0) throw new Error('Cabecera no encontrada');
  c.h3.getRange(b.fila, col + 1).setValue(valor);
  SpreadsheetApp.flush();
}

/** Ejecuta procesarNuevas_ con el fallo simulado indicado y lo retira siempre. */
function p3ConFallo_(c, punto) {
  P_().setProperty('FALLO_SIM', punto);
  try { return procesarNuevas_(c); } finally { P_().deleteProperty('FALLO_SIM'); }
}

// =====================================================================================
//  T8 — Mismo correo, mismo segundo, una fila ausente
// =====================================================================================
function p3_T8_1_enviar() { p3Enviar_(p3Enlazar_(), 'T8', p3Datos_({ apellidos: 'Ocho Uno', doc: 'TST3081A' })); }

function p3_T8_2_ejecutar() {
  const T = p3Informe_('T8');
  p3ConTry_(T, () => {
    const c = p3Enlazar_(), A = p3Listo_(c, 'T8', T);
    if (!A) return;
    const tA = A.getTimestamp().getTime(), mail = String(A.getRespondentEmail() || '').trim().toLowerCase();
    T.es('la respuesta A tiene una fila única exacta en Excel 3', buscaX3_(c, A).n === 1);
    T.es('A tiene correo', mail !== '');
    // B: mismo correo, MISMO SEGUNDO que A, distinta décima de segundo, y SIN fila en Excel 3 (aún no sincronizada).
    const tB = Math.floor(tA / 1000) * 1000 + ((tA % 1000) < 500 ? 900 : 100);
    const B = { getId: () => 'P3-FALSA-T8', getTimestamp: () => new Date(tB), getRespondentEmail: () => mail };
    const datos = c.h3.getRange(2, 1, c.h3.getLastRow() - 1, c.h3.getLastColumn()).getValues();
    const cab = c.h3.getRange(1, 1, 1, c.h3.getLastColumn()).getValues()[0].map(z => String(z).trim());
    const im = cab.indexOf(CAB.marca), ic = cab.indexOf(CAB.mail);
    const mismoSeg = datos.filter(r => r[im] instanceof Date && Math.floor(r[im].getTime() / 1000) === Math.floor(tB / 1000) && String(r[ic]).trim().toLowerCase() === mail).length;
    T.es('condición de la prueba: existe una fila del mismo segundo y mismo correo (la de A) y ninguna con la marca exacta de B', mismoSeg >= 1 && tB !== tA);
    const antes = p3Resumen_(c), ninc = P_().getProperty('NINC');
    const b = buscaX3_(c, B);
    T.es('B NO se asocia con la fila de A (n = 0)', b.n === 0, 'n=' + b.n);
    T.es('filaX3_ de B es null', filaX3_(c, B) === null);
    const x = procesarUna_(c, B);
    T.es('procesarUna_ de B devuelve pendiente_sync', x === 'pendiente_sync', x);
    T.es('no se creó OP ni INC para B', !leeJ_('OP:P3-FALSA-T8') && !leeJ_('INC:P3-FALSA-T8'));
    const despues = p3Resumen_(c);
    T.es('Excel 1 y Excel 2 sin cambios', antes.n1 === despues.n1 && antes.n2 === despues.n2 && antes.libres2 === despues.libres2);
    T.es('A sigue asociada a su propia fila', buscaX3_(c, A).n === 1);
    T.es('no se creó ninguna incidencia nueva', P_().getProperty('NINC') === ninc);
    p3Hecha_('T8');
  });
}

// =====================================================================================
//  T9 — Edición (simulada en la copia de Excel 3) con la operación a medias
// =====================================================================================
function p3_T9a_1_enviar() { p3Enviar_(p3Enlazar_(), 'T9a', p3Datos_({ apellidos: 'Nueve A', doc: 'TST3091A' })); }

function p3_T9a_2_ejecutar() {
  const T = p3Informe_('T9a — edición tras asignar número');
  p3ConTry_(T, () => {
    const c = p3Enlazar_(), R = p3Listo_(c, 'T9a', T);
    if (!R) return;
    const id = R.getId(), antes = p3Resumen_(c);
    let res = p3ConFallo_(c, 'tras_numero');
    T.es('operación interrumpida tras asignar número', res.porId[id] === 'interrumpida', String(res.porId[id]));
    const op = leeJ_('OP:' + id);
    T.es('OP en fase asignado, con número y con huella', !!op && op.fase === 'asignado' && !!op.num && !!op.fp);
    const num = op.num, maxTras = P_().getProperty('MAXNUM');       // MAXNUM justo después de asignar el número (incluye las reservas 337–346)
    p3Cambiar_(c, R, 'doc', 'TST3091B');
    res = procesarNuevas_(c);
    T.es('al reanudar: incidencia (no continúa)', res.porId[id] === 'incidencia', String(res.porId[id]));
    const inc = leeJ_('INC:' + id), op2 = leeJ_('OP:' + id), d = p3Resumen_(c);
    T.es('incidencia OPERACION_EDITADA_A_MEDIAS', !!inc && inc.tipo === 'OPERACION_EDITADA_A_MEDIAS', inc ? inc.tipo : 'ninguna');
    T.es('estado conservado (fase asignado y mismo número)', !!op2 && op2.fase === 'asignado' && op2.num === num);
    T.es('no se escribió nada en Excel 1 ni en Excel 2', antes.n1 === d.n1 && antes.n2 === d.n2 && antes.libres2 === d.libres2);
    T.es('MAXNUM no cambió al detectar la edición', P_().getProperty('MAXNUM') === maxTras);
    const n1 = P_().getProperty('NINC');
    res = procesarNuevas_(c);
    T.es('segunda pasada: saltada, sin nuevas incidencias ni borradores', res.porId[id] === 'saltada' && P_().getProperty('NINC') === n1);
    T.es('MAXNUM no cambió al repetir el ciclo', P_().getProperty('MAXNUM') === maxTras);
    try { resolverIncidencia_(c, id, 'CONFIRMAR_EXISTENTE', num); T.ko_('resolverIncidencia_ debería rechazar esta incidencia'); }
    catch (e) { T.es('resolverIncidencia_ rechaza esta incidencia', /no se resuelve/.test(String(e.message))); }
    p3Hecha_('T9a');
  });
}

function p3_T9b_1_enviar() { p3Enviar_(p3Enlazar_(), 'T9b', p3Datos_({ apellidos: 'Nueve B', doc: 'TST3092A' })); }

function p3_T9b_2_ejecutar() {
  const T = p3Informe_('T9b — edición tras escribir Excel 1');
  p3ConTry_(T, () => {
    const c = p3Enlazar_(), R = p3Listo_(c, 'T9b', T);
    if (!R) return;
    const id = R.getId(), d0 = p3Datos_({ apellidos: 'Nueve B', doc: 'TST3092A' }), antes = p3Resumen_(c);
    let res = p3ConFallo_(c, 'tras_excel1');
    T.es('operación interrumpida tras escribir Excel 1', res.porId[id] === 'interrumpida', String(res.porId[id]));
    const op = leeJ_('OP:' + id);
    T.es('OP en fase excel1', !!op && op.fase === 'excel1' && !!op.num && !!op.fp, op ? op.fase : 'sin OP');
    const num = op.num, keyOrig = clave_(d0.nombre, d0.apellidos);
    const x1a = leerX1_(c);
    T.es('Excel 1 ya contiene el socio con su nombre original', !!x1a.porNum[num] && x1a.porNum[num].key === keyOrig);
    p3Cambiar_(c, R, 'apellidos', 'Nueve B Cambiada');
    res = procesarNuevas_(c);
    T.es('al reanudar: incidencia (no continúa)', res.porId[id] === 'incidencia', String(res.porId[id]));
    const inc = leeJ_('INC:' + id), op2 = leeJ_('OP:' + id), x1 = leerX1_(c), x2 = leerX2_(c), d = p3Resumen_(c);
    T.es('incidencia OPERACION_EDITADA_A_MEDIAS', !!inc && inc.tipo === 'OPERACION_EDITADA_A_MEDIAS', inc ? inc.tipo : 'ninguna');
    T.es('estado conservado (fase excel1 y mismo número)', !!op2 && op2.fase === 'excel1' && op2.num === num);
    T.es('Excel 1 NO se reescribió con los datos nuevos (mismo nombre original)', !!x1.porNum[num] && x1.porNum[num].key === keyOrig);
    T.es('Excel 2 sin cambios (el socio no se escribió allí)', !x2.porNum[num] && d.n2 === antes.n2 && d.libres2 === antes.libres2);
    T.es('Excel 1 no ganó ninguna fila más desde la interrupción', d.n1 === antes.n1 + 1);
    T.es('no hay número duplicado en Excel 1', (x1.porClave[keyOrig] || []).filter(n => n === num).length === 1);
    p3Hecha_('T9b');
  });
}

function p3_T9c_1_enviar() { p3Enviar_(p3Enlazar_(), 'T9c', p3Datos_({ apellidos: 'Nueve C', doc: 'TST3093A' })); }

function p3_T9c_2_ejecutar() {
  const T = p3Informe_('T9c — control: misma interrupción SIN edición');
  p3ConTry_(T, () => {
    const c = p3Enlazar_(), R = p3Listo_(c, 'T9c', T);
    if (!R) return;
    const id = R.getId(), d0 = p3Datos_({ apellidos: 'Nueve C', doc: 'TST3093A' });
    let res = p3ConFallo_(c, 'tras_excel1');
    T.es('interrumpida tras Excel 1', res.porId[id] === 'interrumpida');
    const num = leeJ_('OP:' + id).num;
    res = procesarNuevas_(c);
    T.es('al reanudar sin editar, se completa como alta', res.porId[id] === 'alta', String(res.porId[id]));
    const op = leeJ_('OP:' + id), x1 = leerX1_(c), x2 = leerX2_(c), key = clave_(d0.nombre, d0.apellidos);
    T.es('OP completada con el mismo número', !!op && op.fase === 'completada' && op.num === num);
    T.es('un único socio con ese nombre en Excel 1 y en Excel 2', (x1.porClave[key] || []).length === 1 && (x2.porClave[key] || []).length === 1);
    T.es('sin incidencia', !leeJ_('INC:' + id));
    p3Hecha_('T9c');
  });
}

// ---- T9d: dos respuestas (alta + segunda con mismo nombre → NOMBRE_COINCIDENTE → CONFIRMAR_EXISTENTE → edición del documento) ----
function p3_T9d_1_enviar() { p3Enviar_(p3Enlazar_(), 'T9d-1', p3Datos_({ apellidos: 'Nueve D', doc: 'TST3094A' })); }

function p3_T9d_2_procesar_y_enviar_segunda() {
  const T = p3Informe_('T9d — paso 2 (procesar la primera y enviar la segunda)');
  p3ConTry_(T, () => {
    const c = p3Enlazar_(), R1 = p3Listo_(c, 'T9d-1', T);
    if (!R1) return;
    const res = procesarNuevas_(c);
    T.es('primera respuesta: alta completada', res.porId[R1.getId()] === 'alta', String(res.porId[R1.getId()]));
    p3Hecha_('T9d-1');
    p3Enviar_(c, 'T9d-2', p3Datos_({ apellidos: 'Nueve D', doc: 'TST3094B' }));    // mismo nombre y apellidos, OTRO documento
  });
}

function p3_T9d_3_ejecutar() {
  const T = p3Informe_('T9d — edición tras CONFIRMAR_EXISTENTE (op.h sin huella)');
  p3ConTry_(T, () => {
    const c = p3Enlazar_(), R2 = p3Listo_(c, 'T9d-2', T);
    if (!R2) return;
    const id2 = R2.getId(), env = p3Env_();
    const num = leeJ_('OP:' + env['T9d-1'].id).num;
    let res = procesarNuevas_(c);
    T.es('segunda respuesta: incidencia NOMBRE_COINCIDENTE', res.porId[id2] === 'incidencia' && !!leeJ_('INC:' + id2) && leeJ_('INC:' + id2).tipo === 'NOMBRE_COINCIDENTE');
    const r = resolverIncidencia_(c, id2, 'CONFIRMAR_EXISTENTE', num);
    const op = leeJ_('OP:' + id2);
    T.es('resuelta: OP en asignado con h y SIN huella', r === 'resuelta' && !!op && op.fase === 'asignado' && !!op.h && !op.fp);
    const antes = p3Resumen_(c);
    p3Cambiar_(c, R2, 'doc', 'TST3094C');                                              // el documento cambia ANTES del primer proceso posterior
    res = procesarNuevas_(c);
    T.es('al procesar: incidencia (no acepta la identidad nueva)', res.porId[id2] === 'incidencia', String(res.porId[id2]));
    const inc = leeJ_('INC:' + id2), op2 = leeJ_('OP:' + id2), d = p3Resumen_(c);
    T.es('incidencia OPERACION_EDITADA_A_MEDIAS', !!inc && inc.tipo === 'OPERACION_EDITADA_A_MEDIAS', inc ? inc.tipo : 'ninguna');
    T.es('la operación no se completó ni fijó huella nueva', !!op2 && op2.fase === 'asignado' && !op2.fp);
    T.es('Excel 1 y Excel 2 sin cambios', antes.n1 === d.n1 && antes.n2 === d.n2 && antes.libres2 === d.libres2);
    p3Hecha_('T9d-2');
  });
}

// =====================================================================================
//  T11 — El registro de errores no contiene datos personales
// =====================================================================================
function p3_T11_1_enviar() { p3Enviar_(p3Enlazar_(), 'T11', p3Datos_({ apellidos: 'Once Uno', doc: 'TST3111A' })); }

function p3_T11_2_ejecutar() {
  const T = p3Informe_('T11 — registro de errores');
  p3ConTry_(T, () => {
    const c = p3Enlazar_(), R = p3Listo_(c, 'T11', T);
    if (!R) return;
    const d = p3Datos_({ apellidos: 'Once Uno', doc: 'TST3111A' }), id = R.getId();
    const mail = String(R.getRespondentEmail() || '').trim();
    if (typeof Logger.getLog !== 'function') { T.pend_('Logger.getLog no disponible: no se puede inspeccionar el registro'); p3Anota_('T11', { estado: 'enviada' }); return; }
    // Se sustituye TEMPORALMENTE (solo en memoria) escribirX1_ por una versión que falla con un mensaje CARGADO de datos personales de prueba.
    const original = escribirX1_;
    escribirX1_ = function () { throw new Error('DATOS ' + d.nombre + ' ' + d.apellidos + ' ' + d.doc + ' ' + mail); };
    const marca = Logger.getLog().length;
    let res;
    try { res = procesarNuevas_(c); } finally { escribirX1_ = original; }
    const nuevo = Logger.getLog().slice(marca), minus = nuevo.toLowerCase();
    T.es('la respuesta termina como «errores»', res.porId[id] === 'errores', String(res.porId[id]));
    T.es('hay una línea de error del motor', /Error en una respuesta/.test(nuevo));
    T.es('el registro NO contiene el nombre, los apellidos, el documento ni el correo del mensaje de error',
         minus.indexOf(d.apellidos.toLowerCase()) < 0 && minus.indexOf(d.doc.toLowerCase()) < 0 && minus.indexOf('datos ') < 0 && (!mail || minus.indexOf(mail.toLowerCase()) < 0));
    T.es('la línea tiene exactamente el formato controlado (tipo + ID técnico)', /Error en una respuesta \(tipo [A-Za-z]{0,30}, respuesta [^\s,()]+\)\./.test(nuevo));
    res = procesarNuevas_(c);                                                           // con la función restaurada, la misma respuesta se completa
    T.es('restaurada la función, la respuesta se completa', res.porId[id] === 'alta', String(res.porId[id]));
    p3Hecha_('T11');
  });
}

// =====================================================================================
//  E — PRUEBA INTEGRADA MANUAL: edición REAL (enlace de edición de Forms) de una operación incompleta
// =====================================================================================
function p3_E_1_enviar() { p3Enviar_(p3Enlazar_(), 'E', p3Datos_({ apellidos: 'Edicion Real', doc: 'TST3099A' })); }
function p3_E_2a_interrumpir_tras_numero() { p3E2_('tras_numero'); }
function p3_E_2b_interrumpir_tras_excel1() { p3E2_('tras_excel1'); }

function p3E2_(punto) {
  const T = p3Informe_('E — paso 2 (interrumpir ' + punto + ')');
  p3ConTry_(T, () => {
    const c = p3Enlazar_(), R = p3Listo_(c, 'E', T);
    if (!R) return;
    const id = R.getId(), d0 = p3Datos_({ apellidos: 'Edicion Real', doc: 'TST3099A' });
    const res = p3ConFallo_(c, punto);
    T.es('operación interrumpida en «' + punto + '»', res.porId[id] === 'interrumpida', String(res.porId[id]));
    const op = leeJ_('OP:' + id), fase = punto === 'tras_numero' ? 'asignado' : 'excel1';
    T.es('OP en fase ' + fase + ', con número y con huella', !!op && op.fase === fase && !!op.num && !!op.fp, op ? op.fase : 'sin OP');
    const base = p3Resumen_(c), x1 = leerX1_(c);
    // El enlace privado de edición NO se escribe en el registro: se deja en una hoja de la copia de Excel 3 (que se borra al limpiar).
    const hoja = c.ss3.getSheetByName(P3_HOJA_ENLACE) || c.ss3.insertSheet(P3_HOJA_ENLACE);
    hoja.getRange(1, 1).setValue(R.getEditResponseUrl());
    hoja.getRange(2, 1).setValue('Enlace PRIVADO de edición de la respuesta de prueba. No lo compartas ni lo copies a ningún informe.');
    SpreadsheetApp.flush();
    p3Anota_('E', { estado: 'interrumpida', punto: punto, num: op.num, ts: R.getTimestamp().getTime(), nResp: c.form.getResponses().length,
                    n1: base.n1, n2: base.n2, libres2: base.libres2, maxnum: Number(P_().getProperty('MAXNUM')),
                    key: (x1.porNum[op.num] && x1.porNum[op.num].key) || null, keyOrig: clave_(d0.nombre, d0.apellidos) });
    Logger.log('INSTRUCCIONES PARA ALE: abre en Drive el archivo «' + P3_MARCA + 'Excel 3 (respuestas de prueba)», hoja «' + P3_HOJA_ENLACE + '», celda A1 (el enlace no se muestra aquí).');
    Logger.log('Ábrelo, CAMBIA el campo «Número de DNI o Pasaporte» (p. ej. añade una letra al final) y envía la edición. Después espera a que Excel 3 refleje la nueva marca y ejecuta p3_E_3_edicion_y_reanudar() (repetible).');
  });
}

function p3_E_3_edicion_y_reanudar() {
  const T = p3Informe_('E — paso 3 (edición real y reanudación)');
  p3ConTry_(T, () => {
    const c = p3Enlazar_(), e = p3Env_().E;
    if (!e) { T.ko_('no hay prueba E: ejecuta p3_E_1_enviar'); return; }
    if (e.estado !== 'interrumpida') { T.pend_('La prueba E está en estado «' + e.estado + '»' + (e.estado === 'enviada' ? ': ejecuta primero p3_E_2a/2b' : ': no se repite')); return; }
    let resp;
    try { resp = c.form.getResponse(e.id); } catch (x) { T.ko_('Forms ya no conserva la respuesta con el ID registrado'); return; }
    const ts = resp.getTimestamp().getTime();
    if (ts === e.ts) { T.pend_('La respuesta todavía no ha sido editada (su marca temporal no ha cambiado). No se ha modificado nada'); return; }
    T.ok_('Forms conserva el ID de la respuesta y su marca temporal ha cambiado');
    T.es('la edición no creó otra respuesta (mismo número de respuestas)', c.form.getResponses().length === e.nResp);
    c.h3 = hojaX3_(c.ss3);
    if (!c.h3 || buscaX3_(c, resp).n !== 1) { T.pend_('Excel 3 aún no refleja la nueva marca exacta. No se ha modificado nada: reintentar más tarde'); return; }
    p3Anota_('E', { estado: 'ejecutando' });
    const id = e.id, res = procesarNuevas_(c);
    T.es('al reanudar: incidencia (no continúa)', res.porId[id] === 'incidencia',
         String(res.porId[id]) + (res.porId[id] === 'alta' ? ' → la edición no cambió ningún dato identificativo: repetir la prueba con otras copias' : ''));
    const inc = leeJ_('INC:' + id), op2 = leeJ_('OP:' + id), d = p3Resumen_(c), x1 = leerX1_(c), x2 = leerX2_(c);
    const fase = e.punto === 'tras_numero' ? 'asignado' : 'excel1';
    T.es('incidencia OPERACION_EDITADA_A_MEDIAS', !!inc && inc.tipo === 'OPERACION_EDITADA_A_MEDIAS', inc ? inc.tipo : 'ninguna');
    T.es('estado conservado (fase ' + fase + ' y mismo número)', !!op2 && op2.fase === fase && op2.num === e.num);
    T.es('sin escrituras adicionales en Excel 1 ni en Excel 2', d.n1 === e.n1 && d.n2 === e.n2 && d.libres2 === e.libres2);
    T.es('el número no se duplicó ni avanzó', Number(P_().getProperty('MAXNUM')) === e.maxnum);
    if (e.punto === 'tras_excel1') {
      T.es('Excel 1 conserva el nombre original (no se reescribió)', !!x1.porNum[e.num] && x1.porNum[e.num].key === e.key);
      T.es('sin duplicados del número en Excel 1', (x1.porClave[e.keyOrig] || []).filter(n => n === e.num).length === 1);
      T.es('Excel 2 no contiene el número', !x2.porNum[e.num]);
    } else {
      T.es('Excel 1 conserva el número reservado en B y C:D siguen vacías (sin datos del socio)', !!x1.porNum[e.num] && x1.porNum[e.num].key === '|');
    }
    p3Hecha_('E');
  });
}

// =====================================================================================
//  CORREO CON RESPONDER_INPUT (copia del formulario con la configuración de correo ORIGINAL)
// =====================================================================================
/** Copia del formulario SIN cambiar la modalidad de correo. Un script no puede responder en RESPONDER_INPUT: debe responder Ale a mano, una vez. */
function p3_correo_crear_copia() {
  if (leeJ_('P3_CORREO')) { Logger.log('Ya existe la copia de correo. Ejecuta p3_borrarCopias() antes de rehacerla.'); return; }
  const ids = {};
  const registra = (k, id) => { ids[k] = id; guardaJ_('P3_CORREO', ids); };
  registra('form', DriveApp.getFileById(P3_ORIG.form).makeCopy(P3_MARCA + 'Formulario RESPONDER_INPUT').getId());
  const ss = SpreadsheetApp.create(P3_MARCA + 'Excel 3 correo (respuestas de prueba)');
  registra('x3', ss.getId());
  const f = FormApp.openById(ids.form);
  f.getItems().filter(it => String(it.getType()) === 'FILE_UPLOAD').forEach(it => f.deleteItem(it));   // solo en la COPIA; la modalidad de correo NO se toca
  if (typeof f.isPublished === 'function' && !f.isPublished()) f.setPublished(true);
  f.setAcceptingResponses(true);
  f.setAllowResponseEdits(true);                                                                   // solo en la COPIA, para poder probar la edición
  f.setDestination(FormApp.DestinationType.SPREADSHEET, ss.getId());
  Logger.log('Copia lista. Modalidad de correo de la copia (igual que el original, sin tocar): ' + (typeof f.getEmailCollectionType === 'function' ? f.getEmailCollectionType() : 'n/d'));
  Logger.log('Enlace para responder UNA vez a mano con tu correo (copia de prueba, no el formulario real): ' + f.getPublishedUrl());
  Logger.log('Después ejecuta p3_correo_comprobar() (repetible). Si quieres comprobar también la edición, edita esa respuesta con su enlace «Editar respuesta» y vuelve a ejecutarla.');
}

/** Solo lectura. Registra SOLO sí/no: nunca el correo, ni marcas, ni datos. Repetible. */
function p3_correo_comprobar() {
  const T = p3Informe_('Correo en RESPONDER_INPUT');
  p3ConTry_(T, () => {
    const ids = leeJ_('P3_CORREO');
    if (!ids) throw new Error('Falta la copia: ejecuta p3_correo_crear_copia()');
    const orig = P3_CLAVES.map(k => P3_ORIG[k]);
    if (orig.indexOf(ids.form) >= 0 || orig.indexOf(ids.x3) >= 0) throw new Error('PROHIBIDO: un ID de trabajo es un original');
    [ids.form, ids.x3].forEach(i => { if (DriveApp.getFileById(i).getName().indexOf(P3_MARCA) !== 0) throw new Error('PROHIBIDO: archivo sin marca de prueba'); });
    const f = FormApp.openById(ids.form), resp = f.getResponses();
    if (!resp.length) { T.pend_('Aún no hay ninguna respuesta en la copia: responde una vez con el enlace y vuelve a ejecutar'); return; }
    const r = resp[resp.length - 1];
    T.es('el formulario copia recopila correos', f.collectsEmail() === true);
    let mail = ''; try { mail = String(r.getRespondentEmail() || '').trim().toLowerCase(); } catch (e) {}
    T.es('getRespondentEmail() devuelve un valor', mail !== '');
    const h = hojaX3_(SpreadsheetApp.openById(ids.x3));
    if (!h || h.getLastRow() < 2) { T.pend_('La hoja de la copia aún no tiene la fila (sincronización): reintentar más tarde'); return; }
    const cab = h.getRange(1, 1, 1, h.getLastColumn()).getValues()[0].map(z => String(z).trim());
    const im = cab.indexOf(CAB.marca), ic = cab.indexOf(CAB.mail);
    T.es('Excel 3 de la copia tiene las columnas de marca y correo', im >= 0 && ic >= 0);
    const t = r.getTimestamp().getTime();
    const filas = h.getRange(2, 1, h.getLastRow() - 1, cab.length).getValues().filter(z => z[im] instanceof Date && z[im].getTime() === t);
    if (filas.length === 0) { T.pend_('Excel 3 de la copia aún no refleja la marca exacta de la respuesta: reintentar más tarde'); return; }
    T.es('hay exactamente una fila con la marca exacta de la respuesta', filas.length === 1, filas.length + ' fila(s)');
    T.es('el correo de getRespondentEmail() COINCIDE con la columna de correo de Excel 3', filas.length === 1 && String(filas[0][ic]).trim().toLowerCase() === mail && mail !== '');
    const ant = leeJ_('P3_CORREO_PREV');
    if (ant && ant.id === r.getId() && ant.ts !== t) {
      T.ok_('(edición) misma respuesta: el ID se conserva y la marca temporal ha cambiado');
      T.es('(edición) el correo sigue presente y coincide tras editar', mail !== '' && filas.length === 1 && String(filas[0][ic]).trim().toLowerCase() === mail);
    }
    guardaJ_('P3_CORREO_PREV', { id: r.getId(), ts: t });
  });
}

// =====================================================================================
//  LIMPIEZA (REINTENTABLE: no pierde nunca la referencia de un borrador que no se pudo eliminar)
// =====================================================================================
/** Qué borrador guarda una propiedad INC:/AV:/PAGO:. → {id} | {incierto:true} (se interrumpió al crearlo; puede existir sin ID) | null (no hay borrador). */
function p3RefBorrador_(k, o) {
  if (!o) return null;
  if (k.indexOf('INC:') === 0) return typeof o.idBorrador === 'string' ? { id: o.idBorrador } : null;
  if (typeof o.borrador === 'string') return { id: o.borrador };
  return (o.creando && !o.hecho) ? { incierto: true } : null;
}

/**
 * 1) Elimina los borradores creados por el motor (por ID). Si Gmail no permite eliminar alguno, CONSERVA su propiedad (INC:/AV:/PAGO:) para reintentar.
 *    Si no se puede ni listar los borradores, no borra nada y termina.
 * 2) Manda a la papelera las copias con marca de prueba (las que fallen conservan su referencia).
 * 3) Borra las demás propiedades del proyecto de pruebas, SALVO las conservadas.
 * Vuelve a ejecutarla hasta que diga «todo limpio».
 */
function p3_borrarCopias() {
  const p = P_(), props = p.getProperties(), conservar = {};
  let borr = 0, yaNoEstaban = 0, fallidos = 0, inciertos = 0, ids;
  try { ids = GmailApp.getDrafts().map(d => d.getId()); }
  catch (e) { Logger.log('No se pudo consultar Gmail: no se borra nada (ni borradores ni propiedades). Reintentar más tarde.'); return; }
  Object.keys(props).forEach(k => {
    if (k.indexOf('INC:') !== 0 && k.indexOf('AV:') !== 0 && k.indexOf('PAGO:') !== 0) return;
    let o = null; try { o = JSON.parse(props[k]); } catch (e) { conservar[k] = props[k]; fallidos++; return; }   // ilegible: se conserva
    const ref = p3RefBorrador_(k, o);
    if (!ref) return;
    if (ref.incierto) { conservar[k] = props[k]; inciertos++; return; }                                         // puede existir un borrador sin ID: revisar a mano
    if (ids.indexOf(ref.id) < 0) { yaNoEstaban++; return; }                                                      // ya no está en Borradores
    try { GmailApp.getDraft(ref.id).deleteDraft(); borr++; }
    catch (e) { conservar[k] = props[k]; fallidos++; }                                                           // no se pudo: se conserva para reintentar
  });
  const orig = P3_CLAVES.map(k => P3_ORIG[k]), pendientes = {};
  ['P3_IDS', 'P3_CORREO'].forEach(clave => {
    const ids3 = leeJ_(clave) || {}, rest = {};
    Object.keys(ids3).forEach(k => {
      try {
        if (orig.indexOf(ids3[k]) >= 0) return;                                               // un original: se descarta la referencia sin tocarlo
        const f = DriveApp.getFileById(ids3[k]);
        if (f.getName().indexOf(P3_MARCA) !== 0) { rest[k] = ids3[k]; return; }               // sin marca: no se borra, se conserva la referencia
        f.setTrashed(true);
      } catch (e) { rest[k] = ids3[k]; }
    });
    if (Object.keys(rest).length) pendientes[clave] = rest;
  });
  const EXACTAS = ['SECRET', 'T0', 'MAXNUM', 'NINC', 'FALLO_SIM'], PREFIJOS = ['OP:', 'INC:', 'H:', 'HP:', 'PRE:', 'AV:', 'PAGO:', 'P3_'];
  Object.keys(props).filter(k => (EXACTAS.indexOf(k) >= 0 || PREFIJOS.some(pr => k.indexOf(pr) === 0)) && !(k in conservar)).forEach(k => p.deleteProperty(k));
  Object.keys(pendientes).forEach(k => p.setProperty(k, JSON.stringify(pendientes[k])));
  const sinTerminar = fallidos + inciertos + Object.keys(pendientes).length;
  Logger.log('Borradores eliminados: ' + borr + ' | ya ausentes: ' + yaNoEstaban + ' | NO eliminados (referencia conservada): ' + fallidos + ' | inciertos (revisar Borradores a mano; referencia conservada): ' + inciertos +
    ' | copias sin borrar: ' + Object.keys(pendientes).length + (sinTerminar ? ' → REPETIR p3_borrarCopias() o revisar a mano.' : ' | todo limpio.'));
}
