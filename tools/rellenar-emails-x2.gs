/**
 * AYUDA PUNTUAL (no forma parte del ciclo). Rellena la columna H («email») de Excel 2 con el correo que cada socio/a dio en el formulario (Excel 3),
 * buscando por nombre y apellidos (sin tildes ni mayúsculas, igual que el motor). Se pega en el MISMO proyecto que Codigo_Socios_Altas.gs
 * porque usa sus funciones (ctx_, leerX2_, clave_, numero_…).
 *
 *   rellenarEmailsX2()          → SOLO LECTURA (ensayo): cuenta y dice qué rellenaría. No escribe nada.
 *   rellenarEmailsX2_ESCRIBIR() → escribe (el editor no permite pasar argumentos). Exige el interruptor PROPIO EMAILS_X2_ESCRITURA_AUTORIZADA = true;
 *                                 NO depende de ACTIVADO (que se queda en false). Volver a ponerlo en false al terminar.
 *
 * Reglas: solo rellena celdas H VACÍAS (nunca sobrescribe lo que ya haya). Si el nombre aparece en varias respuestas usa el correo de la MÁS RECIENTE
 * y lo avisa si había correos distintos. Si no hay respuesta, o ninguna tiene un correo válido, no escribe y lo indica. El registro solo lleva
 * recuentos y NÚMEROS de socio/a (nunca nombres ni correos).
 * Protección de fórmulas: si alguna celda H candidata contiene una fórmula (aunque se vea vacía) se ABORTA toda la operación antes de escribir nada
 * (también en el ensayo, que entonces lo avisa).
 */
const EMAILS_X2_ESCRITURA_AUTORIZADA = false; // solo true mientras se ejecuta rellenarEmailsX2_ESCRIBIR(); después, false otra vez

function rellenarEmailsX2(escribir) {
  const mod = escribir === true;
  if (mod && EMAILS_X2_ESCRITURA_AUTORIZADA !== true) throw new Error('Relleno de emails NO autorizado (EMAILS_X2_ESCRITURA_AUTORIZADA = false).');
  const c = ctx_(), h = c.h2, x2 = leerX2_(c), fin = x2.leyenda ? x2.leyenda - 1 : h.getLastRow();
  if (fin < X2_PRIMERA) { Logger.log('Excel 2 no tiene filas de socios.'); return; }
  const cab = c.h3.getRange(1, 1, 1, c.h3.getLastColumn()).getValues()[0].map(v => String(v).trim());
  const iT = cab.indexOf(CAB.marca), iM = cab.indexOf(CAB.mail), iN = cab.indexOf(CAB.nombre), iA = cab.indexOf(CAB.apellidos);
  if (iT < 0 || iM < 0 || iN < 0 || iA < 0) throw new Error('Excel 3: no encuentro alguna cabecera esperada (marca temporal, correo, nombre o apellidos).');
  const EMAIL = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;
  const ult3 = c.h3.getLastRow(), v3 = ult3 > 1 ? c.h3.getRange(2, 1, ult3 - 1, cab.length).getValues() : [];
  const existe = {}, porClave = {};
  v3.forEach(r => {
    const k = clave_(r[iN], r[iA]); if (k === '|') return;
    existe[k] = true;
    const m = String(r[iM] || '').trim(); if (!EMAIL.test(m)) return;
    const t = r[iT] instanceof Date ? r[iT].getTime() : 0, cur = porClave[k] || { t: -1, m: '', set: {} };
    cur.set[m.toLowerCase()] = 1;
    if (t >= cur.t) { cur.t = t; cur.m = m; }
    porClave[k] = cur;
  });
  const n = fin - X2_PRIMERA + 1, v = h.getRange(X2_PRIMERA, 1, n, 8).getValues();
  const res = { yaTenian: 0, rellenables: 0, escritos: 0, huecos: 0 }, sinRespuesta = [], sinCorreo = [], varios = [], cand = [];
  v.forEach((r, i) => {
    const num = numero_(r[1]); if (num === null) return;
    const k = clave_(r[2], r[3]);
    if (k === '|') { res.huecos++; return; }
    if (String(r[7]).trim() !== '') { res.yaTenian++; return; }
    if (!existe[k]) { sinRespuesta.push(num); return; }
    const p = porClave[k]; if (!p) { sinCorreo.push(num); return; }
    res.rellenables++;
    if (Object.keys(p.set).length > 1) varios.push(num);
    cand.push({ fila: X2_PRIMERA + i, num: num, mail: p.m });
  });
  const f8 = h.getRange(X2_PRIMERA, 8, n, 1).getFormulas(), conFormula = cand.filter(x => String(f8[x.fila - X2_PRIMERA][0] || '').trim() !== '').map(x => x.num);
  if (conFormula.length) throw new Error('ABORTADO, no se ha escrito nada: la columna H tiene fórmula en celdas candidatas (nº de socio): ' + conFormula.join(', '));
  if (mod) { cand.forEach(x => { h.getRange(x.fila, 8).setValue(x.mail); res.escritos++; }); SpreadsheetApp.flush(); }
  Logger.log((mod ? 'ESCRITO' : 'ENSAYO (no se ha escrito nada)') + ' | ya tenían email: ' + res.yaTenian + ' | rellenables: ' + res.rellenables + ' | escritos: ' + res.escritos + ' | huecos sin nombre: ' + res.huecos);
  Logger.log('Sin respuesta en Excel 3 (nº de socio): ' + (sinRespuesta.join(', ') || 'ninguno'));
  Logger.log('Con respuesta pero sin correo válido (nº de socio): ' + (sinCorreo.join(', ') || 'ninguno'));
  Logger.log('Con correos distintos en varias respuestas (se usó el más reciente; revisar) (nº de socio): ' + (varios.join(', ') || 'ninguno'));
}

/** Escribe los correos en la columna H de Excel 2 (solo celdas vacías). Ejecutar SOLO tras el ensayo y con autorización de Ale (poner antes EMAILS_X2_ESCRITURA_AUTORIZADA = true y después false). */
function rellenarEmailsX2_ESCRIBIR() { rellenarEmailsX2(true); }
