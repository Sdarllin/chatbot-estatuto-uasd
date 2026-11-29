# Documento Técnico – Chatbot Web Inteligente del Estatuto Orgánico de la UASD

## 1. Tecnologías Utilizadas
- **Frontend:** HTML5, CSS3 (diseño responsivo con CSS Grid y Flexbox) y JavaScript (ES6+).
- **Backend:** Node.js y Express.js para la API REST (`/api/chat`, `/api/preguntas`, `/api/health`) y el servicio de archivos estáticos.
- **Base de Conocimiento:** Archivo JSON (`data/estatuto_uasd.json`) con 43 secciones temáticas que resumen los Artículos 1 al 130 del Estatuto Orgánico (edición 2012) y 35 preguntas sugeridas.
- **Inteligencia Artificial:** API REST de Google Gemini (por defecto `gemini-3.5-flash`, con respaldo automático a otros modelos configurables) más un motor de recuperación léxico (coincidencia de palabras clave con expansión de sinónimos) en el servidor.

## 2. Arquitectura del Sistema
- `public/index.html`, `public/styles.css`, `public/app.js`: interfaz responsiva, panel lateral con 35 preguntas sugeridas, área de conversación y persistencia del historial en `localStorage`.
- `public/retrieval.js`: módulo compartido (servidor y navegador) con normalización de texto, detección de saludos, expansión de términos y puntuación de secciones (`recuperarContextoEstatuto`, `generarRespuestaLocal`).
- `lib/gemini.js`: integración con Gemini (`consultarGemini`).
- `server.js`: valida entradas, limita consultas por IP, recupera secciones, invoca la IA y gestiona errores.
- `data/estatuto_uasd.json`: repositorio estructurado del contenido.
- `test/`: pruebas automáticas (`npm test`), incluida la verificación de que cada pregunta sugerida recupera su sección.

## 3. Forma en que se Integró la Inteligencia Artificial
1. El servidor normaliza el texto y puntúa las secciones según palabras clave, títulos y contenido (`recuperarContextoEstatuto`).
2. Si hay coincidencias, envía las más pertinentes junto con el historial reciente a Gemini (`consultarGemini`).
3. Se usa una `systemInstruction` estricta y temperatura baja (`0.2`) para responder en español solo con el contexto recuperado, sin inventar artículos ni datos.
4. Sin clave de API, o ante un fallo de red/cuota, se activa el respaldo local (`generarRespuestaLocal`) con las secciones recuperadas.
5. Si no hay coincidencias, no se llama a la IA: se indica explícitamente que no hay información suficiente.

## 4. Funcionamiento del Chatbot
- El usuario escribe en lenguaje natural o hace clic en cualquiera de las 35 preguntas sugeridas.
- Mantiene contexto para preguntas de seguimiento cortas (p. ej. «¿Y las atribuciones?»).
- Si el servidor no está disponible (hosting estático), el navegador puede buscar localmente sobre el JSON.

## 5. Fuente y límites
Contenido tomado del documento oficial (edición actualizada 2012):
https://postgrado.uasd.edu.do/wp-content/uploads/2024/06/ESTATUTO-ORGANICO-UASD.pdf

Cubre los Artículos 1–130; faltan los Artículos 131–146 y el glosario, y reformas posteriores a 2012 podrían no estar incluidas.
