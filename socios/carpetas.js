// ÁREA DE SOCIOS: lista de actividades.
// Para añadir una, copia un bloque { ... }, cambia los textos y pega el enlace de la carpeta de Drive.
// Si dejas fotos o videos en "", ese botón no sale.
// portada es una foto de assets/img/fotos/. OJO: la portada se ve sin iniciar sesión.
// La primera actividad de la lista sale en grande.
// El enlace no es secreto: quien decide quién entra es el permiso de la carpeta en Drive.
const ACTIVIDADES = [
  {
    titulo: "VII Encuentro, 15.º aniversario",
    portada: "socios-encuentro-xv.jpg",
    alt: "Foto de grupo del VII Encuentro en el escenario",
    fecha: "28 de febrero a 2 de marzo de 2025",
    texto: "Clases magistrales, talleres, ensayos colectivos y concierto de clausura.",
    fotos: "https://drive.google.com/drive/folders/13enUDWwkI33C4iwr4Jtv-r26w8j_quqn",
    videos: "https://drive.google.com/drive/folders/1zP846TjNwb1LuL96ANGteHCs8JcCMq-J"
  },
  {
    titulo: "IV Concurso",
    portada: "concurso-2024-entrega-premios.jpg",
    alt: "Entrega de premios del IV Concurso",
    fecha: "11 y 12 de mayo de 2024",
    texto: "Conservatorio Profesional de Música «Francisco Guerrero», Sevilla.",
    fotos: "https://drive.google.com/drive/folders/1dGwv5ZvB4ocv6-pqGxsT29mYEdat9rdZ",
    videos: "https://drive.google.com/drive/folders/1ScaYbySv4HLdFOZokKj525oDxaBknosA"
  },
  {
    titulo: "Masterclass de oboe, Sarah Roper",
    portada: "masterclass-sarah-roper-2023.jpg",
    alt: "Sarah Roper con el oboe durante la masterclass",
    fecha: "30 de noviembre de 2023",
    texto: "Conservatorio Profesional de Música «Francisco Guerrero», Sevilla.",
    fotos: "https://drive.google.com/drive/folders/1yyFZJqlElvDhO-KsiCC4WBN0tSSliWTN",
    videos: ""
  },
  {
    titulo: "Masterclass de fagot, Xaro Martínez",
    portada: "masterclass-xaro-martinez-2023.jpg",
    alt: "Xaro Martínez durante la masterclass de fagot",
    fecha: "26 de noviembre de 2023",
    texto: "Conservatorio Superior de Música «Manuel Castillo», Sevilla.",
    fotos: "https://drive.google.com/drive/folders/1TROttuY9DSHpoY0HtJyL7LAkZqELpB9N",
    videos: ""
  }
];

(function () {
  const caja = document.getElementById("actividades");
  function el(tag, clase, texto) {
    const e = document.createElement(tag);
    if (clase) e.className = clase;
    if (texto) e.textContent = texto;
    return e;
  }
  const raiz = caja.dataset.fotos;
  ACTIVIDADES.forEach(function (a) {
    const t = el("article", "act");
    if (a.portada) {
      const i = el("img");
      i.src = raiz + a.portada;
      i.alt = a.alt || "";
      i.width = 900;
      i.height = 600;
      i.loading = "lazy";
      t.append(i);
    }
    const c = el("div", "cuerpo");
    c.append(el("div", "fecha", a.fecha), el("h3", "", a.titulo), el("p", "", a.texto));
    const b = el("div", "botones");
    [["Fotos", a.fotos], ["Vídeos", a.videos]].forEach(function (x) {
      if (!/^https:\/\/drive\.google\.com\//.test(x[1])) return;
      const l = el("a", "", "Ver " + x[0].toLowerCase());
      l.href = x[1];
      l.target = "_blank";
      l.rel = "noopener noreferrer";
      l.setAttribute("aria-label", "Ver " + x[0].toLowerCase() + " de " + a.titulo + " (se abre en Google Drive)");
      b.append(l);
    });
    if (!b.children.length) b.append(el("span", "", "Todavía sin carpeta"));
    c.append(b);
    t.append(c);
    caja.append(t);
  });
})();
