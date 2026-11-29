require("dotenv").config();
const express = require("express");
const path = require("path");
const fs = require("fs");

const app = express();
const PORT = process.env.PORT || 3000;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || "";
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";

app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

// Carga de la base de conocimiento estructurada del Estatuto Organico de la UASD
const estatutoPath = path.join(__dirname, "data", "estatuto_uasd.json");
let estatutoData = { secciones: [], preguntasSugeridas: [], fuenteOficial: "" };

try {
  const raw = fs.readFileSync(estatutoPath, "utf8");
  estatutoData = JSON.parse(raw);
} catch (err) {
  console.error("Error cargando data/estatuto_uasd.json:", err.message);
}

/**
 * Normaliza texto en minusculas y sin tildes para mejorar la busqueda semantica/lexica.
 */
function normalizarTexto(texto = "") {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .trim();
}

/**
 * Selecciona las secciones mas relevantes del Estatuto para la pregunta del usuario.
 */
function recuperarContextoEstatuto(pregunta) {
  const preguntaNorm = normalizarTexto(pregunta);
  const tokens = preguntaNorm.split(/\s+/).filter((t) => t.length >= 3);

  const puntuadas = estatutoData.secciones.map((sec) => {
    let score = 0;
    const contenidoNorm = normalizarTexto(`${sec.titulo} ${sec.contenido}`);

    for (const kw of sec.keywords || []) {
      const kwNorm = normalizarTexto(kw);
      if (preguntaNorm.includes(kwNorm)) {
        score += 6;
      }
    }

    for (const token of tokens) {
      if (contenidoNorm.includes(token)) {
        score += 1;
      }
    }

    return { seccion: sec, score };
  });

  puntuadas.sort((a, b) => b.score - a.score);
  const relevantes = puntuadas.filter((item) => item.score > 0).slice(0, 3);

  if (relevantes.length === 0) {
    return estatutoData.secciones.slice(0, 2).map((s) => s.seccion);
  }

  return relevantes.map((item) => item.seccion);
}

/**
 * Genera respuesta de respaldo basada estrictamente en el contexto recuperado
 * cuando no hay API key configurada o el servicio externo no responde.
 */
function generarRespuestaLocal(pregunta, secciones) {
  const preguntaNorm = normalizarTexto(pregunta);
  const tieneCoincidencia = secciones.some((sec) =>
    (sec.keywords || []).some((kw) => preguntaNorm.includes(normalizarTexto(kw)))
  );

  if (!tieneCoincidencia) {
    return (
      "No cuento con información suficiente en el contexto cargado del Estatuto Orgánico de la UASD para responder con precisión a esa consulta. " +
      "Puedes consultar directamente el documento oficial en https://postgrado.uasd.edu.do/wp-content/uploads/2024/06/ESTATUTO-ORGANICO-UASD.pdf o seleccionar una de las preguntas sugeridas sobre el Estatuto."
    );
  }

  const resumen = secciones
    .map((s) => `**${s.titulo}:** ${s.contenido}`)
    .join("\n\n");

  return (
    `${resumen}\n\n` +
    `*Fuente: Estatuto Orgánico de la UASD (${estatutoData.fuenteOficial}).*`
  );
}

/**
 * Invoca la API REST de Gemini con instruccion de apego estricto al Estatuto.
 */
async function consultarGemini(pregunta, historial, secciones) {
  const contextoTexto = secciones
    .map((s, idx) => `[Fragmento ${idx + 1} - ${s.titulo}]\n${s.contenido}`)
    .join("\n\n");

  const systemInstruction = [
    "Eres un asistente académico especializado exclusivamente en el Estatuto Orgánico de la Universidad Autónoma de Santo Domingo (UASD).",
    "Responde en español de forma clara, breve, precisa y coherente.",
    "Usa ÚNICAMENTE la información proporcionada en el contexto del Estatuto Orgánico de la UASD.",
    "Si la pregunta pide un dato específico que no está respaldado por el contexto provisto o no guarda relación con el Estatuto Orgánico de la UASD, indícalo claramente y NO inventes artículos, números de artículos ni información externa.",
    `Documento oficial de referencia: ${estatutoData.fuenteOficial}`
  ].join(" ");

  const contents = [];

  // Incluye historial reciente (maximo 6 mensajes anteriores) para mantener continuidad conversacional
  const historialReciente = Array.isArray(historial) ? historial.slice(-6) : [];
  for (const msg of historialReciente) {
    if (msg && (msg.role === "user" || msg.role === "assistant") && typeof msg.text === "string") {
      contents.push({
        role: msg.role === "assistant" ? "model" : "user",
        parts: [{ text: msg.text.slice(0, 1500) }]
      });
    }
  }

  contents.push({
    role: "user",
    parts: [
      {
        text: `Contexto del Estatuto Orgánico de la UASD:\n${contextoTexto}\n\nPregunta del usuario:\n${pregunta}`
      }
    ]
  });

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    GEMINI_MODEL
  )}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: systemInstruction }]
      },
      contents,
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 600
      }
    })
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Error HTTP ${response.status} desde Gemini API: ${errorBody}`);
  }

  const data = await response.json();
  const textoRespuesta =
    data?.candidates?.[0]?.content?.parts
      ?.map((p) => p.text || "")
      .join("")
      .trim() || "";

  if (!textoRespuesta) {
    throw new Error("La respuesta de Gemini llegó vacía.");
  }

  return textoRespuesta;
}

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    aiConfigured: Boolean(GEMINI_API_KEY),
    model: GEMINI_API_KEY ? GEMINI_MODEL : "fallback-local",
    fuenteOficial: estatutoData.fuenteOficial
  });
});

app.get("/api/preguntas", (_req, res) => {
  res.json({
    preguntasSugeridas: estatutoData.preguntasSugeridas,
    fuenteOficial: estatutoData.fuenteOficial
  });
});

app.post("/api/chat", async (req, res) => {
  try {
    const { message, history } = req.body || {};

    if (typeof message !== "string" || !message.trim()) {
      return res.status(400).json({
        error: "Debes escribir una pregunta válida antes de enviar."
      });
    }

    const preguntaLimpia = message.trim().slice(0, 800);
    const seccionesRelevantes = recuperarContextoEstatuto(preguntaLimpia);

    if (!GEMINI_API_KEY) {
      return res.json({
        reply: generarRespuestaLocal(preguntaLimpia, seccionesRelevantes),
        mode: "fallback-local",
        sectionsUsed: seccionesRelevantes.map((s) => s.titulo)
      });
    }

    try {
      const reply = await consultarGemini(preguntaLimpia, history, seccionesRelevantes);
      return res.json({
        reply,
        mode: "gemini-api",
        sectionsUsed: seccionesRelevantes.map((s) => s.titulo)
      });
    } catch (aiError) {
      console.warn("Fallo en API de IA, usando respaldo local:", aiError.message);
      return res.json({
        reply: generarRespuestaLocal(preguntaLimpia, seccionesRelevantes),
        mode: "fallback-local",
        sectionsUsed: seccionesRelevantes.map((s) => s.titulo)
      });
    }
  } catch (err) {
    console.error("Error en /api/chat:", err);
    return res.status(500).json({
      error: "Ocurrió un error interno al procesar tu consulta."
    });
  }
});

app.listen(PORT, () => {
  console.log(`Servidor corriendo en http://localhost:${PORT}`);
});
