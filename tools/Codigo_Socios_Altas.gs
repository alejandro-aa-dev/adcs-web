/**
 * AUTOMATIZADOR DE ALTAS Y RENOVACIONES DE LA ADCS — MOTOR v3 (preparado para la Fase 4)
 * ESTADO: NO ACTIVADO (ACTIVADO = false). Las versiones anteriores se probaron solo sobre COPIAS (Fase 2 y Fase 3, 23/11/2026). Los cambios de la v3
 * (lista cerrada de niveles, letra morada de profesores, formato neutro de filas nuevas, bienvenidaActiva_) NO se han ejecutado todavía.
 *
 * Proyecto Apps Script independiente (no vinculado a ninguna hoja; NUNCA en el proyecto del script nocturno de Excel 3, que conserva solo el nocturno), propiedad de la cuenta que tiene acceso de edición a los cuatro
 * documentos (formulario, Excel 1, Excel 2, Excel 3). Es el MISMO motor que se probó en la Fase 2 sobre copias (grupos A, B, C e ID),
 * con estos añadidos, que NO se han probado todavía (ver docs/automatizador-fase3.md, apartado «Lógica nueva sin probar»):
 *   1. Respuesta ya procesada que se edita → aviso administrativo (borrador), sin crear otra alta y sin ignorarla en silencio.
 *   2. Respuesta anterior al automatizador (PRE:) que se edita → mismo aviso (su marca temporal nueva superaría T0 y se trataría como nueva).
 *   3. Marca temporal aún sin reflejar en Excel 3 → «pendiente de sincronización» durante SYNC_MAX_MIN minutos, no incidencia definitiva.
 *   4. Control de pagos (casilla F de Excel 2) → borrador de bienvenida en Gmail. NUNCA se envía: solo GmailApp.createDraft.
 *   5. Datos de producción en lugar de copias, y bloqueo general ACTIVADO.
 *
 * REGLAS (cerradas en el diseño y verificadas en la Fase 2)
 *  - HMAC conocido → se recupera el número y se comprueba nombre+apellidos normalizados (si no coinciden: DISCREPANCIA_DOC_NOMBRE).
 *  - HMAC desconocido pero nombre+apellidos coinciden con Excel 1 o 2 → incidencia NOMBRE_COINCIDENTE.
 *  - Sin HMAC y sin coincidencia de nombre → alta automática. El correo compartido nunca es criterio de duplicado. Sin coincidencia aproximada.
 *  - Solo se guarda el HMAC-SHA-256 del documento (secreto en ScriptProperties). El documento NO se escribe en Excel 1 (columna E).
 *  - Sin disparadores hasta que Ale autorice la Fase 4 (instalarDisparador). Ningún correo se envía nunca.
 *  - Los registros no contienen nombres, documentos, correos ni marcas temporales.
 */

// ---------- Bloqueo general: nada escribe mientras sea false ----------
const ACTIVADO = false;                      // Fase 4: solo Ale puede cambiarlo, con su aprobación expresa

// ---------- Documentos de producción ----------
const IDS = {
  form: '1cjwM64KtvrCUkHPEl2F42wWPYNKhm5ZvW93flFMNmN4',
  x1: '1ra9-kknB6MiN02XxJpADxWXWtthWXP2Xr4_UzMeCoKg',   // Lista maestra CONFIRMADA por Ale (23/11/2026)
  x2: '13MDuxiFJ5-hVUERCPj5_qs_z3qlsunb3zlfHgRfC1OM',
  x3: '18wDNoqQPCmNH1-AurrtH38AdMVldSvGHHvdU7klUwoQ'
};
const ADMIN = 'oboeyfagotsevilla@gmail.com';             // destinatario de los borradores de aviso (la cuenta que ejecuta es otra cuestión: ver documentación)
const ASUNTO_INCIDENCIA = 'ADCS automatizador — incidencia ';
const ASUNTO_AVISO = 'ADCS automatizador — aviso ';

// ---------- Estructura comprobada en la Fase 1 (y revisada en vivo en la Fase 2) ----------
const HOJA_X1 = 'Lista de socios';     // cabecera fila 4 (B número, C nombre, D apellidos, E DNI = NUNCA se escribe); datos desde fila 5; número n<=365 en fila n+4
const HOJA_X2 = '202627';              // CAMBIA CADA CURSO. Cabecera fila 2; datos desde fila 3; huecos prenumerados (col. A «Orden») hasta la leyenda (Negrita/Rojo/Morado en col. B)
const HOJA_X3 = 'Respuestas de formulario 1';
const X1_PRIMERA = 5, X2_PRIMERA = 3;
const RESERVA_DESDE = 337, LIBRE_HASTA = 365, NUM_NUEVAS_DESDE = 366, HONOR_DESDE = 1000;
const CAB = {
  marca: 'Marca temporal', mail: 'Dirección de correo electrónico', nombre: 'Nombre', apellidos: 'Apellidos',
  doc: 'Número de DNI o Pasaporte', dir: 'Dirección postal habitual el presente curso escolar',
  instr: 'Instrumento', nivel: 'Nivel musical actual'
};
// «Nivel musical actual» es una lista CERRADA en el formulario (decisión de Ale, 23/11/2026). Las cadenas se comparan COMPLETAS (sin tildes ni mayúsculas); no se busca texto suelto.
// «Titulado/a en música» NO cuenta como profesional (decisión de Ale). Si el nivel no coincide con ninguna opción, la respuesta va a incidencia (no se supone «no profesional»).
const NIVELES_NO_PROFESIONALES = ['Aficionado/a', 'Estudiante enseñanzas básicas de música', 'Estudiante enseñanzas profesionales de música',
  'Estudiante enseñanzas superiores de música', 'Titulado/a en música', 'Otros'];
const NIVELES_PROFESIONALES = ['Profesor/a (escuela o conservatorio)', 'Profesional (orquesta o solista)'];
const COLOR_MORADO = '#9900ff';   // color de LETRA (formato manual de Excel 2), columnas B, C, D, E y G
const COLOR_PENDIENTE = '#ffff00';
const FASES = ['leida', 'asignado', 'excel1', 'excel2', 'completada'];

// ---------- Parámetros nuevos de la Fase 3 (valores PROVISIONALES, a confirmar por Ale) ----------
const SYNC_MAX_MIN = 60;                     // minutos que se espera a que Excel 3 refleje la marca temporal de una respuesta antes de abrir incidencia
const INICIO_CURSO = new Date(2026, 8, 11);  // CAMBIA CADA CURSO (mismo valor que INICIO_CURSO_AVISOS del script nocturno). Los pagos solo se enlazan con respuestas desde esta fecha
const BIENVENIDA_ACTIVA = true;              // true solo cuando Ale haya aprobado el TEXTO de bienvenida (apartado del control de pagos)
const ASUNTO_BIENVENIDA = 'Bienvenido/a a la ADCS';
const PLANTILLA_BIENVENIDA =                 // Texto aprobado por Ale. {nombre} y {numero} se sustituyen (cada uno aparece UNA sola vez: replace solo cambia la primera aparición)
  'Hola, {nombre}:\n\n' +
  'Hemos registrado el pago de tu cuota. ¡Muchas gracias y bienvenido/a a la ADCS!\n\n' +
  'Tu número de socio/a es el {numero}. Te recomendamos guardarlo, porque puede hacerte falta si nos escribes.\n\n' +
  'Cualquier duda o cambio en tus datos puedes comunicárnoslo respondiendo a este correo.\n\n' +
  'Un cordial saludo,\n\n' +
  'Irene Pérez Cantillón,\nSecretaria de la ADCS\n\n' +
  'ASOCIACIÓN DE DOBLE CAÑA DE SEVILLA (ADCS)\nwww.adcsevilla.es\n';

/** Permite a las pruebas sustituir en memoria este interruptor (una const no se puede reasignar). Producción: devuelve BIENVENIDA_ACTIVA. */
function bienvenidaActiva_() { return BIENVENIDA_ACTIVA; }

function requiereActivo_() {
  if (!ACTIVADO) throw new Error('Automatizador NO activado (ACTIVADO = false). La Fase 4 necesita la aprobación expresa de Ale.');
}

// =====================================================================================
//  UTILIDADES PURAS (idénticas a las probadas en la Fase 2)
// =====================================================================================
/** Elimina TODO lo que no sea letra o cifra (espacios, puntos, guiones, barras, guiones bajos…) y pasa a mayúsculas. */
function normDoc_(s) { return String(s == null ? '' : s).replace(/[^\p{L}\p{N}]/gu, '').toUpperCase(); }

function normNombre_(s) {
  return String(s == null ? '' : s).toLowerCase()
    .replace(/ñ/g, '\u0001').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\u0001/g, 'ñ')
    .replace(/\s+/g, ' ').trim();
}

function clave_(nombre, apellidos) { return normNombre_(nombre) + '|' + normNombre_(apellidos); }

function numero_(v) {
  if (typeof v === 'number' && isFinite(v) && Math.floor(v) === v) return v;
  const t = String(v == null ? '' : v).trim();
  return /^\d+$/.test(t) ? Number(t) : null;
}

/** Localidad tras el código postal; null si no se identifica (nunca se copia la dirección). */
function procedencia_(dir) {
  const m = String(dir == null ? '' : dir).match(/\b\d{5}\b[\s,.\-–]*([A-Za-zÁÉÍÓÚÜÑáéíóúüñ][^,;()\d\n]*)/);
  if (!m) return null;
  const loc = m[1].trim().replace(/[\s.\-]+$/, '');
  return loc || null;
}

/** {valor, profesor, nivelDesconocido} o null si no se reconoce el instrumento (o aparecen ambos). Profesor/a solo si el nivel es EXACTAMENTE una de las dos opciones profesionales. */
function instrumento_(texto, nivel) {
  const t = normNombre_(texto);
  const oboe = /oboe/.test(t), fagot = /fagot/.test(t);
  if (oboe === fagot) return null;
  const n = normNombre_(nivel);
  const prof = NIVELES_PROFESIONALES.some(p => normNombre_(p) === n);
  const conocido = prof || NIVELES_NO_PROFESIONALES.some(p => normNombre_(p) === n);
  const base = oboe ? 'Oboe' : 'Fagot';
  return { valor: prof ? base + ' Profesor/a' : base, profesor: prof, nivelDesconocido: !conocido };
}

function hex_(bytes) { return bytes.map(b => ('0' + (b & 0xff).toString(16)).slice(-2)).join(''); }

function hmacHex_(doc, secreto) {
  return hex_(Utilities.computeHmacSha256Signature(normDoc_(doc), secreto));
}

// =====================================================================================
//  ESTADO INTERNO (PropertiesService; nada se guarda en los documentos)
//    SECRET · T0 (punto de partida) · MAXNUM · NINC · PRE:<idRespuesta> = respuesta existente al inicializar
//    H:<hmac> = nº socio · HP:<hmac> = id (reclamo pendiente)
//    OP:<idRespuesta> = {fase, modo, num, h, ts, fp, autorizadoNuevo} · INC:<idRespuesta> = {tipo, borrador}
//    AV:<clave> = {creando|hecho, borrador} (avisos administrativos únicos) · PAGO:<idRespuesta> = {creando|hecho, borrador}
// =====================================================================================
const P_ = () => PropertiesService.getScriptProperties();
function leeJ_(k) { const v = P_().getProperty(k); return v ? JSON.parse(v) : null; }
function guardaJ_(k, o) { P_().setProperty(k, JSON.stringify(o)); }
function falloSim_(punto) { if (P_().getProperty('FALLO_SIM') === punto) throw new Error('FALLO_SIMULADO'); }

function hojaX3_(ss) {
  const porNombre = ss.getSheetByName(HOJA_X3);
  if (porNombre) return porNombre;
  return ss.getSheets().filter(h => h.getLastColumn() > 0 && String(h.getRange(1, 1).getValue()).trim() === CAB.marca)[0] || null;
}

function ctx_() {
  const c = { ids: IDS };
  c.form = FormApp.openById(IDS.form);
  c.h1 = SpreadsheetApp.openById(IDS.x1).getSheetByName(HOJA_X1);
  c.h2 = SpreadsheetApp.openById(IDS.x2).getSheetByName(HOJA_X2);
  c.ss3 = SpreadsheetApp.openById(IDS.x3);
  c.h3 = hojaX3_(c.ss3);
  if (!c.h1 || !c.h2 || !c.h3) throw new Error('No se encuentra una hoja esperada (Excel 1, Excel 2 o Excel 3)');
  return c;
}

// =====================================================================================
//  LECTURA DE LAS LISTAS (en memoria; nunca se registran datos personales)
// =====================================================================================
function leerX1_(c) {
  const h = c.h1, ult = h.getLastRow();
  const v = ult >= X1_PRIMERA ? h.getRange(X1_PRIMERA, 2, ult - X1_PRIMERA + 1, 3).getValues() : [];
  const x = { h: h, porNum: {}, porClave: {}, maxOrd: 0, filaHonor: null };
  v.forEach((r, i) => {
    const n = numero_(r[0]);
    if (n === null) return;
    const fila = X1_PRIMERA + i, key = clave_(r[1], r[2]);
    x.porNum[n] = { fila: fila, key: key };
    if (key !== '|') (x.porClave[key] = x.porClave[key] || []).push(n);
    if (n >= HONOR_DESDE) { if (x.filaHonor === null) x.filaHonor = fila; }
    else if (n > x.maxOrd) x.maxOrd = n;
  });
  return x;
}

function leerX2_(c) {
  const h = c.h2, ult = h.getLastRow();
  const rango = h.getRange(X2_PRIMERA, 1, ult - X2_PRIMERA + 1, 7);
  const v = rango.getValues(), fo = rango.getFormulas();
  const x = { h: h, porNum: {}, porClave: {}, libres: [], leyenda: null };
  for (let i = 0; i < v.length; i++) {
    if (/^(negrita|rojo|morado)\s*:/i.test(String(v[i][1]).trim())) { x.leyenda = X2_PRIMERA + i; break; }
  }
  const fin = x.leyenda ? x.leyenda - 1 : ult;
  for (let fila = X2_PRIMERA; fila <= fin; fila++) {
    const r = v[fila - X2_PRIMERA];
    const f = fo[fila - X2_PRIMERA];
    // libre solo si B:E no tienen valores NI fórmulas, y A no tiene una fórmula (aunque su resultado sea vacío): así el motor salta la fila o da SIN_HUECO_X2 ANTES de asignar número o escribir
    const vacia = [r[1], r[2], r[3], r[4]].every(z => String(z).trim() === '') && [f[1], f[2], f[3], f[4]].every(z => String(z).trim() === '') && String(f[0]).trim() === '';
    if (vacia) { x.libres.push(fila); continue; }
    const n = numero_(r[1]);
    if (n !== null) {
      const key = clave_(r[2], r[3]);
      x.porNum[n] = { fila: fila, key: key };
      if (key !== '|') (x.porClave[key] = x.porClave[key] || []).push(n);
    }
  }
  return x;
}

/**
 * Localiza la fila de Excel 3 por marca temporal EXACTA (milisegundos) + correo.
 * n = 1 → única (con los datos); n = 0 → ninguna (puede ser retraso de sincronización); n > 1 → ambigua; n = -1 → no se puede buscar (motivo).
 */
function buscaX3_(c, resp) {
  const h = c.h3;
  if (!h || h.getLastRow() < 2) return { n: 0 };
  const cab = h.getRange(1, 1, 1, h.getLastColumn()).getValues()[0].map(z => String(z).trim());
  const idx = {};
  Object.keys(CAB).forEach(k => { idx[k] = cab.indexOf(CAB[k]); });
  if (idx.marca < 0 || idx.mail < 0) return { n: -1, motivo: 'CABECERAS_X3' };
  const datos = h.getRange(2, 1, h.getLastRow() - 1, cab.length).getValues();
  const t = resp.getTimestamp().getTime();
  let mail = '';
  try { mail = String(resp.getRespondentEmail() || '').trim().toLowerCase(); } catch (e) {}
  if (!mail) return { n: -1, motivo: 'CORREO_VACIO' };
  const busca = f => {
    const m = [];
    datos.forEach((r, i) => {
      const tm = r[idx.marca];
      if (tm instanceof Date && f(tm.getTime()) === f(t) && String(r[idx.mail]).trim().toLowerCase() === mail) m.push(i);
    });
    return m;
  };
  const m = busca(z => z);                                    // SOLO coincidencia exacta en milisegundos (sin tolerancia por segundos)
  if (m.length !== 1) return { n: m.length };
  const r = datos[m[0]], get = k => (idx[k] >= 0 ? r[idx[k]] : '');
  return { n: 1, fila: m[0] + 2, nombre: String(get('nombre')).trim(), apellidos: String(get('apellidos')).trim(),
           doc: String(get('doc')), dir: String(get('dir')), instr: String(get('instr')), nivel: String(get('nivel')) };
}

/** Compatibilidad con el motor probado: la fila única o null. */
function filaX3_(c, resp) { const b = buscaX3_(c, resp); return b.n === 1 ? b : null; }

// =====================================================================================
//  NUMERACIÓN Y ESCRITURA
// =====================================================================================
/** 337–346 (filas 341–350), luego 347–365 (filas 351–369) y, después, 366+ (insertando). Nunca reutiliza números. */
function siguienteNumero_(c, x1) {
  const reclamados = {};
  const props = P_().getProperties();
  Object.keys(props).forEach(k => { if (k.indexOf('OP:') === 0) { try { const o = JSON.parse(props[k]); if (o.num) reclamados[o.num] = true; } catch (e) {} } });
  const rb = x1.h.getRange(RESERVA_DESDE + 4, 2, LIBRE_HASTA - RESERVA_DESDE + 1, 4);   // B:E de las filas 341–369
  const bloque = rb.getValues(), bloqueF = rb.getFormulas();
  for (let k = RESERVA_DESDE; k <= LIBRE_HASTA; k++) {
    const r = bloque[k - RESERVA_DESDE];
    const sinFormulas = bloqueF[k - RESERVA_DESDE].every(z => String(z).trim() === '');   // una fila con fórmulas en B:E no se reserva
    const bOk = sinFormulas && (String(r[0]).trim() === '' || numero_(r[0]) === k);
    const resto = [r[1], r[2], r[3]].every(z => String(z).trim() === '');
    if (bOk && resto && !reclamados[k] && !x1.porNum[k]) return k;
    if (bOk && resto && !reclamados[k] && x1.porNum[k] && x1.porNum[k].key === '|') return k;
  }
  const maxProp = Number(P_().getProperty('MAXNUM') || '0');
  return Math.max(NUM_NUEVAS_DESDE, x1.maxOrd + 1, maxProp + 1);
}

/** true solo si B:E de esa fila están realmente vacías: sin valores y sin fórmulas (E puede tener DNI históricos). */
function vaciaBE_(h, fila) {
  const r = h.getRange(fila, 2, 1, 4);
  return r.getValues()[0].every(z => String(z).trim() === '') && r.getFormulas()[0].every(z => String(z).trim() === '');
}

/** 'YA' | 'ESCRITO' | 'CONTRADICCION'. Nunca escribe la columna E. */
function escribirX1_(c, num, nombre, apellidos) {
  const x1 = leerX1_(c), h = x1.h, k = clave_(nombre, apellidos);
  const ex = x1.porNum[num];
  if (ex && ex.key !== '|') return ex.key === k ? 'YA' : 'CONTRADICCION';
  if (num >= RESERVA_DESDE && num <= LIBRE_HASTA) {
    const fila = num + 4;
    const rg = h.getRange(fila, 2, 1, 4), cur = rg.getValues()[0], fo = rg.getFormulas()[0];
    const bOk = String(fo[0]).trim() === '' && (String(cur[0]).trim() === '' || numero_(cur[0]) === num);   // B sin fórmula (aunque su resultado sea el número reservado) y vacía o ya con su número
    if (!bOk || [cur[1], cur[2], cur[3]].some(z => String(z).trim() !== '') || [fo[1], fo[2], fo[3]].some(z => String(z).trim() !== '')) return 'CONTRADICCION';   // C:E con valor o fórmula (E = DNI histórico)
    h.getRange(fila, 2, 1, 3).setValues([[num, nombre, apellidos]]);
    return 'ESCRITO';
  }
  let fila = x1.filaHonor || (h.getLastRow() + 1);
  if (x1.filaHonor && vaciaBE_(h, fila - 1)) {
    fila = fila - 1;                                      // resto de un intento interrumpido: se reutiliza SOLO si B:E están vacías (valores y fórmulas); si E conserva un dato histórico se inserta una fila nueva
  } else if (x1.filaHonor) {
    h.insertRowBefore(fila);
    const ncol = h.getLastColumn();
    h.getRange(fila - 1, 1, 1, ncol).copyTo(h.getRange(fila, 1, 1, ncol), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
  }
  h.getRange(fila, 2, 1, 3).setValues([[num, nombre, apellidos]]);
  return 'ESCRITO';
}

/** F debe ser CHECKBOX y G una lista (VALUE_IN_LIST). */
function validacionesOk_(h, f) {
  const v = h.getRange(f, 6, 1, 2).getDataValidations()[0];
  return !!v[0] && String(v[0].getCriteriaType()) === 'CHECKBOX' && !!v[1] && String(v[1].getCriteriaType()) === 'VALUE_IN_LIST';
}

/** Copia las validaciones de F:G desde la fila válida más cercana de la zona de socios (primero hacia arriba). false si no hay ninguna. */
function repararValidaciones_(h, f, x2) {
  const fin = (x2.leyenda || (h.getLastRow() + 1)) - 1;
  const copia = r => { h.getRange(r, 6, 1, 2).copyTo(h.getRange(f, 6, 1, 2), SpreadsheetApp.CopyPasteType.PASTE_DATA_VALIDATION, false); return true; };
  for (let r = f - 1; r >= X2_PRIMERA; r--) if (validacionesOk_(h, r)) return copia(r);
  for (let r = f + 1; r <= fin; r++) if (validacionesOk_(h, r)) return copia(r);
  return false;
}

/** Formato final de una fila de Excel 2: letra morada (#9900ff) en B, C, D, E y G si es profesor/a (sin fila modelo) y, si la localidad está pendiente, E en amarillo de fondo. Idempotente. A y F no se tocan. */
function formatoX2_(h, x2, f, inst) {
  const VERSION_FORMATO = 'P4_FORMATO_NO_PROFESIONAL_V2';   // identificador de versión: lo comprueba p4_diag_colores() en el proyecto de pruebas
  let color = 'n/a';
  // Una fila prenumerada puede traer restos de morado: si NO es profesor/a, se quita SOLO el morado de B:E y G (el rojo de «JD» y cualquier otro color no se tocan)
  if (!inst.profesor) [2, 3, 4, 5, 7].forEach(col => { const cel = h.getRange(f, col); if (String(cel.getFontColor()).toLowerCase() === COLOR_MORADO) cel.setFontColor(null); });   // celda a celda con setFontColor(null), el mismo método ya usado en la rama de filas nuevas
  if (inst.profesor) {
    ['B' + f + ':E' + f, 'G' + f].forEach(a => h.getRange(a).setFontColor(COLOR_MORADO));
    color = 'aplicado';
  }
  if (String(h.getRange(f, 5).getValue()).trim() === 'Pendiente de revisar') h.getRange(f, 5).setBackground(COLOR_PENDIENTE);
  return color;
}

/** Escribe en el primer hueco prenumerado de Excel 2 (sin insertar filas: a la derecha hay tablas que comparten filas). */
function escribirX2_(c, num, d, inst) {
  const x2 = leerX2_(c), h = x2.h, k = clave_(d.nombre, d.apellidos);
  const ex = x2.porNum[num];
  if (ex) return completarFilaX2_(c, x2, ex, k, d, inst);
  if (!x2.libres.length) return { error: 'SIN_HUECO_X2' };
  const f = x2.libres[0];
  const sinOrden = String(h.getRange(f, 1).getValue()).trim() === '';
  if (sinOrden || !validacionesOk_(h, f)) {   // filas 69–72 (sin orden) o validaciones ausentes/de otro tipo: se completan; NUNCA se insertan filas
    if (String(h.getRange(f, 1).getFormula()).trim() !== '') return { error: 'X2_FORMULA_EN_A' };   // defensivo, ANTES de copiar validaciones o escribir nada
    if (f <= X2_PRIMERA) return { error: 'X2_SIN_FILA_REFERENCIA' };
    if (!x2.leyenda || f >= x2.leyenda) return { error: 'SIN_HUECO_X2' };   // jamás se escribe en la leyenda ni debajo
    if (!repararValidaciones_(h, f, x2)) return { error: 'X2_SIN_VALIDACION_REFERENCIA' };   // antes de escribir nada
    if (sinOrden) {
      let maxA = 0;
      h.getRange(X2_PRIMERA, 1, f - X2_PRIMERA, 1).getValues().forEach(r => { const n = numero_(r[0]); if (n !== null && n > maxA) maxA = n; });
      h.getRange(f, 1).setValue(maxA + 1);
      h.getRange(f - 1, 1, 1, 7).copyTo(h.getRange(f, 1, 1, 7), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
      h.getRange(f, 1, 1, 7).setFontColor(null);   // letra a su valor por defecto: la fila anterior puede ser morada (profesor/a) o roja («JD») y no debe heredarse. SOLO esta fila nueva; formatoX2_ añade después el morado si corresponde
      h.getRange(f, 2, 1, 6).setBackground(null);
      h.getRange(f, 6).setValue(false);
    }
  }
  const proc = procedencia_(d.dir);
  h.getRange(f, 2, 1, 4).setValues([[num, d.nombre, d.apellidos, proc || 'Pendiente de revisar']]);
  falloSim_('tras_x2_BE');                                // prueba de recuperación: fila con B:E escritos y G/F sin completar
  h.getRange(f, 7).setValue(inst.valor);
  const color = formatoX2_(h, x2, f, inst);
  const fc = h.getRange(f, 6);
  if (fc.getValue() === '') fc.setValue(false);
  return { ok: true, fila: f, color: color };
}

/** Fila de Excel 2 ya existente para ese socio: comprueba que está completa y rellena SOLO lo que falte (nunca sobrescribe valores existentes). */
function completarFilaX2_(c, x2, ex, k, d, inst) {
  if (ex.key !== k) return { error: 'X2_CONTRADICCION' };
  const h = x2.h, f = ex.fila;
  let cambios = 0;
  // 1) Validaciones ANTES de tocar ningún dato: si no hay fila de referencia válida se devuelve el error sin modificar nada.
  if (!validacionesOk_(h, f)) {
    if (!repararValidaciones_(h, f, x2)) return { error: 'X2_SIN_VALIDACION_REFERENCIA' };
    cambios++;
  }
  // 2) Valores que falten (nunca se sobrescribe lo existente).
  const E = h.getRange(f, 5);
  if (String(E.getValue()).trim() === '') {
    const proc = procedencia_(d.dir);
    E.setValue(proc || 'Pendiente de revisar');
    cambios++;
  }
  const G = h.getRange(f, 7);
  if (String(G.getValue()).trim() === '') { G.setValue(inst.valor); cambios++; }
  const F = h.getRange(f, 6);
  if (F.getValue() === '') { F.setValue(false); cambios++; }
  // 3) Formato exactamente igual que en una ejecución normal (morado del bloque y amarillo en E si la localidad está pendiente).
  const fondoAntes = JSON.stringify(h.getRange(f, 2, 1, 6).getBackgrounds());
  const color = formatoX2_(h, x2, f, inst);
  if (JSON.stringify(h.getRange(f, 2, 1, 6).getBackgrounds()) !== fondoAntes) cambios++;
  return { ok: true, ya: cambios === 0, completada: cambios, fila: f, color: color };
}

// =====================================================================================
//  INCIDENCIAS Y AVISOS ADMINISTRATIVOS (siempre BORRADORES de Gmail; nunca se envía nada)
// =====================================================================================
/**
 * Crea la incidencia y su borrador. La propiedad INC se guarda ANTES del borrador y procesarUna_ devuelve «saltada» mientras exista INC, de modo que
 * NO hay reintento automático: si GmailApp.createDraft falla, INC queda con borrador=false y la respuesta no se vuelve a avisar. Es deliberado (un reintento
 * podría duplicar borradores). Requiere REVISIÓN MANUAL: estado() cuenta las incidencias sin borrador; hay que avisar al administrador a mano y resolverla.
 */
function incidencia_(c, id, tipo) {
  let inc = leeJ_('INC:' + id);
  if (!inc) {
    inc = { tipo: tipo, borrador: false };
    guardaJ_('INC:' + id, inc);
    P_().setProperty('NINC', String(Number(P_().getProperty('NINC') || '0') + 1));
  }
  if (!inc.borrador) {
    const d = GmailApp.createDraft(ADMIN, ASUNTO_INCIDENCIA + inc.tipo,
      'Incidencia: ' + inc.tipo + '\nRespuesta: ' + id + '\n\nEl procesamiento de esta respuesta no se ha completado. Comprueba ambas listas (Excel 1 y Excel 2) antes de resolver la incidencia.\n' +
      'Para resolverla, ejecuta en Apps Script resolverIncidencia(\'' + id + '\', \'CONFIRMAR_EXISTENTE\', numeroDeSocio) o resolverIncidencia(\'' + id + '\', \'AUTORIZAR_NUEVO\').');
    inc.borrador = true;
    inc.idBorrador = d.getId();
    guardaJ_('INC:' + id, inc);
  }
  return 'incidencia';
}

/**
 * Aviso administrativo ÚNICO por clave. Se marca «creando» ANTES de crear el borrador: si la ejecución se interrumpe justo en medio, la clave
 * queda en «creando» y NO se vuelve a crear (evita duplicados; estado() lo cuenta para que se revise a mano). Devuelve true si creó el borrador.
 */
function avisoAdmin_(clave, tipo, cuerpo) {
  const k = 'AV:' + clave;
  if (leeJ_(k)) return false;
  guardaJ_(k, { creando: true });
  const d = GmailApp.createDraft(ADMIN, ASUNTO_AVISO + tipo, cuerpo);
  guardaJ_(k, { hecho: true, borrador: d.getId() });
  return true;
}


/** Función administrativa. acción: 'CONFIRMAR_EXISTENTE' (con nº de socio) o 'AUTORIZAR_NUEVO'. Valida antes de aceptar. */
function resolverIncidencia_(c, id, accion, numero) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error('Bloqueo ocupado');
  try {
    const inc = leeJ_('INC:' + id);
    if (!inc) throw new Error('No hay incidencia abierta para esa respuesta');
    if (inc.tipo === 'OPERACION_EDITADA_A_MEDIAS') throw new Error('Esta incidencia no se resuelve con esta función: la operación quedó a medias y la respuesta cambió. Revisa Excel 1 y Excel 2 a mano.');
    const f3 = filaX3_(c, c.form.getResponse(id));
    if (!f3) throw new Error('No se localiza una única fila en Excel 3');
    const secreto = P_().getProperty('SECRET');
    if (!secreto) throw new Error('Falta la clave secreta (SECRET): no se puede resolver');
    if (normDoc_(f3.doc) === '') throw new Error('La respuesta no tiene documento: no se puede confirmar ni autorizar');
    const h = hmacHex_(f3.doc, secreto), key = clave_(f3.nombre, f3.apellidos);
    if (accion === 'CONFIRMAR_EXISTENTE') {
      const f = leerX1_(c).porNum[Number(numero)];
      if (!f) throw new Error('Ese número no existe en Excel 1');
      if (f.key !== key) throw new Error('Nombre y apellidos no coinciden con el socio ' + numero);
      const otro = P_().getProperty('H:' + h);
      if (otro && Number(otro) !== Number(numero)) throw new Error('El documento ya está asociado a otro socio');
      P_().setProperty('H:' + h, String(Number(numero)));
      guardaJ_('OP:' + id, { fase: 'asignado', modo: 'renov', num: Number(numero), h: h });
    } else if (accion === 'AUTORIZAR_NUEVO') {
      if (inc.tipo !== 'NOMBRE_COINCIDENTE') throw new Error('Solo se puede autorizar un alta nueva en incidencias de nombre coincidente');
      guardaJ_('OP:' + id, { fase: 'leida', autorizadoNuevo: true });
    } else throw new Error('Acción desconocida');
    P_().deleteProperty('INC:' + id);
    return 'resuelta';
  } finally { lock.releaseLock(); }
}

// =====================================================================================
//  PROCESAMIENTO (un único paso por respuesta, con fases y recuperación)
// =====================================================================================
function procesarNuevas_(c) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return { bloqueado: true };
  const res = { alta: 0, renovacion: 0, incidencia: 0, saltada: 0, interrumpida: 0, errores: 0, pendiente_sync: 0, editada: 0, porId: {} };
  try {
    if (!P_().getProperty('SECRET')) throw new Error('No inicializado');
    const t0 = Number(P_().getProperty('T0') || '0');
    const resp = c.form.getResponses().filter(r => r.getTimestamp().getTime() > t0)
      .sort((a, b) => a.getTimestamp().getTime() - b.getTimestamp().getTime());
    resp.forEach(r => {
      let x;
      try { x = procesarUna_(c, r); }
      catch (e) { x = /FALLO_SIMULADO/.test(String(e.message)) ? 'interrumpida' : 'errores'; if (x === 'errores') Logger.log('Error en una respuesta (tipo ' + (e && e.name ? String(e.name).replace(/[^A-Za-z]/g, '').slice(0, 30) : 'desconocido') + ', respuesta ' + r.getId() + ').'); }
      res[x] = (res[x] || 0) + 1;
      res.porId[r.getId()] = x;
    });
  } finally { lock.releaseLock(); }
  return res;
}

/** Huella (sin datos personales) de los campos que determinan el socio: HMAC del documento, nombre+apellidos e instrumento. */
function huellaOp_(h, key, instValor) {
  return hex_(Utilities.computeHmacSha256Signature(h + '|' + key + '|' + instValor, P_().getProperty('SECRET')));
}

/** Respuesta ANTERIOR al automatizador (existía al inicializar) que ha sido editada: su marca temporal nueva supera T0, pero NO es un alta. Solo aviso. */
function revisarEdicionPrevia_(c, r) {
  const id = r.getId(), ts = r.getTimestamp().getTime();
  avisoAdmin_('EDITADA_ANTERIOR:' + id + ':' + ts, 'RESPUESTA_ANTERIOR_EDITADA',
    'Una respuesta del formulario anterior al automatizador ha sido editada.\nRespuesta: ' + id + '\n\n' +
    'No se ha creado ningún alta ni se ha modificado Excel 1 ni Excel 2. Revisa la respuesta y, si el cambio afecta al socio, corrige las listas a mano.');
  return 'editada';
}

/**
 * Respuesta YA PROCESADA (OP completada) cuya marca temporal ha cambiado (Forms cambia la marca al editar; el ID no).
 * Nunca crea otra alta; nunca la ignora en silencio: genera UN aviso administrativo por edición. Si Excel 3 aún no refleja la marca nueva,
 * espera (pendiente de sincronización) hasta SYNC_MAX_MIN minutos; pasado ese plazo avisa igualmente indicando que no se pudo comparar.
 */
function revisarEdicion_(c, r, op) {
  const id = r.getId(), ts = r.getTimestamp().getTime();
  if (!op.ts) { op.ts = ts; guardaJ_('OP:' + id, op); return 'saltada'; }   // operación sin marca guardada: se registra la actual y no se avisa
  if (op.ts === ts) return 'saltada';
  const clave = 'EDITADA:' + id + ':' + ts;
  if (leeJ_('AV:' + clave)) return 'editada';                                 // esta edición ya está avisada
  const b = buscaX3_(c, r);
  if (b.n === 0 && Date.now() - ts < SYNC_MAX_MIN * 60000) return 'pendiente_sync';
  let tipo, detalle;
  if (b.n === 1) {
    const inst = instrumento_(b.instr, b.nivel), h = hmacHex_(b.doc, P_().getProperty('SECRET'));
    const cambia = huellaOp_(h, clave_(b.nombre, b.apellidos), inst ? inst.valor : '?') !== op.fp;
    tipo = cambia ? 'RESPUESTA_EDITADA_CON_CAMBIOS_CLAVE' : 'RESPUESTA_EDITADA_SIN_CAMBIOS_CLAVE';
    detalle = cambia ? 'Han cambiado el documento, el nombre/apellidos o el instrumento respecto a lo procesado.' : 'No han cambiado ni el documento, ni el nombre/apellidos, ni el instrumento respecto a lo procesado.';
  } else {
    tipo = 'RESPUESTA_EDITADA_SIN_COMPARAR';
    detalle = 'No se ha podido comparar con Excel 3 (' + (b.n > 1 ? 'varias filas con la misma marca y correo' : b.n === 0 ? 'la fila no aparece pasado el plazo de sincronización' : 'no se puede buscar: ' + b.motivo) + ').';
  }
  avisoAdmin_(clave, tipo, 'Una respuesta ya procesada (socio n.º ' + op.num + ', ' + (op.modo === 'alta' ? 'alta' : 'renovación') + ') ha sido editada.\nRespuesta: ' + id + '\n\n' + detalle +
    '\n\nNo se ha creado ninguna alta nueva ni se ha modificado Excel 1 ni Excel 2. Revisa la respuesta y, si procede, corrige las listas a mano.');
  return 'editada';
}

function procesarUna_(c, r) {
  const id = r.getId();
  if (P_().getProperty('PRE:' + id)) return revisarEdicionPrevia_(c, r);
  let op = leeJ_('OP:' + id);
  if (op && op.fase === 'completada') return revisarEdicion_(c, r, op);
  const inc = leeJ_('INC:' + id);
  if (inc) return 'saltada';                                  // espera a resolverIncidencia
  const f3 = filaX3_(c, r);
  if (!f3) {
    const b = buscaX3_(c, r);
    // Sin fila en Excel 3 todavía: es un retraso de sincronización, no una incidencia, hasta pasado el plazo. Nada se escribe ni se numera.
    if (b.n === 0 && Date.now() - r.getTimestamp().getTime() < SYNC_MAX_MIN * 60000) return 'pendiente_sync';
    return incidencia_(c, id, b.n === -1 && b.motivo === 'CORREO_VACIO' ? 'CORREO_VACIO' : 'FILA_X3_NO_UNICA');
  }
  if (!normDoc_(f3.doc)) return incidencia_(c, id, 'DOCUMENTO_VACIO');
  if (!normNombre_(f3.nombre) || !normNombre_(f3.apellidos)) return incidencia_(c, id, 'NOMBRE_VACIO');
  const inst = instrumento_(f3.instr, f3.nivel);
  if (!inst) return incidencia_(c, id, 'INSTRUMENTO_NO_RECONOCIDO');
  if (inst.nivelDesconocido) return incidencia_(c, id, 'NIVEL_NO_RECONOCIDO');
  const secreto = P_().getProperty('SECRET');
  const h = hmacHex_(f3.doc, secreto), key = clave_(f3.nombre, f3.apellidos);
  const fp = huellaOp_(h, key, inst.valor);

  // Operación INCOMPLETA (ya tiene número): si los datos actuales ya no son los de la asignación, NO se sigue escribiendo.
  if (op && op.num) {
    if (!op.fp) {                                                                   // operación nacida de resolverIncidencia: la huella se fija en el primer proceso
      if (op.h && op.h !== h) return incidencia_(c, id, 'OPERACION_EDITADA_A_MEDIAS');   // el documento ya cambió tras la resolución manual
      op.h = op.h || h;
      op.fp = fp;
      guardaJ_('OP:' + id, op);
    }
    else if (op.h !== h || op.fp !== fp) return incidencia_(c, id, 'OPERACION_EDITADA_A_MEDIAS');
  }

  if (!op || !op.num) {
    const x1 = leerX1_(c), x2 = leerX2_(c);
    const numH = P_().getProperty('H:' + h);
    const reclamo = P_().getProperty('HP:' + h);
    if (reclamo && reclamo !== id) return incidencia_(c, id, 'DOCUMENTO_PENDIENTE_EN_OTRA_RESPUESTA');
    if (numH) {                                                // renovación
      const f = x1.porNum[Number(numH)];
      if (!f || f.key !== key) return incidencia_(c, id, 'DISCREPANCIA_DOC_NOMBRE');
      if (!x2.porNum[Number(numH)] && !x2.libres.length) return incidencia_(c, id, 'SIN_HUECO_X2');
      op = { fase: 'asignado', modo: 'renov', num: Number(numH), h: h, fp: fp };
    } else {                                                   // posible alta
      const dup = (x1.porClave[key] || []).length || (x2.porClave[key] || []).length;
      if (dup && !(op && op.autorizadoNuevo)) return incidencia_(c, id, 'NOMBRE_COINCIDENTE');
      if (!x2.libres.length) return incidencia_(c, id, 'SIN_HUECO_X2');
      const num = siguienteNumero_(c, x1);
      P_().setProperty('MAXNUM', String(Math.max(num, Number(P_().getProperty('MAXNUM') || '0'))));
      P_().setProperty('HP:' + h, id);
      op = { fase: 'asignado', modo: 'alta', num: num, h: h, fp: fp };
    }
    guardaJ_('OP:' + id, op);
    falloSim_('tras_numero');
  }

  if (op.modo === 'alta' && FASES.indexOf(op.fase) < FASES.indexOf('excel1')) {
    const e1 = escribirX1_(c, op.num, f3.nombre, f3.apellidos);
    if (e1 === 'CONTRADICCION') return incidencia_(c, id, 'X1_CONTRADICCION');
    op.fase = 'excel1'; guardaJ_('OP:' + id, op);
    falloSim_('tras_excel1');
  }
  if (FASES.indexOf(op.fase) < FASES.indexOf('excel2')) {
    const e2 = escribirX2_(c, op.num, f3, inst);
    if (e2.error) return incidencia_(c, id, e2.error);
    op.fase = 'excel2'; op.color = e2.color; guardaJ_('OP:' + id, op);
  }
  P_().setProperty('H:' + op.h, String(op.num));
  P_().deleteProperty('HP:' + op.h);
  op.ts = r.getTimestamp().getTime();                           // marca y huella con las que se completó: base para detectar ediciones posteriores
  op.fp = fp;
  op.fase = 'completada'; guardaJ_('OP:' + id, op);
  return op.modo === 'alta' ? 'alta' : 'renovacion';
}


// =====================================================================================
//  CONTROL DE PAGOS → BORRADOR DE BIENVENIDA (solo borrador; nunca se envía)
// =====================================================================================
/**
 * Fila con la casilla F marcada y SIN operación del formulario (p. ej. renovación por transferencia anotada a mano). El borrador de bienvenida
 * se dirige al correo de la columna H de Excel 2. Sin correo válido no se crea nada y se avisa al administrador (se reintenta en el siguiente
 * ciclo, por si se rellena H después). Idempotente por curso y número de socio: PAGO:M<hoja>:<nº> (mismo prefijo PAGO: que usa la limpieza de las pruebas).
 * Las casillas ya marcadas al inicializar() quedan registradas como hechas (no se generan borradores de golpe de lo anterior).
 */
function pagoManual_(r, num, res) {
  const kp = 'PAGO:M' + HOJA_X2 + ':' + num, e = leeJ_(kp);
  if (e && e.hecho) { res.yaHechos++; return; }
  if (e && e.creando) {
    res.inciertos++;
    avisoAdmin_('PAGO_INCIERTO:M' + HOJA_X2 + ':' + num, 'BORRADOR_BIENVENIDA_INCIERTO', 'La creación del borrador de bienvenida del socio/a n.º ' + num + ' (anotado a mano) se interrumpió y no se sabe si llegó a crearse. Comprueba Borradores en Gmail; el automatizador no lo repetirá.');
    return;
  }
  if (!bienvenidaActiva_()) { res.pendientesDeActivar++; return; }
  const mail = String(r[7] || '').trim();
  if (!/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(mail)) {
    res.sinEmail++;
    avisoAdmin_('PAGO_SIN_CORREO:M' + HOJA_X2 + ':' + num, 'PAGO_SIN_CORREO', 'El socio/a n.º ' + num + ' tiene el pago marcado pero la columna H (email) de Excel 2 está vacía o no es válida: no se ha creado el borrador de bienvenida. Rellénala y se creará en el siguiente ciclo.');
    return;
  }
  guardaJ_(kp, { creando: true });
  const d = GmailApp.createDraft(mail, ASUNTO_BIENVENIDA, PLANTILLA_BIENVENIDA.replace('{nombre}', String(r[2]).trim()).replace('{numero}', String(num)));
  guardaJ_(kp, { hecho: true, borrador: d.getId() });
  res.borradores++; res.manuales++;
}

/**
 * Recorre la zona de socios de Excel 2: por cada casilla F marcada por el tesorero cuyo socio tenga una operación COMPLETADA de este curso
 * (respuesta desde INICIO_CURSO), crea UN borrador de bienvenida dirigido al correo de esa respuesta. Las filas marcadas sin operación del
 * automatizador (socios anteriores) se ignoran y solo se cuentan. Idempotente por respuesta (PAGO:<id>): «creando» se escribe ANTES del borrador;
 * si queda en «creando» no se repite (puede haberse creado ya) y se avisa al administrador para que lo compruebe en Borradores.
 * Desmarcar la casilla no borra ni modifica nada. Con BIENVENIDA_ACTIVA = false no crea ningún borrador y solo cuenta.
 */
function controlPagos_(c) {
  const res = { marcados: 0, sinOperacion: 0, yaHechos: 0, pendientesDeActivar: 0, borradores: 0, inciertos: 0, sinCorreo: 0, manuales: 0, sinEmail: 0 };
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return { bloqueado: true };
  try {
    const h = c.h2, x2 = leerX2_(c), fin = x2.leyenda ? x2.leyenda - 1 : h.getLastRow();
    if (fin < X2_PRIMERA) return res;
    const v = h.getRange(X2_PRIMERA, 1, fin - X2_PRIMERA + 1, 8).getValues();   // A–G del motor + H «email» (solo para renovaciones anotadas a mano)
    const props = P_().getProperties(), porNum = {};                  // última operación completada de este curso por número de socio
    Object.keys(props).forEach(k => {
      if (k.indexOf('OP:') !== 0) return;
      let o; try { o = JSON.parse(props[k]); } catch (e) { return; }
      if (!o || o.fase !== 'completada' || !o.num || !o.ts || o.ts < INICIO_CURSO.getTime()) return;
      const cur = porNum[o.num];
      if (!cur || o.ts > cur.ts) porNum[o.num] = { id: k.slice(3), ts: o.ts };
    });
    v.forEach(r => {
      if (r[5] !== true) return;
      res.marcados++;
      const num = numero_(r[1]), op = num === null ? null : porNum[num];
      if (num === null) { res.sinOperacion++; return; }
      if (!op) { pagoManual_(r, num, res); return; }
      const kp = 'PAGO:' + op.id, e = leeJ_(kp);
      if (e && e.hecho) { res.yaHechos++; return; }
      if (e && e.creando) {
        res.inciertos++;
        avisoAdmin_('PAGO_INCIERTO:' + op.id, 'BORRADOR_BIENVENIDA_INCIERTO', 'La creación del borrador de bienvenida del socio/a n.º ' + num + ' se interrumpió y no se sabe si llegó a crearse. Comprueba Borradores en Gmail; el automatizador no lo repetirá.');
        return;
      }
      if (!bienvenidaActiva_()) { res.pendientesDeActivar++; return; }
      let mail = '';
      try { mail = String(c.form.getResponse(op.id).getRespondentEmail() || '').trim(); } catch (err) {}
      if (!mail) {
        res.sinCorreo++;
        avisoAdmin_('PAGO_SIN_CORREO:' + op.id, 'PAGO_SIN_CORREO', 'El socio/a n.º ' + num + ' tiene el pago marcado pero su respuesta no tiene correo: no se ha creado el borrador de bienvenida.');
        return;
      }
      guardaJ_(kp, { creando: true });
      const d = GmailApp.createDraft(mail, ASUNTO_BIENVENIDA, PLANTILLA_BIENVENIDA.replace('{nombre}', String(r[2]).trim()).replace('{numero}', String(num)));
      guardaJ_(kp, { hecho: true, borrador: d.getId() });
      res.borradores++;
    });
  } finally { lock.releaseLock(); }
  return res;
}

// =====================================================================================
//  PUNTOS DE ENTRADA (todos los que escriben están bloqueados por ACTIVADO)
// =====================================================================================
/**
 * Una sola vez. Crea el secreto del HMAC, fija el punto de partida (T0 = respuesta más reciente actual), registra como PRE: las respuestas
 * existentes (para que su edición posterior no se confunda con un alta) y MAXNUM. No procesa ninguna respuesta ni modifica las listas.
 */
function inicializar() {
  requiereActivo_();
  const c = ctx_(), p = P_();
  if (p.getProperty('SECRET')) throw new Error('Ya está inicializado: no se repite (se perdería la clave y el punto de partida).');
  const resp = c.form.getResponses();
  p.setProperty('SECRET', Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid());
  resp.forEach(r => p.setProperty('PRE:' + r.getId(), '1'));
  p.setProperty('T0', String(resp.reduce((m, r) => Math.max(m, r.getTimestamp().getTime()), 0)));
  p.setProperty('MAXNUM', String(leerX1_(c).maxOrd));
  let previos = 0;                                                  // casillas F ya marcadas ahora: no generan borrador después
  const x2 = leerX2_(c), fin2 = x2.leyenda ? x2.leyenda - 1 : c.h2.getLastRow();
  if (fin2 >= X2_PRIMERA) c.h2.getRange(X2_PRIMERA, 1, fin2 - X2_PRIMERA + 1, 6).getValues().forEach(r => {
    const n = numero_(r[1]); if (r[5] === true && n !== null) { guardaJ_('PAGO:M' + HOJA_X2 + ':' + n, { hecho: true, previo: true }); previos++; }
  });
  Logger.log('Casillas de pago ya marcadas registradas como hechas: ' + previos + '.');
  Logger.log('Inicializado. Respuestas previas registradas: ' + resp.length + '.');
}

/** Ciclo periódico: procesa respuestas nuevas y revisa los pagos. */
function ciclo() {
  requiereActivo_();
  const c = ctx_();
  const p = procesarNuevas_(c);
  if (p.bloqueado) { Logger.log('Otro proceso está en marcha; se reintenta en el próximo ciclo.'); return; }
  const q = controlPagos_(c);
  Logger.log('Ciclo: altas ' + p.alta + ', renovaciones ' + p.renovacion + ', incidencias ' + p.incidencia + ', editadas ' + p.editada + ', pendientes de sincronización ' + p.pendiente_sync + ', errores ' + p.errores +
    ' | pagos: marcados ' + q.marcados + ', borradores ' + q.borradores + ', sin operación ' + q.sinOperacion + ', inciertos ' + q.inciertos);
}

/** Resolución manual (ver resolverIncidencia_). resolverIncidencia('ID', 'CONFIRMAR_EXISTENTE', 123) o resolverIncidencia('ID', 'AUTORIZAR_NUEVO'). */
function resolverIncidencia(idRespuesta, accion, numero) {
  requiereActivo_();
  const c = ctx_();
  const r = resolverIncidencia_(c, idRespuesta, accion, numero);
  const p = procesarNuevas_(c);
  Logger.log('Incidencia ' + r + '. Procesadas: altas ' + p.alta + ', renovaciones ' + p.renovacion + ', incidencias ' + p.incidencia + ', errores ' + p.errores + '.');
}

/** Crea el disparador de ciclo() cada 10 minutos (sustituye solo los de ciclo). SOLO en la Fase 4, con la aprobación expresa de Ale. */
function instalarDisparador() {
  requiereActivo_();
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'ciclo').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('ciclo').timeBased().everyMinutes(10).create();
  Logger.log('Disparador instalado: ciclo cada 10 minutos.');
}

/** SOLO LECTURA (no depende de ACTIVADO). Recuentos sin datos personales del estado interno. */
function estado() {
  const props = P_().getProperties(), n = { OP: {}, INC: {}, INC_SIN_BORRADOR: 0, AV_creando: 0, AV_hecho: 0, PAGO_creando: 0, PAGO_hecho: 0, PRE: 0 };
  Object.keys(props).forEach(k => {
    let o = null; try { o = JSON.parse(props[k]); } catch (e) {}
    if (k.indexOf('OP:') === 0 && o) n.OP[o.fase] = (n.OP[o.fase] || 0) + 1;
    else if (k.indexOf('INC:') === 0 && o) { n.INC[o.tipo] = (n.INC[o.tipo] || 0) + 1; if (!o.borrador) n.INC_SIN_BORRADOR++; }
    else if (k.indexOf('AV:') === 0 && o) n[o.hecho ? 'AV_hecho' : 'AV_creando']++;
    else if (k.indexOf('PAGO:') === 0 && o) n[o.hecho ? 'PAGO_hecho' : 'PAGO_creando']++;
    else if (k.indexOf('PRE:') === 0) n.PRE++;
  });
  Logger.log('ACTIVADO=' + ACTIVADO + ' | inicializado=' + !!props.SECRET + ' | operaciones por fase=' + JSON.stringify(n.OP) + ' | incidencias abiertas=' + JSON.stringify(n.INC) + ' (SIN borrador, revisar a mano: ' + n.INC_SIN_BORRADOR + ')' +
    ' | avisos hechos=' + n.AV_hecho + ', inciertos=' + n.AV_creando + ' | bienvenidas hechas=' + n.PAGO_hecho + ', inciertas=' + n.PAGO_creando + ' | respuestas previas=' + n.PRE);
}
