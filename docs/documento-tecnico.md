# Documento Técnico – Chatbot Web Inteligente del Estatuto Orgánico de la UASD

## 1. Tecnologías Utilizadas
- **Frontend:** HTML5, CSS3 (diseño responsivo con CSS Grid y Flexbox) y JavaScript (ES6+).
- **Backend:** Node.js y Express.js para la API REST (`/api/chat`, `/api/preguntas`, `/api/health`) y el servicio de archivos estáticos.
- **Base de Conocimiento:** Archivo estructurado en formato JSON (`data/estatuto_uasd.json`) con fragmentos temáticos extraídos del Estatuto Orgánico de la UASD.
- **Inteligencia Artificial:** Integración con la API REST de Google Gemini (`gemini-2.5-flash`) y motor de recuperación léxico-semántica en el servidor.

## 2. Arquitectura del Sistema
El proyecto implementa una arquitectura cliente-servidor organizada en módulos:
- `public/index.html`, `public/styles.css`, `public/app.js`: Interfaz de usuario responsiva, panel lateral con 35 preguntas sugeridas, área de conversación y persistencia del historial en `localStorage`.
- `server.js`: Servidor web y API encargada de validar entradas, recuperar los fragmentos más pertinentes del Estatuto, invocar el modelo de IA y gestionar errores o contingencias.
- `data/estatuto_uasd.json`: Repositorio estructurado con las preguntas preelaboradas y el contenido institucional del Estatuto Orgánico.

## 3. Forma en que se Integró la Inteligencia Artificial
Ante cada consulta del usuario:
1. El servidor normaliza el texto (minúsculas, eliminación de tildes y puntuación) y puntúa las secciones de `data/estatuto_uasd.json` según coincidencias de palabras clave y términos relevantes (`recuperarContextoEstatuto`).
2. Se seleccionan las secciones más pertinentes del Estatuto y se envían junto con el historial reciente de la conversación a la API de Gemini (`consultarGemini`).
3. Se configura una `systemInstruction` estricta y baja temperatura (`0.2`) para que el modelo responda en español exclusivamente con base en el contexto del Estatuto, evitando inventar artículos o datos no respaldados.
4. Si la clave de API no está configurada o ocurre un fallo de red, el sistema activa un respaldo local (`generarRespuestaLocal`) fundamentado directamente en las secciones recuperadas.

## 4. Funcionamiento del Chatbot
- El usuario puede escribir cualquier pregunta en lenguaje natural o hacer clic en cualquiera de las 35 preguntas sugeridas visibles en pantalla.
- Soporta múltiples consultas consecutivas manteniendo el contexto conversacional y mostrando el historial en pantalla.
- Cuando una consulta no guarda relación con el Estatuto o carece de información suficiente en el contexto cargado, el sistema lo indica explícitamente sin inventar respuestas.

## 5. Uso del Estatuto Orgánico como Fuente de Información
Toda la base documental y las preguntas preelaboradas provienen del documento oficial de la Universidad Autónoma de Santo Domingo:
https://postgrado.uasd.edu.do/wp-content/uploads/2024/06/ESTATUTO-ORGANICO-UASD.pdf
