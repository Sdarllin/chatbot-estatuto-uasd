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
  const { message = "" } = req.body || {};
  const trimmed = String(message).trim();

  if (!trimmed) {
    return res.status(400).json({ error: "El mensaje no puede estar vacío." });
  }

  const normMsg = normalizeText(trimmed);
  const stopWords = new Set([
    "cual", "cuales", "como", "quien", "quienes", "que", "es", "son", "los", "las",
    "del", "de", "la", "el", "en", "y", "o", "para", "con", "una", "uno", "sobre",
    "estatuto", "organico", "esta", "estan", "por"
  ]);

  const rawWords = normMsg.split(" ").filter(Boolean);
  const terms = rawWords.filter((w) => w.length > 2 && !stopWords.has(w));
  const searchTerms = terms.length > 0 ? terms : rawWords;

  const sections = estatutoData.secciones || [];
  const scored = sections
    .map((sec) => {
      const normTitle = normalizeText(sec.titulo);
      const normBody = normalizeText(sec.contenido);
      const normKeys = normalizeText((sec.palabras_clave || []).join(" "));
      let score = 0;

      if (normKeys.includes(normMsg) || normTitle.includes(normMsg)) score += 8;
      for (const t of searchTerms) {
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
        "No encontré coincidencias directas en el Estatuto Orgánico para esa consulta. Intenta con palabras clave como Rector, Vicerrectores, Consejo Universitario, Claustro Mayor, Facultades, Profesores o Estudiantes.",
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
