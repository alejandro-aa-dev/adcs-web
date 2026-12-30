/* ================================================================
   ADCS Sevilla — script común de todas las páginas
   1. Año del pie: pone el año actual en <span class="anio-actual">.
   2. Actividades: lee assets/data/actividades.json y las pinta en
      - la portada (#portada-actividades): solo las próximas;
      - proximas-actividades.html (#act-proximas y #act-celebradas).
   Sin dependencias externas. Si JavaScript falla, se ve el texto
   de respaldo que ya trae el HTML.
   ================================================================ */
(function () {
  'use strict';

  /* ---------- 1. Año del pie ---------- */
  var anio = String(new Date().getFullYear());
  document.querySelectorAll('.anio-actual').forEach(function (el) { el.textContent = anio; });

  /* ---------- Menú del móvil ---------- */
  document.querySelectorAll('.menu-toggle').forEach(function (b) {
    b.addEventListener('click', function () {
      var abierto = document.getElementById('nav-links').classList.toggle('open');
      b.setAttribute('aria-expanded', String(abierto));
      b.setAttribute('aria-label', abierto ? 'Cerrar menú de navegación' : 'Abrir menú de navegación');
    });
  });

  /* ---------- 2. Actividades ---------- */
  var portada = document.getElementById('portada-actividades');
  var proximas = document.getElementById('act-proximas');
  var celebradas = document.getElementById('act-celebradas');
  if (!portada && !proximas) return;

  var script = document.currentScript;
  var urlDatos = new URL('../data/actividades.json', script ? script.src : location.href);

  // Fecha de hoy en Sevilla (AAAA-MM-DD), sea cual sea la zona horaria del visitante.
  var hoy = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(new Date());

  // El curso empieza el 1 de septiembre.
  var a = Number(hoy.slice(0, 4)), m = Number(hoy.slice(5, 7));
  var inicioCurso = (m >= 9 ? a : a - 1) + '-09-01';

  var ESTADOS = {
    confirmada: { texto: 'Fecha confirmada', clase: 'estado-ok' },
    por_confirmar: { texto: 'Fecha por confirmar', clase: 'estado-tbc' },
    en_organizacion: { texto: 'En organización', clase: 'estado-tbc' }
  };

  function fechaLarga(iso) {
    var p = iso.split('-');
    var d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
    return new Intl.DateTimeFormat('es-ES', {
      timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
    }).format(d);
  }

  // Una actividad se da por celebrada cuando termina su último día.
  function yaPasada(act) {
    var fin = act.fecha_fin || act.fecha_inicio;
    return !!fin && fin < hoy;
  }

  function claveOrden(act) { return act.fecha_inicio || act.orden || '9999'; }

  function cuando(act) {
    var t = '';
    if (act.fecha_inicio) {
      t = fechaLarga(act.fecha_inicio);
      if (act.fecha_fin && act.fecha_fin !== act.fecha_inicio) t += ' – ' + fechaLarga(act.fecha_fin);
      t = t.charAt(0).toUpperCase() + t.slice(1);
    } else if (act.fecha_texto) {
      t = act.fecha_texto;
    }
    if (t && act.hora) t += ' · ' + act.hora;
    return t;
  }

  function el(tag, clase, texto) {
    var e = document.createElement(tag);
    if (clase) e.className = clase;
    if (texto != null) e.textContent = texto;
    return e;
  }

  function dato(etiqueta, valor) {
    var d = el('div', 'act-dato');
    d.appendChild(el('div', 'lbl', etiqueta));
    d.appendChild(el('div', 'val', valor));
    return d;
  }

  function tarjeta(act, pasada, nivel) {
    var art = el('article', 'act-card' + (act.color === 'oboe' ? ' tipo-oboe' : act.color === 'fagot' ? ' tipo-fagot' : ''));
    art.id = 'act-' + act.id;
    var est = pasada ? { texto: 'Ya celebrada', clase: 'estado-pasada' } : (ESTADOS[act.estado] || ESTADOS.por_confirmar);
    art.appendChild(el('span', 'act-estado ' + est.clase, est.texto));
    var h = el(nivel || 'h3');
    if (act.icono) {
      var ic = el('span', null, act.icono + ' ');
      ic.setAttribute('aria-hidden', 'true');
      h.appendChild(ic);
    }
    h.appendChild(document.createTextNode(act.titulo));
    art.appendChild(h);
    var datos = el('div', 'act-datos');
    var c = cuando(act);
    if (c) datos.appendChild(dato(pasada ? 'Cuándo fue' : 'Cuándo', c));
    if (act.lugar) datos.appendChild(dato('Dónde', act.lugar));
    if (datos.childNodes.length) art.appendChild(datos);
    (act.descripcion || []).forEach(function (p) { art.appendChild(parrafo(p)); });
    // Opcionales: botón («enlace») y cartel («cartel», «cartel_alt»).
    if (act.enlace && !pasada) {
      var b = el('a', 'btn-primary act-boton', act.enlace.texto);
      b.href = act.enlace.url;
      art.appendChild(b);
    }
    if (act.cartel) {
      var a3 = el('a', 'act-cartel');
      a3.href = act.cartel; a3.target = '_blank'; a3.rel = 'noopener';
      var im = el('img');
      im.src = act.cartel; im.alt = act.cartel_alt || ''; im.loading = 'lazy'; im.width = 900; im.height = 1273;
      a3.appendChild(im);
      var cuerpo = el('div', 'act-cuerpo');
      while (art.firstChild) cuerpo.appendChild(art.firstChild);
      art.classList.add('con-cartel');
      art.appendChild(a3); art.appendChild(cuerpo);
    }
    return art;
  }

  // Regla de estilo de la web: «oboe» va en verde y «fagot» en azul.
  function parrafo(texto) {
    var p = el('p');
    texto.split(/\b(oboe|fagot)\b/i).forEach(function (trozo, i) {
      if (i % 2) p.appendChild(el('span', /^o/i.test(trozo) ? 'txt-oboe' : 'txt-fagot', trozo));
      else if (trozo) p.appendChild(document.createTextNode(trozo));
    });
    return p;
  }

  function eventoJsonLd(act) {
    var ev = {
      '@type': 'Event',
      name: act.titulo,
      startDate: act.fecha_inicio,
      eventStatus: 'https://schema.org/EventScheduled',
      eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
      description: (act.descripcion || []).join(' '),
      organizer: { '@type': 'Organization', name: 'Asociación de Doble Caña de Sevilla', url: 'https://adcsevilla.es/' }
    };
    if (act.fecha_fin) ev.endDate = act.fecha_fin;
    if (act.lugar) ev.location = { '@type': 'Place', name: act.lugar, address: { '@type': 'PostalAddress', addressLocality: 'Sevilla', addressCountry: 'ES' } };
    return ev;
  }

  fetch(urlDatos, { cache: 'no-cache' })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (datos) {
      var lista = (datos.actividades || []).slice().sort(function (x, y) {
        return claveOrden(x) < claveOrden(y) ? -1 : claveOrden(x) > claveOrden(y) ? 1 : 0;
      });
      var futuras = lista.filter(function (x) { return !yaPasada(x); });
      var pasadas = lista.filter(function (x) {
        return yaPasada(x) && (x.fecha_fin || x.fecha_inicio) >= inicioCurso;
      }).reverse();

      /* --- Portada --- */
      if (portada) {
        var ocultaDesde = datos.portada_oculta_desde;
        var visible = futuras.length && !(ocultaDesde && hoy >= ocultaDesde);
        if (visible) {
          var cont = portada.querySelector('.act-lista');
          futuras.forEach(function (x) { cont.appendChild(tarjeta(x, false, 'h3')); });
          portada.hidden = false;
        }
      }

      /* --- Página de actividades --- */
      if (proximas) {
        proximas.textContent = '';
        if (futuras.length) {
          futuras.forEach(function (x) { proximas.appendChild(tarjeta(x, false, 'h3')); });
        } else {
          proximas.appendChild(el('p', 'act-vacio', 'Ahora mismo no hay actividades anunciadas. Te avisaremos en cuanto haya novedades.'));
        }
        var eventos = futuras.filter(function (x) { return x.fecha_inicio; }).map(eventoJsonLd);
        if (eventos.length) {
          var ld = el('script', null, JSON.stringify({ '@context': 'https://schema.org', '@graph': eventos }));
          ld.type = 'application/ld+json';
          document.head.appendChild(ld);
        }
      }
      if (celebradas) {
        var zona = celebradas.closest('.act-zona-celebradas') || celebradas;
        if (pasadas.length) {
          pasadas.forEach(function (x) { celebradas.appendChild(tarjeta(x, true, 'h3')); });
          zona.hidden = false;
        }
      }
    })
    .catch(function () {
      if (proximas) {
        proximas.textContent = '';
        var p = el('p', 'act-vacio', 'No hemos podido cargar las actividades. Escríbenos a ');
        var a2 = el('a', null, 'oboeyfagotsevilla@gmail.com');
        a2.href = 'mailto:oboeyfagotsevilla@gmail.com';
        p.appendChild(a2); p.appendChild(document.createTextNode(' y te informamos.'));
        proximas.appendChild(p);
      }
    });
})();
