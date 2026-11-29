const express = require("express");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 10000;

app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

const DATA_PATH = path.join(__dirname, "data", "estatuto_uasd.json");
let estatutoData = { preguntas_sugeridas: [], secciones: [] };

try {
  const raw = fs.readFileSync(DATA_PATH, "utf-8");
  estatutoData = JSON.parse(raw);
} catch (err) {
  console.error("Error cargando data/estatuto_uasd.json:", err.message);
}

function normalizeText(str) {
  return (str || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function detectConversationalIntent(message) {
  const norm = normalizeText(message);
  if (/^(hola|buenas|buenos dias|buenas tardes|buenas noches|saludos|hey|que tal|klk)(\s|$)/.test(norm)) {
    return (
      "¡Hola! Qué gusto saludarte. Soy el asistente del Estatuto Orgánico de la UASD.\n\n" +
      "Puedes preguntarme sobre:\n" +
      "• Qué es la UASD, su misión y autonomía\n" +
      "• Autoridades y organismos (Rector, Vicerrectores, Consejo Universitario, Claustro)\n" +
      "• Facultades, Escuelas, profesores y derechos estudiantiles"
    );
  }
  if (/(quien eres|que eres|como funcionas|que puedes hacer|ayuda|help|para que sirves)/.test(norm)) {
    return "Soy el Asistente Inteligente del Estatuto Orgánico de la Universidad Autónoma de Santo Domingo (UASD). Escribe cualquier consulta o selecciona una pregunta sugerida.";
  }
  if (/^(gracias|muchas gracias|te lo agradezco|excelente|perfecto|genial)(\s|$)/.test(norm)) {
    return "¡Con mucho gusto! Si tienes otra consulta sobre el Estatuto Orgánico de la UASD, escríbela aquí.";
  }
  if (/^(adios|hasta luego|nos vemos|bye|chao)(\s|$)/.test(norm)) {
    return "¡Hasta pronto! Aquí estaré cuando necesites consultar el Estatuto Orgánico de la UASD.";
  }
  return null;
}

function expandQueryTerms(normQuery) {
  const synonymMap = {
    uasd: ["uasd", "universidad", "autonoma", "santo", "domingo", "primada", "mision", "naturaleza"],
    historia: ["historia", "fundacion", "1538", "primada", "naturaleza", "origen"],
    elecciones: ["eleccion", "elecciones", "votacion", "claustro", "rector", "vicerrectores", "periodo"],
    autoridades: ["autoridades", "rector", "vicerrectores", "consejo", "decano", "claustro"],
    maestros: ["profesor", "profesores", "docente", "catedra", "academico"],
    profesores: ["profesor", "profesores", "docente", "catedra", "academico"],
    alumnos: ["estudiante", "estudiantes", "matricula", "derechos", "deberes", "cogobierno"],
    estudiantes: ["estudiante", "estudiantes", "matricula", "derechos", "deberes", "cogobierno"],
    carreras: ["facultad", "facultades", "escuela", "escuelas", "docencia"]
  };

  const stopWords = new Set([
    "cual", "cuales", "como", "quien", "quienes", "que", "es", "son", "los", "las",
    "del", "de", "la", "el", "en", "y", "o", "para", "con", "una", "uno", "sobre",
    "estatuto", "organico", "esta", "estan", "por", "me", "puedes", "decir", "explicar"
  ]);

  const rawWords = normQuery.split(" ").filter(Boolean);
  const meaningful = rawWords.filter((w) => w.length > 2 && !stopWords.has(w));
  const baseTerms = meaningful.length > 0 ? meaningful : rawWords.filter((w) => w.length > 1);
  const expanded = new Set(baseTerms);

  baseTerms.forEach((term) => {
    if (synonymMap[term]) {
      synonymMap[term].forEach((syn) => expanded.add(syn));
    }
    if (term.endsWith("es") && term.length > 4) expanded.add(term.slice(0, -2));
    else if (term.endsWith("s") && term.length > 3) expanded.add(term.slice(0, -1));
  });

  return Array.from(expanded);
}

app.get("/api/health", (req, res) => {
  res.json({
    ok: true,
    aiEnabled: Boolean(process.env.OPENAI_API_KEY),
    sections: Array.isArray(estatutoData.secciones) ? estatutoData.secciones.length : 0
  });
});

app.get("/api/preguntas", (req, res) => {
  res.json({
    preguntas: estatutoData.preguntas_sugeridas || []
  });
});

app.post("/api/chat", (req, res) => {
  const { message = "", history = [] } = req.body || {};
  const trimmed = String(message).trim();

  if (!trimmed) {
    return res.status(400).json({ error: "El mensaje no puede estar vacío." });
  }

  const socialReply = detectConversationalIntent(trimmed);
  if (socialReply) {
    return res.json({ reply: socialReply, sectionsMatched: 0 });
  }

  const normMsg = normalizeText(trimmed);
  const prevUserMsg = [...history]
    .reverse()
    .find((m) => m && m.role === "user" && !detectConversationalIntent(m.content || ""))?.content || "";

  const combinedQuery =
    normMsg.split(" ").length <= 2 && prevUserMsg && !normMsg.includes("uasd")
      ? `${normalizeText(prevUserMsg)} ${normMsg}`
      : normMsg;

  const terms = expandQueryTerms(combinedQuery);
  const sections = estatutoData.secciones || [];

  const scored = sections
    .map((sec) => {
      const normTitle = normalizeText(sec.titulo);
      const normBody = normalizeText(sec.contenido);
      const normKeys = normalizeText((sec.palabras_clave || []).join(" "));
      let score = 0;

      if (normKeys.includes(normMsg) || normTitle.includes(normMsg)) score += 8;
      for (const t of terms) {
        if (normKeys.includes(t)) score += 4;
        if (normTitle.includes(t)) score += 3;
        if (normBody.includes(t)) score += 1;
      }
      return { ...sec, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  if (scored.length === 0) {
    return res.json({
      reply:
        "No encontré coincidencias directas para esa consulta en el Estatuto Orgánico. Prueba con palabras clave como Rector, Vicerrectores, Consejo Universitario, Claustro Mayor, Facultades, Profesores o Estudiantes.",
      sectionsMatched: 0
    });
  }

  const reply = scored.map((s) => `• ${s.titulo}\n${s.contenido}`).join("\n\n");
  return res.json({ reply, sectionsMatched: scored.length });
});

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`Servidor corriendo en http://localhost:${PORT}`);
});
