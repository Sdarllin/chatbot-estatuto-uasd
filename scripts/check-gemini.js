// Comprueba que la clave y el modelo de Gemini funcionan: npm run check:ia
const path = require("path");
const { loadEnvFile } = require("../lib/env.js");
loadEnvFile(path.join(__dirname, "..", ".env"));
const { consultarGemini, DEFAULT_MODELS } = require("../lib/gemini.js");
const data = require("../data/estatuto_uasd.json");

(async () => {
  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL || DEFAULT_MODELS;
  if (!apiKey) {
    console.error("Falta GEMINI_API_KEY.\nCrea el archivo .env (copia .env.example) y pega tu clave, o defínela como variable de entorno.");
    console.error("Puedes crear una clave en https://aistudio.google.com/apikey");
    process.exit(1);
  }
  console.log(`Probando Gemini con modelos: ${model}`);
  try {
    const section = data.secciones.find((s) => s.titulo.includes("Fuero universitario"));
    const started = Date.now();
    const reply = await consultarGemini({
      apiKey,
      model,
      question: "¿Qué es el fuero universitario? Responde en dos frases.",
      history: [],
      sections: [section]
    });
    console.log(`OK en ${Date.now() - started} ms. Respuesta de ejemplo:\n\n${reply}\n`);
  } catch (err) {
    console.error("No se pudo usar Gemini:", err.message);
    if (err.status === 400 || err.status === 401) console.error("Revisa que la clave esté bien copiada y activa.");
    if (err.status === 403 || err.status === 404) console.error("Ese modelo no está disponible para tu clave: prueba otro en GEMINI_MODEL.");
    if (err.status === 429) console.error("Se agotó la cuota. Espera un poco o revisa tu plan en Google AI Studio.");
    process.exit(1);
  }
})();
