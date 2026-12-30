/* Botón «Copiar IBAN» de hazte-socio.html */
(function () {
  var b = document.getElementById('iban-copiar'), e = document.getElementById('iban-estado');
  if (!b) { return; }
  function avisar(t) { e.textContent = t; setTimeout(function () { e.textContent = ''; }, 3000); }
  function respaldo(t) {
    var a = document.createElement('textarea'); a.value = t; a.setAttribute('readonly', '');
    a.style.cssText = 'position:fixed;top:0;left:0;opacity:0'; document.body.appendChild(a); a.select();
    var ok = false; try { ok = document.execCommand('copy'); } catch (x) {}
    document.body.removeChild(a); return ok;
  }
  b.addEventListener('click', function () {
    var t = b.getAttribute('data-copia');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(t).then(function () { avisar('IBAN copiado'); },
        function () { avisar(respaldo(t) ? 'IBAN copiado' : 'No se pudo copiar: selecciónalo a mano'); });
    } else { avisar(respaldo(t) ? 'IBAN copiado' : 'No se pudo copiar: selecciónalo a mano'); }
  });
})();
