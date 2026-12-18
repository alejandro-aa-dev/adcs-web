# Auditoría web — diciembre 2026 (rama `auditoria-web-2026-12`)

Copia de seguridad previa: `ADCS\copia-ADCS-Web-2026-12-06-antes-auditoria.zip`.
**Aprobado por Ale el 8-dic-2026 y publicado (rama `main`).**

## 1. Hecho en la copia de trabajo

| Punto | Archivo(s) | Qué y por qué |
|---|---|---|
| E1 / D7 | `v-concurso-2027.html` (antes 2026), nueva `v-concurso-2026.html`, `.htaccess`, `sitemap.xml`, menú y pie de todas las páginas | El concurso pasa a 2027. La URL antigua lleva a la nueva: hay una página puente (GitHub Pages no admite redirecciones 301) y una regla 301 en `.htaccess` para cuando la web esté en Hostalia. |
| T1 / D1 / D2 / D15 | nuevos `assets/data/actividades.json` y `assets/js/sitio.js`; `index.html`, `proximas-actividades.html`, `styles.css` | Las actividades se editan en un único archivo. La portada muestra solo las próximas y deja de mostrarlas el 1-sep-2027. «Calentando la Navidad» ya aparece en «Ya celebradas este curso». Se ha quitado el bloque de Facebook de la portada. Probado con la fecha de hoy. |
| T2 / D13 | pie de todas las páginas | El año del pie se pone solo. El crédito dice «Web diseñada con ❤️ por A. Álvarez», sin enlace. |
| D3 | `index.html` | Banner: «15 años de ADCS · 2010–2025» (confirmado). |
| D4 | `vii-encuentro-15.html` (title, og, twitter), `patrocinadores.html` (sin «·») | El título completo es «VII Encuentro Especial 15º Aniversario de la ADCS». En menú y pie, «VII Encuentro». |
| D6 | `vii-encuentro-15.html` | Clases, talleres y ensayos eran solo para socios y socias. Los conciertos, incluido el de clausura (IX Ciclo), estaban abiertos al público. |
| 11 | `vii-encuentro-15.html` | Los `alt` de los horarios dicen ahora qué día muestra cada imagen. Los horarios y programas de las imágenes están transcritos en un desplegable «Ver los horarios y programas en texto». |
| 12, 13 | todas | El logo tiene `aria-label`, los iconos de redes tienen etiqueta y el emoji queda oculto al lector de pantalla. |
| 14 / D14 | `chatbot.js` | Cumple: es un `<button>`, Escape lo cierra, el foco entra y vuelve, el contraste es ≈ 9:1 y aparece en todas las páginas públicas. Corregido: su nombre accesible no incluía la palabra visible «Pregúntanos» (WCAG 2.5.3). |
| 15 | — | Ya estaba bien (`aria-label` y `aria-expanded` dinámico). |
| 16 | `quienes-somos.html` | Cada tarjeta dice «Ver el CV de [nombre], [cargo] (se abre en una pestaña nueva)». |
| 17 | pie de todas; `socios/participa.html` | Los títulos del pie son `<nav aria-label>`, no H2. En participa, H3 → H2 (se saltaba un nivel). Todas las páginas tienen un único H1. |
| 24 | `asociaciones.html` | Las letras A, E, I llevan `aria-hidden`. |
| 25 / D9 | `socios/index.html` | «La abriremos próximamente.» |
| 32 | todas | «Inicio» apunta a `./` en vez de `index.html`. El canonical ya existía. http→https y www→sin www ya redirigen. |
| 33 | `sitemap.xml` | La URL del concurso es la de 2027. Todas las `lastmod` tienen fecha 2026-12-08 (día de publicación). |
| 35 | `proximas-actividades.html` | La descripción ya no nombra actividades concretas, porque caducaba. Los títulos y descripciones son únicos en todas las páginas. |
| — | `tools/empaquetar.py` | Ya no empaqueta las copias «(1)» ni los `.md` (incluido este informe). La página puente del concurso no cuenta como error. |
| — | `tools/chatbot/conocimiento/` | Concurso 2027, Navidad ya celebrada, Gran Convivencia en abril de 2027. **Falta sincronizar** (`tools/chatbot/sincronizar.py`): el bot en línea sigue con los datos viejos. |

## 2. Textos aplicados tras la aprobación (8-dic-2026)

| Archivo | Cambio |
|---|---|
| `index.html` | Botón «Hazte socio/a 2026/27 · desde 20 €». |
| `hazte-socio.html` | Se quita «Descuentos, actividades y comunidad te esperan». Nueva sección «Ventajas» con tres tarjetas: actividades gratuitas o con inscripción simbólica; convenios con distintas instituciones; prioridad para enterarse de actividades y noticias relevantes antes que el público. |
| `patrocinadores.html` | Etiquetas «Patrocinadores del VII Encuentro» y «del IV Concurso». Nuevo bloque «¿Quieres patrocinar nuestra próxima actividad?» con el correo. |
| `recursos.html` | Descripción sin «tiendas, cañeros». |
| `quienes-somos.html` | «Presidencia y dirección» → «Equipo directivo». |
| `privacidad.html` | 2.a ahora refleja el formulario real: pregunta «Mayor de edad» y **copia del DNI o pasaporte del tutor/a** (antes decía «No se pide copia del DNI», y no era cierto). Apartado 4: el alojamiento actual es GitHub Pages (EE. UU.), con Hostalia como destino previsto. Apartado 6 de menores, contrastado con el BOE: art. 7 LOPDGDD (consentimiento propio desde los 14 años) y art. 3 LO 1/1982 (imagen: el menor con madurez suficiente; si no, su representante por escrito). |
| `cookies.html` | Cita del art. 22.2 LSSI-CE precisada. El servidor es GitHub Pages y recibe la IP. Se quita el párrafo del recuadro de Facebook. |

## 3. Pendiente de decidir (no lo invento)

- **Copia del DNI del tutor/a en el formulario.** El principio de minimización (art. 5.1.c RGPD) pide no recoger más de lo necesario. Pedir solo el número, sin la copia, suele bastar. Valora quitar la subida del archivo; si lo haces, cambia también el apartado 2.a de privacidad.
- **Imagen de menores.** El art. 3.2 de la LO 1/1982 dice que, si el menor no tiene madurez suficiente, su representante consiente por escrito y debe comunicarlo antes al Ministerio Fiscal. Consúltalo con alguien de asesoría jurídica: ni tú ni yo lo somos.
- **Transferencia a EE. UU. (GitHub).** No he afirmado en qué garantía se ampara. Compruébalo en la declaración de privacidad de GitHub, o desaparece al mudarte a Hostalia.
- **Marca `localStorage` del aviso del asistente.** Sigue descrita. Valorar si conviene quitarla.

## 4. Pendiente técnico (P5)

- **Mudanza a Hostalia (PENDIENTE, a decidir por Ale).** El dominio usa los DNS de Hostalia (`ns10/11/12.servicio-online.net`) y el hosting está contratado allí, pero la web se sirve desde GitHub Pages (los registros A apuntan a `185.199.108–111.153`). Al mudarla: (1) subir los archivos al hosting, con el `.htaccess` ya preparado; (2) cambiar los registros A del DNS a la IP del hosting; (3) actualizar `privacidad.html` (apartado 4) y `cookies.html` (apartado 3) quitando GitHub y poniendo Hostalia; (4) añadir HSTS cuando el SSL esté activo. Hasta entonces, la publicación es `git push` a `main`.

- **Cabeceras de seguridad.** Ahora mismo la web no envía ninguna (`Server: GitHub.com`), y GitHub Pages no permite configurarlas. El `.htaccess` ya trae `nosniff`, `Referrer-Policy` y `X-Frame-Options` para Hostalia. Cuando el SSL esté activo allí, conviene añadir HSTS y, más adelante, CSP. La CSP obliga antes a sacar el `onclick` del botón ☰ a un archivo .js.
- **Lighthouse, axe, vnu, enlaces y pruebas a 360 px.** No pude arrancar un servidor local: el permiso fue denegado en esta sesión. Para hacerlo tú:
  1. Abre PowerShell en la carpeta `ADCS Web`.
  2. Ejecuta `python -m http.server 8765`.
  3. En Chrome, abre `http://localhost:8765`, pulsa F12 → Lighthouse → «Analizar».
- **Área de socios.** Las páginas de `socios/` cargan Google Fonts y alguna aún tiene «Contenido de ejemplo». Como el área está cerrada, no las he tocado.
- **Basura.** Hay archivos «(1)» duplicados sin seguimiento en git. Ya no se empaquetan; puedes borrarlos cuando quieras.
