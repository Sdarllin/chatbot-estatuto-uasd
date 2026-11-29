# Chatbot Web Inteligente — Estatuto Orgánico de la UASD

Aplicación web full-stack en **Node.js + Express** con interfaz conversacional en HTML, CSS y JavaScript puro para consultar el Estatuto Orgánico de la Universidad Autónoma de Santo Domingo (UASD).

Funciona en dos modos:

- **Con IA (Gemini):** si defines `GEMINI_API_KEY`, el servidor recupera los artículos pertinentes y Gemini redacta la respuesta usando solo ese contexto.
- **Sin IA:** sin clave (o si Gemini falla) responde con los artículos recuperados.

## Estructura del Proyecto

```text
chatbot-estatuto-uasd/
├── .github/workflows/ci.yml
├── data/
│   └── estatuto_uasd.json      # base de conocimiento (Arts. 1-130) y 35 preguntas sugeridas
├── lib/
│   └── gemini.js               # integración con la API de Gemini
├── public/
│   ├── app.js                  # interfaz (índice de preguntas, respuestas con citas de artículos)
│   ├── index.html
│   ├── retrieval.js            # motor de búsqueda compartido (servidor y navegador)
│   └── styles.css
├── test/                       # pruebas (node --test)
├── .env.example
├── .gitattributes
├── .gitignore
├── documento-tecnico.md
├── package.json
├── README.md
└── server.js
```

> Si descargaste los archivos sueltos, los nombres que empiezan con `_` (`_gitignore`, `_gitattributes`, `_env.example`) deben renombrarse a `.gitignore`, `.gitattributes` y `.env.example`.

## Ejecución Local

1. Instalar dependencias: `npm install`
2. (Opcional) Activar la IA: copiar `.env.example` a `.env` y completar `GEMINI_API_KEY`
   (clave gratuita en <https://aistudio.google.com/apikey>).
3. Comprobar la clave: `npm run check:ia` (muestra una respuesta de ejemplo o el motivo del fallo).
4. Iniciar el servidor: `npm start` (al arrancar indica si la IA quedó activada).
5. Abrir `http://localhost:10000` en el navegador.

Pruebas: `npm test`

### Activar la IA en producción (Render u otro hosting)
Define `GEMINI_API_KEY` como variable de entorno del servicio (no la subas al repositorio) y reinicia.
El indicador al pie del chat pasa a «Respuestas redactadas con IA».

### Escudo oficial
Para mostrar el escudo en el membrete, copia el archivo oficial como `public/escudo.svg` (o `escudo.png`).
No se incluye porque debe usarse la versión oficial de la Universidad.

## Variables de entorno

| Variable | Descripción | Por defecto |
|---|---|---|
| `PORT` | Puerto del servidor | `10000` |
| `GEMINI_API_KEY` | Clave de la API de Gemini (opcional) | — |
| `GEMINI_MODEL` | Modelo(s) de Gemini, separados por comas; se usa el siguiente si uno no está disponible | `gemini-3.5-flash,gemini-3.1-flash-lite,gemini-2.5-flash` |

## Alcance y fuente

La base de conocimiento resume los **Artículos 1 al 130** de la edición 2012 del Estatuto Orgánico publicada en
<https://postgrado.uasd.edu.do/wp-content/uploads/2024/06/ESTATUTO-ORGANICO-UASD.pdf>.
Los Artículos 131-146 (resto del régimen electoral y otros) y el glosario aún no están incluidos, y reformas posteriores a 2012 podrían no estar reflejadas. Para decisiones oficiales, consulta siempre el texto vigente.
