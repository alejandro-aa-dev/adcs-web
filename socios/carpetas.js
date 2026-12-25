// ÁREA DE SOCIOS: lista de actividades.
// Para añadir una, copia un bloque { ... }, cambia los textos y pega el enlace de la carpeta de Drive.
// Orden: por fecha, de la más reciente a la más antigua. Las nuevas van al principio.
// Si dejas fotos o videos en "", ese botón no sale.
// portada es el cartel cuadrado de la actividad (800 x 800), guardado en assets/img/fotos/.
// OJO: la portada se ve sin iniciar sesión.
// El enlace no es secreto: quien decide quién entra es el permiso de la carpeta en Drive.
const ACTIVIDADES = [
  {
    titulo: "VII Encuentro, 15.º aniversario",
    portada: "cartel-vii-encuentro-2025.jpg",
    alt: "Cartel del VII Encuentro de Oboe y Fagot",
    fecha: "28 de febrero a 2 de marzo de 2025",
    texto: "Clases magistrales, talleres, ensayos colectivos y concierto de clausura.",
    fotos: "https://drive.google.com/drive/folders/13enUDWwkI33C4iwr4Jtv-r26w8j_quqn",
    videos: "https://drive.google.com/drive/folders/1zP846TjNwb1LuL96ANGteHCs8JcCMq-J"
  },
  {
    titulo: "IV Concurso",
    portada: "cartel-iv-concurso-2024.jpg",
    alt: "Cartel del IV Concurso de Oboe y Fagot",
    fecha: "11 y 12 de mayo de 2024",
    texto: "Conservatorio Profesional de Música «Francisco Guerrero», Sevilla.",
    fotos: "https://drive.google.com/drive/folders/1dGwv5ZvB4ocv6-pqGxsT29mYEdat9rdZ",
    videos: "https://drive.google.com/drive/folders/1ScaYbySv4HLdFOZokKj525oDxaBknosA"
  },
  {
    titulo: "Masterclass de oboe, Sarah Roper",
    portada: "cartel-masterclass-sarah-roper-2023.jpg",
    alt: "Cartel de la clase magistral de Sarah Roper",
    fecha: "30 de noviembre de 2023",
    texto: "Conservatorio Profesional de Música «Francisco Guerrero», Sevilla.",
    fotos: "https://drive.google.com/drive/folders/1yyFZJqlElvDhO-KsiCC4WBN0tSSliWTN",
    videos: ""
  },
  {
    titulo: "Masterclass de fagot, Xaro Martínez",
    portada: "cartel-masterclass-xaro-martinez-2023.jpg",
    alt: "Cartel de la clase magistral de Xaro Martínez",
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
      i.width = 800;
      i.height = 800;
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
