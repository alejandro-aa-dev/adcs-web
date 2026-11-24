/**
 * FASE 4 — PRUEBAS PENDIENTES Y DE LA LISTA CERRADA DE NIVELES (SOLO SOBRE COPIAS) — v1
 * ESTADO: PREPARADO PARA REVISAR. NO SE HA EJECUTADO. Solo se ejecuta con la autorización expresa de Ale.
 *
 * Complementa tools/pruebas-fase3.gs (se pega en el MISMO proyecto de pruebas, junto a Codigo_Socios_Altas.gs sin modificar y pruebas-fase3.gs):
 * reutiliza sus ayudas (p3Enlazar_, p3Enviar_, p3Listo_, p3Hecha_, p3Cambiar_, p3_crearCopias, p3_preparar, p3_borrarCopias…).
 * Proyecto NUEVO de pruebas: nunca el nocturno (los dos definen instalarDisparador) ni el de producción.
 *
 * GARANTÍAS
 *  - p3Enlazar_() redirige en memoria los cuatro IDs a COPIAS marcadas y se niega si alguno es un original. Todas las pruebas la llaman primero.
 *  - No se llama a ningún punto de entrada que escriba; solo a funciones internas, salvo la prueba de bloqueo, que comprueba que ACTIVADO=false los rechaza
 *    (y se niega a ejecutarse si ACTIVADO no es false).
 *  - Ningún correo se envía: solo borradores (GmailApp.createDraft del propio motor). Todos quedan referenciados en INC:/AV:/PAGO: y los elimina p3_borrarCopias.
 *  - El registro solo contiene sí/no y recuentos: nunca nombres, documentos, correos, marcas ni enlaces.
 *
 * SECUENCIA (cada función en una ejecución aparte; las «_2_» son repetibles hasta que no salga PEND.)
 *   0. p3_crearCopias → p3_preparar                       (de la Fase 3; si ya están hechas, no se repiten)
 *   1. p4_U_instrumento                                    (pura: sin copias ni respuestas)
 *   2. p4_A_bloqueo                                        (ACTIVADO=false rechaza todos los puntos de entrada)
 *   2b. p4_N5_1_enviar → p4_N5_2_ejecutar                  (ANTES de N1–N3: no profesional en fila nueva SIN orden, con la fila anterior pintada de morado y rojo → no hereda nada)
 *       p4_N6_1_enviar → p4_N6_2_ejecutar                  (profesional en fila nueva sin orden, con la fila anterior en rojo → morado correcto, A y F sin color)
 *   3. p4_N1_1_enviar → p4_N1_2_ejecutar                   (Oboe + «Profesor/a (escuela o conservatorio)» → «Oboe Profesor/a», morado)
 *      p4_N2_1_enviar → p4_N2_2_ejecutar                   (Fagot + «Profesional (orquesta o solista)» → «Fagot Profesor/a», morado)
 *      p4_N3_1_enviar → p4_N3_2_ejecutar                   (Oboe + «Titulado/a en música» → «Oboe», sin morado)
 *      p4_N4_1_enviar → p4_N4_2_ejecutar                   (nivel que no coincide → incidencia NIVEL_NO_RECONOCIDO, sin escribir nada)
 *   4. p4_P1_edicion_de_completada                         (respuesta ya procesada y editada; plazo de sincronización; sin marca guardada)
 *      p4_P2_previas_y_T0                                  (respuesta anterior editada; T0 no reprocesa)
 *      p4_P4_sync_primera_respuesta                        (SYNC_MAX_MIN en una respuesta nueva: 59 min espera, 61 min incidencia)
 *   5. p4_P3_pagos                                         (casilla F → borrador de bienvenida; idempotencia; incierto; sin correo; sin operación)
 *   Al terminar: p3_borrarCopias (reintentable hasta «todo limpio»).
 *
 * EJECUCIÓN ENCADENADA: tras p3_crearCopias y p3_preparar, basta lanzar p4_TODAS(): recorre U, A, N5, N6, N1–N4, P1, P2, P4, P3 en ese orden
 *   (envía, espera a Excel 3 y ejecuta cada una) y SE PARA al primer FALLO, PEND. no recuperable, excepción o prueba interrumpida («ejecutando»/«enviando»).
 *   Es reanudable: al relanzarla salta lo ya hecho. No ejecuta p3_borrarCopias. Si se agota el tiempo (6 min de Apps Script), se para limpiamente entre pruebas.
 *
 * LIMITACIONES CONOCIDAS (no cubiertas aquí)
 *  - Las ediciones de la P1 se simulan modificando la fila de la COPIA de Excel 3 y con objetos de respuesta simulados (misma ID, marca nueva): la edición REAL con
 *    enlace de Forms solo se probó (Fase 2/3, p3_E_*) sobre operaciones incompletas.
 *  - Si el formulario copia aún tiene «Nivel musical actual» como texto (el real lo cambiará Ale), el envío escribe el texto exacto de la opción; si ya es lista, elige la opción.
 *  - El interruptor de la bienvenida se sustituye SOLO en memoria (bienvenidaActiva_); BIENVENIDA_ACTIVA sigue en false en el código.
 */

const P4_PURPURA = '#9900ff';
const P4_NIVEL_PROF1 = 'Profesor/a (escuela o conservatorio)', P4_NIVEL_PROF2 = 'Profesional (orquesta o solista)', P4_NIVEL_TIT = 'Titulado/a en música';

// =====================================================================================
//  AUXILIARES
// =====================================================================================
function p4Color_(h, f) { return h.getRange(f, 1, 1, 7).getFontColors()[0].map(z => String(z).toLowerCase()); }

/** Fotografía de fuentes y fondos de las filas de socios de Excel 2 (sin valores): para comprobar que no cambia ninguna fila ajena (incluidas las de «JD» en rojo). */
function p4Foto_(c) {
  const x2 = leerX2_(c), h = x2.h, fin = (x2.leyenda || (h.getLastRow() + 1)) - 1;
  const rg = h.getRange(X2_PRIMERA, 1, fin - X2_PRIMERA + 1, 7);
  return { ini: X2_PRIMERA, fuentes: rg.getFontColors(), fondos: rg.getBackgrounds() };
}
function p4SinCambioAjeno_(a, b, filaPropia) {
  if (a.fuentes.length !== b.fuentes.length) return false;                       // las filas libres ya existen: el tamaño no cambia
  for (let i = 0; i < a.fuentes.length; i++) {
    if (a.ini + i === filaPropia) continue;
    if (JSON.stringify(a.fuentes[i]) !== JSON.stringify(b.fuentes[i]) || JSON.stringify(a.fondos[i]) !== JSON.stringify(b.fondos[i])) return false;
  }
  return true;
}

/** ¿Admite la validación de la celda G de esa fila el valor escrito? true/false, o null si no se puede determinar. */
function p4ValidacionAdmite_(h, f, valor) {
  const dv = h.getRange(f, 7).getDataValidation();
  if (!dv || String(dv.getCriteriaType()) !== 'VALUE_IN_LIST') return null;
  const v = dv.getCriteriaValues()[0];
  if (Array.isArray(v)) return v.map(z => String(z).trim()).indexOf(valor) >= 0;
  return null;
}

/** Cuenta propiedades AV: (avisos administrativos creados). */
function p4NAv_() { return Object.keys(P_().getProperties()).filter(k => k.indexOf('AV:') === 0).length; }
function p4Asunto_(idBorrador) { try { return GmailApp.getDraft(idBorrador).getMessage().getSubject(); } catch (e) { return ''; } }
function p4TipoAviso_(clave) { const a = leeJ_('AV:' + clave); return a && typeof a.borrador === 'string' ? p4Asunto_(a.borrador).replace(ASUNTO_AVISO, '') : ''; }

/** Respuesta SIMULADA (no existe en el formulario): ID falso, marca y correo dados. */
function p4Falsa_(id, ts, mail) { return { getId: () => id, getTimestamp: () => new Date(ts), getRespondentEmail: () => mail }; }

/** Correo de la primera respuesta de la copia que tenga uno (solo en memoria; nunca se registra). */
function p4Correo_(c) {
  const rs = c.form.getResponses();
  for (let i = 0; i < rs.length; i++) { let m = ''; try { m = String(rs[i].getRespondentEmail() || '').trim().toLowerCase(); } catch (e) {} if (m) return m; }
  return '';
}

function p4Hecha_(etiqueta) { return (p3Env_()[etiqueta] || {}).estado === 'hecha'; }
function p4Req_(T, etiquetas) {
  const falta = etiquetas.filter(e => !p4Hecha_(e));
  if (falta.length) { T.pend_('faltan pruebas previas terminadas: ' + falta.join(', ')); return false; }
  return true;
}
function p4YaHecha_(T, etiqueta) {
  const e = p3Env_()[etiqueta];
  if (e && e.estado === 'hecha') { T.pend_(etiqueta + ' ya se ejecutó: no se repite'); return true; }
  return false;
}

// =====================================================================================
//  1. PURA — instrumento_ con la lista cerrada de niveles
// =====================================================================================
function p4_U_instrumento() {
  const T = p3Informe_('U — instrumento_ y lista cerrada de niveles');
  p3ConTry_(T, () => {
    const NO_PROF = ['Aficionado/a', 'Estudiante enseñanzas básicas de música', 'Estudiante enseñanzas profesionales de música', 'Estudiante enseñanzas superiores de música', 'Titulado/a en música', 'Otros'];
    const PROF = ['Profesor/a (escuela o conservatorio)', 'Profesional (orquesta o solista)'];
    NO_PROF.forEach((n, i) => {
      const o = instrumento_('Oboe', n), f = instrumento_('Fagot', n);
      T.es('no profesional #' + (i + 1) + ': Oboe/Fagot sin «Profesor/a» y sin nivel desconocido', !!o && !!f && o.valor === 'Oboe' && f.valor === 'Fagot' && !o.profesor && !f.profesor && !o.nivelDesconocido && !f.nivelDesconocido);
    });
    PROF.forEach((n, i) => {
      const o = instrumento_('Oboe', n), f = instrumento_('Fagot', n);
      T.es('profesional #' + (i + 1) + ': «Oboe Profesor/a» y «Fagot Profesor/a»', !!o && !!f && o.valor === 'Oboe Profesor/a' && f.valor === 'Fagot Profesor/a' && o.profesor && f.profesor && !o.nivelDesconocido);
    });
    const tit = instrumento_('Oboe', 'Titulado/a en música');
    T.es('«Titulado/a en música» NO es profesional', tit.valor === 'Oboe' && tit.profesor === false);
    const v = instrumento_('Fagot', '  PROFESOR/A   (escuela o   conservatorio) ');
    T.es('mayúsculas, espacios y tildes no afectan a la coincidencia completa', v.valor === 'Fagot Profesor/a');
    const a = instrumento_('Oboe', 'Estudiante enseñanzas profesionales de música');
    T.es('«Estudiante enseñanzas profesionales» NO se confunde con «Profesional» (coincidencia completa, no por palabra)', a.profesor === false && a.valor === 'Oboe');
    ['Estudiante', 'Profesor', 'Profesional', 'Titulado', 'No tengo formación musical', 'Ninguno', 'Profesor de oboe en el conservatorio', '', null].forEach((n, i) => {
      const r = instrumento_('Oboe', n);
      T.es('nivel que no coincide #' + (i + 1) + ' → nivelDesconocido y NUNCA profesor', !!r && r.nivelDesconocido === true && r.profesor === false && r.valor === 'Oboe');
    });
    ['Otro', 'Ninguno', '', 'Oboe y Fagot', 'Oboe, Fagot', null].forEach((t, i) => T.es('instrumento no reconocido #' + (i + 1) + ' → null', instrumento_(t, 'Aficionado/a') === null));
    T.es('instrumento con mayúsculas y tildes («OBOE», «Fagot»)', instrumento_('OBOE', 'Otros').valor === 'Oboe' && instrumento_('Fagót', 'Otros').valor === 'Fagot');
  });
}

// =====================================================================================
//  2. BLOQUEO ACTIVADO = false
// =====================================================================================
function p4_A_bloqueo() {
  const T = p3Informe_('A — ACTIVADO = false bloquea los puntos de entrada');
  p3ConTry_(T, () => {
    if (ACTIVADO !== false) { T.ko_('ACTIVADO no es false en este proyecto: la prueba se niega a llamar a los puntos de entrada'); return; }
    p3Enlazar_(true);                                                                    // IDs en memoria → copias (por si algo llegara a ejecutarse)
    const triggers = ScriptApp.getProjectTriggers().length, secreto = P_().getProperty('SECRET'), nprops = Object.keys(P_().getProperties()).length;
    const rechaza = (nombre, fn) => { let msg = ''; try { fn(); } catch (e) { msg = String(e.message); } T.es(nombre + ' se rechaza con el aviso de «NO activado»', /NO activado/.test(msg)); };
    rechaza('inicializar()', () => inicializar());
    rechaza('ciclo()', () => ciclo());
    rechaza('resolverIncidencia()', () => resolverIncidencia('P4-NO-EXISTE', 'AUTORIZAR_NUEVO'));
    rechaza('instalarDisparador()', () => instalarDisparador());
    T.es('no se creó ningún disparador', ScriptApp.getProjectTriggers().length === triggers);
    T.es('el secreto no cambió y no se escribió ninguna propiedad', P_().getProperty('SECRET') === secreto && Object.keys(P_().getProperties()).length === nprops);
    let ok = true; try { estado(); } catch (e) { ok = false; }
    T.es('estado() (solo lectura) funciona aun con ACTIVADO = false', ok);
    T.es('BIENVENIDA_ACTIVA sigue en false en el código', BIENVENIDA_ACTIVA === false && bienvenidaActiva_() === false);
  });
}

// =====================================================================================
//  3. ALTAS CON LA LISTA CERRADA: valor de G y letra morada
// =====================================================================================
function p4_N1_1_enviar() { p3Enviar_(p3Enlazar_(), 'N1', p3Datos_({ apellidos: 'Nivel Uno', doc: 'TST4011A', instrumento: 'Oboe', nivel: P4_NIVEL_PROF1 })); }
function p4_N2_1_enviar() { p3Enviar_(p3Enlazar_(), 'N2', p3Datos_({ apellidos: 'Nivel Dos', doc: 'TST4021A', instrumento: 'Fagot', nivel: P4_NIVEL_PROF2 })); }
function p4_N3_1_enviar() { p3Enviar_(p3Enlazar_(), 'N3', p3Datos_({ apellidos: 'Nivel Tres', doc: 'TST4031A', instrumento: 'Oboe', nivel: P4_NIVEL_TIT })); }
function p4_N4_1_enviar() { p3Enviar_(p3Enlazar_(), 'N4', p3Datos_({ apellidos: 'Nivel Cuatro', doc: 'TST4041A', instrumento: 'Oboe', nivel: 'Aficionado/a' })); }

function p4_N1_2_ejecutar() { p4Alta_('N1', 'Oboe Profesor/a', true, 'Nivel Uno'); }
function p4_N2_2_ejecutar() { p4Alta_('N2', 'Fagot Profesor/a', true, 'Nivel Dos'); }
function p4_N3_2_ejecutar() { p4Alta_('N3', 'Oboe', false, 'Nivel Tres'); }

function p4Alta_(etiqueta, valorG, morado, apellidos) {
  const T = p3Informe_(etiqueta + ' — alta con G = «' + valorG + '»' + (morado ? ' y letra morada' : ' sin morado'));
  p3ConTry_(T, () => {
    const c = p3Enlazar_(), R = p3Listo_(c, etiqueta, T);
    if (!R) return;
    const id = R.getId(), antes = p3Resumen_(c), foto = p4Foto_(c), maxAntes = P_().getProperty('MAXNUM');
    const res = procesarNuevas_(c);
    T.es('la respuesta se procesa como alta', res.porId[id] === 'alta', String(res.porId[id]));
    const op = leeJ_('OP:' + id), x2 = leerX2_(c), ex = op ? x2.porNum[op.num] : null;
    T.es('OP completada con número y sin incidencia', !!op && op.fase === 'completada' && !!op.num && !leeJ_('INC:' + id));
    if (!ex) { T.ko_('el socio no aparece en Excel 2'); return; }
    const h = x2.h, f = ex.fila, col = p4Color_(h, f), morados = col.map(z => z === P4_PURPURA);
    T.es('Excel 2 G = «' + valorG + '»', String(h.getRange(f, 7).getValue()).trim() === valorG);
    T.es('Excel 2 B:E y G: ' + (morado ? 'letra morada #9900ff en las cinco columnas' : 'ninguna columna en morado'),
         morado ? (morados[1] && morados[2] && morados[3] && morados[4] && morados[6]) : !morados.some(z => z));
    T.es('Excel 2 A y F NO llevan el morado', !morados[0] && !morados[5]);
    const adm = p4ValidacionAdmite_(h, f, valorG);
    if (adm === null) T.pend_('no se pudo leer la lista de la validación de G (criterio o referencia a rango): comprobar a mano que admite «' + valorG + '»');
    else T.es('la validación de G admite el valor escrito', adm === true);
    T.es('la casilla F está sin marcar (el pago lo marca el tesorero)', h.getRange(f, 6).getValue() === false);
    T.es('ninguna otra fila de Excel 2 cambió de letra ni de fondo (las de «JD» en rojo incluidas)', p4SinCambioAjeno_(foto, p4Foto_(c), f));
    T.es('Excel 1 ganó una fila y Excel 2 consumió un hueco', p3Resumen_(c).n1 === antes.n1 + 1 && p3Resumen_(c).libres2 === antes.libres2 - 1);
    T.es('no hay incidencias nuevas', !leeJ_('INC:' + id));
    p3Anota_(etiqueta, { num: op.num });
    if (T.fallo === 0 && T.pend === 0) p3Hecha_(etiqueta);                           // solo se da por hecha si no hubo FALLO ni PEND
  });
}

function p4_N4_2_ejecutar() {
  const T = p3Informe_('N4 — nivel que no coincide → incidencia NIVEL_NO_RECONOCIDO');
  p3ConTry_(T, () => {
    const c = p3Enlazar_(), R = p3Listo_(c, 'N4', T);
    if (!R) return;
    const id = R.getId();
    p3Cambiar_(c, R, 'nivel', 'Estudiante');                                            // texto antiguo que NO es una de las ocho opciones (en la copia de Excel 3)
    const antes = p3Resumen_(c), foto = p4Foto_(c), max = P_().getProperty('MAXNUM'), ninc = Number(P_().getProperty('NINC') || '0');
    let res = procesarNuevas_(c);
    T.es('la respuesta termina en incidencia', res.porId[id] === 'incidencia', String(res.porId[id]));
    const inc = leeJ_('INC:' + id);
    T.es('incidencia NIVEL_NO_RECONOCIDO', !!inc && inc.tipo === 'NIVEL_NO_RECONOCIDO', inc ? inc.tipo : 'ninguna');
    T.es('se creó un borrador de aviso (solo borrador) y NINC +1', !!inc && typeof inc.idBorrador === 'string' && Number(P_().getProperty('NINC')) === ninc + 1);
    T.es('NO se asignó número ni operación ni huella', !leeJ_('OP:' + id) && P_().getProperty('MAXNUM') === max);
    const d = p3Resumen_(c);
    T.es('Excel 1 y Excel 2 sin cambios (ni filas, ni letras, ni fondos)', antes.n1 === d.n1 && antes.n2 === d.n2 && antes.libres2 === d.libres2 && p4SinCambioAjeno_(foto, p4Foto_(c), -1));
    res = procesarNuevas_(c);
    T.es('segunda pasada: saltada, sin nuevas incidencias', res.porId[id] === 'saltada' && Number(P_().getProperty('NINC')) === ninc + 1);
    if (T.fallo === 0 && T.pend === 0) p3Hecha_('N4');
  });
}

// =====================================================================================
//  4a. RESPUESTA YA PROCESADA QUE SE EDITA (revisarEdicion_) + plazo de sincronización + sin marca guardada
// =====================================================================================
function p4_P1_edicion_de_completada() {
  const T = p3Informe_('P1 — edición de una respuesta ya procesada');
  p3ConTry_(T, () => {
    if (p4YaHecha_(T, 'P1') || !p4Req_(T, ['N1'])) return;
    const c = p3Enlazar_(), env = p3Env_().N1, R = c.form.getResponse(env.id), id = R.getId(), mail = String(R.getRespondentEmail() || '').trim().toLowerCase();
    c.h3 = hojaX3_(c.ss3);
    const op0 = leeJ_('OP:' + id);
    T.es('condición: N1 está completada y guardó su marca', !!op0 && op0.fase === 'completada' && !!op0.ts);
    if (!op0 || !op0.ts) return;
    p3Anota_('P1', { estado: 'ejecutando' });
    const antes = p3Resumen_(c), foto = p4Foto_(c), x2a = leerX2_(c), fila = x2a.porNum[op0.num].fila;
    const g0 = String(x2a.h.getRange(fila, 7).getValue()), ninc = P_().getProperty('NINC'), mx = P_().getProperty('MAXNUM'), nOp = Object.keys(P_().getProperties()).filter(k => k.indexOf('OP:') === 0).length;
    // Edición simulada k: la fila de la COPIA de Excel 3 cambia de marca (segundos exactos) y de campo; el objeto simulado lleva el mismo ID y la marca nueva.
    let marcaActual = R, tsBase = Math.floor(R.getTimestamp().getTime() / 1000) * 1000;
    const editar = (k, campo, valor) => {
      const ts = tsBase + k * 120000;
      p3Cambiar_(c, marcaActual, campo, valor);
      p3Cambiar_(c, marcaActual, 'marca', new Date(ts));
      marcaActual = p4Falsa_(id, ts, mail);                                           // mismo ID, marca nueva, mismo correo
      return marcaActual;
    };
    // (a) cambio que NO afecta a la clave (dirección)
    const eA = editar(1, 'dir', 'Calle Otra 2, 41002 Sevilla');
    T.es('condición (a): la fila editada se localiza con la marca nueva', buscaX3_(c, eA).n === 1);
    const nAv0 = p4NAv_();
    let x = procesarUna_(c, eA);
    T.es('(a) devuelve «editada»', x === 'editada', String(x));
    T.es('(a) se creó UN aviso, de tipo RESPUESTA_EDITADA_SIN_CAMBIOS_CLAVE', p4NAv_() === nAv0 + 1 && p4TipoAviso_('EDITADA:' + id + ':' + eA.getTimestamp().getTime()) === 'RESPUESTA_EDITADA_SIN_CAMBIOS_CLAVE');
    x = procesarUna_(c, eA);
    T.es('(a) repetir: «editada» y SIN nuevo aviso', x === 'editada' && p4NAv_() === nAv0 + 1);
    // (b) cambio de documento
    const eB = editar(2, 'doc', 'TST4011B');
    T.es('condición (b): la fila editada se localiza', buscaX3_(c, eB).n === 1);
    x = procesarUna_(c, eB);
    T.es('(b) cambio de documento → aviso RESPUESTA_EDITADA_CON_CAMBIOS_CLAVE', x === 'editada' && p4NAv_() === nAv0 + 2 && p4TipoAviso_('EDITADA:' + id + ':' + eB.getTimestamp().getTime()) === 'RESPUESTA_EDITADA_CON_CAMBIOS_CLAVE');
    // (c) vuelve el documento original y cambia el nivel (profesional → no profesional): cambia el INSTRUMENTO de Excel 2
    editar(3, 'doc', 'TST4011A');
    const eC = editar(0, 'nivel', 'Aficionado/a');                                     // k = 0 mantiene la marca de la edición anterior (ya cambiada arriba)
    // La edición (c) necesita su propia marca: se reasigna la marca de la fila a tsBase + 4 min.
    const tsC = tsBase + 4 * 120000;
    p3Cambiar_(c, eC, 'marca', new Date(tsC));
    const eC2 = p4Falsa_(id, tsC, mail);
    T.es('condición (c): la fila editada se localiza', buscaX3_(c, eC2).n === 1);
    x = procesarUna_(c, eC2);
    T.es('(c) cambia el nivel (y con él el valor de G) → aviso RESPUESTA_EDITADA_CON_CAMBIOS_CLAVE', x === 'editada' && p4TipoAviso_('EDITADA:' + id + ':' + tsC) === 'RESPUESTA_EDITADA_CON_CAMBIOS_CLAVE');
    // (d) sin fila en Excel 3: dentro del plazo espera; pasado el plazo avisa «sin comparar»
    const ahora = Date.now(), nAv1 = p4NAv_();
    x = procesarUna_(c, p4Falsa_(id, ahora - (SYNC_MAX_MIN - 1) * 60000 + 123, mail));
    T.es('(d) sin fila, a ' + (SYNC_MAX_MIN - 1) + ' min: pendiente de sincronización y SIN aviso', x === 'pendiente_sync' && p4NAv_() === nAv1);
    const tsV = ahora - (SYNC_MAX_MIN + 1) * 60000 + 123;
    x = procesarUna_(c, p4Falsa_(id, tsV, mail));
    T.es('(d) sin fila, a ' + (SYNC_MAX_MIN + 1) + ' min: «editada» con UN aviso RESPUESTA_EDITADA_SIN_COMPARAR', x === 'editada' && p4NAv_() === nAv1 + 1 && p4TipoAviso_('EDITADA:' + id + ':' + tsV) === 'RESPUESTA_EDITADA_SIN_COMPARAR');
    // (e) invariantes: nada de lo anterior toca las listas ni la operación
    const op1 = leeJ_('OP:' + id), d = p3Resumen_(c);
    T.es('la operación sigue completada, con el mismo número y la misma marca de procesamiento', !!op1 && op1.fase === 'completada' && op1.num === op0.num && op1.ts === op0.ts);
    T.es('Excel 1 y Excel 2 sin cambios y G sigue igual', antes.n1 === d.n1 && antes.n2 === d.n2 && antes.libres2 === d.libres2 && String(leerX2_(c).h.getRange(fila, 7).getValue()) === g0 && p4SinCambioAjeno_(foto, p4Foto_(c), -1));
    T.es('no se creó ninguna operación ni incidencia nueva, ni cambió MAXNUM', Object.keys(P_().getProperties()).filter(k => k.indexOf('OP:') === 0).length === nOp && P_().getProperty('NINC') === ninc && P_().getProperty('MAXNUM') === mx);
    // (f) operación completada SIN marca guardada: se registra la actual y no se avisa
    const nAv2 = p4NAv_();
    guardaJ_('OP:P4-FALSA-SINTS', { fase: 'completada', modo: 'alta', num: 1, h: 'x', fp: 'y' });
    x = procesarUna_(c, p4Falsa_('P4-FALSA-SINTS', 1, mail));
    const o = leeJ_('OP:P4-FALSA-SINTS');
    T.es('(f) sin marca guardada: «saltada», se registra la marca y no hay aviso', x === 'saltada' && !!o && o.ts === 1 && p4NAv_() === nAv2);
    if (T.fallo === 0 && T.pend === 0) p3Hecha_('P1');
  });
}

// =====================================================================================
//  4b. RESPUESTAS ANTERIORES (PRE:) EDITADAS Y T0
// =====================================================================================
function p4_P2_previas_y_T0() {
  const T = p3Informe_('P2 — respuestas anteriores editadas y T0');
  p3ConTry_(T, () => {
    if (p4YaHecha_(T, 'P2')) return;
    const c = p3Enlazar_(); p3Anota_('P2', { estado: 'ejecutando' });
    c.h3 = hojaX3_(c.ss3);
    const antes = p3Resumen_(c), foto = p4Foto_(c), ninc = P_().getProperty('NINC'), mx = P_().getProperty('MAXNUM');
    const nOp = Object.keys(P_().getProperties()).filter(k => k.indexOf('OP:') === 0).length, nInc = Object.keys(P_().getProperties()).filter(k => k.indexOf('INC:') === 0).length;
    P_().setProperty('PRE:P4-PRE-1', '1');
    const ts = Date.now() - 3600000, nAv0 = p4NAv_();
    let x = procesarUna_(c, p4Falsa_('P4-PRE-1', ts, 'sin-correo@example.invalid'));
    T.es('respuesta anterior editada → «editada» con UN aviso RESPUESTA_ANTERIOR_EDITADA', x === 'editada' && p4NAv_() === nAv0 + 1 && p4TipoAviso_('EDITADA_ANTERIOR:P4-PRE-1:' + ts) === 'RESPUESTA_ANTERIOR_EDITADA');
    x = procesarUna_(c, p4Falsa_('P4-PRE-1', ts, 'sin-correo@example.invalid'));
    T.es('misma edición repetida → sin aviso nuevo', x === 'editada' && p4NAv_() === nAv0 + 1);
    x = procesarUna_(c, p4Falsa_('P4-PRE-1', ts + 60000, 'sin-correo@example.invalid'));
    T.es('otra edición distinta → un aviso más', x === 'editada' && p4NAv_() === nAv0 + 2);
    const d = p3Resumen_(c);
    T.es('no se creó alta, operación, incidencia ni número; Excel 1 y 2 sin cambios',
         Object.keys(P_().getProperties()).filter(k => k.indexOf('OP:') === 0).length === nOp && Object.keys(P_().getProperties()).filter(k => k.indexOf('INC:') === 0).length === nInc &&
         P_().getProperty('NINC') === ninc && P_().getProperty('MAXNUM') === mx && antes.n1 === d.n1 && antes.n2 === d.n2 && p4SinCambioAjeno_(foto, p4Foto_(c), -1));
    // T0: con T0 = respuesta más reciente, ninguna respuesta existente se visita (las históricas no se reprocesan)
    p3T0_(c);
    const res = procesarNuevas_(c);
    T.es('con T0 = última respuesta, procesarNuevas_ no visita ninguna respuesta existente', Object.keys(res.porId).length === 0 && res.alta === 0 && res.incidencia === 0);
    P_().deleteProperty('PRE:P4-PRE-1');
    if (T.fallo === 0 && T.pend === 0) p3Hecha_('P2');
  });
}

// =====================================================================================
//  4c. SYNC_MAX_MIN EN UNA RESPUESTA NUEVA (sin fila en Excel 3)
// =====================================================================================
function p4_P4_sync_primera_respuesta() {
  const T = p3Informe_('P4 — plazo de sincronización de una respuesta nueva');
  p3ConTry_(T, () => {
    if (p4YaHecha_(T, 'P4')) return;
    const c = p3Enlazar_(); c.h3 = hojaX3_(c.ss3);
    const mail = p4Correo_(c);
    if (!mail) { T.pend_('la copia aún no tiene ninguna respuesta con correo: ejecutar antes p4_N1_1_enviar y p4_N1_2_ejecutar'); return; }
    p3Anota_('P4', { estado: 'ejecutando' });
    const antes = p3Resumen_(c), ninc = Number(P_().getProperty('NINC') || '0'), mx = P_().getProperty('MAXNUM'), ahora = Date.now();
    let x = procesarUna_(c, p4Falsa_('P4-FALSA-SYNC-1', ahora - (SYNC_MAX_MIN - 1) * 60000 + 123, mail));
    T.es('a ' + (SYNC_MAX_MIN - 1) + ' min sin fila: «pendiente_sync», sin OP ni incidencia', x === 'pendiente_sync' && !leeJ_('OP:P4-FALSA-SYNC-1') && !leeJ_('INC:P4-FALSA-SYNC-1') && Number(P_().getProperty('NINC')) === ninc);
    x = procesarUna_(c, p4Falsa_('P4-FALSA-SYNC-2', ahora - (SYNC_MAX_MIN + 1) * 60000 + 123, mail));
    const inc = leeJ_('INC:P4-FALSA-SYNC-2');
    T.es('a ' + (SYNC_MAX_MIN + 1) + ' min sin fila: incidencia FILA_X3_NO_UNICA (con borrador)', x === 'incidencia' && !!inc && inc.tipo === 'FILA_X3_NO_UNICA' && typeof inc.idBorrador === 'string' && Number(P_().getProperty('NINC')) === ninc + 1);
    x = procesarUna_(c, p4Falsa_('P4-FALSA-SYNC-3', ahora - (SYNC_MAX_MIN + 1) * 60000 + 456, ''));
    const inc3 = leeJ_('INC:P4-FALSA-SYNC-3');
    T.es('sin correo: incidencia CORREO_VACIO', x === 'incidencia' && !!inc3 && inc3.tipo === 'CORREO_VACIO');
    const d = p3Resumen_(c);
    T.es('nada asignado ni escrito: MAXNUM, Excel 1 y Excel 2 sin cambios', P_().getProperty('MAXNUM') === mx && antes.n1 === d.n1 && antes.n2 === d.n2 && antes.libres2 === d.libres2);
    if (T.fallo === 0 && T.pend === 0) p3Hecha_('P4');
  });
}

// =====================================================================================
//  5. CONTROL DE PAGOS → BORRADOR DE BIENVENIDA
// =====================================================================================
function p4_P3_pagos() {
  const T = p3Informe_('P3 — control de pagos y borrador de bienvenida');
  const original = bienvenidaActiva_;
  p3ConTry_(T, () => {
    if (p4YaHecha_(T, 'P3') || !p4Req_(T, ['N1', 'N2', 'N3'])) return;
    const c = p3Enlazar_(), env = p3Env_(); p3Anota_('P3', { estado: 'ejecutando' });
    const id1 = env.N1.id, id2 = env.N2.id, id3 = env.N3.id;
    const fila = id => { const o = leeJ_('OP:' + id); const e = leerX2_(c).porNum[o.num]; return { num: o.num, f: e.fila }; };
    const marca = (id, v) => { const r = fila(id); c.h2.getRange(r.f, 6).setValue(v); SpreadsheetApp.flush(); return r; };
    const desmarcar = () => [id1, id2, id3].forEach(id => { try { marca(id, false); } catch (e) {} });
    const x2i = leerX2_(c), nH = (x2i.leyenda ? x2i.leyenda - 1 : c.h2.getLastRow()) - X2_PRIMERA + 1;
    const rangoH = nH > 0 ? c.h2.getRange(X2_PRIMERA, 8, nH, 1) : null, H0 = rangoH ? rangoH.getValues() : [];
    if (rangoH) { rangoH.clearContent(); SpreadsheetApp.flush(); }                   // en la COPIA: ningún email real (p. ej. junta) puede generar borradores en esta prueba; se restauran al final
    try {
      // 0) base
      const r0 = controlPagos_(c);
      T.es('con ninguna de las tres altas marcadas, no hay borradores ni PAGO de ellas', r0.borradores === 0 && !leeJ_('PAGO:' + id1) && !leeJ_('PAGO:' + id2) && !leeJ_('PAGO:' + id3));
      // 1) marcada con la bienvenida DESACTIVADA (valor real del código)
      const s1 = marca(id1, true);
      T.es('condición: el motor sigue con la bienvenida desactivada', bienvenidaActiva_() === false);
      const r1 = controlPagos_(c);
      T.es('desactivada: cuenta el pago pendiente de activar y NO crea borrador ni propiedad PAGO', r1.marcados === r0.marcados + 1 && r1.pendientesDeActivar === r0.pendientesDeActivar + 1 && r1.borradores === 0 && !leeJ_('PAGO:' + id1));
      // 2) activada solo en memoria
      bienvenidaActiva_ = () => true;
      const r2 = controlPagos_(c), p1 = leeJ_('PAGO:' + id1);
      T.es('activada: se crea UN borrador y el estado queda «hecho» con su ID', r2.borradores === 1 && !!p1 && p1.hecho === true && typeof p1.borrador === 'string');
      let mail = ''; try { mail = String(c.form.getResponse(id1).getRespondentEmail() || '').trim().toLowerCase(); } catch (e) {}
      let m = null; try { m = GmailApp.getDraft(p1.borrador).getMessage(); } catch (e) {}
      T.es('el borrador existe, va a la dirección de la respuesta y lleva el asunto de bienvenida', !!m && mail !== '' && String(m.getTo()).toLowerCase().indexOf(mail) >= 0 && m.getSubject() === ASUNTO_BIENVENIDA);
      T.es('el texto lleva el número de socio y no quedan marcadores sin sustituir', !!m && m.getPlainBody().indexOf('n.º ' + s1.num) >= 0 && m.getPlainBody().indexOf('{numero}') < 0 && m.getPlainBody().indexOf('{nombre}') < 0);
      T.es('es un BORRADOR (no se envió nada): sigue en Borradores', GmailApp.getDrafts().some(d => d.getId() === p1.borrador));
      // 3) idempotencia
      const r3 = controlPagos_(c);
      T.es('repetir: «ya hecho» y SIN borrador nuevo', r3.borradores === 0 && r3.yaHechos >= 1 && leeJ_('PAGO:' + id1).borrador === p1.borrador);
      marca(id1, false); marca(id1, true);
      const r3b = controlPagos_(c);
      T.es('desmarcar y volver a marcar la casilla no crea otro borrador', r3b.borradores === 0 && leeJ_('PAGO:' + id1).borrador === p1.borrador);
      // 4) borrador INCIERTO (se interrumpió al crearlo): no se repite y se avisa una sola vez
      guardaJ_('PAGO:' + id2, { creando: true });
      const s2 = marca(id2, true), nAv = p4NAv_();
      const r4 = controlPagos_(c);
      T.es('incierto: se cuenta, NO se crea borrador y se crea UN aviso PAGO_INCIERTO', r4.inciertos >= 1 && !leeJ_('PAGO:' + id2).borrador && p4NAv_() === nAv + 1 && p4TipoAviso_('PAGO_INCIERTO:' + id2) === 'BORRADOR_BIENVENIDA_INCIERTO');
      controlPagos_(c);
      T.es('incierto repetido: sin aviso nuevo', p4NAv_() === nAv + 1);
      guardaJ_('PAGO:' + id2, { hecho: true });                                       // se deja resuelta para que la limpieza no la trate como incierta
      marca(id2, false);
      // 5) SIN correo: aviso único, sin borrador ni PAGO
      marca(id3, true);
      const c2 = Object.assign({}, c, { form: { getResponse: () => ({ getRespondentEmail: () => '' }) } });
      const nAv3 = p4NAv_(), r5 = controlPagos_(c2);
      T.es('sin correo: se cuenta, NO hay borrador ni PAGO y se crea UN aviso PAGO_SIN_CORREO', r5.sinCorreo >= 1 && !leeJ_('PAGO:' + id3) && p4NAv_() === nAv3 + 1 && p4TipoAviso_('PAGO_SIN_CORREO:' + id3) === 'PAGO_SIN_CORREO');
      controlPagos_(c2);
      T.es('sin correo repetido: sin aviso nuevo', p4NAv_() === nAv3 + 1);
      marca(id3, false);
      // 6) fila marcada SIN operación del formulario (renovación anotada a mano): usa el email de la columna H de Excel 2
      const x2 = leerX2_(c), ops = {}; Object.keys(P_().getProperties()).forEach(k => { if (k.indexOf('OP:') === 0) { try { const o = JSON.parse(P_().getProperty(k)); if (o.num) ops[o.num] = true; } catch (e) {} } });
      const v = c.h2.getRange(X2_PRIMERA, 1, (x2.leyenda || c.h2.getLastRow() + 1) - X2_PRIMERA, 7).getValues();
      let fAnt = 0; v.forEach((r, i) => { if (!fAnt && numero_(r[1]) !== null && r[5] === false && !ops[numero_(r[1])]) fAnt = X2_PRIMERA + i; });
      if (!fAnt) v.forEach((r, i) => { if (!fAnt && numero_(r[1]) !== null && r[5] === true && !ops[numero_(r[1])]) fAnt = X2_PRIMERA + i; });
      if (!fAnt) T.pend_('no hay en la copia ninguna fila de socio anterior (con número y sin operación del automatizador) para esta comprobación');
      else {
        const cF = c.h2.getRange(fAnt, 6), cH = c.h2.getRange(fAnt, 8), f0 = cF.getValue(), h0 = cH.getValue();   // valores originales: se restauran al final
        const numA = numero_(c.h2.getRange(fAnt, 2).getValue()), nomA = String(c.h2.getRange(fAnt, 3).getValue()).trim(), kM = 'PAGO:M' + HOJA_X2 + ':' + numA;
        const EMAIL_PRUEBA = 'prueba.pago.manual@example.com';
        try {
          const kAv = 'AV:PAGO_SIN_CORREO:M' + HOJA_X2 + ':' + numA, av0 = leeJ_(kAv);   // si esta fila ya estaba marcada, los pasos anteriores (con H vacía) pudieron crear ya su aviso: se parte de cero
          if (av0) { try { if (typeof av0.borrador === 'string') GmailApp.getDraft(av0.borrador).deleteDraft(); } catch (e) {} P_().deleteProperty(kAv); }
          cF.setValue(false); cH.setValue(''); SpreadsheetApp.flush();
          const rb = controlPagos_(c);
          cF.setValue(true); SpreadsheetApp.flush();
          const nAvM = p4NAv_(), ra = controlPagos_(c);
          T.es('manual sin email (columna H vacía): se cuenta, NO hay borrador ni PAGO y se crea UN aviso PAGO_SIN_CORREO', ra.sinEmail === rb.sinEmail + 1 && ra.borradores === 0 && !leeJ_(kM) && p4NAv_() === nAvM + 1 && p4TipoAviso_('PAGO_SIN_CORREO:M' + HOJA_X2 + ':' + numA) === 'PAGO_SIN_CORREO');
          cH.setValue('esto no es un correo'); SpreadsheetApp.flush();
          const rInv = controlPagos_(c);
          T.es('manual con email no válido: tampoco crea borrador y no repite el aviso', rInv.borradores === 0 && !leeJ_(kM) && p4NAv_() === nAvM + 1);
          cH.setValue(EMAIL_PRUEBA); SpreadsheetApp.flush();
          const rOk = controlPagos_(c), pm = leeJ_(kM);
          T.es('manual con email: se crea UN borrador y el estado queda «hecho» con su ID', rOk.borradores === 1 && rOk.manuales === 1 && !!pm && pm.hecho === true && typeof pm.borrador === 'string');
          let mm = null; try { mm = GmailApp.getDraft(pm.borrador).getMessage(); } catch (e) {}
          T.es('el borrador va al email de la columna H, con asunto de bienvenida, nombre y número', !!mm && String(mm.getTo()).toLowerCase().indexOf(EMAIL_PRUEBA) >= 0 && mm.getSubject() === ASUNTO_BIENVENIDA && mm.getPlainBody().indexOf('n.º ' + numA) >= 0 && mm.getPlainBody().indexOf(nomA) >= 0 && mm.getPlainBody().indexOf('{') < 0);
          const rRep = controlPagos_(c);
          cF.setValue(false); SpreadsheetApp.flush(); cF.setValue(true); SpreadsheetApp.flush();
          const rRep2 = controlPagos_(c);
          T.es('manual repetido, o desmarcar y volver a marcar: SIN borrador nuevo', rRep.borradores === 0 && rRep2.borradores === 0 && leeJ_(kM).borrador === pm.borrador);
        } finally {
          cH.setValue(h0); cF.setValue(f0); SpreadsheetApp.flush();                    // la fila vuelve a su estado original
        }
      }
    } finally {
      if (rangoH) { rangoH.setValues(H0); SpreadsheetApp.flush(); }
      bienvenidaActiva_ = original;                                                   // se restaura SIEMPRE
      desmarcar();
    }
    T.es('al terminar, la bienvenida vuelve a estar desactivada', bienvenidaActiva_() === false);
    if (T.fallo === 0 && T.pend === 0) p3Hecha_('P3');
  });
  bienvenidaActiva_ = original;
}

/**
 * Deja P3 lista para repetirla SIN rehacer N1–N3: elimina los borradores y propiedades que creó P3 (PAGO:… y los avisos AV:PAGO_…) y borra su estado.
 * Solo afecta a las copias (propiedades del proyecto de pruebas y borradores de la prueba por ID). Si algún borrador no se puede eliminar o es
 * incierto, CONSERVA su propiedad y avisa: en ese caso, revisar Borradores a mano.
 */
function p4_reiniciarP3() {
  const p = P_(), props = p.getProperties();
  let ids; try { ids = GmailApp.getDrafts().map(d => d.getId()); } catch (e) { Logger.log('No se pudo consultar Gmail: no se borra nada.'); return; }
  let borr = 0, conservadas = 0, props0 = 0;
  Object.keys(props).forEach(k => {
    if (k.indexOf('PAGO:') !== 0 && k.indexOf('AV:PAGO_') !== 0) return;
    let o = null; try { o = JSON.parse(props[k]); } catch (e) { conservadas++; return; }
    const ref = p3RefBorrador_(k, o);
    if (ref && ref.incierto) { conservadas++; return; }
    if (ref && ids.indexOf(ref.id) >= 0) { try { GmailApp.getDraft(ref.id).deleteDraft(); borr++; } catch (e) { conservadas++; return; } }
    p.deleteProperty(k); props0++;
  });
  const env = p3Env_(); delete env.P3; guardaJ_('P3_ENV', env);
  const hechos = leeJ_('P3_RUN4') || {}; delete hechos.P3; guardaJ_('P3_RUN4', hechos);
  Logger.log('P3 reiniciada: borradores eliminados ' + borr + ' | propiedades quitadas ' + props0 + ' | conservadas (revisar Borradores a mano) ' + conservadas + '. Ya puedes relanzar p4_SOLO_PAGOS.');
}

// =====================================================================================
//  3b. FILA NUEVA SIN ORDEN (69–72) TRAS UNA FILA DE OTRO COLOR: no hereda el color de la anterior
// =====================================================================================
function p4_N5_1_enviar() { p3Enviar_(p3Enlazar_(), 'N5', p3Datos_({ apellidos: 'Nivel Cinco', doc: 'TST4051A', instrumento: 'Oboe', nivel: 'Aficionado/a' })); }
function p4_N6_1_enviar() { p3Enviar_(p3Enlazar_(), 'N6', p3Datos_({ apellidos: 'Nivel Seis', doc: 'TST4061A', instrumento: 'Fagot', nivel: P4_NIVEL_PROF1 })); }
function p4_N5_2_ejecutar() { p4FilaNueva_('N5', false, true); }
function p4_N6_2_ejecutar() { p4FilaNueva_('N6', true, false); }

/**
 * ESTRATEGIA (solo copias; NO cambia la lógica de asignación del motor). El motor escribe siempre en x2.libres[0], y «libres» incluye también filas
 * PRENUMERADAS (A ocupada) con B:E vacías. Si queda alguna ANTES de las filas sin orden (69–72), el motor escribiría en ella y nunca llegaría a la rama
 * que se quiere probar. Por eso, en la COPIA de Excel 2 y solo mientras dura la prueba, esas filas previas se dejan de considerar libres escribiendo un texto de
 * relleno en su columna C (leerX2_ solo considera libre una fila con B:E vacías; con B vacía tampoco entra en porNum ni en porClave). Después se vacían y se
 * comprueba que han vuelto a estar vacías. La fila inmediatamente anterior a la libre se pinta (morado + rojo, o solo rojo) para ver si se hereda, y se restaura.
 * previaMorada: la fila anterior se pinta de morado (B:E, G) y rojo (A, F). Si no, solo de rojo en todas las columnas.
 * RESTAURACIÓN: en el finally, SIN ocultar errores, y CONFIRMADA leyendo de nuevo la copia contra los colores originales. Si no se confirma → FALLO y la
 * prueba NO se marca como hecha: hay que DESCARTAR las copias y recrearlas. Lo mismo si Apps Script corta por tiempo máximo (el finally no llega a ejecutarse).
 * PEND.: si la estrategia no es aplicable, nada queda modificado (o ya está restaurado y confirmado) y el estado vuelve a «enviada»: se puede reintentar sin recrear copias.
 */
const P4_RELLENO = '[P4-RELLENO]', P4_SINORDEN_DESDE = 69, P4_SINORDEN_HASTA = 72;   // filas sin orden de la hoja 202627
function p4FilaNueva_(etiqueta, profesor, previaMorada) {
  const T = p3Informe_(etiqueta + ' — fila nueva sin orden tras una fila ' + (previaMorada ? 'morada y roja' : 'roja') + ': ' + (profesor ? 'profesional (morado correcto)' : 'no profesional (sin color heredado)'));
  p3ConTry_(T, () => {
    const c = p3Enlazar_(), R = p3Listo_(c, etiqueta, T);
    if (!R) return;                                                                   // p3Listo_ no cambia el estado cuando devuelve null
    const sinTocar = msg => { T.pend_(msg); p3Anota_(etiqueta, { estado: 'enviada' }); };   // vuelve a «enviada»: reintentable sin recrear copias
    const id = R.getId(), x2a = leerX2_(c), h = x2a.h;
    const f = x2a.libres.filter(r => String(h.getRange(r, 1).getValue()).trim() === '')[0];   // primera fila libre SIN orden
    if (!f || f < P4_SINORDEN_DESDE || f > P4_SINORDEN_HASTA) return sinTocar('la primera fila libre sin orden (' + (f || 'ninguna') + ') no está entre las filas ' + P4_SINORDEN_DESDE + ' y ' + P4_SINORDEN_HASTA + ': no se puede ejercitar esa rama; recrear la copia. No se modificó nada');
    const previas = x2a.libres.filter(r => r < f);                                    // prenumeradas libres que el motor usaría antes
    const prev = h.getRange(f - 1, 1, 1, 7), guardado = prev.getFontColors()[0].slice();
    const original = JSON.stringify(guardado.map(z => String(z).toLowerCase()));
    const pint = guardado.map((z, i) => previaMorada ? (i === 0 || i === 5 ? '#ff0000' : (i === 6 || (i >= 1 && i <= 4) ? P4_PURPURA : z)) : '#ff0000');
    const relleno = [], errRest = [];
    let pendMsg = null, procesada = false, num = null;
    try { cuerpo: {   // 'break cuerpo' sale del cuerpo pero NO de la función: la restauración y su confirmación se ejecutan siempre
      previas.forEach(r => { relleno.push(r); h.getRange(r, 3).setValue(P4_RELLENO); });   // se anota ANTES de escribir: el finally también intenta limpiarla si la escritura falla
      prev.setFontColors([pint]); SpreadsheetApp.flush();
      const xb = leerX2_(c);
      if (xb.libres[0] !== f) { pendMsg = 'con las filas previas marcadas, la primera fila libre no es la fila sin orden esperada: estrategia no aplicable en esta copia'; break cuerpo; }
      T.es('condición: la fila anterior quedó pintada para la prueba', p4Color_(h, f - 1).indexOf('#ff0000') >= 0);
      const foto = p4Foto_(c), res = procesarNuevas_(c);
      T.es('la respuesta se procesa como alta', res.porId[id] === 'alta', String(res.porId[id]));
      const op = leeJ_('OP:' + id), x2 = leerX2_(c), ex = op ? x2.porNum[op.num] : null;
      if (!ex) { T.ko_('el socio no aparece en Excel 2'); break cuerpo; }
      T.es('se escribió en la fila sin orden esperada (rama de fila nueva)', ex.fila === f);
      const col = p4Color_(h, f), morados = col.map(z => z === P4_PURPURA), rojos = col.map(z => z === '#ff0000');
      T.es('ninguna columna de la fila nueva hereda el rojo', !rojos.some(z => z));
      if (profesor) T.es('profesional: B:E y G en morado', morados[1] && morados[2] && morados[3] && morados[4] && morados[6]);
      else T.es('no profesional: ninguna columna en morado (no hereda el de la fila anterior)', !morados.some(z => z));
      T.es('A y F de la fila nueva sin morado ni rojo', !morados[0] && !morados[5] && !rojos[0] && !rojos[5]);
      T.es('el motor no alteró la fila anterior (sigue tal como se pintó para la prueba)', JSON.stringify(p4Color_(h, f - 1)) === JSON.stringify(pint.map(z => String(z).toLowerCase())));
      T.es('ninguna otra fila de Excel 2 cambió de letra ni de fondo', p4SinCambioAjeno_(foto, p4Foto_(c), f));
      procesada = true; num = op.num;
    } } catch (e) {
      T.ko_('error no controlado en el cuerpo de la prueba', e.name + ': ' + String(e.message).slice(0, 120));   // se registra y se sigue: el finally y la confirmación se ejecutan igualmente
    } finally {
      try { h.getRange(f - 1, 1, 1, 7).setFontColors([guardado]); } catch (e) { errRest.push('colores de la fila anterior: ' + e.name); }
      relleno.forEach(r => { try { h.getRange(r, 3).clearContent(); } catch (e) { errRest.push('relleno de la fila ' + r + ': ' + e.name); } });
      try { SpreadsheetApp.flush(); } catch (e) { errRest.push('flush: ' + e.name); }
    }
    // CONFIRMACIÓN de la restauración: se lee de nuevo la copia (no se fía de que el finally no haya fallado)
    let conf = errRest.length === 0;
    try {
      conf = conf && JSON.stringify(p4Color_(h, f - 1)) === original;
      conf = conf && relleno.every(r => String(h.getRange(r, 3).getValue()) === '' && String(h.getRange(r, 3).getFormula()) === '');
    } catch (e) { conf = false; errRest.push('lectura de confirmación: ' + e.name); }
    T.es('RESTAURACIÓN CONFIRMADA: la fila anterior recupera EXACTAMENTE sus colores originales y las ' + relleno.length + ' filas de relleno vuelven a estar vacías', conf, conf ? '' : errRest.join(' | '));
    if (!conf) { Logger.log('>>> DESCARTAR las copias y recrearlas (p3_borrarCopias y p3_crearCopias) antes de continuar. La prueba ' + etiqueta + ' NO se marca como hecha.'); return; }
    if (pendMsg) return sinTocar(pendMsg);                                            // restaurado y confirmado, sin procesar: reintentable
    if (procesada && T.fallo === 0) { p3Anota_(etiqueta, { num: num }); p3Hecha_(etiqueta); }
  });
}

// =====================================================================================
//  EJECUCIÓN ENCADENADA — se para al primer problema
// =====================================================================================
let P4_SOLO = null;                                                                    // si no es null, p4_TODAS solo ejecuta estos pasos (ver p4_SOLO_PAGOS)
function p4_SOLO_PAGOS() { P4_SOLO = ['N1', 'N2', 'N3', 'P3']; try { p4_TODAS(); } finally { P4_SOLO = null; } }

function p4_TODAS() {
  const t0 = Date.now(), LIMITE = 270000, ESPERA = 15000;                              // margen sobre los 6 min de Apps Script
  const quedan = () => LIMITE - (Date.now() - t0);
  const stop = (n, m) => { Logger.log('■ PARADO en ' + n + ': ' + m + '. No se continúa hasta entenderlo. Relanzar p4_TODAS solo cuando esté resuelto (reanuda donde se quedó).'); return false; };
  const ejecutar = (n, fn) => {
    for (;;) {
      P3_ULTIMO = null;
      try { fn(); } catch (e) { return stop(n, 'excepción ' + e.name + ': ' + String(e.message).slice(0, 160)); }
      const r = P3_ULTIMO;
      if (!r) return stop(n, 'la prueba no dejó resultado');
      if (r.fallo > 0) return stop(n, r.fallo + ' FALLO(S) (ver líneas FALLO más arriba)');
      if (r.pend === 0) return r.ok > 0 ? true : stop(n, 'la prueba terminó sin ninguna comprobación correcta: no se da por aprobada');
      if (!r.msgs.every(m => /aún no refleja/.test(m))) return stop(n, 'PEND.: ' + r.msgs.join(' | ').slice(0, 220));
      if (quedan() < ESPERA + 60000) return stop(n, 'sin tiempo para seguir esperando a Excel 3 (no es un fallo)');
      Utilities.sleep(ESPERA);                                                          // Excel 3 aún no refleja la respuesta: se reintenta
    }
  };
  const pasos = [
    { n: 'U', pura: p4_U_instrumento }, { n: 'A', pura: p4_A_bloqueo },
    { n: 'N5', env: p4_N5_1_enviar, ej: p4_N5_2_ejecutar }, { n: 'N6', env: p4_N6_1_enviar, ej: p4_N6_2_ejecutar },
    { n: 'N1', env: p4_N1_1_enviar, ej: p4_N1_2_ejecutar }, { n: 'N2', env: p4_N2_1_enviar, ej: p4_N2_2_ejecutar },
    { n: 'N3', env: p4_N3_1_enviar, ej: p4_N3_2_ejecutar }, { n: 'N4', env: p4_N4_1_enviar, ej: p4_N4_2_ejecutar },
    { n: 'P1', ej: p4_P1_edicion_de_completada }, { n: 'P2', ej: p4_P2_previas_y_T0 }, { n: 'P4', ej: p4_P4_sync_primera_respuesta }, { n: 'P3', ej: p4_P3_pagos }
  ];
  const hechos = leeJ_('P3_RUN4') || {};
  for (const p of pasos) {
    if (hechos[p.n] || (P4_SOLO && P4_SOLO.indexOf(p.n) < 0)) continue;
    if (quedan() < 90000) return stop(p.n, 'sin tiempo en esta ejecución (no es un fallo)');
    if (p.pura) { if (!ejecutar(p.n, p.pura)) return; hechos[p.n] = 1; guardaJ_('P3_RUN4', hechos); continue; }
    const e = p3Env_()[p.n];
    if (p.env && e && e.estado === 'hecha') continue;                                   // solo las pruebas con envío; el resto se salta únicamente por P3_RUN4
    if (e && (e.estado === 'ejecutando' || e.estado === 'enviando')) return stop(p.n, 'quedó en estado «' + e.estado + '» (interrumpida): evaluar a mano si hay que descartar las copias');
    if (p.env && !e) { try { p.env(); } catch (x) { return stop(p.n, 'envío: ' + x.name + ': ' + String(x.message).slice(0, 160)); } }
    if (!ejecutar(p.n, p.ej)) return;
    if (p.env && (p3Env_()[p.n] || {}).estado !== 'hecha') return stop(p.n, 'terminó sin FALLOS pero NO quedó marcada como hecha: no se da por aprobada');
    hechos[p.n] = 1; guardaJ_('P3_RUN4', hechos);
  }
  Logger.log('✔ ' + (P4_SOLO ? 'Pasos ' + P4_SOLO.join(', ') + ' (NO es la batería completa)' : 'Batería completa') + ': sin FALLOS ni PEND. Siguiente: p3_borrarCopias (repetir hasta «todo limpio»).');
}

// =====================================================================================
//  DIAGNÓSTICO DE SOLO LECTURA (sin escrituras): ¿de dónde sale el morado de una alta no profesional?
//  Solo escribe en el registro números de fila y colores (nada personal).
// =====================================================================================
function p4_diag_colores() {
  const c = p3Enlazar_(), x2 = leerX2_(c), h = x2.h, env = p3Env_();
  Logger.log('Motor del proyecto con la corrección de formatoX2_ (restos de morado): ' + (String(formatoX2_).indexOf('P4_FORMATO_NO_PROFESIONAL_V2') >= 0 ? 'SÍ' : 'NO — falta volver a pegar Codigo_Socios_Altas.gs'));
  const col = f => p4Color_(h, f).map(z => z === P4_PURPURA ? 'MORADO' : (z === '#000000' ? '-' : z)).join(' ');
  ['N1', 'N2', 'N3', 'N5', 'N6'].forEach(e => {
    const en = env[e]; if (!en || !en.id) { Logger.log(e + ': sin respuesta registrada'); return; }
    const op = leeJ_('OP:' + en.id), fila = op && op.num ? (x2.porNum[op.num] || {}).fila : null;
    if (!fila) { Logger.log(e + ' (estado ' + en.estado + '): sin fila en Excel 2'); return; }
    Logger.log(e + ' fila ' + fila + ' [A..G] ' + col(fila) + '   | anterior ' + (fila - 1) + ': ' + col(fila - 1) + '   | siguiente ' + (fila + 1) + ': ' + col(fila + 1));
  });
  const libres = x2.libres, conMorado = libres.filter(r => p4Color_(h, r).some(z => z === P4_PURPURA));
  Logger.log('Filas libres restantes: ' + libres.length + ' (primera ' + libres[0] + ', última ' + libres[libres.length - 1] + ') | con alguna columna YA morada: ' + conMorado.length + (conMorado.length ? ' (filas ' + conMorado.slice(0, 15).join(',') + (conMorado.length > 15 ? '…' : '') + ')' : ''));
}
