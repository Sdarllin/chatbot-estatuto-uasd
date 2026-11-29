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
2. (Opcional) Activar la IA: copiar `.env.example` a `.env` y completar `GEMINI_API_KEY`.
3. Iniciar el servidor: `npm start`
4. Abrir `http://localhost:10000` en el navegador.

Pruebas: `npm test`

## Variables de entorno

| Variable | Descripción | Por defecto |
|---|---|---|
| `PORT` | Puerto del servidor | `10000` |
| `GEMINI_API_KEY` | Clave de la API de Gemini (opcional) | — |
| `GEMINI_MODEL` | Modelo de Gemini | `gemini-2.5-flash` |

## Alcance y fuente

La base de conocimiento resume los **Artículos 1 al 130** de la edición 2012 del Estatuto Orgánico publicada en
<https://postgrado.uasd.edu.do/wp-content/uploads/2024/06/ESTATUTO-ORGANICO-UASD.pdf>.
Los Artículos 131-146 (resto del régimen electoral y otros) y el glosario aún no están incluidos, y reformas posteriores a 2012 podrían no estar reflejadas. Para decisiones oficiales, consulta siempre el texto vigente.
